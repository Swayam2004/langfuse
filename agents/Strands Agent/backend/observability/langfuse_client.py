"""Langfuse observability integration — universal tracing for any agent type.

This is the main observability module. It provides a universal `LangfuseTracer`
class that delegates directly to the generic tracing primitives in
`client.primitives`.

The generic primitives mirror Langfuse's observation model:
- trace_workflow() -> Langfuse TRACE (root span)
- trace_span() -> Langfuse SPAN (child operations)
- trace_generation() -> Langfuse GENERATION (LLM calls)
- trace_tool() -> Langfuse TOOL (external tool calls)
- trace_score() -> Langfuse SCORE (evaluation metrics)
- add_metadata() -> Langfuse METADATA (context attributes)
- report_error() -> Langfuse ERROR status
"""

from __future__ import annotations

import logging
from contextlib import contextmanager
from typing import Any, Dict, Generator, Optional

from langfuse import observe, propagate_attributes

from .client.factory import langfuse_client_factory
from .client.primitives import (
    add_metadata,
    report_error,
    trace_generation,
    trace_span,
    trace_score,
    trace_tool,
    trace_workflow,
    update_current_trace,
)
from .config.settings import observability_settings

logger = logging.getLogger(__name__)

# Re-exported for convenience
__all__: list[str] = [
    "langfuse_tracer",
    "observe",
    "trace_workflow",
    "trace_span",
    "trace_generation",
    "trace_tool",
    "trace_score",
    "add_metadata",
    "report_error",
    "update_current_trace",
]


class LangfuseTracer:
    """Universal wrapper around the Langfuse client for workflow-level tracing.

    This class delegates directly to the generic tracing primitives in
    ``client.primitives``.

    Args:
        enabled: Override the default enabled state from settings.
    """

    def __init__(self, *, enabled: bool | None = None) -> None:
        self._factory = langfuse_client_factory
        self._enabled = enabled if enabled is not None else observability_settings.langfuse_enabled

    @property
    def enabled(self) -> bool:
        """Whether tracing is currently enabled."""
        return self._enabled

    @property
    def client(self) -> Any:
        """Underlying Langfuse client instance."""
        return self._factory.client

    @contextmanager
    def trace_workflow(
        self,
        name: str,
        user_id: str | None = None,
        session_id: str | None = None,
        input_data: dict[str, Any] | None = None,
        tags: list[str] | None = None,
    ) -> Generator[Any, None, None]:
        """Root span for a full workflow run.

        The first span in a context defines the Langfuse trace.
        Wrap ``workflow.invoke()`` in this context manager.
        """
        with trace_workflow(
            name=name,
            user_id=user_id,
            session_id=session_id,
            input_data=input_data,
            tags=tags or ["nl2sql", "react"],
            metadata={"agent_type": "react_agent"},
        ):
            yield None

    def set_output(self, output: Any) -> None:
        """Explicitly set output on the currently active span."""
        update_current_trace(output=output)

    @contextmanager
    def track_generation(
        self,
        name: str,
        model: str,
        input_data: Any = None,
    ) -> Generator[Any, None, None]:
        """Track LLM generation using the universal tracer.

        Args:
            name: Name of the generation
            model: LLM model name
            input_data: Input data for the generation
        """
        if not self._enabled or self._client is None:
            yield None
            return

        try:
            with trace_generation(
                name=name,
                model=model,
                input_data=input_data,
                metadata={"task_type": "llm_call"},
            ) as generation:
                yield generation
        except Exception as exc:
            logger.debug("Generation tracking failed: %s", exc)
            yield None

    def score_trace(
        self,
        trace_id: str,
        name: str,
        value: float | str | bool,
        data_type: str = "NUMERIC",
        comment: str | None = None,
    ) -> None:
        """Attach a score to a specific trace by ID."""
        trace_score(
            name=name,
            value=value,
            trace_id=trace_id,
            data_type=data_type,
            comment=comment,
        )

    def mark_error(self, message: str, error_type: str = "node_error") -> None:
        """Mark the currently active span/observation as errored."""
        report_error(message=message, error_type=error_type, level="ERROR")

    def flush(self) -> None:
        """Flush pending traces to Langfuse."""
        from .client.primitives import flush_current_trace

        flush_current_trace()

    def shutdown(self) -> None:
        """Shutdown tracing — flushes and releases resources."""
        self.flush()

    @property
    def _client(self) -> Any:
        """Private property to get the client from the factory."""
        return self._factory.client


# Singleton instance for backward compatibility
langfuse_tracer = LangfuseTracer()
