"""
Historical Data Handler for Edge Trading Buddy
Requests historical bar data from IBKR and calculates ATR with configurable parameters
"""

import asyncio
from dataclasses import dataclass
from datetime import datetime, time as dt_time
from typing import Callable, Awaitable
from zoneinfo import ZoneInfo

from asyncio_compat import ensure_event_loop

ensure_event_loop()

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


@dataclass
class EMAData:
    """EMA calculation result."""
    symbol: str
    ema9: float
    ema20: float
    interval: str  # The bar interval used for calculation


@dataclass
class First15mCandleData:
    """First 15-minute candle of the trading day."""
    symbol: str
    open_price: float
    close_price: float
    is_available: bool  # True if data is available (after 9:45 AM EST)


# US Eastern timezone for market hours calculation
US_EASTERN = ZoneInfo("America/New_York")

# Time when first 15-minute candle completes (9:30 + 15 minutes)
FIRST_15M_COMPLETE_TIME = dt_time(9, 45, 0)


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
    Manages historical bar data requests and ATR/EMA calculation from IBKR.

    Features:
    - Accepts ATR config: interval (1m, 5m, 15m, etc.) and periods (default 10)
    - Requests appropriate historical bars for active symbol
    - Calculates ATR using true range formula
    - True Range = max(high-low, abs(high-prev_close), abs(low-prev_close))
    - ATR = average of last N true ranges (N = configured periods)
    - Calculates EMA9 and EMA20 from historical bar closes
    - EMA values represent the EMA as of previous candle close
    - Fetches first 15-minute candle of the trading day (after 9:45 AM EST)
    - Recalculates when config changes
    - Streams ATR, EMA, and first 15m candle values to frontend
    """

    def __init__(
        self,
        ib: IB,
        on_atr_update: Callable[[ATRData], Awaitable[None]] | None = None,
        on_ema_update: Callable[[EMAData], Awaitable[None]] | None = None,
        on_first_15m_update: Callable[[First15mCandleData], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the historical data manager.

        Args:
            ib: Connected ib_insync IB instance
            on_atr_update: Async callback for ATR updates
            on_ema_update: Async callback for EMA updates
            on_first_15m_update: Async callback for first 15m candle updates
        """
        self._ib = ib
        self._on_atr_update = on_atr_update
        self._on_ema_update = on_ema_update
        self._on_first_15m_update = on_first_15m_update

        self._current_symbol: str | None = None
        self._current_contract: Contract | None = None
        self._config = ATRConfig()
        self._last_atr: float = 0.0
        self._last_ema9: float = 0.0
        self._last_ema20: float = 0.0
        self._last_first_15m_open: float = 0.0
        self._last_first_15m_close: float = 0.0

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

    @property
    def last_ema9(self) -> float:
        """Get the last calculated EMA9 value."""
        return self._last_ema9

    @property
    def last_ema20(self) -> float:
        """Get the last calculated EMA20 value."""
        return self._last_ema20

    @property
    def last_first_15m_open(self) -> float:
        """Get the last first 15m candle open price."""
        return self._last_first_15m_open

    @property
    def last_first_15m_close(self) -> float:
        """Get the last first 15m candle close price."""
        return self._last_first_15m_close

    def _is_after_first_15m(self) -> bool:
        """Check if current time is after 9:45 AM EST (first 15m candle complete)."""
        now_est = datetime.now(US_EASTERN)
        return now_est.time() >= FIRST_15M_COMPLETE_TIME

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

    def _calculate_ema(self, closes: list[float], periods: int) -> float:
        """
        Calculate Exponential Moving Average from a list of close prices.

        Uses the standard EMA formula:
        EMA = (Close - Previous EMA) × multiplier + Previous EMA
        multiplier = 2 / (periods + 1)

        Args:
            closes: List of close prices (ordered oldest first)
            periods: EMA period (e.g., 9 for EMA9)

        Returns:
            EMA value, or 0.0 if insufficient data
        """
        if len(closes) < periods:
            return 0.0

        # Multiplier (smoothing factor)
        multiplier = 2.0 / (periods + 1)

        # Start with SMA of first N periods as initial EMA
        ema = sum(closes[:periods]) / periods

        # Apply EMA formula for remaining closes
        for close in closes[periods:]:
            ema = (close - ema) * multiplier + ema

        return ema

    def _calculate_emas(
        self, bars: list[BarData]
    ) -> tuple[float, float]:
        """
        Calculate EMA9 and EMA20 from historical bars.

        Values represent the EMA as of the previous candle close
        (excluding the current incomplete candle).

        Args:
            bars: List of BarData from IBKR (ordered oldest first)

        Returns:
            Tuple of (ema9, ema20), or (0.0, 0.0) if insufficient data
        """
        # Need at least 20 bars for EMA20, and we exclude the last bar
        # (current incomplete candle) to get "previous candle close" values
        if len(bars) < 21:
            return 0.0, 0.0

        # Get close prices, excluding the last (current/incomplete) bar
        closes = [bar.close for bar in bars[:-1]]

        ema9 = self._calculate_ema(closes, 9)
        ema20 = self._calculate_ema(closes, 20)

        return ema9, ema20

    async def request_first_15m_candle(
        self,
        symbol: str,
    ) -> First15mCandleData | None:
        """
        Request the first 15-minute candle of the trading day.

        On tracking start (after 9:45 AM EST), requests 15m bars for current day.
        Extracts first bar's open and close values.
        Handles case where it's before 9:45 (returns data with is_available=False).

        Args:
            symbol: Stock symbol to request data for

        Returns:
            First15mCandleData with open/close values, or None if request failed
        """
        symbol_upper = symbol.upper()
        contract = self._create_stock_contract(symbol)

        # Check if it's after 9:45 AM EST
        if not self._is_after_first_15m():
            # Return pending/unavailable data
            data = First15mCandleData(
                symbol=symbol_upper,
                open_price=0.0,
                close_price=0.0,
                is_available=False,
            )
            if self._on_first_15m_update:
                await self._on_first_15m_update(data)
            return data

        try:
            # Request 15-minute bars for current day
            # Duration of "1 D" should give us all bars from today
            bars = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self._ib.reqHistoricalData(
                    contract,
                    endDateTime="",  # Empty for current time
                    durationStr="1 D",  # 1 day of data
                    barSizeSetting="15 mins",
                    whatToShow="TRADES",
                    useRTH=True,  # Regular trading hours only
                    formatDate=1,
                ),
            )

            if not bars:
                return None

            # Get the first bar (should be the 9:30-9:45 AM bar)
            first_bar = bars[0]
            self._last_first_15m_open = first_bar.open
            self._last_first_15m_close = first_bar.close

            data = First15mCandleData(
                symbol=symbol_upper,
                open_price=first_bar.open,
                close_price=first_bar.close,
                is_available=True,
            )

            if self._on_first_15m_update:
                await self._on_first_15m_update(data)

            return data

        except Exception:
            return None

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

            # Calculate EMAs (values as of previous candle close)
            ema9, ema20 = self._calculate_emas(bars)
            self._last_ema9 = ema9
            self._last_ema20 = ema20

            ema_data = EMAData(
                symbol=self._current_symbol,
                ema9=ema9,
                ema20=ema20,
                interval=self._config.interval,
            )

            # Notify callbacks
            if self._on_atr_update:
                await self._on_atr_update(atr_data)

            if self._on_ema_update and (ema9 > 0 or ema20 > 0):
                await self._on_ema_update(ema_data)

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
        self._last_ema9 = 0.0
        self._last_ema20 = 0.0
        self._last_first_15m_open = 0.0
        self._last_first_15m_close = 0.0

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

    def get_current_emas(self) -> EMAData | None:
        """Get the current EMA data snapshot."""
        if not self._current_symbol:
            return None

        # Return even if EMAs are 0 (let caller decide how to handle)
        if self._last_ema9 <= 0 and self._last_ema20 <= 0:
            return None

        return EMAData(
            symbol=self._current_symbol,
            ema9=self._last_ema9,
            ema20=self._last_ema20,
            interval=self._config.interval,
        )

    def get_current_first_15m(self) -> First15mCandleData | None:
        """Get the current first 15m candle data snapshot."""
        if not self._current_symbol:
            return None

        # Return data even if not available yet (is_available will be False)
        is_available = (
            self._last_first_15m_open > 0 and self._last_first_15m_close > 0
        )

        return First15mCandleData(
            symbol=self._current_symbol,
            open_price=self._last_first_15m_open,
            close_price=self._last_first_15m_close,
            is_available=is_available,
        )


def serialize_atr_data(data: ATRData) -> dict[str, object]:
    """Serialize ATRData to a dictionary for WebSocket transmission."""
    return {
        "type": "atr_update",
        "symbol": data.symbol,
        "atr": data.atr,
        "interval": data.interval,
        "periods": data.periods,
    }


def serialize_ema_data(data: EMAData) -> dict[str, object]:
    """Serialize EMAData to a dictionary for WebSocket transmission."""
    return {
        "type": "ema_update",
        "symbol": data.symbol,
        "ema9": data.ema9,
        "ema20": data.ema20,
        "interval": data.interval,
    }


def serialize_first_15m_data(data: First15mCandleData) -> dict[str, object]:
    """Serialize First15mCandleData to a dictionary for WebSocket transmission."""
    return {
        "type": "first_15m_update",
        "symbol": data.symbol,
        "open_price": data.open_price,
        "close_price": data.close_price,
        "is_available": data.is_available,
    }
