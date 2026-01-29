"""
Edge Trading Buddy - FastAPI Backend
Real-time trading dashboard for Gap and Go momentum trading
"""

import asyncio
import json
import time
from typing import Any


def _ensure_event_loop() -> None:
    """Ensure an event loop exists for libraries that import-time bind to it."""
    try:
        asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)


_ensure_event_loop()

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

# Performance constants
# Update interval for mock data streaming (250ms = 4 Hz for smooth updates)
MOCK_DATA_UPDATE_INTERVAL = 0.25
# Minimum interval between broadcasts to prevent flooding
MIN_BROADCAST_INTERVAL = 0.05

from mock_data import (
    MockDataGenerator,
    MockMarketData,
    Level2Entry as MockLevel2Entry,
    is_mock_mode_enabled,
)
from ibkr_connection import (
    IBKRConnectionManager,
    ConnectionConfig,
    ConnectionStatus,
    create_connection_manager,
    get_connection_manager,
)
from market_depth import (
    MarketDepthManager,
    MarketDepthData,
    Level2Entry,
    serialize_market_depth,
)
from rt_volume import (
    RTVolumeManager,
    VwapData,
    serialize_vwap_data,
)
from tick_data import (
    TickDataManager,
    TickData,
    serialize_tick_data,
)
from momentum import (
    MomentumCalculator,
    MomentumConfig,
    MomentumData,
    serialize_momentum_data,
)
from historical_data import (
    HistoricalDataManager,
    ATRConfig,
    ATRData,
    EMAData,
    First15mCandleData,
    serialize_atr_data,
    serialize_ema_data,
    serialize_first_15m_data,
)
from large_order_detection import (
    LargeOrderDetector,
    LargeOrderConfig,
    LargeOrderAlert,
    serialize_large_order_alert,
)
from stacked_wall_detection import (
    StackedWallConfig,
    StackedWallDetector,
    StackedWallAlert,
    serialize_stacked_wall_alert,
)
from price_crossing_alerts import (
    PriceCrossingDetector,
    PriceCrossingAlert,
    serialize_price_crossing_alert,
)
from settings_persistence import (
    get_settings_persistence,
    SettingsPersistence,
    serialize_settings,
)

app = FastAPI(
    title="Edge Trading Buddy",
    description="Real-time trading dashboard backend for Gap and Go momentum trading",
    version="0.1.0"
)

