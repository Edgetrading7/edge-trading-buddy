/**
 * WebSocket message types for Edge Trading Buddy
 */

// Connection status
export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'reconnecting';

// Level 2 entry (bid or ask level)
export interface Level2Entry {
  price: number;
  size: number;
}

// Momentum data
export interface MomentumData {
  direction: 'bullish' | 'bearish';
  strength: 1 | 2 | 3;
}

// Market indicators
export interface Indicators {
  vwap: number;
  atr: number;
  ema9: number;
  ema20: number;
  first_15m_open: number;
  first_15m_close: number;
}

// Full market data snapshot
export interface MarketData {
  type: 'market_data';
  symbol: string;
  timestamp: number;
  current_price: number;
  bid_price: number;
  ask_price: number;
  spread: number;
  momentum: MomentumData;
  bid_levels: Level2Entry[];
  ask_levels: Level2Entry[];
  deep_bid_levels: Level2Entry[];
  deep_ask_levels: Level2Entry[];
  indicators: Indicators;
}

// Server -> Client messages
export interface ConnectionStatusMessage {
  type: 'connection_status';
  status: 'connected' | 'disconnected';
  mock_mode: boolean;
}

export interface PongMessage {
  type: 'pong';
  timestamp: number;
}

export interface PingMessage {
  type: 'ping';
  timestamp: number;
}

export interface ErrorMessage {
  type: 'error';
  message: string;
}

export interface TrackingStatusMessage {
  type: 'tracking_status';
  tracking: boolean;
  symbol: string | null;
}

// Union type for all server messages
export type ServerMessage =
  | ConnectionStatusMessage
  | MarketData
  | PongMessage
  | PingMessage
  | ErrorMessage
  | TrackingStatusMessage;

// Client -> Server messages
export interface StartTrackingMessage {
  type: 'start_tracking';
  symbol: string;
}

export interface StopTrackingMessage {
  type: 'stop_tracking';
}

export interface ClientPingMessage {
  type: 'ping';
  timestamp: number;
}

// Union type for all client messages
export type ClientMessage =
  | StartTrackingMessage
  | StopTrackingMessage
  | ClientPingMessage;
