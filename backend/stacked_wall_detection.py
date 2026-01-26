"""
Stacked Wall (Iceberg Formation) Detection Module for Edge Trading Buddy
Detects stacked iceberg formations in the order book where consecutive price levels
show progressively larger volume (e.g., 5k at $5.10, 10k at $5.12, 50k at $5.13, 200k at $5.14)
"""

from dataclasses import dataclass, field
from typing import Callable, Awaitable

from market_depth import Level2Entry, MarketDepthData


@dataclass
class StackedWallConfig:
    """Configuration for stacked wall (iceberg) detection."""
    min_consecutive_levels: int = 3  # Minimum levels with growing volume to trigger
    volume_growth_ratio: float = 1.5  # Each level must be at least this multiple of previous
    min_volume_threshold: int = 5000  # Minimum volume at first level to consider


@dataclass
class StackedLevel:
    """Information about a single level in a stacked wall formation."""
    price: float
    size: int
    growth_ratio: float  # Ratio compared to previous level (0 for first level)


@dataclass
class StackedWallInfo:
    """Information about a detected stacked wall formation."""
    side: str  # "bid" (support) or "ask" (resistance)
    start_price: float  # Price at the start of the formation
    end_price: float  # Price at the end of the formation
    levels: list[StackedLevel] = field(default_factory=list)
    total_volume: int = 0  # Sum of all volumes in the stack
    peak_volume: int = 0  # Largest volume in the stack


@dataclass
class StackedWallAlert:
    """Alert data for stacked wall (iceberg) formations detected in the order book."""
    symbol: str
    has_bid_stack: bool = False  # True if stacked formation on bid side (support)
    has_ask_stack: bool = False  # True if stacked formation on ask side (resistance)
    bid_stacks: list[StackedWallInfo] = field(default_factory=list)
    ask_stacks: list[StackedWallInfo] = field(default_factory=list)
    total_stacks: int = 0  # Total number of stacked formations detected