# Configure CORS for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WebSocket connection manager
class ConnectionManager:
    """Manages WebSocket connections and message broadcasting."""

    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []
        self._tracking_symbol: str | None = None
        self._is_tracking: bool = False
        self._mock_generator: MockDataGenerator | None = None
        self._ibkr_manager: IBKRConnectionManager | None = None
        self._depth_manager: MarketDepthManager | None = None
        self._rt_volume_manager: RTVolumeManager | None = None
        self._tick_data_manager: TickDataManager | None = None
        self._momentum_calculator: MomentumCalculator | None = None
        self._historical_data_manager: HistoricalDataManager | None = None
        self._large_order_detector: LargeOrderDetector | None = None
        self._stacked_wall_detector: StackedWallDetector | None = None
        self._price_crossing_detector: PriceCrossingDetector | None = None
        self._settings: SettingsPersistence = get_settings_persistence()
        # Use persisted settings for ladder rows
        self._main_num_rows: int = self._settings.settings.main_ladder_levels
        self._deep_num_rows: int = self._settings.settings.depth_scanner_levels
        # Throttling for broadcasts to prevent flooding
        self._last_broadcast_times: dict[str, float] = {}
        # Cached mock depth data to avoid recreating on every generate_market_data call
        self._cached_mock_depth: MarketDepthData | None = None

    async def connect(self, websocket: WebSocket) -> None:
        """Accept and register a new WebSocket connection."""
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove a WebSocket connection."""
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def send_personal_message(
        self, message: dict[str, Any], websocket: WebSocket
    ) -> None:
        """Send a message to a specific WebSocket connection."""
        await websocket.send_json(message)

    async def broadcast(self, message: dict[str, Any]) -> None:
        """Broadcast a message to all connected clients."""
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                pass

    async def broadcast_throttled(
        self, message: dict[str, Any], message_type: str, min_interval: float = MIN_BROADCAST_INTERVAL
    ) -> bool:
        """
        Broadcast a message with throttling to prevent flooding.
        Returns True if message was sent, False if throttled.
        """
        now = time.time()
        last_time = self._last_broadcast_times.get(message_type, 0)

        if now - last_time < min_interval:
            return False

        self._last_broadcast_times[message_type] = now
        await self.broadcast(message)
        return True

    async def _on_ibkr_status_change(
        self, status: ConnectionStatus, message: str | None
    ) -> None:
        """Handle IBKR connection status changes."""
        await self.broadcast({
            "type": "ibkr_status",
            "status": status.value,
            "message": message,
        })

    async def _on_ibkr_error(self, message: str) -> None:
        """Handle IBKR connection errors."""
        await self.broadcast({
            "type": "error",
            "message": message,
        })

    async def _on_depth_update(self, data: MarketDepthData) -> None:
        """Handle market depth updates from IBKR."""
        await self.broadcast(serialize_market_depth(data))

        # Analyze for large orders
        large_order_alert: LargeOrderAlert | None = None
        if self._large_order_detector:
            large_order_alert = await self._large_order_detector.analyze(data)

        # Analyze for stacked wall (iceberg) formations
        if self._stacked_wall_detector:
            await self._stacked_wall_detector.analyze(data)

        # Update momentum with order book imbalance
        if self._momentum_calculator:
            bid_volume, ask_volume = self._aggregate_depth_volume(data)
            bid_wall_count = large_order_alert.bid_wall_count if large_order_alert else 0
            ask_wall_count = large_order_alert.ask_wall_count if large_order_alert else 0
            momentum_data = self._momentum_calculator.update_order_book(
                bid_volume=bid_volume,
                ask_volume=ask_volume,
                bid_wall_count=bid_wall_count,
                ask_wall_count=ask_wall_count,
            )
            if momentum_data:
                await self.broadcast(serialize_momentum_data(momentum_data))

    async def _on_vwap_update(self, data: VwapData) -> None:
        """Handle VWAP updates from RT Volume."""
        await self.broadcast(serialize_vwap_data(data))
        if self._momentum_calculator:
            momentum_data = self._momentum_calculator.update_vwap(data.vwap)
            if momentum_data:
                await self.broadcast(serialize_momentum_data(momentum_data))

    async def _on_tick_update(self, data: TickData) -> None:
        """Handle tick data updates (price, bid, ask, spread)."""
        await self.broadcast(serialize_tick_data(data))

        # Feed price tick to momentum calculator
        if self._momentum_calculator and data.last_price > 0:
            momentum_data = self._momentum_calculator.update_price(data.last_price)
            if momentum_data:
                await self.broadcast(serialize_momentum_data(momentum_data))

        # Check for price crossing alerts
        if data.last_price > 0:
            await self.check_price_crossings(data.last_price)

    async def _on_atr_update(self, data: ATRData) -> None:
        """Handle ATR updates from historical data."""
        await self.broadcast(serialize_atr_data(data))

    async def _on_ema_update(self, data: EMAData) -> None:
        """Handle EMA updates from historical data."""
        await self.broadcast(serialize_ema_data(data))
        if self._momentum_calculator:
            momentum_data = self._momentum_calculator.update_emas(data.ema9, data.ema20)
            if momentum_data:
                await self.broadcast(serialize_momentum_data(momentum_data))

    async def _on_first_15m_update(self, data: First15mCandleData) -> None:
        """Handle first 15m candle updates from historical data."""
        await self.broadcast(serialize_first_15m_data(data))

    async def _on_large_order_alert(self, alert: LargeOrderAlert) -> None:
        """Handle large order detection alerts."""
        await self.broadcast(serialize_large_order_alert(alert))

    async def _on_stacked_wall_alert(self, alert: StackedWallAlert) -> None:
        """Handle stacked wall (iceberg) detection alerts."""
        await self.broadcast(serialize_stacked_wall_alert(alert))

    async def _on_price_crossing_alert(self, alert: PriceCrossingAlert) -> None:
        """Handle price crossing alerts."""
        await self.broadcast(serialize_price_crossing_alert(alert))

    def _aggregate_depth_volume(self, data: MarketDepthData) -> tuple[int, int]:
        """Aggregate bid/ask volume across main and deep ladders."""
        bid_by_price: dict[float, int] = {}
        for level in data.bid_levels + data.deep_bid_levels:
            if level.price not in bid_by_price:
                bid_by_price[level.price] = level.size

        ask_by_price: dict[float, int] = {}
        for level in data.ask_levels + data.deep_ask_levels:
            if level.price not in ask_by_price:
                ask_by_price[level.price] = level.size

        return sum(bid_by_price.values()), sum(ask_by_price.values())

    async def initialize_ibkr(self) -> bool:
        """Initialize IBKR connection manager (for live mode)."""
        if is_mock_mode_enabled():
            return False

        self._ibkr_manager = create_connection_manager(
            config=ConnectionConfig(),
            on_status_change=self._on_ibkr_status_change,
            on_error=self._on_ibkr_error,
        )

        success = await self._ibkr_manager.connect()
        if success and self._ibkr_manager.ib:
            self._depth_manager = MarketDepthManager(
                ib=self._ibkr_manager.ib,
                on_depth_update=self._on_depth_update,
            )
            self._rt_volume_manager = RTVolumeManager(
                ib=self._ibkr_manager.ib,
                on_vwap_update=self._on_vwap_update,
            )
            self._tick_data_manager = TickDataManager(
                ib=self._ibkr_manager.ib,
                on_tick_update=self._on_tick_update,
            )
            # Initialize momentum calculator for live mode
            self._momentum_calculator = MomentumCalculator()
            # Initialize historical data manager for ATR, EMA, and first 15m candle
            self._historical_data_manager = HistoricalDataManager(
                ib=self._ibkr_manager.ib,
                on_atr_update=self._on_atr_update,
                on_ema_update=self._on_ema_update,
                on_first_15m_update=self._on_first_15m_update,
            )
            # Initialize large order detector for wall detection with persisted config
            self._large_order_detector = LargeOrderDetector(
                on_alert=self._on_large_order_alert,
                config=LargeOrderConfig(
                    large_order_threshold=self._settings.settings.large_order_threshold,
                    huge_order_threshold=self._settings.settings.huge_order_threshold,
                ),
            )
            # Initialize stacked wall (iceberg) detector with persisted config
            self._stacked_wall_detector = StackedWallDetector(
                on_alert=self._on_stacked_wall_alert,
                config=StackedWallConfig(
                    min_consecutive_levels=self._settings.settings.iceberg_min_levels,
                    volume_growth_ratio=self._settings.settings.iceberg_growth_ratio,
                    min_volume_threshold=self._settings.settings.iceberg_min_volume,
                ),
            )
            # Initialize price crossing detector
            self._price_crossing_detector = PriceCrossingDetector(
                on_alert=self._on_price_crossing_alert,
            )
        return success

    async def shutdown_ibkr(self) -> None:
        """Shutdown IBKR connection."""
        if self._price_crossing_detector:
            self._price_crossing_detector.stop_tracking()
        self._price_crossing_detector = None

        if self._stacked_wall_detector:
            self._stacked_wall_detector.stop_tracking()
        self._stacked_wall_detector = None

        if self._large_order_detector:
            self._large_order_detector.stop_tracking()
        self._large_order_detector = None

        if self._historical_data_manager:
            self._historical_data_manager.stop_tracking()
        self._historical_data_manager = None

        if self._momentum_calculator:
            self._momentum_calculator.stop_tracking()
        self._momentum_calculator = None

        if self._tick_data_manager and self._tick_data_manager.is_subscribed:
            await self._tick_data_manager.unsubscribe()
        self._tick_data_manager = None

        if self._rt_volume_manager and self._rt_volume_manager.is_subscribed:
            await self._rt_volume_manager.unsubscribe()
        self._rt_volume_manager = None

        if self._depth_manager and self._depth_manager.is_subscribed:
            await self._depth_manager.cancel_market_depth()
        self._depth_manager = None

        if self._ibkr_manager:
            await self._ibkr_manager.shutdown()
        self._ibkr_manager = None

    async def start_tracking(self, symbol: str) -> None:
        """Start tracking a symbol."""
        # If already tracking a different symbol, stop first
        if self._tracking_symbol and self._tracking_symbol != symbol.upper():
            await self.stop_tracking()

        self._tracking_symbol = symbol.upper()
        self._is_tracking = True

        # Initialize large order detector for both modes with persisted config
        if not self._large_order_detector:
            self._large_order_detector = LargeOrderDetector(
                on_alert=self._on_large_order_alert,
                config=LargeOrderConfig(
                    large_order_threshold=self._settings.settings.large_order_threshold,
                    huge_order_threshold=self._settings.settings.huge_order_threshold,
                ),
            )
        self._large_order_detector.start_tracking(self._tracking_symbol)

        # Initialize stacked wall (iceberg) detector for both modes with persisted config
        if not self._stacked_wall_detector:
            self._stacked_wall_detector = StackedWallDetector(
                on_alert=self._on_stacked_wall_alert,
                config=StackedWallConfig(
                    min_consecutive_levels=self._settings.settings.iceberg_min_levels,
                    volume_growth_ratio=self._settings.settings.iceberg_growth_ratio,
                    min_volume_threshold=self._settings.settings.iceberg_min_volume,
                ),
            )
        self._stacked_wall_detector.start_tracking(self._tracking_symbol)

        # Initialize price crossing detector for both modes
        if not self._price_crossing_detector:
            self._price_crossing_detector = PriceCrossingDetector(
                on_alert=self._on_price_crossing_alert,
            )
        self._price_crossing_detector.start_tracking(self._tracking_symbol)

        if is_mock_mode_enabled():
            self._mock_generator = MockDataGenerator()
            self._mock_generator.set_base_price(5.00)
        else:
            # Request market depth from IBKR
            if self._depth_manager:
                await self._depth_manager.request_market_depth(
                    symbol=self._tracking_symbol,
                    main_num_rows=self._main_num_rows,
                    deep_num_rows=self._deep_num_rows,
                )
            # Subscribe to RT Volume for VWAP
            if self._rt_volume_manager:
                await self._rt_volume_manager.subscribe(
                    symbol=self._tracking_symbol,
                )
            # Subscribe to tick data for price/bid/ask/spread
            if self._tick_data_manager:
                await self._tick_data_manager.subscribe(
                    symbol=self._tracking_symbol,
                )
            # Start momentum tracking
            if self._momentum_calculator:
                self._momentum_calculator.start_tracking(
                    symbol=self._tracking_symbol,
                )
            # Request historical data for ATR calculation
            if self._historical_data_manager:
                await self._historical_data_manager.request_historical_data(
                    symbol=self._tracking_symbol,
                )
                # Request first 15-minute candle of the day
                await self._historical_data_manager.request_first_15m_candle(
                    symbol=self._tracking_symbol,
                )

    async def stop_tracking(self) -> None:
        """Stop tracking."""
        # Stop price crossing detector
        if self._price_crossing_detector:
            self._price_crossing_detector.stop_tracking()

        # Stop stacked wall (iceberg) detector
        if self._stacked_wall_detector:
            self._stacked_wall_detector.stop_tracking()

        # Stop large order detector
        if self._large_order_detector:
            self._large_order_detector.stop_tracking()

        # Stop historical data manager
        if self._historical_data_manager:
            self._historical_data_manager.stop_tracking()

        # Stop momentum calculator
        if self._momentum_calculator:
            self._momentum_calculator.stop_tracking()

        # Cancel tick data subscription if active
        if self._tick_data_manager and self._tick_data_manager.is_subscribed:
            await self._tick_data_manager.unsubscribe()

        # Cancel RT Volume subscription if active
        if self._rt_volume_manager and self._rt_volume_manager.is_subscribed:
            await self._rt_volume_manager.unsubscribe()

        # Cancel market depth subscription if active
        if self._depth_manager and self._depth_manager.is_subscribed:
            await self._depth_manager.cancel_market_depth()

        self._is_tracking = False
        self._tracking_symbol = None
        self._mock_generator = None

    def set_depth_rows(self, main_rows: int = 15, deep_rows: int = 50) -> None:
        """Configure number of rows for market depth requests and persist."""
        self._main_num_rows = main_rows
        self._deep_num_rows = deep_rows
        self._settings.update_ladder_levels(main_rows, deep_rows)

    async def update_atr_config(
        self, interval: str = "5m", periods: int = 10
    ) -> None:
        """Update ATR configuration and recalculate."""
        if self._historical_data_manager:
            config = ATRConfig(interval=interval, periods=periods)
            await self._historical_data_manager.update_config(config)

    def update_large_order_thresholds(
        self, large_threshold: int = 10000, huge_threshold: int = 20000
    ) -> None:
        """Update large order detection thresholds and persist."""
        if self._large_order_detector:
            self._large_order_detector.update_thresholds(
                large_threshold=large_threshold,
                huge_threshold=huge_threshold,
            )
        self._settings.update_large_order_thresholds(large_threshold, huge_threshold)

    def get_large_order_config(self) -> dict[str, int]:
        """Get current large order detection configuration."""
        if self._large_order_detector:
            return {
                "large_order_threshold": self._large_order_detector.config.large_order_threshold,
                "huge_order_threshold": self._large_order_detector.config.huge_order_threshold,
            }
        # Return persisted values if no detector
        return {
            "large_order_threshold": self._settings.settings.large_order_threshold,
            "huge_order_threshold": self._settings.settings.huge_order_threshold,
        }

    def update_stacked_wall_config(
        self,
        min_consecutive_levels: int = 3,
        volume_growth_ratio: float = 1.5,
        min_volume_threshold: int = 5000,
    ) -> None:
        """Update stacked wall (iceberg) detection configuration and persist."""
        if self._stacked_wall_detector:
            self._stacked_wall_detector.update_parameters(
                min_consecutive_levels=min_consecutive_levels,
                volume_growth_ratio=volume_growth_ratio,
                min_volume_threshold=min_volume_threshold,
            )
        self._settings.update_iceberg_config(
            min_consecutive_levels, volume_growth_ratio, min_volume_threshold
        )

    def get_stacked_wall_config(self) -> dict[str, int | float]:
        """Get current stacked wall detection configuration."""
        if self._stacked_wall_detector:
            return {
                "min_consecutive_levels": self._stacked_wall_detector.config.min_consecutive_levels,
                "volume_growth_ratio": self._stacked_wall_detector.config.volume_growth_ratio,
                "min_volume_threshold": self._stacked_wall_detector.config.min_volume_threshold,
            }
        # Return persisted values if no detector
        return {
            "min_consecutive_levels": self._settings.settings.iceberg_min_levels,
            "volume_growth_ratio": self._settings.settings.iceberg_growth_ratio,
            "min_volume_threshold": self._settings.settings.iceberg_min_volume,
        }

    def update_price_levels(
        self,
        stop_loss: float,
        actual_entry: float,
        risk_per_share: float,
    ) -> None:
        """Update price crossing alert levels."""
        if self._price_crossing_detector:
            self._price_crossing_detector.update_levels(
                stop_loss=stop_loss,
                actual_entry=actual_entry,
                risk_per_share=risk_per_share,
            )

    def update_momentum_thresholds(
        self,
        threshold1: float = 1.0,
        threshold2: float = 3.0,
        threshold3: float = 5.0,
    ) -> None:
        """Update momentum velocity thresholds for chevron count and persist."""
        if self._momentum_calculator:
            self._momentum_calculator.set_velocity_thresholds(
                threshold1=threshold1,
                threshold2=threshold2,
                threshold3=threshold3,
            )
        self._settings.update_momentum_thresholds(threshold1, threshold2, threshold3)

    def get_momentum_config(self) -> dict[str, float]:
        """Get current momentum configuration."""
        if self._momentum_calculator:
            return {
                "velocity_threshold_1": self._momentum_calculator.config.velocity_threshold_1,
                "velocity_threshold_2": self._momentum_calculator.config.velocity_threshold_2,
                "velocity_threshold_3": self._momentum_calculator.config.velocity_threshold_3,
            }
        # Return persisted values if no momentum calculator
        return {
            "velocity_threshold_1": self._settings.settings.momentum_threshold_1,
            "velocity_threshold_2": self._settings.settings.momentum_threshold_2,
            "velocity_threshold_3": self._settings.settings.momentum_threshold_3,
        }

    def get_all_settings(self) -> dict[str, Any]:
        """Get all persisted settings for WebSocket transmission."""
        return self._settings.get_all_settings()

    async def check_price_crossings(self, current_price: float) -> None:
        """Check for price crossing alerts."""
        if self._price_crossing_detector:
            await self._price_crossing_detector.check_price(current_price)

    @property
    def is_tracking(self) -> bool:
        """Check if tracking is active."""
        return self._is_tracking

    @property
    def tracking_symbol(self) -> str | None:
        """Get the currently tracked symbol."""
        return self._tracking_symbol

    def _create_mock_depth_data(self, snapshot: MockMarketData) -> MarketDepthData:
        """Convert mock snapshot to MarketDepthData format efficiently."""
        return MarketDepthData(
            symbol=snapshot.symbol,
            bid_levels=[
                Level2Entry(price=lvl.price, size=lvl.size)
                for lvl in snapshot.bid_levels
            ],
            ask_levels=[
                Level2Entry(price=lvl.price, size=lvl.size)
                for lvl in snapshot.ask_levels
            ],
            deep_bid_levels=[
                Level2Entry(price=lvl.price, size=lvl.size)
                for lvl in snapshot.deep_bid_levels
            ],
            deep_ask_levels=[
                Level2Entry(price=lvl.price, size=lvl.size)
                for lvl in snapshot.deep_ask_levels
            ],
        )

    async def generate_market_data(self) -> dict[str, Any] | None:
        """Generate market data snapshot."""
        if not self._is_tracking or not self._tracking_symbol:
            return None

        if is_mock_mode_enabled() and self._mock_generator:
            snapshot = self._mock_generator.generate_snapshot(self._tracking_symbol)

            # Create mock depth data once and reuse for all analyses
            mock_depth = self._create_mock_depth_data(snapshot)

            # Analyze mock data for large orders
            if self._large_order_detector:
                await self._large_order_detector.analyze(mock_depth)

            # Analyze mock data for stacked wall formations
            if self._stacked_wall_detector:
                await self._stacked_wall_detector.analyze(mock_depth)

            # Check for price crossing alerts with mock data
            if self._price_crossing_detector and snapshot.current_price > 0:
                await self._price_crossing_detector.check_price(snapshot.current_price)

            return _serialize_market_data(snapshot)

        return None


def _serialize_level2_entry(entry: MockLevel2Entry) -> dict[str, Any]:
    """Serialize a Level2Entry to a dictionary."""
    return {"price": entry.price, "size": entry.size}


def _serialize_market_data(data: MockMarketData) -> dict[str, Any]:
    """Serialize MockMarketData to a JSON-compatible dictionary."""
    return {
        "type": "market_data",
        "symbol": data.symbol,
        "timestamp": data.timestamp,
        "current_price": data.current_price,
        "bid_price": data.bid_price,
        "ask_price": data.ask_price,
        "spread": data.spread,
        "momentum": {
            "direction": data.momentum_direction,
            "strength": data.momentum_strength,
        },
        "bid_levels": [_serialize_level2_entry(lvl) for lvl in data.bid_levels],
        "ask_levels": [_serialize_level2_entry(lvl) for lvl in data.ask_levels],
        "deep_bid_levels": [_serialize_level2_entry(lvl) for lvl in data.deep_bid_levels],
        "deep_ask_levels": [_serialize_level2_entry(lvl) for lvl in data.deep_ask_levels],
        "indicators": {
            "vwap": data.vwap,
            "atr": data.atr,
            "ema9": data.ema9,
            "ema20": data.ema20,
            "first_15m_open": data.first_15m_open,
            "first_15m_close": data.first_15m_close,
        },
    }


manager = ConnectionManager()


@app.on_event("startup")
async def startup_event() -> None:
    """Initialize connections on app startup."""
    if not is_mock_mode_enabled():
        await manager.initialize_ibkr()


@app.on_event("shutdown")
async def shutdown_event() -> None:
    """Clean up connections on app shutdown."""
    await manager.stop_tracking()
    await manager.shutdown_ibkr()


# Message types for WebSocket communication
# Outbound (server -> client):
#   - connection_status: { type: "connection_status", status: "connected" | "disconnected", mock_mode: bool }
#   - market_data: { type: "market_data", ... (full market data snapshot) }
#   - pong: { type: "pong", timestamp: number }
#   - error: { type: "error", message: string }
#   - tracking_status: { type: "tracking_status", tracking: bool, symbol: string | null }
#   - atr_update: { type: "atr_update", symbol: string, atr: float, interval: string, periods: int }
#   - ema_update: { type: "ema_update", symbol: string, ema9: float, ema20: float, interval: string }
#   - first_15m_update: { type: "first_15m_update", symbol: string, open_price: float, close_price: float, is_available: bool }
#   - large_order_alert: { type: "large_order_alert", symbol: string, bid_wall_count: int, ask_wall_count: int, ... }
#   - large_order_config: { type: "large_order_config", large_order_threshold: int, huge_order_threshold: int }
#   - stacked_wall_alert: { type: "stacked_wall_alert", symbol: string, has_bid_stack: bool, has_ask_stack: bool, ... }
#   - stacked_wall_config: { type: "stacked_wall_config", min_consecutive_levels: int, volume_growth_ratio: float, min_volume_threshold: int }
#   - price_crossing_alert: { type: "price_crossing_alert", symbol: string, level: string, level_price: float, current_price: float, direction: string, message: string }
#   - momentum_config: { type: "momentum_config", velocity_threshold_1: float, velocity_threshold_2: float, velocity_threshold_3: float }
#
# Inbound (client -> server):
#   - ping: { type: "ping", timestamp: number }
#   - start_tracking: { type: "start_tracking", symbol: string }
#   - stop_tracking: { type: "stop_tracking" }
#   - update_atr_config: { type: "update_atr_config", interval: string, periods: int }
#   - update_large_order_config: { type: "update_large_order_config", large_threshold: int, huge_threshold: int }
#   - update_stacked_wall_config: { type: "update_stacked_wall_config", min_consecutive_levels: int, volume_growth_ratio: float, min_volume_threshold: int }
#   - update_price_levels: { type: "update_price_levels", stop_loss: float, actual_entry: float, risk_per_share: float }
#   - update_momentum_config: { type: "update_momentum_config", threshold1: float, threshold2: float, threshold3: float }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """WebSocket endpoint for real-time data streaming."""
    await manager.connect(websocket)

    # Send initial connection status
    await manager.send_personal_message(
        {
            "type": "connection_status",
            "status": "connected",
            "mock_mode": is_mock_mode_enabled(),
        },
        websocket,
    )

    # Send all persisted settings to the client
    await manager.send_personal_message(
        manager.get_all_settings(),
        websocket,
    )

    # Start background task for streaming data
    stream_task: asyncio.Task[None] | None = None

    async def stream_data() -> None:
        """Background task to stream market data at ~4 Hz for smooth updates."""
        while True:
            if manager.is_tracking:
                data = await manager.generate_market_data()
                if data:
                    await manager.send_personal_message(data, websocket)
            # Update at ~4 Hz (250ms) for smooth UI updates without excessive CPU
            await asyncio.sleep(MOCK_DATA_UPDATE_INTERVAL)

    try:
        stream_task = asyncio.create_task(stream_data())

        while True:
            # Receive and process messages from client
            try:
                raw_data = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=30.0  # 30 second timeout for heartbeat
                )
                message = json.loads(raw_data)
                msg_type = message.get("type")

                if msg_type == "ping":
                    # Respond to ping with pong (heartbeat)
                    await manager.send_personal_message(
                        {"type": "pong", "timestamp": time.time()},
                        websocket,
                    )

                elif msg_type == "start_tracking":
                    symbol = message.get("symbol", "").upper()
                    if symbol:
                        await manager.start_tracking(symbol)
                        await manager.send_personal_message(
                            {
                                "type": "tracking_status",
                                "tracking": True,
                                "symbol": symbol,
                            },
                            websocket,
                        )

                elif msg_type == "stop_tracking":
                    await manager.stop_tracking()
                    await manager.send_personal_message(
                        {
                            "type": "tracking_status",
                            "tracking": False,
                            "symbol": None,
                        },
                        websocket,
                    )

                elif msg_type == "update_atr_config":
                    # Update ATR configuration and recalculate
                    interval = message.get("interval", "5m")
                    periods = message.get("periods", 10)
                    await manager.update_atr_config(interval, periods)

                elif msg_type == "update_large_order_config":
                    # Update large order detection thresholds
                    large_threshold = message.get("large_threshold", 10000)
                    huge_threshold = message.get("huge_threshold", 20000)
                    manager.update_large_order_thresholds(
                        large_threshold=large_threshold,
                        huge_threshold=huge_threshold,
                    )
                    # Send confirmation with current config
                    await manager.send_personal_message(
                        {
                            "type": "large_order_config",
                            **manager.get_large_order_config(),
                        },
                        websocket,
                    )

                elif msg_type == "update_stacked_wall_config":
                    # Update stacked wall (iceberg) detection configuration
                    min_levels = message.get("min_consecutive_levels", 3)
                    growth_ratio = message.get("volume_growth_ratio", 1.5)
                    min_volume = message.get("min_volume_threshold", 5000)
                    manager.update_stacked_wall_config(
                        min_consecutive_levels=min_levels,
                        volume_growth_ratio=growth_ratio,
                        min_volume_threshold=min_volume,
                    )
                    # Send confirmation with current config
                    await manager.send_personal_message(
                        {
                            "type": "stacked_wall_config",
                            **manager.get_stacked_wall_config(),
                        },
                        websocket,
                    )

                elif msg_type == "update_price_levels":
                    # Update price crossing alert levels
                    stop_loss = message.get("stop_loss", 0.0)
                    actual_entry = message.get("actual_entry", 0.0)
                    risk_per_share = message.get("risk_per_share", 0.0)
                    manager.update_price_levels(
                        stop_loss=stop_loss,
                        actual_entry=actual_entry,
                        risk_per_share=risk_per_share,
                    )

                elif msg_type == "update_momentum_config":
                    # Update momentum velocity thresholds
                    threshold1 = message.get("threshold1", 1.0)
                    threshold2 = message.get("threshold2", 3.0)
                    threshold3 = message.get("threshold3", 5.0)
                    manager.update_momentum_thresholds(
                        threshold1=threshold1,
                        threshold2=threshold2,
                        threshold3=threshold3,
                    )
                    # Send confirmation with current config
                    await manager.send_personal_message(
                        {
                            "type": "momentum_config",
                            **manager.get_momentum_config(),
                        },
                        websocket,
                    )

            except asyncio.TimeoutError:
                # Send a ping to keep connection alive
                await manager.send_personal_message(
                    {"type": "ping", "timestamp": time.time()},
                    websocket,
                )

    except WebSocketDisconnect:
        manager.disconnect(websocket)
        if stream_task:
            stream_task.cancel()
    except Exception:
        manager.disconnect(websocket)
        if stream_task:
            stream_task.cancel()


@app.get("/")
async def root() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok", "message": "Edge Trading Buddy API"}


@app.get("/health")
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy"}
