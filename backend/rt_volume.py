"""
RT Volume (Tick Type 233) Handler for Edge Trading Buddy
Extracts VWAP from RT Volume tick data from IBKR
"""

import asyncio
from dataclasses import dataclass
from typing import Callable, Awaitable

from asyncio_compat import ensure_event_loop

ensure_event_loop()

from ib_insync import IB, Contract, Ticker


@dataclass
class VwapData:
    """VWAP data extracted from RT Volume."""
    symbol: str
    vwap: float
    last_price: float | None = None
    last_size: int | None = None
    total_volume: int | None = None


class RTVolumeManager:
    """
    Manages IBKR RT Volume (tick type 233) subscriptions to extract VWAP.

    RT Volume format: 'price;size;time;totalvol;VWAP;singleMM'
    - price: Last trade price
    - size: Last trade size
    - time: Trade timestamp (milliseconds)
    - totalvol: Total volume for the day
    - VWAP: Volume Weighted Average Price (this is what we need)
    - singleMM: Single market maker flag

    Features:
    - Subscribes to RT Volume (tick 233) for a symbol
    - Parses RT Volume string to extract VWAP
    - Streams VWAP updates to frontend via callback
    - Handles parsing errors gracefully
    """

    def __init__(
        self,
        ib: IB,
        on_vwap_update: Callable[[VwapData], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the RT Volume manager.

        Args:
            ib: Connected ib_insync IB instance
            on_vwap_update: Async callback for VWAP updates
        """
        self._ib = ib
        self._on_vwap_update = on_vwap_update

        self._current_symbol: str | None = None
        self._current_contract: Contract | None = None
        self._ticker: Ticker | None = None

        # Store latest VWAP value
        self._latest_vwap: float = 0.0
        self._latest_price: float | None = None
        self._latest_size: int | None = None
        self._latest_volume: int | None = None

    @property
    def current_symbol(self) -> str | None:
        """Get the currently subscribed symbol."""
        return self._current_symbol

    @property
    def is_subscribed(self) -> bool:
        """Check if currently subscribed to RT Volume."""
        return self._ticker is not None

    @property
    def latest_vwap(self) -> float:
        """Get the latest VWAP value."""
        return self._latest_vwap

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
        Subscribe to RT Volume data for a symbol.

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
            self._latest_vwap = 0.0
            self._latest_price = None
            self._latest_size = None
            self._latest_volume = None

            # Request market data with RT Volume (tick type 233)
            # genericTickList "233" requests RT Volume data
            self._ticker = self._ib.reqMktData(
                self._current_contract,
                genericTickList="233",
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
        """Unsubscribe from RT Volume data."""
        if self._ticker:
            try:
                self._ticker.updateEvent -= self._on_ticker_update
                self._ib.cancelMktData(self._current_contract)
            except Exception:
                pass
            self._ticker = None

        self._current_symbol = None
        self._current_contract = None
        self._latest_vwap = 0.0
        self._latest_price = None
        self._latest_size = None
        self._latest_volume = None

    def _on_ticker_update(self, ticker: Ticker) -> None:
        """
        Handle ticker updates and extract RT Volume data.

        The RT Volume is delivered as a string in the ticker.rtVolume attribute.
        Format: 'price;size;time;totalvol;VWAP;singleMM'
        """
        # Check for RT Volume data
        rt_volume_str = getattr(ticker, 'rtVolume', None)

        if rt_volume_str and isinstance(rt_volume_str, str):
            parsed = self._parse_rt_volume(rt_volume_str)
            if parsed:
                self._latest_vwap = parsed['vwap']
                self._latest_price = parsed.get('price')
                self._latest_size = parsed.get('size')
                self._latest_volume = parsed.get('total_volume')

                # Notify callback
                asyncio.create_task(self._notify_update())

    def _parse_rt_volume(self, rt_volume_str: str) -> dict | None:
        """
        Parse RT Volume string and extract components.

        Args:
            rt_volume_str: RT Volume string in format 'price;size;time;totalvol;VWAP;singleMM'

        Returns:
            Dictionary with parsed components, or None if parsing fails
        """
        try:
            parts = rt_volume_str.split(';')

            # Need at least 5 parts to get VWAP (index 4)
            if len(parts) < 5:
                return None

            result: dict = {}

            # Parse price (index 0)
            if parts[0]:
                try:
                    result['price'] = float(parts[0])
                except (ValueError, TypeError):
                    pass

            # Parse size (index 1)
            if parts[1]:
                try:
                    result['size'] = int(float(parts[1]))
                except (ValueError, TypeError):
                    pass

            # Parse total volume (index 3)
            if parts[3]:
                try:
                    result['total_volume'] = int(float(parts[3]))
                except (ValueError, TypeError):
                    pass

            # Parse VWAP (index 4) - this is the key value
            if parts[4]:
                try:
                    vwap = float(parts[4])
                    if vwap > 0:
                        result['vwap'] = vwap
                    else:
                        return None  # Invalid VWAP
                except (ValueError, TypeError):
                    return None  # VWAP is required

            else:
                return None  # No VWAP value

            return result

        except Exception:
            # Handle any unexpected parsing errors gracefully
            return None

    async def _notify_update(self) -> None:
        """Notify callback of VWAP update."""
        if not self._on_vwap_update or not self._current_symbol:
            return

        data = VwapData(
            symbol=self._current_symbol,
            vwap=self._latest_vwap,
            last_price=self._latest_price,
            last_size=self._latest_size,
            total_volume=self._latest_volume,
        )

        await self._on_vwap_update(data)

    def get_current_vwap(self) -> VwapData | None:
        """Get the current VWAP data snapshot."""
        if not self._current_symbol or self._latest_vwap <= 0:
            return None

        return VwapData(
            symbol=self._current_symbol,
            vwap=self._latest_vwap,
            last_price=self._latest_price,
            last_size=self._latest_size,
            total_volume=self._latest_volume,
        )


def serialize_vwap_data(data: VwapData) -> dict:
    """Serialize VwapData to a dictionary for WebSocket transmission."""
    result: dict = {
        "type": "vwap_update",
        "symbol": data.symbol,
        "vwap": data.vwap,
    }

    if data.last_price is not None:
        result["last_price"] = data.last_price

    if data.last_size is not None:
        result["last_size"] = data.last_size

    if data.total_volume is not None:
        result["total_volume"] = data.total_volume

    return result
