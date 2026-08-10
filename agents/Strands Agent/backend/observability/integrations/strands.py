"""Strands Agents integration — native Langfuse-aware OpenTelemetry tracing.

Interim path chosen for Strands (see the observability-strands wayfinder
map, ticket 04): Strands ships its own OTel instrumentation that already
special-cases Langfuse (`strands.telemetry.tracer.Tracer.is_langfuse`), so
`configure_strands_tracing()` only has to point that at the same Langfuse
project the LangGraph agents' manual `primitives.py` calls already use — it
does not drive `primitives.py` itself. A custom Strands `HookProvider`
matching the LangGraph manual-call-site convention is tracked as follow-up
work (ticket 07) so Strands converges on the same pattern as LangGraph
rather than permanently keeping two integration stories.
"""

import logging
import os
from typing import Any, Optional

from ..config import observability_settings

logger = logging.getLogger(__name__)


def configure_strands_tracing(verify: bool = True) -> Optional[Any]:
    """Point Strands's native OTel tracer at this project's Langfuse instance.

    Strands's `Tracer.is_langfuse` check looks for the substring "langfuse"
    in `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`,
    or `LANGFUSE_BASE_URL` — set alongside `LANGFUSE_HOST` (the name the
    Langfuse Python SDK itself reads) so both recognize the same host.
    Calling `get_client()` registers Langfuse's OTel exporter as the global
    tracer provider; Strands's agent/model/tool spans are then captured by
    it automatically, with no Strands-side exporter setup required.

    Returns the Langfuse client, or None if Langfuse credentials aren't
    configured (mirrors `LangfuseClientFactory`'s disabled-by-default
    behavior elsewhere in this package).
    """
    if not observability_settings.langfuse_enabled:
        logger.info("Strands tracing disabled (Langfuse credentials not configured)")
        return None

    os.environ.setdefault("LANGFUSE_HOST", observability_settings.langfuse_host)
    os.environ.setdefault("LANGFUSE_BASE_URL", observability_settings.langfuse_host)
    os.environ.setdefault("LANGFUSE_PUBLIC_KEY", observability_settings.langfuse_public_key)
    os.environ.setdefault("LANGFUSE_SECRET_KEY", observability_settings.langfuse_secret_key)

    from langfuse import get_client

    client = get_client()

    if verify and not client.auth_check():
        logger.warning(
            "Strands tracing configured but Langfuse auth_check() failed — "
            "check LANGFUSE_HOST/LANGFUSE_PUBLIC_KEY/LANGFUSE_SECRET_KEY"
        )

    return client
