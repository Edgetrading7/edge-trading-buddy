import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ConnectionStatus,
  IBKRStatus,
  ServerMessage,
  MarketData,
  ClientMessage,
  LargeOrderAlert,
  StackedWallAlert,
  PriceCrossingAlert,
  SettingsMessage,
} from '../types/websocket';

const WS_URL = 'ws://localhost:8000/ws';
const RECONNECT_DELAY_MS = 2000;
const MAX_RECONNECT_DELAY_MS = 30000;
const PING_INTERVAL_MS = 15000;
const PONG_TIMEOUT_MS = 5000;
// Throttle market data updates to 4 Hz (250ms) to prevent UI flooding
const MARKET_DATA_THROTTLE_MS = 250;

export interface UseWebSocketReturn {
  connectionStatus: ConnectionStatus;
  ibkrStatus: IBKRStatus;
  ibkrMessage: string | null;
  marketData: MarketData | null;
  isMockMode: boolean;
  isTracking: boolean;
  trackingSymbol: string | null;
  startTracking: (symbol: string) => void;
  stopTracking: () => void;
  error: string | null;
  clearError: () => void;
  largeOrderAlert: LargeOrderAlert | null;
  largeOrderThresholds: { large: number; huge: number };
  updateLargeOrderThresholds: (large: number, huge: number) => void;
  stackedWallAlert: StackedWallAlert | null;
  stackedWallConfig: { minLevels: number; growthRatio: number; minVolume: number };
  updateStackedWallConfig: (minLevels: number, growthRatio: number, minVolume: number) => void;
  priceCrossingAlert: PriceCrossingAlert | null;
  updatePriceLevels: (stopLoss: number, actualEntry: number, riskPerShare: number) => void;
  momentumConfig: { threshold1: number; threshold2: number; threshold3: number };
  updateMomentumConfig: (threshold1: number, threshold2: number, threshold3: number) => void;
  ladderLevels: { main: number; depth: number };
  persistedSettings: SettingsMessage | null;
}

