"""
Mock Data Generator for Edge Trading Buddy
Simulates IBKR data streams for frontend development
"""

import os
import random
import time
from dataclasses import dataclass, field
from typing import Generator


# Configuration via environment variable
USE_MOCK_DATA = os.getenv("USE_MOCK_DATA", "true").lower() == "true"


@dataclass
class MockConfig:
    """Configuration for mock data generation."""
    main_levels: int = 15  # Number of bid/ask levels for main ladder
    deep_levels: int = 50  # Number of bid/ask levels for depth scanner
    base_price: float = 5.00  # Starting price
    tick_size: float = 0.01  # Minimum price increment
    momentum_bias: float = 0.0  # -1.0 (bearish) to 1.0 (bullish)
    update_interval: float = 1.0  # Seconds between updates


@dataclass
class Level2Entry:
    """Single level 2 entry (bid or ask)."""
    price: float
    size: int


@dataclass
class MockMarketData:
    """Complete market data snapshot."""
    symbol: str
    timestamp: float
    current_price: float
    bid_price: float
    ask_price: float
    spread: float
    momentum_direction: str  # "bullish" or "bearish"
    momentum_strength: int  # 1-3 chevron count
    bid_levels: list[Level2Entry] = field(default_factory=list)
    ask_levels: list[Level2Entry] = field(default_factory=list)
    deep_bid_levels: list[Level2Entry] = field(default_factory=list)
    deep_ask_levels: list[Level2Entry] = field(default_factory=list)
    vwap: float = 0.0
    atr: float = 0.0
    ema9: float = 0.0
    ema20: float = 0.0
    first_15m_open: float = 0.0
    first_15m_close: float = 0.0


class MockDataGenerator:
    """Generates realistic mock market data for testing."""

    def __init__(self, config: MockConfig | None = None) -> None:
        self.config = config or MockConfig()
        self._current_price = self.config.base_price
        self._price_history: list[float] = []
        self._tick_history: list[tuple[float, float]] = []  # (timestamp, price)
        self._initialize_indicators()

    def _initialize_indicators(self) -> None:
        """Initialize mock indicator values based on base price."""
        base = self.config.base_price
        # VWAP typically near current price
        self._vwap = base * random.uniform(0.98, 1.02)
        # ATR typically 2-5% of price for volatile stocks
        self._atr = base * random.uniform(0.02, 0.05)
        # EMAs near current price
        self._ema9 = base * random.uniform(0.98, 1.02)
        self._ema20 = base * random.uniform(0.96, 1.04)
        # First 15m candle
        self._first_15m_open = base * random.uniform(0.97, 1.0)
        self._first_15m_close = base * random.uniform(1.0, 1.03)

    def _generate_level2_levels(
        self,
        base_price: float,
        num_levels: int,
        is_bid: bool
    ) -> list[Level2Entry]:
        """Generate Level 2 bid or ask levels."""
        levels: list[Level2Entry] = []
        tick = self.config.tick_size

        for i in range(num_levels):
            # Bids below current price, asks above
            if is_bid:
                price = base_price - (i + 1) * tick
            else:
                price = base_price + (i + 1) * tick

            # Volume with some randomness, occasional large orders
            base_size = random.randint(100, 5000)
            # 10% chance of large order (10k-25k)
            if random.random() < 0.10:
                base_size = random.randint(10000, 25000)
            # 3% chance of huge order (20k-50k)
            if random.random() < 0.03:
                base_size = random.randint(20000, 50000)

            levels.append(Level2Entry(price=round(price, 2), size=base_size))

        return levels

    def _calculate_momentum(self) -> tuple[str, int]:
        """Calculate momentum direction and strength from recent ticks."""
        now = time.time()
        # Keep only last 5 seconds of ticks
        self._tick_history = [
            (ts, p) for ts, p in self._tick_history
            if now - ts < 5.0
        ]

        if len(self._tick_history) < 2:
            return ("bullish" if self.config.momentum_bias >= 0 else "bearish", 1)

        # Calculate net price change over window
        oldest_price = self._tick_history[0][1]
        newest_price = self._tick_history[-1][1]
        price_change = newest_price - oldest_price

        # Add momentum bias influence
        biased_change = price_change + (self.config.momentum_bias * 0.05)

        direction = "bullish" if biased_change >= 0 else "bearish"

        # Calculate strength based on tick velocity
        tick_count = len(self._tick_history)
        time_span = max(self._tick_history[-1][0] - self._tick_history[0][0], 0.1)
        velocity = abs(price_change) / time_span

        # Map velocity to chevron count (1-3)
        if velocity < 0.01:
            strength = 1
        elif velocity < 0.03:
            strength = 2
        else:
            strength = 3

        return (direction, strength)

    def _update_price(self) -> None:
        """Update current price with momentum bias."""
        # Random walk with momentum bias
        change = random.gauss(0, 0.02)  # Base volatility
        change += self.config.momentum_bias * 0.01  # Add bias

        self._current_price = max(
            0.01,
            self._current_price + change
        )
        self._current_price = round(self._current_price, 2)

        # Record tick
        self._tick_history.append((time.time(), self._current_price))
        self._price_history.append(self._current_price)

        # Slowly drift indicators
        self._vwap += random.gauss(0, 0.001)
        self._ema9 += random.gauss(0, 0.002)
        self._ema20 += random.gauss(0, 0.001)

    def generate_snapshot(self, symbol: str = "MOCK") -> MockMarketData:
        """Generate a single market data snapshot."""
        self._update_price()

        # Bid/ask around current price
        half_spread = random.uniform(0.01, 0.03)
        bid_price = round(self._current_price - half_spread, 2)
        ask_price = round(self._current_price + half_spread, 2)
        spread = round(ask_price - bid_price, 3)

        momentum_direction, momentum_strength = self._calculate_momentum()

        return MockMarketData(
            symbol=symbol,
            timestamp=time.time(),
            current_price=self._current_price,
            bid_price=bid_price,
            ask_price=ask_price,
            spread=spread,
            momentum_direction=momentum_direction,
            momentum_strength=momentum_strength,
            bid_levels=self._generate_level2_levels(
                bid_price, self.config.main_levels, is_bid=True
            ),
            ask_levels=self._generate_level2_levels(
                ask_price, self.config.main_levels, is_bid=False
            ),
            deep_bid_levels=self._generate_level2_levels(
                bid_price, self.config.deep_levels, is_bid=True
            ),
            deep_ask_levels=self._generate_level2_levels(
                ask_price, self.config.deep_levels, is_bid=False
            ),
            vwap=round(self._vwap, 2),
            atr=round(self._atr, 4),
            ema9=round(self._ema9, 2),
            ema20=round(self._ema20, 2),
            first_15m_open=round(self._first_15m_open, 2),
            first_15m_close=round(self._first_15m_close, 2),
        )

    def stream(self, symbol: str = "MOCK") -> Generator[MockMarketData, None, None]:
        """Stream market data updates at configured interval."""
        while True:
            yield self.generate_snapshot(symbol)
            time.sleep(self.config.update_interval)

    def set_momentum_bias(self, bias: float) -> None:
        """Set momentum bias (-1.0 to 1.0)."""
        self.config.momentum_bias = max(-1.0, min(1.0, bias))

    def set_base_price(self, price: float) -> None:
        """Set the base/current price."""
        self._current_price = price
        self._initialize_indicators()


