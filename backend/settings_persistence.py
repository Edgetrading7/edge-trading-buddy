"""
Settings Persistence Module for Edge Trading Buddy.

Persists user settings to a local JSON file so they survive between sessions.
Settings include: capital, alert thresholds, ATR configuration, and ladder levels.
"""

import json
import os
from dataclasses import dataclass, field, asdict
from typing import Any


# Default settings file location
SETTINGS_FILE = os.path.join(os.path.dirname(__file__), "user_settings.json")


@dataclass
class UserSettings:
    """User settings that persist between sessions."""

    # Capital for position sizing
    capital: float = 10000.0

    # ATR configuration
    atr_interval: str = "5m"
    atr_periods: int = 10

    # Large order detection thresholds
    large_order_threshold: int = 10000
    huge_order_threshold: int = 20000

    # Iceberg (stacked wall) detection parameters
    iceberg_min_levels: int = 3
    iceberg_growth_ratio: float = 1.5
    iceberg_min_volume: int = 5000

    # Momentum velocity thresholds for chevron display
    momentum_threshold_1: float = 1.0
    momentum_threshold_2: float = 3.0
    momentum_threshold_3: float = 5.0

    # Ladder display configuration
    main_ladder_levels: int = 15
    depth_scanner_levels: int = 50


class SettingsPersistence:
    """Manages loading and saving of user settings."""

    def __init__(self, settings_file: str = SETTINGS_FILE) -> None:
        self._settings_file = settings_file
        self._settings = UserSettings()
        self._load()

    def _load(self) -> None:
        """Load settings from the JSON file."""
        if os.path.exists(self._settings_file):
            try:
                with open(self._settings_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self._settings = UserSettings(
                        capital=data.get("capital", 10000.0),
                        atr_interval=data.get("atr_interval", "5m"),
                        atr_periods=data.get("atr_periods", 10),
                        large_order_threshold=data.get("large_order_threshold", 10000),
                        huge_order_threshold=data.get("huge_order_threshold", 20000),
                        iceberg_min_levels=data.get("iceberg_min_levels", 3),
                        iceberg_growth_ratio=data.get("iceberg_growth_ratio", 1.5),
                        iceberg_min_volume=data.get("iceberg_min_volume", 5000),
                        momentum_threshold_1=data.get("momentum_threshold_1", 1.0),
                        momentum_threshold_2=data.get("momentum_threshold_2", 3.0),
                        momentum_threshold_3=data.get("momentum_threshold_3", 5.0),
                        main_ladder_levels=data.get("main_ladder_levels", 15),
                        depth_scanner_levels=data.get("depth_scanner_levels", 50),
                    )
            except (json.JSONDecodeError, IOError):
                # If file is corrupted or unreadable, use defaults
                self._settings = UserSettings()

    def _save(self) -> None:
        """Save settings to the JSON file."""
        try:
            with open(self._settings_file, "w", encoding="utf-8") as f:
                json.dump(asdict(self._settings), f, indent=2)
        except IOError:
            # If we can't write, silently fail (settings will be in memory only)
            pass

    @property
    def settings(self) -> UserSettings:
        """Get the current settings."""
        return self._settings

    def update_capital(self, capital: float) -> None:
        """Update capital and persist."""
        self._settings.capital = capital
        self._save()

    def update_atr_config(self, interval: str, periods: int) -> None:
        """Update ATR configuration and persist."""
        self._settings.atr_interval = interval
        self._settings.atr_periods = periods
        self._save()

    def update_large_order_thresholds(
        self, large_threshold: int, huge_threshold: int
    ) -> None:
        """Update large order detection thresholds and persist."""
        self._settings.large_order_threshold = large_threshold
        self._settings.huge_order_threshold = huge_threshold
        self._save()

    def update_iceberg_config(
        self, min_levels: int, growth_ratio: float, min_volume: int
    ) -> None:
        """Update iceberg detection parameters and persist."""
        self._settings.iceberg_min_levels = min_levels
        self._settings.iceberg_growth_ratio = growth_ratio
        self._settings.iceberg_min_volume = min_volume
        self._save()

    def update_momentum_thresholds(
        self, threshold1: float, threshold2: float, threshold3: float
    ) -> None:
        """Update momentum velocity thresholds and persist."""
        self._settings.momentum_threshold_1 = threshold1
        self._settings.momentum_threshold_2 = threshold2
        self._settings.momentum_threshold_3 = threshold3
        self._save()

    def update_ladder_levels(self, main_levels: int, depth_levels: int) -> None:
        """Update ladder display configuration and persist."""
        self._settings.main_ladder_levels = main_levels
        self._settings.depth_scanner_levels = depth_levels
        self._save()

    def get_all_settings(self) -> dict[str, Any]:
        """Get all settings as a dictionary for WebSocket transmission."""
        return {
            "type": "settings",
            **asdict(self._settings),
        }


# Global settings instance
_settings_persistence: SettingsPersistence | None = None


def get_settings_persistence() -> SettingsPersistence:
    """Get the global settings persistence instance."""
    global _settings_persistence
    if _settings_persistence is None:
        _settings_persistence = SettingsPersistence()
    return _settings_persistence


def serialize_settings(settings: UserSettings) -> dict[str, Any]:
    """Serialize settings to a JSON-compatible dictionary."""
    return {
        "type": "settings",
        **asdict(settings),
    }
