"""
IBKR Connection Manager for Edge Trading Buddy
Handles TWS connection lifecycle with auto-reconnect and status broadcasting
"""

import asyncio
from dataclasses import dataclass
from enum import Enum
from typing import Awaitable, Callable, Any

from asyncio_compat import ensure_event_loop
from mock_data import is_mock_mode_enabled

ensure_event_loop()

if not is_mock_mode_enabled():
    from ib_insync import IB, Contract, util
else:
    IB = Any
    Contract = Any
    util = None


class ConnectionStatus(Enum):
    """Connection status states."""
    DISCONNECTED = "disconnected"
    CONNECTING = "connecting"
    CONNECTED = "connected"
    RECONNECTING = "reconnecting"
    ERROR = "error"


@dataclass
class ConnectionConfig:
    """Configuration for IBKR TWS connection."""
    host: str = "127.0.0.1"
    port: int = 7496  # TWS default port (7497 for paper trading)
    client_id: int = 1
    readonly: bool = True
    timeout: float = 10.0  # Connection timeout in seconds


class IBKRConnectionManager:
    """
    Manages IBKR TWS connection with auto-reconnect and status broadcasting.

    Features:
    - Connects to TWS on localhost:7496
    - Broadcasts connection status changes via callback
    - Auto-reconnects on connection loss with exponential backoff
    - Graceful disconnect on shutdown
    - Error message broadcasting
    """

    def __init__(
        self,
        config: ConnectionConfig | None = None,
        on_status_change: Callable[[ConnectionStatus, str | None], Awaitable[None]] | None = None,
        on_error: Callable[[str], Awaitable[None]] | None = None,
    ) -> None:
        """
        Initialize the IBKR connection manager.

        Args:
            config: Connection configuration (defaults to localhost:7496)
            on_status_change: Async callback for status changes
            on_error: Async callback for error messages
        """
        self.config = config or ConnectionConfig()
        self._on_status_change = on_status_change
        self._on_error = on_error

        self._ib: IB | None = None
        self._status = ConnectionStatus.DISCONNECTED
        self._reconnect_task: asyncio.Task[None] | None = None
        self._should_reconnect = True
        self._shutdown_event = asyncio.Event()

        # Exponential backoff settings
        self._base_delay = 2.0  # Initial delay in seconds
        self._max_delay = 30.0  # Maximum delay between retries
        self._current_delay = self._base_delay

    @property
    def status(self) -> ConnectionStatus:
        """Get current connection status."""
        return self._status

    @property
    def is_connected(self) -> bool:
        """Check if currently connected to TWS."""
        return self._ib is not None and self._ib.isConnected()

    @property
    def ib(self) -> IB | None:
        """Get the ib_insync IB instance for data subscriptions."""
        return self._ib

    async def _set_status(
        self, status: ConnectionStatus, message: str | None = None
    ) -> None:
        """Update status and notify callback."""
        self._status = status
        if self._on_status_change:
            await self._on_status_change(status, message)

    async def _notify_error(self, message: str) -> None:
        """Send error message to callback."""
        if self._on_error:
            await self._on_error(message)

    async def connect(self) -> bool:
        """
        Establish connection to TWS.

        Returns:
            True if connection successful, False otherwise
        """
        if self.is_connected:
            return True

        await self._set_status(ConnectionStatus.CONNECTING)

        try:
            self._ib = IB()

            # Set up disconnect callback for auto-reconnect
            self._ib.disconnectedEvent += self._on_disconnect

            # Connect with timeout
            await asyncio.wait_for(
                self._connect_async(),
                timeout=self.config.timeout
            )

            if self._ib.isConnected():
                await self._set_status(
                    ConnectionStatus.CONNECTED,
                    f"Connected to TWS on {self.config.host}:{self.config.port}"
                )
                self._reset_backoff()
                return True
            else:
                raise ConnectionError("Connection failed without error")

        except asyncio.TimeoutError:
            error_msg = (
                f"Connection timeout after {self.config.timeout}s. "
                f"Ensure TWS is running on {self.config.host}:{self.config.port}"
            )
            await self._set_status(ConnectionStatus.ERROR, error_msg)
            await self._notify_error(error_msg)
            return False

        except Exception as e:
            error_msg = f"Cannot connect to TWS on {self.config.host}:{self.config.port}: {str(e)}"
            await self._set_status(ConnectionStatus.ERROR, error_msg)
            await self._notify_error(error_msg)
            return False

    async def _connect_async(self) -> None:
        """Async wrapper for ib_insync connection."""
        # ib_insync uses its own event loop, so we need to run in executor
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: self._ib.connect(
                host=self.config.host,
                port=self.config.port,
                clientId=self.config.client_id,
                readonly=self.config.readonly,
            ) if self._ib else None
        )

    def _on_disconnect(self) -> None:
        """Handle disconnection event from TWS."""
        if self._should_reconnect and not self._shutdown_event.is_set():
            # Schedule reconnection
            asyncio.create_task(self._handle_disconnect())

    async def _handle_disconnect(self) -> None:
        """Handle disconnect and initiate reconnection."""
        await self._set_status(
            ConnectionStatus.DISCONNECTED,
            "Disconnected from TWS"
        )

        if self._should_reconnect:
            await self._start_reconnect()

    async def _start_reconnect(self) -> None:
        """Start reconnection with exponential backoff."""
        if self._reconnect_task and not self._reconnect_task.done():
            return  # Already reconnecting

        self._reconnect_task = asyncio.create_task(self._reconnect_loop())

    async def _reconnect_loop(self) -> None:
        """Reconnection loop with exponential backoff."""
        while self._should_reconnect and not self._shutdown_event.is_set():
            await self._set_status(
                ConnectionStatus.RECONNECTING,
                f"Reconnecting in {self._current_delay:.1f}s..."
            )

            # Wait with backoff
            try:
                await asyncio.wait_for(
                    self._shutdown_event.wait(),
                    timeout=self._current_delay
                )
                # Shutdown was signaled
                return
            except asyncio.TimeoutError:
                pass  # Timeout expired, try to reconnect

            # Attempt connection
            success = await self.connect()
            if success:
                return

            # Increase backoff delay
            self._current_delay = min(
                self._current_delay * 2,
                self._max_delay
            )

    def _reset_backoff(self) -> None:
        """Reset exponential backoff delay."""
        self._current_delay = self._base_delay

    async def disconnect(self) -> None:
        """Gracefully disconnect from TWS."""
        self._should_reconnect = False
        self._shutdown_event.set()

        # Cancel reconnection task if running
        if self._reconnect_task and not self._reconnect_task.done():
            self._reconnect_task.cancel()
            try:
                await self._reconnect_task
            except asyncio.CancelledError:
                pass

        # Disconnect from TWS
        if self._ib:
            try:
                self._ib.disconnectedEvent -= self._on_disconnect
                if self._ib.isConnected():
                    self._ib.disconnect()
            except Exception:
                pass  # Ignore errors during shutdown
            self._ib = None

        await self._set_status(
            ConnectionStatus.DISCONNECTED,
            "Gracefully disconnected from TWS"
        )

    async def shutdown(self) -> None:
        """Shutdown the connection manager (alias for disconnect)."""
        await self.disconnect()


# Module-level instance for convenience
_connection_manager: IBKRConnectionManager | None = None


def get_connection_manager() -> IBKRConnectionManager | None:
    """Get the current connection manager instance."""
    return _connection_manager


def create_connection_manager(
    config: ConnectionConfig | None = None,
    on_status_change: Callable[[ConnectionStatus, str | None], Awaitable[None]] | None = None,
    on_error: Callable[[str], Awaitable[None]] | None = None,
) -> IBKRConnectionManager:
    """
    Create and register a new connection manager.

    Args:
        config: Connection configuration
        on_status_change: Callback for status changes
        on_error: Callback for errors

    Returns:
        The created IBKRConnectionManager instance
    """
    global _connection_manager
    _connection_manager = IBKRConnectionManager(
        config=config,
        on_status_change=on_status_change,
        on_error=on_error,
    )
    return _connection_manager
