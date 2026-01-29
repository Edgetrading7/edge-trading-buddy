"""
Momentum Calculator for Edge Trading Buddy
Calculates aggregate momentum from price vs EMA/VWAP and order book imbalance.
"""

from dataclasses import dataclass
from typing import Callable, Awaitable, Literal


@dataclass
class MomentumConfig:
    """Configuration for momentum calculation."""
    significant_imbalance_ratio: float = 1.5
    velocity_threshold_1: float = 1.0
    velocity_threshold_2: float = 3.0
    velocity_threshold_3: float = 5.0


@dataclass
class MomentumData:
    """Calculated momentum data."""
    symbol: str
    direction: Literal["bullish", "bearish", "neutral"]
    strength: int  # 0-3 chevrons
    price: float
    ema9: float
    ema20: float
    vwap: float
    bid_volume: int
    ask_volume: int
    bid_wall_count: int
    ask_wall_count: int
    imbalance_ratio: float


class MomentumCalculator:
    """
    Calculates price momentum using EMA stack, VWAP, and bid/ask imbalance.

    Rules:
    - 1 chevron: Price > EMA9 (or < EMA9 for bearish)
    - 2 chevrons: Price > EMA9 AND Bid Wall > Ask Wall (or inverse for bearish)
    - 3 chevrons: Price > EMA9/EMA20/VWAP AND significant volume imbalance
    """

    def __init__(
        self,
        config: MomentumConfig | None = None,
        on_momentum_update: Callable[[MomentumData], Awaitable[None]] | None = None,
    ) -> None:
        self._config = config or MomentumConfig()
        self._on_momentum_update = on_momentum_update

        self._current_symbol: str | None = None
        self._price: float = 0.0
        self._ema9: float = 0.0
        self._ema20: float = 0.0
        self._vwap: float = 0.0
        self._bid_volume: int = 0
        self._ask_volume: int = 0
        self._bid_wall_count: int = 0
        self._ask_wall_count: int = 0

        self._last_direction: Literal["bullish", "bearish", "neutral"] = "neutral"
        self._last_strength: int = 0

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
        """Store velocity thresholds for UI/settings compatibility."""
        self._config.velocity_threshold_1 = threshold1
        self._config.velocity_threshold_2 = threshold2
        self._config.velocity_threshold_3 = threshold3

    def start_tracking(self, symbol: str) -> None:
        """Start tracking momentum for a symbol."""
        self._current_symbol = symbol.upper()
        self._price = 0.0
        self._ema9 = 0.0
        self._ema20 = 0.0
        self._vwap = 0.0
        self._bid_volume = 0
        self._ask_volume = 0
        self._bid_wall_count = 0
        self._ask_wall_count = 0
        self._last_direction = "neutral"
        self._last_strength = 0

    def stop_tracking(self) -> None:
        """Stop tracking momentum."""
        self._current_symbol = None
        self._price = 0.0
        self._ema9 = 0.0
        self._ema20 = 0.0
        self._vwap = 0.0
        self._bid_volume = 0
        self._ask_volume = 0
        self._bid_wall_count = 0
        self._ask_wall_count = 0
        self._last_direction = "neutral"
        self._last_strength = 0

    def update_price(self, price: float) -> MomentumData | None:
        """Update current price and recalculate momentum."""
        if not self._current_symbol:
            return None
        self._price = price
        return self._calculate_momentum()

    def update_emas(self, ema9: float, ema20: float) -> MomentumData | None:
        """Update EMA values and recalculate momentum."""
        if not self._current_symbol:
            return None
        self._ema9 = ema9
        self._ema20 = ema20
        return self._calculate_momentum()

    def update_vwap(self, vwap: float) -> MomentumData | None:
        """Update VWAP value and recalculate momentum."""
        if not self._current_symbol:
            return None
        self._vwap = vwap
        return self._calculate_momentum()

    def update_order_book(
        self,
        bid_volume: int,
        ask_volume: int,
        bid_wall_count: int,
        ask_wall_count: int,
    ) -> MomentumData | None:
        """Update order book imbalance data and recalculate momentum."""
        if not self._current_symbol:
            return None
        self._bid_volume = max(0, bid_volume)
        self._ask_volume = max(0, ask_volume)
        self._bid_wall_count = max(0, bid_wall_count)
        self._ask_wall_count = max(0, ask_wall_count)
        return self._calculate_momentum()

    def _is_significant_imbalance(self, direction: Literal["bullish", "bearish"]) -> bool:
        """Check if the bid/ask volume imbalance is significant."""
        if self._bid_volume <= 0 or self._ask_volume <= 0:
            return False

        if direction == "bullish":
            ratio = self._bid_volume / self._ask_volume
        else:
            ratio = self._ask_volume / self._bid_volume

        return ratio >= self._config.significant_imbalance_ratio

    def _calculate_momentum(self) -> MomentumData | None:
        """Calculate momentum from current price, EMA/VWAP, and order book data."""
        if not self._current_symbol or self._price <= 0 or self._ema9 <= 0:
            return None

        direction: Literal["bullish", "bearish", "neutral"]
        if self._price > self._ema9:
            direction = "bullish"
        elif self._price < self._ema9:
            direction = "bearish"
        else:
            direction = "neutral"

        strength = 0
        if direction == "bullish":
            strength = 1
            if self._bid_wall_count > self._ask_wall_count:
                strength = 2
            if (
                self._ema20 > 0
                and self._vwap > 0
                and self._price > self._ema20
                and self._price > self._vwap
                and self._is_significant_imbalance("bullish")
            ):
                strength = 3
        elif direction == "bearish":
            strength = 1
            if self._ask_wall_count > self._bid_wall_count:
                strength = 2
            if (
                self._ema20 > 0
                and self._vwap > 0
                and self._price < self._ema20
                and self._price < self._vwap
                and self._is_significant_imbalance("bearish")
            ):
                strength = 3

        if direction == "neutral":
            strength = 0

        imbalance_ratio = 0.0
        if self._bid_volume > 0 and self._ask_volume > 0:
            imbalance_ratio = round(self._bid_volume / self._ask_volume, 2)

        if direction == self._last_direction and strength == self._last_strength:
            return None

        self._last_direction = direction
        self._last_strength = strength

        return MomentumData(
            symbol=self._current_symbol,
            direction=direction,
            strength=strength,
            price=self._price,
            ema9=self._ema9,
            ema20=self._ema20,
            vwap=self._vwap,
            bid_volume=self._bid_volume,
            ask_volume=self._ask_volume,
            bid_wall_count=self._bid_wall_count,
            ask_wall_count=self._ask_wall_count,
            imbalance_ratio=imbalance_ratio,
        )


def serialize_momentum_data(data: MomentumData) -> dict:
    """Serialize MomentumData to a dictionary for WebSocket transmission."""
    return {
        "type": "momentum_update",
        "symbol": data.symbol,
        "direction": data.direction,
        "strength": data.strength,
        "price": data.price,
        "ema9": data.ema9,
        "ema20": data.ema20,
        "vwap": data.vwap,
        "bid_volume": data.bid_volume,
        "ask_volume": data.ask_volume,
        "bid_wall_count": data.bid_wall_count,
        "ask_wall_count": data.ask_wall_count,
        "imbalance_ratio": data.imbalance_ratio,
    }
