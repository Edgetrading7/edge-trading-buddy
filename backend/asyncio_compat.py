"""Asyncio compatibility helpers for Python 3.14+."""

from __future__ import annotations

import asyncio


def ensure_event_loop() -> None:
    """Ensure a current-thread event loop exists for import-time consumers."""
    try:
        policy = asyncio.get_event_loop_policy()
        try:
            policy.get_event_loop()
            return
        except RuntimeError:
            loop = asyncio.new_event_loop()
            policy.set_event_loop(loop)
            asyncio.set_event_loop(loop)
    except Exception:
        # Last-resort fallback if policy access behaves unexpectedly.
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