class StackedWallDetector:
    """
    Detects stacked iceberg formations in the market depth order book.

    Features:
    - Detects 3+ consecutive price levels with progressively larger volume
    - Configurable minimum levels and volume growth ratio
    - Distinguishes bid-side stacks (support) from ask-side stacks (resistance)
    - Triggers alert state when formations are detected
    """

    def __init__(
        self,
        config: StackedWallConfig | None = None,
        on_alert: Callable[[StackedWallAlert], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the stacked wall detector.

        Args:
            config: Configuration for detection thresholds
            on_alert: Async callback when stacked wall state changes
        """
        self._config = config or StackedWallConfig()
        self._on_alert = on_alert
        self._current_symbol: str | None = None

        # Track previous alert state to detect changes
        self._prev_has_bid_stack = False
        self._prev_has_ask_stack = False
        self._prev_total_stacks = 0

    @property
    def config(self) -> StackedWallConfig:
        """Get the current configuration."""
        return self._config

    def update_config(self, config: StackedWallConfig) -> None:
        """
        Update the detection configuration.

        Args:
            config: New configuration
        """
        self._config = config
        # Reset state when config changes
        self._prev_has_bid_stack = False
        self._prev_has_ask_stack = False
        self._prev_total_stacks = 0

    def update_parameters(
        self,
        min_consecutive_levels: int | None = None,
        volume_growth_ratio: float | None = None,
        min_volume_threshold: int | None = None,
    ) -> None:
        """
        Update individual parameters.

        Args:
            min_consecutive_levels: Minimum levels to trigger detection
            volume_growth_ratio: Required growth ratio between levels
            min_volume_threshold: Minimum volume at first level
        """
        if min_consecutive_levels is not None:
            self._config.min_consecutive_levels = min_consecutive_levels
        if volume_growth_ratio is not None:
            self._config.volume_growth_ratio = volume_growth_ratio
        if min_volume_threshold is not None:
            self._config.min_volume_threshold = min_volume_threshold

    def start_tracking(self, symbol: str) -> None:
        """Start tracking for a new symbol."""
        self._current_symbol = symbol.upper()
        self._prev_has_bid_stack = False
        self._prev_has_ask_stack = False
        self._prev_total_stacks = 0

    def stop_tracking(self) -> None:
        """Stop tracking."""
        self._current_symbol = None
        self._prev_has_bid_stack = False
        self._prev_has_ask_stack = False
        self._prev_total_stacks = 0

    def _detect_stacks(
        self, levels: list[Level2Entry], side: str
    ) -> list[StackedWallInfo]:
        """
        Detect stacked formations in a list of levels.

        For bids: sorted descending (highest first, closest to spread)
        For asks: sorted ascending (lowest first, closest to spread)

        We look for sequences where volume grows progressively as we move
        away from the spread (deeper into the book).

        Args:
            levels: List of Level2Entry (bid or ask levels), already sorted
            side: "bid" or "ask"

        Returns:
            List of StackedWallInfo for detected formations
        """
        stacks: list[StackedWallInfo] = []
        if len(levels) < self._config.min_consecutive_levels:
            return stacks

        # Track current potential stack
        current_stack: list[StackedLevel] = []
        prev_size = 0

        for level in levels:
            # Skip levels below minimum threshold
            if level.size < self._config.min_volume_threshold and not current_stack:
                prev_size = level.size
                continue

            if not current_stack:
                # Start a new potential stack
                if level.size >= self._config.min_volume_threshold:
                    current_stack.append(StackedLevel(
                        price=level.price,
                        size=level.size,
                        growth_ratio=0,  # First level has no ratio
                    ))
                    prev_size = level.size
            else:
                # Check if this level continues the stack
                if prev_size > 0:
                    growth_ratio = level.size / prev_size

                    if growth_ratio >= self._config.volume_growth_ratio:
                        # This level continues the stack
                        current_stack.append(StackedLevel(
                            price=level.price,
                            size=level.size,
                            growth_ratio=growth_ratio,
                        ))
                        prev_size = level.size
                    else:
                        # Stack broken - check if we have a valid stack
                        if len(current_stack) >= self._config.min_consecutive_levels:
                            stacks.append(self._create_stack_info(current_stack, side))

                        # Start fresh with this level if it meets threshold
                        if level.size >= self._config.min_volume_threshold:
                            current_stack = [StackedLevel(
                                price=level.price,
                                size=level.size,
                                growth_ratio=0,
                            )]
                            prev_size = level.size
                        else:
                            current_stack = []
                            prev_size = level.size
                else:
                    prev_size = level.size

        # Check final stack at end of iteration
        if len(current_stack) >= self._config.min_consecutive_levels:
            stacks.append(self._create_stack_info(current_stack, side))

        return stacks

    def _create_stack_info(
        self, levels: list[StackedLevel], side: str
    ) -> StackedWallInfo:
        """Create StackedWallInfo from a list of stacked levels."""
        total_volume = sum(lvl.size for lvl in levels)
        peak_volume = max(lvl.size for lvl in levels) if levels else 0

        return StackedWallInfo(
            side=side,
            start_price=levels[0].price if levels else 0,
            end_price=levels[-1].price if levels else 0,
            levels=levels,
            total_volume=total_volume,
            peak_volume=peak_volume,
        )

    async def analyze(self, depth_data: MarketDepthData) -> StackedWallAlert:
        """
        Analyze market depth data for stacked wall formations.

        Args:
            depth_data: Market depth snapshot

        Returns:
            StackedWallAlert with detection results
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

        # Sort bids descending (highest first = closest to spread)
        # We analyze moving away from spread (deeper into book)
        sorted_bids = sorted(
            bid_by_price.values(),
            key=lambda x: x.price,
            reverse=True,
        )

        # Sort asks ascending (lowest first = closest to spread)
        # We analyze moving away from spread (deeper into book)
        sorted_asks = sorted(
            ask_by_price.values(),
            key=lambda x: x.price,
        )

        # Detect stacks on each side
        bid_stacks = self._detect_stacks(sorted_bids, "bid")
        ask_stacks = self._detect_stacks(sorted_asks, "ask")

        alert = StackedWallAlert(
            symbol=depth_data.symbol,
            has_bid_stack=len(bid_stacks) > 0,
            has_ask_stack=len(ask_stacks) > 0,
            bid_stacks=bid_stacks,
            ask_stacks=ask_stacks,
            total_stacks=len(bid_stacks) + len(ask_stacks),
        )

        # Trigger callback if alert state changed
        if self._on_alert:
            if (alert.has_bid_stack != self._prev_has_bid_stack or
                    alert.has_ask_stack != self._prev_has_ask_stack or
                    alert.total_stacks != self._prev_total_stacks):
                await self._on_alert(alert)

        # Update previous state
        self._prev_has_bid_stack = alert.has_bid_stack
        self._prev_has_ask_stack = alert.has_ask_stack
        self._prev_total_stacks = alert.total_stacks

        return alert


def serialize_stacked_level(level: StackedLevel) -> dict:
    """Serialize a StackedLevel to a dictionary for JSON."""
    return {
        "price": level.price,
        "size": level.size,
        "growth_ratio": round(level.growth_ratio, 2),
    }


def serialize_stacked_wall_info(info: StackedWallInfo) -> dict:
    """Serialize StackedWallInfo to a dictionary for JSON."""
    return {
        "side": info.side,
        "start_price": info.start_price,
        "end_price": info.end_price,
        "levels": [serialize_stacked_level(lvl) for lvl in info.levels],
        "total_volume": info.total_volume,
        "peak_volume": info.peak_volume,
        "level_count": len(info.levels),
    }


def serialize_stacked_wall_alert(alert: StackedWallAlert) -> dict:
    """Serialize StackedWallAlert to a dictionary for WebSocket transmission."""
    return {
        "type": "stacked_wall_alert",
        "symbol": alert.symbol,
        "has_bid_stack": alert.has_bid_stack,
        "has_ask_stack": alert.has_ask_stack,
        "bid_stacks": [serialize_stacked_wall_info(s) for s in alert.bid_stacks],
        "ask_stacks": [serialize_stacked_wall_info(s) for s in alert.ask_stacks],
        "total_stacks": alert.total_stacks,
    }
