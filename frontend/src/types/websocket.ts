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
  direction: 'bullish' | 'bearish' | 'neutral';
  strength: 0 | 1 | 2 | 3;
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

// Large order detection
export interface LargeOrderInfo {
  price: number;
  size: number;
  is_huge: boolean;
}

export interface LargeOrderAlert {
  type: 'large_order_alert';
  symbol: string;
  bid_wall_count: number;
  ask_wall_count: number;
  bid_walls: LargeOrderInfo[];
  ask_walls: LargeOrderInfo[];
  has_bid_wall: boolean;
  has_ask_wall: boolean;
}

export interface LargeOrderConfig {
  type: 'large_order_config';
  large_order_threshold: number;
  huge_order_threshold: number;
}

// Stacked wall (iceberg formation) detection
export interface StackedLevel {
  price: number;
  size: number;
  growth_ratio: number;
}

export interface StackedWallInfo {
  side: 'bid' | 'ask';
  start_price: number;
  end_price: number;
  levels: StackedLevel[];
  total_volume: number;
  peak_volume: number;
  level_count: number;
}

export interface StackedWallAlert {
  type: 'stacked_wall_alert';
  symbol: string;
  has_bid_stack: boolean;
  has_ask_stack: boolean;
  bid_stacks: StackedWallInfo[];
  ask_stacks: StackedWallInfo[];
  total_stacks: number;
}

export interface StackedWallConfig {
  type: 'stacked_wall_config';
  min_consecutive_levels: number;
  volume_growth_ratio: number;
  min_volume_threshold: number;
}

// Price crossing alerts
export type PriceCrossingLevel = 'stop_loss' | 'target_1_1' | 'target_1_2' | 'target_018';
export type CrossDirection = 'up' | 'down';

export interface PriceCrossingAlert {
  type: 'price_crossing_alert';
  symbol: string;
  level: PriceCrossingLevel;
  level_price: number;
  current_price: number;
  direction: CrossDirection;
  message: string;
}

export interface PriceLevelsConfig {
  type: 'update_price_levels';
  stop_loss: number;
  actual_entry: number;
  risk_per_share: number;
}

// Momentum configuration
export interface MomentumConfig {
  type: 'momentum_config';
  velocity_threshold_1: number;
  velocity_threshold_2: number;
  velocity_threshold_3: number;
}

// Persisted settings from backend
export interface SettingsMessage {
  type: 'settings';
  capital: number;
  atr_interval: string;
  atr_periods: number;
  large_order_threshold: number;
  huge_order_threshold: number;
  iceberg_min_levels: number;
  iceberg_growth_ratio: number;
  iceberg_min_volume: number;
  momentum_threshold_1: number;
  momentum_threshold_2: number;
  momentum_threshold_3: number;
  main_ladder_levels: number;
  depth_scanner_levels: number;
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

// IBKR connection status
export type IBKRStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface IBKRStatusMessage {
  type: 'ibkr_status';
  status: IBKRStatus;
  message: string | null;
}

// Union type for all server messages
export type ServerMessage =
  | ConnectionStatusMessage
  | MarketData
  | PongMessage
  | PingMessage
  | ErrorMessage
  | TrackingStatusMessage
  | IBKRStatusMessage
  | LargeOrderAlert
  | LargeOrderConfig
  | StackedWallAlert
  | StackedWallConfig
  | PriceCrossingAlert
  | MomentumConfig
  | SettingsMessage;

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

export interface UpdateLargeOrderConfigMessage {
  type: 'update_large_order_config';
  large_threshold: number;
  huge_threshold: number;
}

export interface UpdateStackedWallConfigMessage {
  type: 'update_stacked_wall_config';
  min_consecutive_levels: number;
  volume_growth_ratio: number;
  min_volume_threshold: number;
}

export interface UpdatePriceLevelsMessage {
  type: 'update_price_levels';
  stop_loss: number;
  actual_entry: number;
  risk_per_share: number;
}

export interface UpdateMomentumConfigMessage {
  type: 'update_momentum_config';
  threshold1: number;
  threshold2: number;
  threshold3: number;
}

// Union type for all client messages
export type ClientMessage =
  | StartTrackingMessage
  | StopTrackingMessage
  | ClientPingMessage
  | UpdateLargeOrderConfigMessage
  | UpdateStackedWallConfigMessage
  | UpdatePriceLevelsMessage
  | UpdateMomentumConfigMessage;
