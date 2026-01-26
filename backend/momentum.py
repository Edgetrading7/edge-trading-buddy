"""
Momentum Calculator for Edge Trading Buddy
Calculates momentum from recent price ticks for chevron display.
"""

import time
from collections import deque
from dataclasses import dataclass
from typing import Callable, Awaitable, Literal


@dataclass
class MomentumConfig:
    """Configuration for momentum calculation."""
    # Rolling window duration in seconds
    window_seconds: float = 5.0

    # Thresholds for chevron count (ticks per second)
    # velocity >= threshold1 -> 1 chevron
    # velocity >= threshold2 -> 2 chevrons
    # velocity >= threshold3 -> 3 chevrons
    velocity_threshold_1: float = 1.0   # 1+ ticks/sec for 1 chevron
    velocity_threshold_2: float = 3.0   # 3+ ticks/sec for 2 chevrons
    velocity_threshold_3: float = 5.0   # 5+ ticks/sec for 3 chevrons

    # Minimum price change to count as directional movement
    min_price_change: float = 0.001


@dataclass
class PriceTick:
    """A single price tick with timestamp."""
    price: float
    timestamp: float


@dataclass
class MomentumData:
    """Calculated momentum data."""
    symbol: str
    direction: Literal["bullish", "bearish"]
    strength: int  # 1, 2, or 3 chevrons
    velocity: float  # Weighted ticks per second
    tick_count: int  # Number of ticks in window
    net_movement: float  # Net price movement in window


class MomentumCalculator:
    """
    Calculates price momentum from recent tick data.

    Features:
    - Maintains rolling window of last N seconds of price ticks
    - Calculates tick velocity (direction-weighted ticks per second)
    - Maps velocity to chevron count (1-3)
    - Determines direction (bullish/bearish) from net movement
    """

    def __init__(
        self,
        config: MomentumConfig | None = None,
        on_momentum_update: Callable[[MomentumData], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the momentum calculator.

        Args:
            config: Configuration for momentum calculation
            on_momentum_update: Async callback for momentum updates
        """
        self._config = config or MomentumConfig()
        self._on_momentum_update = on_momentum_update

        # Rolling window of price ticks (deque for efficient append/pop)
        self._ticks: deque[PriceTick] = deque()

        # Current symbol being tracked
        self._current_symbol: str | None = None

        # Last calculated momentum (to detect changes)
        self._last_direction: Literal["bullish", "bearish"] = "bullish"
        self._last_strength: int = 1

    @property
    def config(self) -> MomentumConfig:
        """Get the current configuration."""
        return self._config

    def update_config(self, config: MomentumConfig) -> None:
        """Update the momentum configuration."""
        self._config = config

    def set_velocity_thresholds(
        self,
        threshold1: float,
        threshold2: float,
        threshold3: float,
    ) -> None:
        """Update velocity thresholds for chevron mapping."""
        self._config.velocity_threshold_1 = threshold1
        self._config.velocity_threshold_2 = threshold2
        self._config.velocity_threshold_3 = threshold3

    def start_tracking(self, symbol: str) -> None:
        """Start tracking momentum for a symbol."""
        self._current_symbol = symbol.upper()
        self._ticks.clear()
        self._last_direction = "bullish"
        self._last_strength = 1

    def stop_tracking(self) -> None:
        """Stop tracking momentum."""
        self._current_symbol = None
        self._ticks.clear()

    def add_tick(self, price: float, timestamp: float | None = None) -> MomentumData | None:
        """
        Add a new price tick and recalculate momentum.

        Args:
            price: The price of the tick
            timestamp: Optional timestamp (uses current time if not provided)

        Returns:
            MomentumData if symbol is being tracked, None otherwise
        """
        if not self._current_symbol:
            return None

        # Use current time if timestamp not provided
        ts = timestamp if timestamp is not None else time.time()

        # Add new tick
        self._ticks.append(PriceTick(price=price, timestamp=ts))

        # Remove old ticks outside the window
        self._cleanup_old_ticks(ts)

        # Calculate momentum
        return self._calculate_momentum()

    def _cleanup_old_ticks(self, current_time: float) -> None:
        """Remove ticks older than the window duration."""
        cutoff_time = current_time - self._config.window_seconds

        # Pop from left (oldest) until all remaining ticks are within window
        while self._ticks and self._ticks[0].timestamp < cutoff_time:
            self._ticks.popleft()

    def _calculate_momentum(self) -> MomentumData | None:
        """
        Calculate momentum from current tick window.

        Returns:
            MomentumData with direction, strength, and velocity
        """
        if not self._current_symbol:
            return None

        tick_count = len(self._ticks)

        # Need at least 2 ticks to calculate momentum
        if tick_count < 2:
            return MomentumData(
                symbol=self._current_symbol,
                direction=self._last_direction,
                strength=1,
                velocity=0.0,
                tick_count=tick_count,
                net_movement=0.0,
            )

        # Calculate time span of the window
        time_span = self._ticks[-1].timestamp - self._ticks[0].timestamp
        if time_span <= 0:
            time_span = 0.001  # Avoid division by zero

        # Calculate net price movement
        net_movement = self._ticks[-1].price - self._ticks[0].price

        # Calculate direction-weighted velocity
        # Count up moves and down moves separately
        up_moves = 0
        down_moves = 0

        for i in range(1, len(self._ticks)):
            price_change = self._ticks[i].price - self._ticks[i - 1].price
            if price_change > self._config.min_price_change:
                up_moves += 1
            elif price_change < -self._config.min_price_change:
                down_moves += 1

        # Direction is based on which way more ticks moved
        # Also consider net movement for tie-breaking
        if up_moves > down_moves:
            direction: Literal["bullish", "bearish"] = "bullish"
        elif down_moves > up_moves:
            direction = "bearish"
        elif net_movement > 0:
            direction = "bullish"
        elif net_movement < 0:
            direction = "bearish"
        else:
            direction = self._last_direction  # Keep previous direction if neutral

        # Calculate velocity (dominant direction ticks per second)
        dominant_moves = up_moves if direction == "bullish" else down_moves
        velocity = dominant_moves / time_span

        # Map velocity to chevron count (strength)
        if velocity >= self._config.velocity_threshold_3:
            strength = 3
        elif velocity >= self._config.velocity_threshold_2:
            strength = 2
        elif velocity >= self._config.velocity_threshold_1:
            strength = 1
        else:
            strength = 1  # Minimum of 1 chevron when tracking

        # Store for next calculation
        self._last_direction = direction
        self._last_strength = strength

        return MomentumData(
            symbol=self._current_symbol,
            direction=direction,
            strength=strength,
            velocity=velocity,
            tick_count=tick_count,
            net_movement=net_movement,
        )

    def get_current_momentum(self) -> MomentumData | None:
        """Get the current momentum without adding a tick."""
        if not self._current_symbol:
            return None

        # Cleanup old ticks first
        self._cleanup_old_ticks(time.time())

        return self._calculate_momentum()


def serialize_momentum_data(data: MomentumData) -> dict:
    """Serialize MomentumData to a dictionary for WebSocket transmission."""
    return {
        "type": "momentum_update",
        "symbol": data.symbol,
        "direction": data.direction,
        "strength": data.strength,
        "velocity": round(data.velocity, 2),
        "tick_count": data.tick_count,
        "net_movement": round(data.net_movement, 4),
    }
