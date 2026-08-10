"""Generic tracing primitives that mirror Langfuse's observation model.

These primitives provide a reusable API for tracing any type of LangGraph or ReAct agent,
regardless of domain-specific implementation. They map directly to Langfuse concepts:

- trace_workflow() -> Langfuse TRACE (root span)
- trace_span() -> Langfuse SPAN (child operations)
- trace_generation() -> Langfuse GENERATION (LLM calls)
- trace_tool() -> Langfuse EVENT (external tool calls)
- trace_score() -> Langfuse SCORE (evaluation metrics)
- add_metadata() -> Langfuse METADATA (context attributes)
- report_error() -> Langfuse ERROR status
- update_current_trace() -> Update current observation

These primitives are designed to be generic and reusable across different agent types.
"""

import logging
from contextlib import contextmanager
from typing import Any, Generator, Optional, Union, Dict, List, Literal

from langfuse import propagate_attributes

from .factory import langfuse_client_factory
from .types import ObservationType, ScoreDataType, ErrorLevel

logger = logging.getLogger(__name__)


class TracingContext:
    """Manages the current tracing context across nested operations."""

    def __init__(self):
        self._enabled: bool = True
        self._factory = langfuse_client_factory

    @property
    def enabled(self) -> bool:
        """Check if tracing is enabled."""
        return self._enabled and self._factory.enabled

    @property
    def client(self):
        """Get the Langfuse client instance."""
        return self._factory.client


# Global tracing context instance
_tracing_context = TracingContext()


