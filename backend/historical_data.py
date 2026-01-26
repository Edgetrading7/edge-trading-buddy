"""
Historical Data Handler for Edge Trading Buddy
Requests historical bar data from IBKR and calculates ATR with configurable parameters
"""

import asyncio
from dataclasses import dataclass
from datetime import datetime
from typing import Callable, Awaitable

from ib_insync import IB, Contract, BarData


@dataclass
class ATRConfig:
    """Configuration for ATR calculation."""
    interval: str = "5m"  # Bar size: "1m", "5m", "15m", "30m", "1h"
    periods: int = 10  # Number of periods for ATR calculation (default 10)


@dataclass
class ATRData:
    """ATR calculation result."""
    symbol: str
    atr: float
    interval: str
    periods: int


# Map interval strings to IBKR bar size format
INTERVAL_TO_BAR_SIZE: dict[str, str] = {
    "1m": "1 min",
    "5m": "5 mins",
    "15m": "15 mins",
    "30m": "30 mins",
    "1h": "1 hour",
}

# Duration needed to get enough bars for ATR calculation
INTERVAL_TO_DURATION: dict[str, str] = {
    "1m": "1 D",      # 1 day of 1-min bars
    "5m": "2 D",      # 2 days of 5-min bars
    "15m": "5 D",     # 5 days of 15-min bars
    "30m": "10 D",    # 10 days of 30-min bars
    "1h": "20 D",     # 20 days of 1-hour bars
}


class HistoricalDataManager:
    """
    Manages historical bar data requests and ATR calculation from IBKR.

    Features:
    - Accepts ATR config: interval (1m, 5m, 15m, etc.) and periods (default 10)
    - Requests appropriate historical bars for active symbol
    - Calculates ATR using true range formula
    - True Range = max(high-low, abs(high-prev_close), abs(low-prev_close))
    - ATR = average of last N true ranges (N = configured periods)
    - Recalculates when config changes
    - Streams ATR value to frontend
    """

    def __init__(
        self,
        ib: IB,
        on_atr_update: Callable[[ATRData], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the historical data manager.

        Args:
            ib: Connected ib_insync IB instance
            on_atr_update: Async callback for ATR updates
        """
        self._ib = ib
        self._on_atr_update = on_atr_update

        self._current_symbol: str | None = None
        self._current_contract: Contract | None = None
        self._config = ATRConfig()
        self._last_atr: float = 0.0

    @property
    def current_symbol(self) -> str | None:
        """Get the currently tracked symbol."""
        return self._current_symbol

    @property
    def config(self) -> ATRConfig:
        """Get current ATR configuration."""
        return self._config

    @property
    def last_atr(self) -> float:
        """Get the last calculated ATR value."""
        return self._last_atr

    def _create_stock_contract(self, symbol: str) -> Contract:
        """Create a stock contract for the given symbol."""
        contract = Contract()
        contract.symbol = symbol.upper()
        contract.secType = "STK"
        contract.exchange = "SMART"
        contract.currency = "USD"
        return contract

    def _get_bar_size(self, interval: str) -> str:
        """Convert interval string to IBKR bar size format."""
        return INTERVAL_TO_BAR_SIZE.get(interval, "5 mins")

    def _get_duration(self, interval: str) -> str:
        """Get appropriate duration for the interval."""
        return INTERVAL_TO_DURATION.get(interval, "2 D")

    def _calculate_true_range(
        self,
        high: float,
        low: float,
        prev_close: float,
    ) -> float:
        """
        Calculate True Range for a bar.

        True Range = max(
            high - low,
            abs(high - prev_close),
            abs(low - prev_close)
        )
        """
        return max(
            high - low,
            abs(high - prev_close),
            abs(low - prev_close),
        )

    def _calculate_atr(self, bars: list[BarData], periods: int) -> float:
        """
        Calculate Average True Range from historical bars.

        Args:
            bars: List of BarData from IBKR (ordered oldest first)
            periods: Number of periods for the ATR average

        Returns:
            ATR value, or 0.0 if insufficient data
        """
        if len(bars) < periods + 1:
            # Need at least periods + 1 bars (for prev_close reference)
            return 0.0

        true_ranges: list[float] = []

        # Calculate true range for each bar (skip first bar, need prev_close)
        for i in range(1, len(bars)):
            prev_close = bars[i - 1].close
            high = bars[i].high
            low = bars[i].low

            tr = self._calculate_true_range(high, low, prev_close)
            true_ranges.append(tr)

        # Use the last N true ranges for ATR
        if len(true_ranges) < periods:
            return 0.0

        last_n_ranges = true_ranges[-periods:]
        atr = sum(last_n_ranges) / len(last_n_ranges)

        return atr

    async def request_historical_data(
        self,
        symbol: str,
        config: ATRConfig | None = None,
    ) -> ATRData | None:
        """
        Request historical bars and calculate ATR for a symbol.

        Args:
            symbol: Stock symbol to request data for
            config: ATR configuration (uses stored config if None)

        Returns:
            ATRData with calculated ATR, or None if failed
        """
        if config:
            self._config = config

        self._current_symbol = symbol.upper()
        self._current_contract = self._create_stock_contract(symbol)

        try:
            # Request historical data
            bar_size = self._get_bar_size(self._config.interval)
            duration = self._get_duration(self._config.interval)

            # ib_insync reqHistoricalData is synchronous in the event loop
            bars = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self._ib.reqHistoricalData(
                    self._current_contract,
                    endDateTime="",  # Empty for current time
                    durationStr=duration,
                    barSizeSetting=bar_size,
                    whatToShow="TRADES",
                    useRTH=True,  # Regular trading hours only
                    formatDate=1,
                ),
            )

            if not bars:
                return None

            # Calculate ATR
            atr = self._calculate_atr(bars, self._config.periods)
            self._last_atr = atr

            atr_data = ATRData(
                symbol=self._current_symbol,
                atr=atr,
                interval=self._config.interval,
                periods=self._config.periods,
            )

            # Notify callback
            if self._on_atr_update:
                await self._on_atr_update(atr_data)

            return atr_data

        except Exception:
            return None

    async def update_config(self, config: ATRConfig) -> ATRData | None:
        """
        Update ATR configuration and recalculate.

        Args:
            config: New ATR configuration

        Returns:
            Updated ATRData, or None if no symbol is being tracked
        """
        if not self._current_symbol:
            self._config = config
            return None

        return await self.request_historical_data(
            symbol=self._current_symbol,
            config=config,
        )

    def stop_tracking(self) -> None:
        """Stop tracking and clear state."""
        self._current_symbol = None
        self._current_contract = None
        self._last_atr = 0.0

    def get_current_atr(self) -> ATRData | None:
        """Get the current ATR data snapshot."""
        if not self._current_symbol or self._last_atr <= 0:
            return None

        return ATRData(
            symbol=self._current_symbol,
            atr=self._last_atr,
            interval=self._config.interval,
            periods=self._config.periods,
        )


def serialize_atr_data(data: ATRData) -> dict:
    """Serialize ATRData to a dictionary for WebSocket transmission."""
    return {
        "type": "atr_update",
        "symbol": data.symbol,
        "atr": data.atr,
        "interval": data.interval,
        "periods": data.periods,
    }
