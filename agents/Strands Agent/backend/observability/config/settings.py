"""Observability configuration settings."""

from backend.config import settings


class ObservabilitySettings:
    """Configuration settings for observability features."""

    @property
    def langfuse_enabled(self) -> bool:
        """Check if Langfuse tracing is properly configured."""
        return settings.langfuse_enabled

    @property
    def langfuse_host(self) -> str:
        """Get Langfuse host URL."""
        return settings.LANGFUSE_HOST

    @property
    def langfuse_public_key(self) -> str:
        """Get Langfuse public key."""
        return settings.LANGFUSE_PUBLIC_KEY

    @property
    def langfuse_secret_key(self) -> str:
        """Get Langfuse secret key."""
        return settings.LANGFUSE_SECRET_KEY


# Global instance for reuse across the application
observability_settings = ObservabilitySettings()
