"""Centralized Langfuse client factory."""

import logging
from typing import Optional, Any
from langfuse import get_client

from backend.config import settings

logger = logging.getLogger(__name__)


class LangfuseClientFactory:
    """Factory class for managing Langfuse client creation and lifecycle."""

    _instance: Optional['LangfuseClientFactory'] = None
    _client: Optional[Any] = None
    _enabled: bool = False

    def __new__(cls) -> 'LangfuseClientFactory':
        """Singleton pattern to ensure single client instance across the application."""
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self) -> None:
        """Initialize the client if needed."""
        if self._client is None and self._enabled is False:
            self._initialize_client()

    def _initialize_client(self) -> None:
        """Initialize the Langfuse client based on configuration."""
        self._enabled = settings.langfuse_enabled

        if not self._enabled:
            logger.info("Langfuse client disabled (missing credentials)")
            return

        try:
            self._client = get_client()
            logger.info("Langfuse client initialized successfully at %s", settings.LANGFUSE_HOST)
        except Exception as exc:
            logger.warning("Failed to initialize Langfuse client: %s", exc)
            self._enabled = False
            self._client = None

    @property
    def client(self) -> Optional[Any]:
        """Get the Langfuse client instance."""
        return self._client

    @property
    def enabled(self) -> bool:
        """Check if Langfuse client is enabled."""
        return self._enabled

    def flush(self) -> None:
        """Flush pending traces."""
        if self._enabled and self._client is not None:
            try:
                self._client.flush()
                logger.debug("Langfuse traces flushed")
            except Exception as exc:
                logger.error("Failed to flush Langfuse traces: %s", exc)


# Global singleton instance for reuse across the application
langfuse_client_factory = LangfuseClientFactory()
