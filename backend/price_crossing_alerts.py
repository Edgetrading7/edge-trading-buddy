"""
Price Crossing Alerts Module

Detects when price crosses key trading levels:
- Stop Loss (downward crossing)
- 1:1 Target (upward crossing)
- 1:2 Target (upward crossing)
- $0.18 Target (upward crossing)

Uses hysteresis to prevent spam alerts when price hovers near levels.
Each alert fires once per crossing and resets when price moves back significantly.
"""

from dataclasses import dataclass, field
from enum import Enum
from typing import Callable, Awaitable


class AlertLevel(Enum):
    """Price alert levels."""
    STOP_LOSS = "stop_loss"
    TARGET_1_1 = "target_1_1"
    TARGET_1_2 = "target_1_2"
    TARGET_018 = "target_018"


class CrossDirection(Enum):
    """Direction of price crossing."""
    UP = "up"
    DOWN = "down"


@dataclass
class PriceLevelConfig:
    """Configuration for a price level to monitor."""
    stop_loss: float = 0.0
    actual_entry: float = 0.0
    risk_per_share: float = 0.0  # Entry - Stop Loss


@dataclass
class PriceCrossingAlert:
    """Alert data for a price crossing event."""
    symbol: str
    level: AlertLevel
    level_price: float
    current_price: float
    direction: CrossDirection
    message: str


@dataclass
class LevelState:
    """Tracks the state of a price level for crossing detection."""
    last_price: float = 0.0
    crossed: bool = False
    cross_price: float = 0.0  # Price at which crossing occurred


@dataclass
class PriceCrossingConfig:
    """Configuration for price crossing detection."""
    # Hysteresis threshold: price must move this far (as ratio of level)
    # back from a crossed level to reset the alert
    hysteresis_ratio: float = 0.01  # 1% of the price level


