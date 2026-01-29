"""
Tick Data Handler for Edge Trading Buddy
Subscribes to last price, bid, and ask ticks from IBKR for real-time price updates
"""

import asyncio
from dataclasses import dataclass
from typing import Callable, Awaitable

from asyncio_compat import ensure_event_loop

ensure_event_loop()

from ib_insync import IB, Contract, Ticker


@dataclass
class TickData:
    """Current tick data with price, bid, ask, and spread."""
    symbol: str
    last_price: float
    bid_price: float
    ask_price: float
    spread: float


class TickDataManager:
    """
    Manages IBKR tick data subscriptions for real-time price updates.

    Features:
    - Subscribes to last price, bid, and ask ticks for a symbol
    - Updates current price on each tick
    - Calculates spread from bid/ask
    - Streams price updates to frontend via callback
    """

    def __init__(
        self,
        ib: IB,
        on_tick_update: Callable[[TickData], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the tick data manager.

        Args:
            ib: Connected ib_insync IB instance
            on_tick_update: Async callback for tick updates
        """
        self._ib = ib
        self._on_tick_update = on_tick_update

        self._current_symbol: str | None = None
        self._current_contract: Contract | None = None
        self._ticker: Ticker | None = None

        # Store latest tick values
        self._last_price: float = 0.0
        self._bid_price: float = 0.0
        self._ask_price: float = 0.0

    @property
    def current_symbol(self) -> str | None:
        """Get the currently subscribed symbol."""
        return self._current_symbol

    @property
    def is_subscribed(self) -> bool:
        """Check if currently subscribed to tick data."""
        return self._ticker is not None

    @property
    def last_price(self) -> float:
        """Get the latest last price."""
        return self._last_price

    @property
    def bid_price(self) -> float:
        """Get the latest bid price."""
        return self._bid_price

    @property
    def ask_price(self) -> float:
        """Get the latest ask price."""
        return self._ask_price

    @property
    def spread(self) -> float:
        """Calculate spread from current bid/ask."""
        if self._bid_price > 0 and self._ask_price > 0:
            return self._ask_price - self._bid_price
        return 0.0

    def _create_stock_contract(self, symbol: str) -> Contract:
        """Create a stock contract for the given symbol."""
        contract = Contract()
        contract.symbol = symbol.upper()
        contract.secType = "STK"
        contract.exchange = "SMART"
        contract.currency = "USD"
        return contract

    async def subscribe(self, symbol: str) -> bool:
        """
        Subscribe to tick data for a symbol.

        Args:
            symbol: Stock symbol to subscribe to

        Returns:
            True if subscription successful, False otherwise
        """
        # If already subscribed to a different symbol, unsubscribe first
        if self._current_symbol and self._current_symbol != symbol.upper():
            await self.unsubscribe()

        try:
            # Create contract
            self._current_contract = self._create_stock_contract(symbol)
            self._current_symbol = symbol.upper()

            # Reset stored values
            self._last_price = 0.0
            self._bid_price = 0.0
            self._ask_price = 0.0

            # Request market data for price ticks
            # Empty genericTickList gives us standard ticks: last, bid, ask, volume
            self._ticker = self._ib.reqMktData(
                self._current_contract,
                genericTickList="",
                snapshot=False,
                regulatorySnapshot=False,
            )

            # Set up event handler for tick updates
            if self._ticker:
                self._ticker.updateEvent += self._on_ticker_update

            return True

        except Exception:
            self._current_symbol = None
            self._current_contract = None
            return False

    async def unsubscribe(self) -> None:
        """Unsubscribe from tick data."""
        if self._ticker:
            try:
                self._ticker.updateEvent -= self._on_ticker_update
                self._ib.cancelMktData(self._current_contract)
            except Exception:
                pass
            self._ticker = None

        self._current_symbol = None
        self._current_contract = None
        self._last_price = 0.0
        self._bid_price = 0.0
        self._ask_price = 0.0

    def _on_ticker_update(self, ticker: Ticker) -> None:
        """
        Handle ticker updates and extract price data.

        ib_insync provides:
        - ticker.last: Last traded price
        - ticker.bid: Current bid price
        - ticker.ask: Current ask price
        """
        updated = False

        # Check for last price update
        if hasattr(ticker, 'last') and ticker.last is not None:
            last_val = float(ticker.last)
            if last_val > 0 and last_val != self._last_price:
                self._last_price = last_val
                updated = True

        # Check for bid price update
        if hasattr(ticker, 'bid') and ticker.bid is not None:
            bid_val = float(ticker.bid)
            if bid_val > 0 and bid_val != self._bid_price:
                self._bid_price = bid_val
                updated = True

        # Check for ask price update
        if hasattr(ticker, 'ask') and ticker.ask is not None:
            ask_val = float(ticker.ask)
            if ask_val > 0 and ask_val != self._ask_price:
                self._ask_price = ask_val
                updated = True

        # Notify callback if any value was updated
        if updated and self._has_valid_data():
            asyncio.create_task(self._notify_update())

    def _has_valid_data(self) -> bool:
        """Check if we have valid price data to send."""
        # Need at least last price or both bid and ask
        return self._last_price > 0 or (self._bid_price > 0 and self._ask_price > 0)

    async def _notify_update(self) -> None:
        """Notify callback of tick update."""
        if not self._on_tick_update or not self._current_symbol:
            return

        data = TickData(
            symbol=self._current_symbol,
            last_price=self._last_price,
            bid_price=self._bid_price,
            ask_price=self._ask_price,
            spread=self.spread,
        )

        await self._on_tick_update(data)

    def get_current_tick(self) -> TickData | None:
        """Get the current tick data snapshot."""
        if not self._current_symbol or not self._has_valid_data():
            return None

        return TickData(
            symbol=self._current_symbol,
            last_price=self._last_price,
            bid_price=self._bid_price,
            ask_price=self._ask_price,
            spread=self.spread,
        )


def serialize_tick_data(data: TickData) -> dict:
    """Serialize TickData to a dictionary for WebSocket transmission."""
    return {
        "type": "tick_update",
        "symbol": data.symbol,
        "last_price": data.last_price,
        "bid_price": data.bid_price,
        "ask_price": data.ask_price,
        "spread": data.spread,
    }
