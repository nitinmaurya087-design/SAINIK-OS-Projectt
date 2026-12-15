from abc import ABC, abstractmethod
from typing import Any

from app.config import settings


class GPSProvider(ABC):
    @abstractmethod
    def get_status(self) -> dict[str, Any]:
        """Return active GPS provider metadata (synthetic data only)."""


class SimulatorGPSProvider(GPSProvider):
    def get_status(self) -> dict[str, Any]:
        return {
            "provider": "simulator",
            "enabled": True,
            "mode": "synthetic_local",
            "description": "Default Python GPS simulator posting synthetic coordinates to /assets/{id}/position",
        }


class TraccarGPSProvider(GPSProvider):
    def __init__(self, url: str, enabled: bool = False):
        self.url = url
        self.enabled = enabled

    def get_status(self) -> dict[str, Any]:
        return {
            "provider": "traccar",
            "enabled": self.enabled,
            "configured": bool(self.url),
            "mode": "external_optional",
            "description": "Optional Traccar integration (disabled by default; synthetic demo data only)",
        }


def get_active_gps_provider() -> GPSProvider:
    if settings.TRACCAR_ENABLED and settings.TRACCAR_URL:
        return TraccarGPSProvider(url=settings.TRACCAR_URL, enabled=True)
    return SimulatorGPSProvider()