export function useWebSocket(): UseWebSocketReturn {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [ibkrStatus, setIbkrStatus] = useState<IBKRStatus>('disconnected');
  const [ibkrMessage, setIbkrMessage] = useState<string | null>(null);
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [isMockMode, setIsMockMode] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [trackingSymbol, setTrackingSymbol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [largeOrderAlert, setLargeOrderAlert] = useState<LargeOrderAlert | null>(null);
  const [largeOrderThresholds, setLargeOrderThresholds] = useState({
    large: 10000,
    huge: 20000,
  });
  const [stackedWallAlert, setStackedWallAlert] = useState<StackedWallAlert | null>(null);
  const [stackedWallConfig, setStackedWallConfig] = useState({
    minLevels: 3,
    growthRatio: 1.5,
    minVolume: 5000,
  });
  const [priceCrossingAlert, setPriceCrossingAlert] = useState<PriceCrossingAlert | null>(null);
  const [momentumConfig, setMomentumConfig] = useState({
    threshold1: 1.0,
    threshold2: 3.0,
    threshold3: 5.0,
  });
  const [ladderLevels, setLadderLevels] = useState({
    main: 15,
    depth: 50,
  });
  const [persistedSettings, setPersistedSettings] = useState<SettingsMessage | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pongTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelayRef = useRef(RECONNECT_DELAY_MS);
  const isMountedRef = useRef(true);
  // Throttling refs for market data updates
  const lastMarketDataUpdateRef = useRef<number>(0);
  const pendingMarketDataRef = useRef<MarketData | null>(null);
  const marketDataThrottleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (pongTimeoutRef.current) {
      clearTimeout(pongTimeoutRef.current);
      pongTimeoutRef.current = null;
    }
    if (marketDataThrottleTimeoutRef.current) {
      clearTimeout(marketDataThrottleTimeoutRef.current);
      marketDataThrottleTimeoutRef.current = null;
    }
  }, []);

  // Throttled market data update to prevent UI flooding (4 Hz minimum)
  const updateMarketDataThrottled = useCallback((data: MarketData) => {
    const now = Date.now();
    const timeSinceLastUpdate = now - lastMarketDataUpdateRef.current;

    if (timeSinceLastUpdate >= MARKET_DATA_THROTTLE_MS) {
      // Enough time has passed, update immediately
      lastMarketDataUpdateRef.current = now;
      setMarketData(data);
      pendingMarketDataRef.current = null;
    } else {
      // Store pending data and schedule update
      pendingMarketDataRef.current = data;

      if (!marketDataThrottleTimeoutRef.current) {
        const remainingTime = MARKET_DATA_THROTTLE_MS - timeSinceLastUpdate;
        marketDataThrottleTimeoutRef.current = setTimeout(() => {
          marketDataThrottleTimeoutRef.current = null;
          if (pendingMarketDataRef.current && isMountedRef.current) {
            lastMarketDataUpdateRef.current = Date.now();
            setMarketData(pendingMarketDataRef.current);
            pendingMarketDataRef.current = null;
          }
        }, remainingTime);
      }
    }
  }, []);

  const sendMessage = useCallback((message: ClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const startPingInterval = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
    }

    pingIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        sendMessage({ type: 'ping', timestamp: Date.now() });

        // Set timeout waiting for pong
        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current);
        }
        pongTimeoutRef.current = setTimeout(() => {
          // No pong received, connection may be stale
          if (wsRef.current) {
            wsRef.current.close();
          }
        }, PONG_TIMEOUT_MS);
      }
    }, PING_INTERVAL_MS);
  }, [sendMessage]);

  const connect = useCallback(() => {
    if (!isMountedRef.current) return;

    // Clean up existing connection
    if (wsRef.current) {
      wsRef.current.close();
    }
    clearTimers();

    setConnectionStatus('connecting');
    setError(null);

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      if (!isMountedRef.current) return;
      setConnectionStatus('connected');
      reconnectDelayRef.current = RECONNECT_DELAY_MS; // Reset delay on successful connect
      startPingInterval();
    };

    ws.onmessage = (event) => {
      if (!isMountedRef.current) return;

      try {
        const message: ServerMessage = JSON.parse(event.data);

        switch (message.type) {
          case 'connection_status':
            setIsMockMode(message.mock_mode);
            break;

          case 'market_data':
            updateMarketDataThrottled(message);
            break;

          case 'pong':
            // Clear pong timeout - connection is healthy
            if (pongTimeoutRef.current) {
              clearTimeout(pongTimeoutRef.current);
              pongTimeoutRef.current = null;
            }
            break;

          case 'ping':
            // Server sent a ping, respond with pong-like message
            // (We use ping from client side, but server may also ping)
            break;

          case 'tracking_status':
            setIsTracking(message.tracking);
            setTrackingSymbol(message.symbol);
            break;

          case 'error':
            setError(message.message);
            break;

          case 'ibkr_status':
            setIbkrStatus(message.status);
            setIbkrMessage(message.message);
            // If IBKR has an error, propagate it as a user-visible error
            if (message.status === 'error' && message.message) {
              setError(message.message);
            }
            break;

          case 'large_order_alert':
            setLargeOrderAlert(message);
            break;

          case 'large_order_config':
            setLargeOrderThresholds({
              large: message.large_order_threshold,
              huge: message.huge_order_threshold,
            });
            break;

          case 'stacked_wall_alert':
            setStackedWallAlert(message);
            break;

          case 'stacked_wall_config':
            setStackedWallConfig({
              minLevels: message.min_consecutive_levels,
              growthRatio: message.volume_growth_ratio,
              minVolume: message.min_volume_threshold,
            });
            break;

          case 'price_crossing_alert':
            setPriceCrossingAlert(message);
            break;

          case 'momentum_config':
            setMomentumConfig({
              threshold1: message.velocity_threshold_1,
              threshold2: message.velocity_threshold_2,
              threshold3: message.velocity_threshold_3,
            });
            break;

          case 'settings':
            // Apply persisted settings from backend
            setPersistedSettings(message);
            setLargeOrderThresholds({
              large: message.large_order_threshold,
              huge: message.huge_order_threshold,
            });
            setStackedWallConfig({
              minLevels: message.iceberg_min_levels,
              growthRatio: message.iceberg_growth_ratio,
              minVolume: message.iceberg_min_volume,
            });
            setMomentumConfig({
              threshold1: message.momentum_threshold_1,
              threshold2: message.momentum_threshold_2,
              threshold3: message.momentum_threshold_3,
            });
            setLadderLevels({
              main: message.main_ladder_levels,
              depth: message.depth_scanner_levels,
            });
            break;
        }
      } catch (e) {
        console.error('Failed to parse WebSocket message:', e);
      }
    };

    ws.onerror = () => {
      if (!isMountedRef.current) return;
      setError('WebSocket connection error');
    };

    ws.onclose = () => {
      if (!isMountedRef.current) return;

      clearTimers();
      setConnectionStatus('reconnecting');

      // Schedule reconnection with exponential backoff
      reconnectTimeoutRef.current = setTimeout(() => {
        reconnectDelayRef.current = Math.min(
          reconnectDelayRef.current * 2,
          MAX_RECONNECT_DELAY_MS
        );
        connect();
      }, reconnectDelayRef.current);
    };
  }, [clearTimers, startPingInterval, updateMarketDataThrottled]);

  // Connect on mount
  useEffect(() => {
    isMountedRef.current = true;
    connect();

    return () => {
      isMountedRef.current = false;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect, clearTimers]);

  const startTracking = useCallback(
    (symbol: string) => {
      sendMessage({ type: 'start_tracking', symbol: symbol.toUpperCase() });
    },
    [sendMessage]
  );

  const stopTracking = useCallback(() => {
    sendMessage({ type: 'stop_tracking' });
    setMarketData(null);
    setLargeOrderAlert(null);
    setStackedWallAlert(null);
    setPriceCrossingAlert(null);
  }, [sendMessage]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const updateLargeOrderThresholds = useCallback(
    (large: number, huge: number) => {
      sendMessage({
        type: 'update_large_order_config',
        large_threshold: large,
        huge_threshold: huge,
      });
      // Optimistically update local state
      setLargeOrderThresholds({ large, huge });
    },
    [sendMessage]
  );

  const updateStackedWallConfig = useCallback(
    (minLevels: number, growthRatio: number, minVolume: number) => {
      sendMessage({
        type: 'update_stacked_wall_config',
        min_consecutive_levels: minLevels,
        volume_growth_ratio: growthRatio,
        min_volume_threshold: minVolume,
      });
      // Optimistically update local state
      setStackedWallConfig({ minLevels, growthRatio, minVolume });
    },
    [sendMessage]
  );

  const updatePriceLevels = useCallback(
    (stopLoss: number, actualEntry: number, riskPerShare: number) => {
      sendMessage({
        type: 'update_price_levels',
        stop_loss: stopLoss,
        actual_entry: actualEntry,
        risk_per_share: riskPerShare,
      });
    },
    [sendMessage]
  );

  const updateMomentumConfig = useCallback(
    (threshold1: number, threshold2: number, threshold3: number) => {
      sendMessage({
        type: 'update_momentum_config',
        threshold1,
        threshold2,
        threshold3,
      });
      // Optimistically update local state
      setMomentumConfig({ threshold1, threshold2, threshold3 });
    },
    [sendMessage]
  );

  return {
    connectionStatus,
    ibkrStatus,
    ibkrMessage,
    marketData,
    isMockMode,
    isTracking,
    trackingSymbol,
    startTracking,
    stopTracking,
    error,
    clearError,
    largeOrderAlert,
    largeOrderThresholds,
    updateLargeOrderThresholds,
    stackedWallAlert,
    stackedWallConfig,
    updateStackedWallConfig,
    priceCrossingAlert,
    updatePriceLevels,
    momentumConfig,
    updateMomentumConfig,
    ladderLevels,
    persistedSettings,
  };
}
