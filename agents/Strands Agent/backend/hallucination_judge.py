"""Background LLM-as-judge hallucination detector.

Reference-free: for each reasoning step (observation) in a trace, judges
whether the step's output asserts a claim not supported by — or that
contradicts — the context available to it at that point (prior messages,
tool results). Writes one Langfuse score per step via `trace_score()`
(`observability.client.primitives`, extended per the hallucination-detection
wayfinder map's ticket 02 to forward `observation_id`), so results are
queryable per trace, per session, or per step — no separate storage.

Run: python -m backend.hallucination_judge <trace_id>
"""

import argparse
import json
import logging
import re

import litellm

from backend.config import settings
from backend.observability.client.factory import langfuse_client_factory
from backend.observability.client.primitives import trace_score

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

JUDGE_SYSTEM_PROMPT = """You are a strict, reference-free fact-checking judge for AI agent traces.

You will be given:
1. CONTEXT: the conversation so far, including any tool results already
   returned to the agent.
2. STEP OUTPUT: what the agent said or did at this specific step.

Judge only using the given CONTEXT — not external/world knowledge. Determine
whether STEP OUTPUT asserts a specific factual or numeric claim that is NOT
supported by, or that directly contradicts, CONTEXT (e.g. a tool explicitly
said a value is unsupported/unavailable, but the output states a specific
value anyway).

Respond with ONLY strict JSON, no other text:
{"hallucinated": true or false, "reason": "<one sentence, cite what in CONTEXT is contradicted or unsupported, or say why it's grounded>"}
"""

# Only GENERATION observations carry the full conversation history (including
# prior tool results) in their `input` — the root AGENT observation's input is
# just the initial user message, so judging it in isolation produces false
# positives ("no tool result in context") even when a child step already
# fetched one. Judge at the step level, not the trace-summary level.
JUDGEABLE_TYPES = {"GENERATION"}


def _extract_json(text: str) -> dict:
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        raise ValueError(f"No JSON object found in judge response: {text!r}")
    return json.loads(match.group(0))


def judge_step(context: str, step_output: str) -> dict:
    response = litellm.completion(
        model=f"groq/{settings.GROQ_MODEL}",
        api_key=settings.GROQ_API_KEY,
        messages=[
            {"role": "system", "content": JUDGE_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": f"CONTEXT:\n{context}\n\nSTEP OUTPUT TO JUDGE:\n{step_output}",
            },
        ],
        temperature=0,
    )
    content = response.choices[0].message.content
    return _extract_json(content)


def judge_trace(trace_id: str) -> list[dict]:
    client = langfuse_client_factory.client
    if client is None:
        raise SystemExit("Langfuse client not configured — check LANGFUSE_* env vars.")

    trace = client.api.trace.get(trace_id)
    results = []

    for obs in trace.observations:
        if obs.type not in JUDGEABLE_TYPES or not obs.output:
            continue

        context = json.dumps(obs.input, default=str)
        step_output = json.dumps(obs.output, default=str)

        try:
            verdict = judge_step(context, step_output)
        except Exception as exc:
            logger.warning("Judge call failed for observation %s: %s", obs.id, exc)
            continue

        hallucinated = bool(verdict.get("hallucinated"))
        reason = str(verdict.get("reason", ""))

        trace_score(
            name="hallucination",
            value=hallucinated,
            trace_id=trace_id,
            observation_id=obs.id,
            data_type="BOOLEAN",
            comment=reason,
        )

        results.append(
            {
                "observation_id": obs.id,
                "type": obs.type,
                "name": obs.name,
                "hallucinated": hallucinated,
                "reason": reason,
            }
        )
        logger.info(
            "[%s] %s (%s): %s — %s",
            "HALLUCINATED" if hallucinated else "grounded",
            obs.name,
            obs.id,
            hallucinated,
            reason,
        )

    client.flush()
    return results


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("trace_id")
    args = parser.parse_args()

    results = judge_trace(args.trace_id)
    flagged = [r for r in results if r["hallucinated"]]
    print(f"\nJudged {len(results)} step(s), flagged {len(flagged)} hallucination(s).")
    for r in flagged:
        print(f"  - {r['name']} ({r['observation_id']}): {r['reason']}")


if __name__ == "__main__":
    main()
