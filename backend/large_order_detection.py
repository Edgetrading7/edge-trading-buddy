"""
Large Order Detection Module for Edge Trading Buddy
Detects large orders (walls) in the order book and triggers alerts
"""

from dataclasses import dataclass, field
from typing import Callable, Awaitable

from market_depth import Level2Entry, MarketDepthData


@dataclass
class LargeOrderConfig:
    """Configuration for large order detection thresholds."""
    large_order_threshold: int = 10000  # Shares for "large" order
    huge_order_threshold: int = 20000   # Shares for "huge" order


@dataclass
class LargeOrderInfo:
    """Information about a large order at a specific price level."""
    price: float
    size: int
    is_huge: bool  # True if size >= huge_order_threshold


@dataclass
class LargeOrderAlert:
    """Alert data for large orders detected in the order book."""
    symbol: str
    bid_wall_count: int = 0  # Number of large orders on bid side
    ask_wall_count: int = 0  # Number of large orders on ask side
    bid_walls: list[LargeOrderInfo] = field(default_factory=list)
    ask_walls: list[LargeOrderInfo] = field(default_factory=list)
    has_bid_wall: bool = False  # True if any large orders on bid side
    has_ask_wall: bool = False  # True if any large orders on ask side


class LargeOrderDetector:
    """
    Detects large orders in the market depth order book.

    Features:
    - Configurable thresholds for "large" (default 10k) and "huge" (default 20k) orders
    - Tracks large orders on both bid and ask sides
    - Distinguishes between bid walls (support) and ask walls (resistance)
    - Triggers alert state when large orders are detected
    """

    def __init__(
        self,
        config: LargeOrderConfig | None = None,
        on_alert: Callable[[LargeOrderAlert], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the large order detector.

        Args:
            config: Thresholds for large order detection
            on_alert: Async callback when large order state changes
        """
        self._config = config or LargeOrderConfig()
        self._on_alert = on_alert
        self._current_symbol: str | None = None

        # Track previous alert state to detect changes
        self._prev_bid_wall_count = 0
        self._prev_ask_wall_count = 0

    @property
    def config(self) -> LargeOrderConfig:
        """Get the current configuration."""
        return self._config

    def update_config(self, config: LargeOrderConfig) -> None:
        """
        Update the detection thresholds.

        Args:
            config: New threshold configuration
        """
        self._config = config
        # Reset state when config changes
        self._prev_bid_wall_count = 0
        self._prev_ask_wall_count = 0

    def update_thresholds(
        self,
        large_threshold: int | None = None,
        huge_threshold: int | None = None,
    ) -> None:
        """
        Update individual thresholds.

        Args:
            large_threshold: New threshold for large orders (if provided)
            huge_threshold: New threshold for huge orders (if provided)
        """
        if large_threshold is not None:
            self._config.large_order_threshold = large_threshold
        if huge_threshold is not None:
            self._config.huge_order_threshold = huge_threshold

    def start_tracking(self, symbol: str) -> None:
        """Start tracking for a new symbol."""
        self._current_symbol = symbol.upper()
        self._prev_bid_wall_count = 0
        self._prev_ask_wall_count = 0

    def stop_tracking(self) -> None:
        """Stop tracking."""
        self._current_symbol = None
        self._prev_bid_wall_count = 0
        self._prev_ask_wall_count = 0

    def _detect_large_orders(
        self, levels: list[Level2Entry]
    ) -> list[LargeOrderInfo]:
        """
        Detect large orders in a list of levels.

        Args:
            levels: List of Level2Entry (bid or ask levels)

        Returns:
            List of LargeOrderInfo for orders meeting thresholds
        """
        large_orders: list[LargeOrderInfo] = []

        for level in levels:
            if level.size >= self._config.large_order_threshold:
                large_orders.append(
                    LargeOrderInfo(
                        price=level.price,
                        size=level.size,
                        is_huge=level.size >= self._config.huge_order_threshold,
                    )
                )

        return large_orders

    async def analyze(self, depth_data: MarketDepthData) -> LargeOrderAlert:
        """
        Analyze market depth data for large orders.

        Args:
            depth_data: Market depth snapshot

        Returns:
            LargeOrderAlert with detection results
        """
        if not self._current_symbol:
            self._current_symbol = depth_data.symbol

        # Combine main and deep levels for comprehensive detection
        all_bid_levels = depth_data.bid_levels + depth_data.deep_bid_levels
        all_ask_levels = depth_data.ask_levels + depth_data.deep_ask_levels

        # Deduplicate by price (keep the level from main if duplicate)
        bid_by_price: dict[float, Level2Entry] = {}
        for level in all_bid_levels:
            if level.price not in bid_by_price:
                bid_by_price[level.price] = level

        ask_by_price: dict[float, Level2Entry] = {}
        for level in all_ask_levels:
            if level.price not in ask_by_price:
                ask_by_price[level.price] = level

        # Detect large orders
        bid_walls = self._detect_large_orders(list(bid_by_price.values()))
        ask_walls = self._detect_large_orders(list(ask_by_price.values()))

        alert = LargeOrderAlert(
            symbol=depth_data.symbol,
            bid_wall_count=len(bid_walls),
            ask_wall_count=len(ask_walls),
            bid_walls=bid_walls,
            ask_walls=ask_walls,
            has_bid_wall=len(bid_walls) > 0,
            has_ask_wall=len(ask_walls) > 0,
        )

        # Trigger callback if alert state changed
        if self._on_alert:
            if (alert.bid_wall_count != self._prev_bid_wall_count or
                    alert.ask_wall_count != self._prev_ask_wall_count):
                await self._on_alert(alert)

        # Update previous state
        self._prev_bid_wall_count = alert.bid_wall_count
        self._prev_ask_wall_count = alert.ask_wall_count

        return alert


def serialize_large_order_info(info: LargeOrderInfo) -> dict:
    """Serialize a LargeOrderInfo to a dictionary for JSON."""
    return {
        "price": info.price,
        "size": info.size,
        "is_huge": info.is_huge,
    }


def serialize_large_order_alert(alert: LargeOrderAlert) -> dict:
    """Serialize LargeOrderAlert to a dictionary for WebSocket transmission."""
    return {
        "type": "large_order_alert",
        "symbol": alert.symbol,
        "bid_wall_count": alert.bid_wall_count,
        "ask_wall_count": alert.ask_wall_count,
        "bid_walls": [serialize_large_order_info(w) for w in alert.bid_walls],
        "ask_walls": [serialize_large_order_info(w) for w in alert.ask_walls],
        "has_bid_wall": alert.has_bid_wall,
        "has_ask_wall": alert.has_ask_wall,
    }