def is_mock_mode_enabled() -> bool:
    """Check if mock mode is enabled via environment variable."""
    return USE_MOCK_DATA


def create_mock_generator(
    main_levels: int = 15,
    deep_levels: int = 50,
    base_price: float = 5.00,
    momentum_bias: float = 0.0,
    update_interval: float = 1.0,
) -> MockDataGenerator:
    """Factory function to create a configured mock data generator."""
    config = MockConfig(
        main_levels=main_levels,
        deep_levels=deep_levels,
        base_price=base_price,
        momentum_bias=momentum_bias,
        update_interval=update_interval,
    )
    return MockDataGenerator(config)


# Convenience function for quick testing
def get_sample_data(symbol: str = "TEST") -> dict:
    """Get a single sample of mock data as a dictionary."""
    generator = MockDataGenerator()
    snapshot = generator.generate_snapshot(symbol)

    return {
        "symbol": snapshot.symbol,
        "timestamp": snapshot.timestamp,
        "current_price": snapshot.current_price,
        "bid_price": snapshot.bid_price,
        "ask_price": snapshot.ask_price,
        "spread": snapshot.spread,
        "momentum": {
            "direction": snapshot.momentum_direction,
            "strength": snapshot.momentum_strength,
        },
        "bid_levels": [
            {"price": lvl.price, "size": lvl.size}
            for lvl in snapshot.bid_levels
        ],
        "ask_levels": [
            {"price": lvl.price, "size": lvl.size}
            for lvl in snapshot.ask_levels
        ],
        "deep_bid_levels": [
            {"price": lvl.price, "size": lvl.size}
            for lvl in snapshot.deep_bid_levels
        ],
        "deep_ask_levels": [
            {"price": lvl.price, "size": lvl.size}
            for lvl in snapshot.deep_ask_levels
        ],
        "indicators": {
            "vwap": snapshot.vwap,
            "atr": snapshot.atr,
            "ema9": snapshot.ema9,
            "ema20": snapshot.ema20,
            "first_15m_open": snapshot.first_15m_open,
            "first_15m_close": snapshot.first_15m_close,
        },
    }
