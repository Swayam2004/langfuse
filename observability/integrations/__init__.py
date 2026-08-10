"""Framework-specific integration wiring for the observability package.

Each module here configures a third-party agent framework's own
instrumentation (when it has Langfuse-aware support) rather than driving
`observability.client.primitives` by hand. See `strands.py` for the first
example — Strands Agents ships native, Langfuse-aware OpenTelemetry
tracing, so this package points that at the same Langfuse project the
LangGraph agents' manual primitive calls already use, instead of adding a
second manual call-site layer.
"""
