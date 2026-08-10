"""Standalone Strands Agents demo, traced into Langfuse via native OTel.

Reference implementation for the observability-strands wayfinder map's
ticket 06: proves Strands Agents can emit a genuine Langfuse trace using
the interim path ticket 04 chose (Strands's own Langfuse-aware OTel
instrumentation, wired up by
`backend.observability.integrations.strands.configure_strands_tracing`)
rather than a custom HookProvider driving `primitives.py` by hand.

Run: python -m backend.strands_demo_agent
"""

import logging

from backend.config import settings
from backend.observability.integrations.strands import configure_strands_tracing

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


from strands import Agent, tool
from strands.models.litellm import LiteLLMModel


@tool
def convert_currency(amount: float, from_currency: str, to_currency: str) -> str:
    """Convert an amount between two currencies using fixed demo rates.

    Args:
        amount: The amount to convert.
        from_currency: Source currency code, e.g. "USD".
        to_currency: Target currency code, e.g. "INR".
    """
    rates_to_usd = {"USD": 1.0, "EUR": 1.08, "GBP": 1.27, "INR": 0.012}
    from_currency = from_currency.upper()
    to_currency = to_currency.upper()
    if from_currency not in rates_to_usd or to_currency not in rates_to_usd:
        return f"Unsupported currency pair: {from_currency} -> {to_currency}"
    usd = amount * rates_to_usd[from_currency]
    converted = usd / rates_to_usd[to_currency]
    return f"{amount} {from_currency} = {converted:.2f} {to_currency}"


@tool
def get_deloitte_demo_fact(topic: str) -> str:
    """Look up a short fact for the Deloitte demo day talking points.

    Args:
        topic: The topic to look up, e.g. "observability" or "strands".
    """
    facts = {
        "observability": "Langfuse traces let teams debug agent runs step by step: workflow, span, generation, and tool events.",
        "strands": "Strands Agents (AWS) ships native OpenTelemetry instrumentation that already special-cases Langfuse as an export target.",
    }
    return facts.get(topic.lower(), f"No demo fact on file for '{topic}'.")


def build_agent() -> Agent:
    model = LiteLLMModel(
        client_args={"api_key": settings.GROQ_API_KEY},
        model_id=f"groq/{settings.GROQ_MODEL}",
    )
    return Agent(
        model=model,
        system_prompt=(
            "You are a helpful assistant for a live demo. Use the "
            "convert_currency and get_deloitte_demo_fact tools when relevant, "
            "and keep answers short."
        ),
        tools=[convert_currency, get_deloitte_demo_fact],
    )


def main() -> None:
    client = configure_strands_tracing()
    if client is None:
        raise SystemExit(
            "Langfuse tracing is not configured — set LANGFUSE_PUBLIC_KEY/"
            "LANGFUSE_SECRET_KEY/LANGFUSE_HOST before running the demo."
        )

    agent = build_agent()
    query = (
        "What's 250 USD converted to INR? Also, give me one fact about "
        "Strands observability for my demo."
    )
    logger.info("Running Strands agent with query: %s", query)
    result = agent(query)
    print("\n--- Agent result ---")
    print(result)

    client.flush()
    logger.info("Flushed trace to Langfuse at %s", settings.LANGFUSE_HOST)


if __name__ == "__main__":
    main()
