"""Observability configuration settings.

Exported for convenience so callers can write::

    from backend.observability.config import observability_settings

Instead of::

    from backend.observability.config.settings import observability_settings
"""

from .settings import ObservabilitySettings, observability_settings

__all__ = [
    "ObservabilitySettings",
    "observability_settings",
]
