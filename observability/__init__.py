"""Observability package — Langfuse tracing integration for the ReAct Agent.

This package provides generic tracing primitives that mirror Langfuse's observation model:

Tracing Primitives (for any agent type):
    from backend.observability import (
        trace_workflow, trace_span, trace_generation, trace_tool,
        trace_score, add_metadata, report_error, update_current_trace,
        get_current_trace_id, flush_current_trace,
    )

    # Workflow-level tracing (root span -> trace)
    with trace_workflow("ReActAgent", user_id="user123", input_data={"question": "..."}) as root:
        # Node-level spans
        with trace_span("react_agent_step", input_data={...}):
            # LLM generations
            with trace_generation("llm_call", model="llama-3.3-70b", input_data={...}) as gen:
                response = llm.invoke(prompt)
                gen.update(output=response.content, usage_details={...})
            
            # Tool calls
            with trace_tool("execute_sql", tool_name="sql_executor", input_data={...}) as tool:
                result = execute_query(sql)
                tool.update_output(result)

    # Score attachment (after trace is complete)
    trace_score(name="sql_correct", value=True, trace_id="...", data_type="BOOLEAN")

    # Error reporting
    report_error("Query failed", error_type="sql_execution_error")

Legacy Interface (for @observe decorator compatibility):
    from backend.observability import langfuse_tracer, observe

Usage:
    @observe(name="node_name", capture_output=False)
    def my_node(state):
        ...

Singleton:
    from backend.observability import langfuse_tracer
"""

# Legacy tracing imports (maintains existing @observe decorator usage)
from .langfuse_client import langfuse_tracer, observe

# Generic tracing primitives (new cross-agent interface)
from .client.primitives import (
    trace_workflow,
    trace_span,
    trace_generation,
    trace_tool,
    trace_score,
    add_metadata,
    report_error,
    update_current_trace,
    trace_observation,
    get_current_trace_id,
    flush_current_trace,
)

# Client module exports (advanced usage)
from .client import (
    langfuse_client_factory,
    LangfuseClientFactory,
    ObservationType,
    ScoreDataType,
    ErrorLevel,
)

# Config exports
from .config import observability_settings

# Framework integrations (native instrumentation wiring, not primitives-based)
from .integrations.strands import configure_strands_tracing

__all__ = [
    # Legacy interface
    "langfuse_tracer",
    "observe",
    
    # Generic tracing primitives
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
    
    # Client exports
    "langfuse_client_factory",
    "LangfuseClientFactory",
    "ObservationType",
    "ScoreDataType",
    "ErrorLevel",
    
    # Config
    "observability_settings",

    # Framework integrations
    "configure_strands_tracing",
]
