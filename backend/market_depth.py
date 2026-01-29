"""
Market Depth (Level 2) Data Stream for Edge Trading Buddy
Handles IBKR market depth subscriptions and streams updates to frontend
"""

import asyncio
from dataclasses import dataclass, field
from typing import Callable, Awaitable

from asyncio_compat import ensure_event_loop

ensure_event_loop()

from ib_insync import IB, Contract, Ticker


@dataclass
class Level2Entry:
    """Single level 2 entry (bid or ask)."""
    price: float
    size: int
    market_maker: str = ""


@dataclass
class MarketDepthData:
    """Market depth snapshot with all bid/ask levels."""
    symbol: str
    bid_levels: list[Level2Entry] = field(default_factory=list)
    ask_levels: list[Level2Entry] = field(default_factory=list)
    deep_bid_levels: list[Level2Entry] = field(default_factory=list)
    deep_ask_levels: list[Level2Entry] = field(default_factory=list)


class MarketDepthManager:
    """
    Manages IBKR market depth subscriptions.

    Features:
    - Subscribes to market depth (Level 2) data for a symbol
    - Configurable number of rows (for main ladder and depth scanner)
    - Parses updateMktDepthL2 callbacks into structured data
    - Streams updates to frontend via callback
    - Handles symbol changes (unsubscribe old, subscribe new)
    """

    def __init__(
        self,
        ib: IB,
        on_depth_update: Callable[[MarketDepthData], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the market depth manager.

        Args:
            ib: Connected ib_insync IB instance
            on_depth_update: Async callback for depth updates
        """
        self._ib = ib
        self._on_depth_update = on_depth_update

        self._current_symbol: str | None = None
        self._current_contract: Contract | None = None
        self._main_ticker: Ticker | None = None
        self._deep_ticker: Ticker | None = None

        # Main ladder settings (default 15 levels each side)
        self._main_num_rows = 15
        # Deep scanner settings (default 50 levels each side)
        self._deep_num_rows = 50

        # Internal bid/ask storage
        # Format: {price: Level2Entry}
        self._main_bids: dict[float, Level2Entry] = {}
        self._main_asks: dict[float, Level2Entry] = {}
        self._deep_bids: dict[float, Level2Entry] = {}
        self._deep_asks: dict[float, Level2Entry] = {}

    @property
    def current_symbol(self) -> str | None:
        """Get the currently subscribed symbol."""
        return self._current_symbol

    @property
    def is_subscribed(self) -> bool:
        """Check if currently subscribed to market depth."""
        return self._main_ticker is not None

    def _create_stock_contract(self, symbol: str) -> Contract:
        """Create a stock contract for the given symbol."""
        contract = Contract()
        contract.symbol = symbol.upper()
        contract.secType = "STK"
        contract.exchange = "SMART"
        contract.currency = "USD"
        return contract

    async def request_market_depth(
        self,
        symbol: str,
        main_num_rows: int = 15,
        deep_num_rows: int = 50,
    ) -> bool:
        """
        Request market depth data for a symbol.

        Args:
            symbol: Stock symbol to subscribe to
            main_num_rows: Number of rows for main ladder (default 15)
            deep_num_rows: Number of rows for depth scanner (default 50)

        Returns:
            True if subscription successful, False otherwise
        """
        # If already subscribed to a different symbol, unsubscribe first
        if self._current_symbol and self._current_symbol != symbol.upper():
            await self.cancel_market_depth()

        self._main_num_rows = main_num_rows
        self._deep_num_rows = deep_num_rows

        try:
            # Create contract
            self._current_contract = self._create_stock_contract(symbol)
            self._current_symbol = symbol.upper()

            # Clear existing data
            self._main_bids.clear()
            self._main_asks.clear()
            self._deep_bids.clear()
            self._deep_asks.clear()

            # Request market depth for main ladder
            self._main_ticker = self._ib.reqMktDepth(
                self._current_contract,
                numRows=main_num_rows,
                isSmartDepth=True,
            )

            # Request deeper market depth for depth scanner
            # Note: Some exchanges may not support requesting more rows
            # than available - we handle this gracefully
            if deep_num_rows > main_num_rows:
                self._deep_ticker = self._ib.reqMktDepth(
                    self._current_contract,
                    numRows=deep_num_rows,
                    isSmartDepth=True,
                )

            # Set up event handlers
            if self._main_ticker:
                self._main_ticker.updateEvent += self._on_main_depth_update

            if self._deep_ticker:
                self._deep_ticker.updateEvent += self._on_deep_depth_update

            return True

        except Exception:
            self._current_symbol = None
            self._current_contract = None
            return False

    async def cancel_market_depth(self) -> None:
        """Cancel market depth subscription for current symbol."""
        # Remove event handlers
        if self._main_ticker:
            try:
                self._main_ticker.updateEvent -= self._on_main_depth_update
                self._ib.cancelMktDepth(self._current_contract, isSmartDepth=True)
            except Exception:
                pass
            self._main_ticker = None

        if self._deep_ticker:
            try:
                self._deep_ticker.updateEvent -= self._on_deep_depth_update
                self._ib.cancelMktDepth(self._current_contract, isSmartDepth=True)
            except Exception:
                pass
            self._deep_ticker = None

        # Clear state
        self._current_symbol = None
        self._current_contract = None
        self._main_bids.clear()
        self._main_asks.clear()
        self._deep_bids.clear()
        self._deep_asks.clear()

    def _on_main_depth_update(self, ticker: Ticker) -> None:
        """
        Handle main ladder depth updates.

        ib_insync provides the current state in ticker.domBids and ticker.domAsks.
        Each is a list of DOMLevel objects with price, size, and marketMaker.
        """
        # Process bids
        self._main_bids.clear()
        for level in ticker.domBids:
            if level.price > 0 and level.size > 0:
                self._main_bids[level.price] = Level2Entry(
                    price=level.price,
                    size=level.size,
                    market_maker=getattr(level, 'marketMaker', ''),
                )

        # Process asks
        self._main_asks.clear()
        for level in ticker.domAsks:
            if level.price > 0 and level.size > 0:
                self._main_asks[level.price] = Level2Entry(
                    price=level.price,
                    size=level.size,
                    market_maker=getattr(level, 'marketMaker', ''),
                )

        # Notify via callback
        asyncio.create_task(self._notify_update())

    def _on_deep_depth_update(self, ticker: Ticker) -> None:
        """Handle deep scanner depth updates."""
        # Process bids
        self._deep_bids.clear()
        for level in ticker.domBids:
            if level.price > 0 and level.size > 0:
                self._deep_bids[level.price] = Level2Entry(
                    price=level.price,
                    size=level.size,
                    market_maker=getattr(level, 'marketMaker', ''),
                )

        # Process asks
        self._deep_asks.clear()
        for level in ticker.domAsks:
            if level.price > 0 and level.size > 0:
                self._deep_asks[level.price] = Level2Entry(
                    price=level.price,
                    size=level.size,
                    market_maker=getattr(level, 'marketMaker', ''),
                )

        # Notify via callback (if we're only using deep, not main)
        if not self._main_ticker:
            asyncio.create_task(self._notify_update())

    async def _notify_update(self) -> None:
        """Notify callback of depth update."""
        if not self._on_depth_update or not self._current_symbol:
            return

        # Sort bids descending by price (highest first = closest to spread)
        sorted_main_bids = sorted(
            self._main_bids.values(),
            key=lambda x: x.price,
            reverse=True,
        )

        # Sort asks ascending by price (lowest first = closest to spread)
        sorted_main_asks = sorted(
            self._main_asks.values(),
            key=lambda x: x.price,
        )

        # Sort deep levels similarly
        sorted_deep_bids = sorted(
            self._deep_bids.values(),
            key=lambda x: x.price,
            reverse=True,
        )
        sorted_deep_asks = sorted(
            self._deep_asks.values(),
            key=lambda x: x.price,
        )

        # Use deep levels if available, otherwise use main for deep
        deep_bids = sorted_deep_bids if sorted_deep_bids else sorted_main_bids
        deep_asks = sorted_deep_asks if sorted_deep_asks else sorted_main_asks

        data = MarketDepthData(
            symbol=self._current_symbol,
            bid_levels=sorted_main_bids[:self._main_num_rows],
            ask_levels=sorted_main_asks[:self._main_num_rows],
            deep_bid_levels=deep_bids[:self._deep_num_rows],
            deep_ask_levels=deep_asks[:self._deep_num_rows],
        )

        await self._on_depth_update(data)

    def get_current_snapshot(self) -> MarketDepthData | None:
        """Get the current market depth snapshot."""
        if not self._current_symbol:
            return None

        sorted_main_bids = sorted(
            self._main_bids.values(),
            key=lambda x: x.price,
            reverse=True,
        )
        sorted_main_asks = sorted(
            self._main_asks.values(),
            key=lambda x: x.price,
        )
        sorted_deep_bids = sorted(
            self._deep_bids.values(),
            key=lambda x: x.price,
            reverse=True,
        )
        sorted_deep_asks = sorted(
            self._deep_asks.values(),
            key=lambda x: x.price,
        )

        deep_bids = sorted_deep_bids if sorted_deep_bids else sorted_main_bids
        deep_asks = sorted_deep_asks if sorted_deep_asks else sorted_main_asks

        return MarketDepthData(
            symbol=self._current_symbol,
            bid_levels=sorted_main_bids[:self._main_num_rows],
            ask_levels=sorted_main_asks[:self._main_num_rows],
            deep_bid_levels=deep_bids[:self._deep_num_rows],
            deep_ask_levels=deep_asks[:self._deep_num_rows],
        )


def serialize_level2_entry(entry: Level2Entry) -> dict:
    """Serialize a Level2Entry to a dictionary for JSON."""
    return {
        "price": entry.price,
        "size": entry.size,
    }


def serialize_market_depth(data: MarketDepthData) -> dict:
    """Serialize MarketDepthData to a dictionary for WebSocket transmission."""
    return {
        "type": "market_depth",
        "symbol": data.symbol,
        "bid_levels": [serialize_level2_entry(e) for e in data.bid_levels],
        "ask_levels": [serialize_level2_entry(e) for e in data.ask_levels],
        "deep_bid_levels": [serialize_level2_entry(e) for e in data.deep_bid_levels],
        "deep_ask_levels": [serialize_level2_entry(e) for e in data.deep_ask_levels],
    }