class PriceCrossingDetector:
    """
    Detects price crossings of key trading levels.

    Monitors:
    - Stop Loss: alerts when price crosses BELOW the stop loss level
    - 1:1 Target: alerts when price crosses ABOVE target
    - 1:2 Target: alerts when price crosses ABOVE target
    - $0.18 Target: alerts when price crosses ABOVE target (entry + $0.18)

    Uses hysteresis to prevent spam:
    - Alert fires once when price crosses a level
    - Alert resets only when price moves back significantly (hysteresis)
    """

    def __init__(
        self,
        on_alert: Callable[[PriceCrossingAlert], Awaitable[None]] | None = None,
        config: PriceCrossingConfig | None = None,
    ) -> None:
        self._on_alert = on_alert
        self._config = config or PriceCrossingConfig()
        self._symbol: str | None = None
        self._is_tracking = False

        # Price level configuration
        self._levels = PriceLevelConfig()

        # State tracking for each level
        self._state: dict[AlertLevel, LevelState] = {
            AlertLevel.STOP_LOSS: LevelState(),
            AlertLevel.TARGET_1_1: LevelState(),
            AlertLevel.TARGET_1_2: LevelState(),
            AlertLevel.TARGET_018: LevelState(),
        }

    def start_tracking(self, symbol: str) -> None:
        """Start tracking price crossings for a symbol."""
        self._symbol = symbol
        self._is_tracking = True
        self._reset_all_states()

    def stop_tracking(self) -> None:
        """Stop tracking price crossings."""
        self._is_tracking = False
        self._symbol = None
        self._levels = PriceLevelConfig()
        self._reset_all_states()

    def update_levels(
        self,
        stop_loss: float,
        actual_entry: float,
        risk_per_share: float,
    ) -> None:
        """Update the price levels to monitor."""
        self._levels = PriceLevelConfig(
            stop_loss=stop_loss,
            actual_entry=actual_entry,
            risk_per_share=risk_per_share,
        )
        # Reset states when levels change to avoid false alerts
        self._reset_all_states()

    def _reset_all_states(self) -> None:
        """Reset all level states."""
        for level in self._state:
            self._state[level] = LevelState()

    def _get_target_price(self, level: AlertLevel) -> float:
        """Get the price for a target level."""
        if level == AlertLevel.STOP_LOSS:
            return self._levels.stop_loss
        elif level == AlertLevel.TARGET_1_1:
            if self._levels.risk_per_share > 0:
                return self._levels.actual_entry + self._levels.risk_per_share
        elif level == AlertLevel.TARGET_1_2:
            if self._levels.risk_per_share > 0:
                return self._levels.actual_entry + (self._levels.risk_per_share * 2)
        elif level == AlertLevel.TARGET_018:
            if self._levels.actual_entry > 0:
                return self._levels.actual_entry + 0.18
        return 0.0

    def _get_level_message(self, level: AlertLevel, price: float) -> str:
        """Get the message for a level crossing alert."""
        messages = {
            AlertLevel.STOP_LOSS: f"STOP LOSS CROSSED at ${price:.2f}",
            AlertLevel.TARGET_1_1: f"1:1 TARGET HIT at ${price:.2f}",
            AlertLevel.TARGET_1_2: f"1:2 TARGET HIT at ${price:.2f}",
            AlertLevel.TARGET_018: f"$0.18 TARGET HIT at ${price:.2f}",
        }
        return messages.get(level, f"Level crossed at ${price:.2f}")

    def _check_hysteresis_reset(
        self, level: AlertLevel, current_price: float, level_price: float
    ) -> bool:
        """
        Check if the alert should be reset based on hysteresis.

        For stop loss (down crossing): reset when price rises enough above stop
        For targets (up crossing): reset when price falls enough below target
        """
        state = self._state[level]
        if not state.crossed:
            return False

        hysteresis_amount = level_price * self._config.hysteresis_ratio

        if level == AlertLevel.STOP_LOSS:
            # Reset if price rises above stop_loss + hysteresis
            return current_price > level_price + hysteresis_amount
        else:
            # Reset if price falls below target - hysteresis
            return current_price < level_price - hysteresis_amount

    def _check_crossing(
        self, level: AlertLevel, current_price: float, level_price: float
    ) -> PriceCrossingAlert | None:
        """Check if price has crossed a level and generate alert if needed."""
        if level_price <= 0:
            return None

        state = self._state[level]

        # Check if we should reset due to hysteresis
        if self._check_hysteresis_reset(level, current_price, level_price):
            state.crossed = False
            state.cross_price = 0.0

        # If already crossed and not reset, no new alert
        if state.crossed:
            state.last_price = current_price
            return None

        # Check for new crossing
        alert = None

        if level == AlertLevel.STOP_LOSS:
            # Stop loss: alert on downward crossing
            if state.last_price > 0 and state.last_price >= level_price and current_price < level_price:
                state.crossed = True
                state.cross_price = current_price
                alert = PriceCrossingAlert(
                    symbol=self._symbol or "",
                    level=level,
                    level_price=level_price,
                    current_price=current_price,
                    direction=CrossDirection.DOWN,
                    message=self._get_level_message(level, current_price),
                )
        else:
            # Targets: alert on upward crossing
            if state.last_price > 0 and state.last_price <= level_price and current_price > level_price:
                state.crossed = True
                state.cross_price = current_price
                alert = PriceCrossingAlert(
                    symbol=self._symbol or "",
                    level=level,
                    level_price=level_price,
                    current_price=current_price,
                    direction=CrossDirection.UP,
                    message=self._get_level_message(level, current_price),
                )

        state.last_price = current_price
        return alert

    async def check_price(self, current_price: float) -> list[PriceCrossingAlert]:
        """
        Check if current price has crossed any monitored levels.

        Args:
            current_price: The current market price.

        Returns:
            List of alerts for any levels that were crossed.
        """
        if not self._is_tracking or not self._symbol:
            return []

        alerts: list[PriceCrossingAlert] = []

        # Check each level
        for level in AlertLevel:
            level_price = self._get_target_price(level)
            alert = self._check_crossing(level, current_price, level_price)
            if alert:
                alerts.append(alert)
                if self._on_alert:
                    await self._on_alert(alert)

        return alerts

    def get_level_states(self) -> dict[str, dict]:
        """Get the current state of all levels for debugging/display."""
        return {
            level.value: {
                "price": self._get_target_price(level),
                "crossed": self._state[level].crossed,
                "last_price": self._state[level].last_price,
            }
            for level in AlertLevel
        }


def serialize_price_crossing_alert(alert: PriceCrossingAlert) -> dict:
    """Serialize a PriceCrossingAlert to a JSON-compatible dictionary."""
    return {
        "type": "price_crossing_alert",
        "symbol": alert.symbol,
        "level": alert.level.value,
        "level_price": alert.level_price,
        "current_price": alert.current_price,
        "direction": alert.direction.value,
        "message": alert.message,
    }