@contextmanager
def trace_workflow(
    name: str,
    user_id: Optional[str] = None,
    session_id: Optional[str] = None,
    input_data: Optional[Dict[str, Any]] = None,
    tags: Optional[List[str]] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Generator[Any, None, None]:
    """Trace the execution of a complete workflow or agent run.

    Maps to Langfuse TRACE concept - the root observation that contains all
    nested spans, generations, and events.

    Args:
        name: Human-readable name of the workflow (e.g., "ReActAgent", "SQLQueryWorkflow")
        user_id: Optional user identifier for trace grouping
        session_id: Optional session identifier for trace grouping
        input_data: Input data passed to the workflow
        tags: Optional tags for categorization (e.g., ["react", "sql", "planning"])
        metadata: Additional metadata to attach to the trace

    Yields:
        The current observation context for nested operations

    Example:
        ```python
        with trace_workflow("ReActResearchAgent", user_id="user123", input_data={"query": "find latest AI trends"}):
            # Nested operations will be auto-traced as children
            pass
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        yield None
        return

    try:
        with _tracing_context.client.start_as_current_observation(
            as_type="span",
            name=name,
            input=input_data or {},
            metadata=metadata or {}
        ) as root_span:

            # Propagate trace attributes
            with propagate_attributes(
                trace_name=name,
                user_id=user_id,
                session_id=session_id,
                tags=tags or []
            ):
                yield root_span

    except Exception as exc:
        logger.error("Langfuse trace_workflow failed: %s", exc)
        yield None


@contextmanager
def trace_span(
    name: str,
    input_data: Optional[Dict[str, Any]] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Generator[Any, None, None]:
    """Trace a single operation or span within a workflow.

    Maps to Langfuse SPAN concept - nested operations that are part of a
    larger workflow or logical unit. Can represent function calls, API calls,
    business logic operations, etc.

    Args:
        name: Human-readable name of the span (e.g., "search_web", "validate_response", "execute_query")
        input_data: Input data for the operation
        metadata: Additional metadata to attach to the span

    Yields:
        The current observation context for nested operations

    Example:
        ```python
        with trace_span("search_web", input_data={"query": "latest AI trends"}):
            # Nested generations or tools will be auto-traced as children
            pass
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        yield None
        return

    try:
        with _tracing_context.client.start_as_current_observation(
            as_type="span",
            name=name,
            input=input_data or {},
            metadata=metadata or {}
        ) as span:
            yield span

    except Exception as exc:
        logger.error("Langfuse trace_span failed: %s", exc)
        yield None


@contextmanager
def trace_generation(
    name: str,
    model: str,
    input_data: Optional[Union[str, Dict[str, Any]]] = None,
    provider: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Generator[Any, None, None]:
    """Trace an LLM generation or model completion.

    Maps to Langfuse GENERATION concept - captures LLM calls including
    prompts, responses, tokens, and model information. Designed to work
    with any LLM provider (OpenAI, Anthropic, Gemini, Custom, etc.).

    Args:
        name: Human-readable name of the generation (e.g., "generate_sql", "summarize_results")
        model: Model identifier (e.g., "gpt-4", "claude-3-sonnet", "custom-model")
        input_data: Input prompt or structured input for the model
        provider: Optional provider name (e.g., "OpenAI", "Anthropic", "Local")
        metadata: Additional metadata to attach to the generation

    Yields:
        The current generation observation for reporting output and metrics

    Example:
        ```python
        with trace_generation("generate_sql", model="gpt-4", input_data=sql_prompt) as gen:
            # Call your LLM here
            response = llm.invoke(sql_prompt)
            gen.update_output(response)
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        yield None
        return

    try:
        with _tracing_context.client.start_as_current_observation(
            as_type="generation",
            name=name,
            model=model,
            input=input_data,
            metadata={
                **(metadata or {}),
                "provider": provider or "unknown",
                "type": "llm_generation"
            }
        ) as generation:
            yield generation

    except Exception as exc:
        logger.error("Langfuse trace_generation failed: %s", exc)
        yield None


@contextmanager
def trace_tool(
    name: str,
    tool_name: str,
    input_data: Optional[Dict[str, Any]] = None,
    tool_type: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Generator[Any, None, None]:
    """Trace an external tool function call.

    Maps to Langfuse EVENT concept - represents calls to external systems,
    APIs, functions, or tools. Can be used for database calls, web searches,
    API requests, or any external interaction.

    Args:
        name: Human-readable name of the operation (e.g., "search_google", "execute_query")
        tool_name: Name of the tool or function being called
        input_data: Input parameters for the tool
        tool_type: Type of tool (e.g., "search", "database", "api", "function")
        metadata: Additional metadata to attach to the tool call

    Yields:
        The current event observation for reporting output and metrics

    Example:
        ```python
        with trace_tool("search_web", tool_name="serper_api", input_data={"query": "AI trends"}) as tool:
            results = serper_api.query("AI trends")
            tool.update_output(results)
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        yield None
        return

    try:
        with _tracing_context.client.start_as_current_observation(
            as_type="tool",
            name=name,
            input=input_data,
            metadata={
                **(metadata or {}),
                "tool_name": tool_name,
                "tool_type": tool_type or "function",
            },
        ) as tool:
            yield tool

    except Exception as exc:
        logger.error("Langfuse trace_tool failed: %s", exc)
        yield None


def trace_score(
    name: str,
    value: Union[float, str, bool],
    trace_id: Optional[str] = None,
    observation_id: Optional[str] = None,
    session_id: Optional[str] = None,
    data_type: ScoreDataType = "NUMERIC",
    comment: Optional[str] = None,
) -> None:
    """Attach a score to a trace, a single step within it, or a session.

    Maps to Langfuse SCORE concept - quantitative or qualitative evaluations
    of agent performance. Can be used for accuracy, relevance, success metrics,
    or any custom evaluation criteria.

    Args:
        name: Name of the score (e.g., "accuracy", "relevance", "success")
        value: Score value (numeric, boolean, or categorical)
        trace_id: Trace ID to attach score to (if None, uses current trace)
        observation_id: Optional observation (step) ID for a per-step score —
            e.g. one hallucination-detection verdict per reasoning step,
            rather than one verdict for the whole trace
        session_id: Optional session ID for a session-level score
        data_type: Type of score ("NUMERIC", "BOOLEAN", "CATEGORICAL")
        comment: Optional comment or explanation
        source: Optional source of the score (e.g., "evaluation_function", "human_rating")

    Example:
        ```python
        # Attach accuracy score to current trace
        trace_score(
            name="sql_accuracy",
            value=0.95,
            comment="Generated SQL executed successfully"
        )

        # Attach a per-step hallucination verdict
        trace_score(
            name="hallucination",
            value=True,
            trace_id=trace_id,
            observation_id=step_observation_id,
            data_type="BOOLEAN",
            comment="Output claims a value the tool explicitly marked unsupported",
        )
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        return

    try:
        _client = _tracing_context.client
        numeric_value = float(value) if isinstance(value, bool) else value

        score_data = {
            "trace_id": trace_id,
            "observation_id": observation_id,
            "session_id": session_id,
            "name": name,
            "value": numeric_value,
            "data_type": data_type,
            "comment": comment,
        }

        _client.create_score(**score_data)

    except Exception as exc:
        logger.error("Langfuse trace_score failed: %s", exc)


def add_metadata(key: str, value: Any, trace_level: bool = False) -> None:
    """Add metadata to the current trace or span.

    Maps to Langfuse METADATA concept - contextual information that helps
    interpret and categorize observations. Can be used for debugging,
    filtering, or grouping related traces.

    Args:
        key: Key for the metadata
        value: Value of the metadata
        trace_level: If True, adds to trace level; if False, adds to current span

    Example:
        ```python
        add_metadata("user_plan", "premium")
        add_metadata("debug_info", {"model": "gpt-4", "temperature": 0.7})
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        return

    try:
        if trace_level:
            # Update current span's metadata
            _client = _tracing_context.client
            current_span = _client.get_current_observation()
            if current_span:
                current_span.metadata = current_span.metadata or {}
                current_span.metadata[key] = value
        else:
            # Update current context
            _client = _tracing_context.client
            _client.update_current_span(metadata={key: value})

    except Exception as exc:
        logger.debug("Could not add metadata: %s", exc)


def report_error(message: str, error_type: str = "error", level: ErrorLevel = "ERROR") -> None:
    """Report an error in the current trace or span.

    Maps to Langfuse ERROR concept - error tracking and classification.
    Captures error details without interrupting execution flow.

    Args:
        message: Error message or description
        error_type: Type/classification of the error
        level: Log level ("ERROR", "WARN", "INFO", "DEBUG")

    Example:
        ```python
        try:
            risky_operation()
        except Exception as e:
            report_error(f"Operation failed: {str(e)}", "OPERATION_ERROR")
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        return

    try:
        _client = _tracing_context.client
        _client.update_current_span(
            level=level,
            status_message=f"{error_type}: {message}"
        )
    except Exception as exc:
        logger.debug("Could not report error: %s", exc)


def update_current_trace(name: str = None, output: Any = None, metadata: Dict[str, Any] = None) -> None:
    """Update the current trace or observation.

    Maps to Langfuse observation updates - used to output results or
    update context during execution.

    Args:
        name: Optional new name for the current observation
        output: Output data to report
        metadata: Metadata to update

    Example:
        ```python
        # Update current span with results
        update_current_trace(output={"results": [1, 2, 3]})
        ```
    """
    if not _tracing_context.enabled or _tracing_context.client is None:
        return

    try:
        _client = _tracing_context.client

        # Update name if provided
        if name:
            _client.update_current_span(name=name)

        # Update output if provided
        if output is not None:
            _client.update_current_span(output=output)

        # Update metadata if provided
        if metadata:
            _client.update_current_span(metadata=metadata)

    except Exception as exc:
        logger.debug("Could not update current trace: %s", exc)


@contextmanager
def trace_observation(
    name: str,
    observation_type: ObservationType = "span",
    **kwargs
) -> Generator[Any, None, None]:
    """Generic observation context manager for flexible tracing.

    Provides a unified interface for all observation types with optional
    type-specific parameters.

    Args:
        name: Name of the observation
        observation_type: Type of observation ("span", "generation", "tool")
        **kwargs: Type-specific parameters

    Example:
        ```python
        with trace_observation("custom_operation", observation_type="generation", model="custom-model"):
            pass
        ```
    """
    if observation_type == "span":
        with trace_span(name, **kwargs) as obs:
            yield obs
    elif observation_type == "generation":
        with trace_generation(name, **kwargs) as obs:
            yield obs
    elif observation_type == "tool":
        with trace_tool(name, **kwargs) as obs:
            yield obs
    else:
        # Default to span
        with trace_span(name, **kwargs) as obs:
            yield obs


def get_current_trace_id() -> Optional[str]:
    """Get the current trace ID if available."""
    if not _tracing_context.enabled or _tracing_context.client is None:
        return None

    try:
        _client = _tracing_context.client
        current_obs = _client.get_current_observation()
        return getattr(current_obs, 'trace_id', None) if current_obs else None
    except Exception:
        return None


def flush_current_trace() -> None:
    """Flush any pending trace data."""
    if _tracing_context.enabled and _tracing_context.client is not None:
        try:
            _tracing_context.client.flush()
            logger.debug("Observability data flushed")
        except Exception as exc:
            logger.error("Failed to flush observation data: %s", exc)


# Re-export commonly used primitives for easier access
__all__ = [
    "trace_workflow",
    "trace_span",
    "trace_generation",
    "trace_tool",
    "trace_score",
    "add_metadata",
    "report_error",
    "update_current_trace",
    "trace_observation",
    "get_current_trace_id",
    "flush_current_trace",
    "_tracing_context"  # For advanced use cases
]
