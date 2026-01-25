"""
Edge Trading Buddy - FastAPI Backend
Real-time trading dashboard for Gap and Go momentum trading
"""

import asyncio
import json
import time
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from mock_data import (
    MockDataGenerator,
    MockMarketData,
    Level2Entry,
    is_mock_mode_enabled,
)

app = FastAPI(
    title="Edge Trading Buddy",
    description="Real-time trading dashboard backend for Gap and Go momentum trading",
    version="0.1.0"
)

# Configure CORS for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WebSocket connection manager
class ConnectionManager:
    """Manages WebSocket connections and message broadcasting."""

    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []
        self._tracking_symbol: str | None = None
        self._is_tracking: bool = False
        self._mock_generator: MockDataGenerator | None = None

    async def connect(self, websocket: WebSocket) -> None:
        """Accept and register a new WebSocket connection."""
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove a WebSocket connection."""
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def send_personal_message(
        self, message: dict[str, Any], websocket: WebSocket
    ) -> None:
        """Send a message to a specific WebSocket connection."""
        await websocket.send_json(message)

    async def broadcast(self, message: dict[str, Any]) -> None:
        """Broadcast a message to all connected clients."""
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                pass

    def start_tracking(self, symbol: str) -> None:
        """Start tracking a symbol."""
        self._tracking_symbol = symbol.upper()
        self._is_tracking = True
        if is_mock_mode_enabled():
            self._mock_generator = MockDataGenerator()
            self._mock_generator.set_base_price(5.00)

    def stop_tracking(self) -> None:
        """Stop tracking."""
        self._is_tracking = False
        self._tracking_symbol = None
        self._mock_generator = None

    @property
    def is_tracking(self) -> bool:
        """Check if tracking is active."""
        return self._is_tracking

    @property
    def tracking_symbol(self) -> str | None:
        """Get the currently tracked symbol."""
        return self._tracking_symbol

    def generate_market_data(self) -> dict[str, Any] | None:
        """Generate market data snapshot."""
        if not self._is_tracking or not self._tracking_symbol:
            return None

        if is_mock_mode_enabled() and self._mock_generator:
            snapshot = self._mock_generator.generate_snapshot(self._tracking_symbol)
            return _serialize_market_data(snapshot)

        return None


def _serialize_level2_entry(entry: Level2Entry) -> dict[str, Any]:
    """Serialize a Level2Entry to a dictionary."""
    return {"price": entry.price, "size": entry.size}


def _serialize_market_data(data: MockMarketData) -> dict[str, Any]:
    """Serialize MockMarketData to a JSON-compatible dictionary."""
    return {
        "type": "market_data",
        "symbol": data.symbol,
        "timestamp": data.timestamp,
        "current_price": data.current_price,
        "bid_price": data.bid_price,
        "ask_price": data.ask_price,
        "spread": data.spread,
        "momentum": {
            "direction": data.momentum_direction,
            "strength": data.momentum_strength,
        },
        "bid_levels": [_serialize_level2_entry(lvl) for lvl in data.bid_levels],
        "ask_levels": [_serialize_level2_entry(lvl) for lvl in data.ask_levels],
        "deep_bid_levels": [_serialize_level2_entry(lvl) for lvl in data.deep_bid_levels],
        "deep_ask_levels": [_serialize_level2_entry(lvl) for lvl in data.deep_ask_levels],
        "indicators": {
            "vwap": data.vwap,
            "atr": data.atr,
            "ema9": data.ema9,
            "ema20": data.ema20,
            "first_15m_open": data.first_15m_open,
            "first_15m_close": data.first_15m_close,
        },
    }


manager = ConnectionManager()


# Message types for WebSocket communication
# Outbound (server -> client):
#   - connection_status: { type: "connection_status", status: "connected" | "disconnected", mock_mode: bool }
#   - market_data: { type: "market_data", ... (full market data snapshot) }
#   - pong: { type: "pong", timestamp: number }
#   - error: { type: "error", message: string }
#   - tracking_status: { type: "tracking_status", tracking: bool, symbol: string | null }
#
# Inbound (client -> server):
#   - ping: { type: "ping", timestamp: number }
#   - start_tracking: { type: "start_tracking", symbol: string }
#   - stop_tracking: { type: "stop_tracking" }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """WebSocket endpoint for real-time data streaming."""
    await manager.connect(websocket)

    # Send initial connection status
    await manager.send_personal_message(
        {
            "type": "connection_status",
            "status": "connected",
            "mock_mode": is_mock_mode_enabled(),
        },
        websocket,
    )

    # Start background task for streaming data
    stream_task: asyncio.Task[None] | None = None

    async def stream_data() -> None:
        """Background task to stream market data."""
        while True:
            if manager.is_tracking:
                data = manager.generate_market_data()
                if data:
                    await manager.send_personal_message(data, websocket)
            await asyncio.sleep(1.0)  # Update every second

    try:
        stream_task = asyncio.create_task(stream_data())

        while True:
            # Receive and process messages from client
            try:
                raw_data = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=30.0  # 30 second timeout for heartbeat
                )
                message = json.loads(raw_data)
                msg_type = message.get("type")

                if msg_type == "ping":
                    # Respond to ping with pong (heartbeat)
                    await manager.send_personal_message(
                        {"type": "pong", "timestamp": time.time()},
                        websocket,
                    )

                elif msg_type == "start_tracking":
                    symbol = message.get("symbol", "").upper()
                    if symbol:
                        manager.start_tracking(symbol)
                        await manager.send_personal_message(
                            {
                                "type": "tracking_status",
                                "tracking": True,
                                "symbol": symbol,
                            },
                            websocket,
                        )

                elif msg_type == "stop_tracking":
                    manager.stop_tracking()
                    await manager.send_personal_message(
                        {
                            "type": "tracking_status",
                            "tracking": False,
                            "symbol": None,
                        },
                        websocket,
                    )

            except asyncio.TimeoutError:
                # Send a ping to keep connection alive
                await manager.send_personal_message(
                    {"type": "ping", "timestamp": time.time()},
                    websocket,
                )

    except WebSocketDisconnect:
        manager.disconnect(websocket)
        if stream_task:
            stream_task.cancel()
    except Exception:
        manager.disconnect(websocket)
        if stream_task:
            stream_task.cancel()


@app.get("/")
async def root() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok", "message": "Edge Trading Buddy API"}


@app.get("/health")
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy"}
