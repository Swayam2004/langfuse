# Deloitte AgentOps

Deloitte AgentOps is an internal LLM/agent observability platform for
developing, monitoring, evaluating, and debugging AI applications. It is an
internal fork of the open source [Langfuse](https://github.com/langfuse/langfuse)
project, rebranded and adapted for use within Deloitte.

> **License note:** this fork does **not** hold a license for the `ee/`
> (Enterprise Edition) directories — see [License](#license) below. Do not
> enable or ship functionality that lives under `ee/`, `web/src/ee/`, or
> `worker/src/ee/` without first securing that license.

## ✨ Core Features

- **LLM Application Observability**: instrument your app and ingest traces,
  tracking LLM calls and other relevant logic such as retrieval, embedding,
  or agent actions. Inspect and debug complex logs and user sessions.
- **Prompt Management**: centrally manage, version control, and
  collaboratively iterate on prompts, with server- and client-side caching so
  iteration doesn't add latency to your application.
- **Evaluations**: LLM-as-a-judge, code evaluators, user feedback collection,
  manual labeling, and custom evaluation pipelines via APIs/SDKs.
- **Datasets**: test sets and benchmarks for evaluating your LLM application,
  supporting continuous improvement, pre-deployment testing, and structured
  experiments.
- **LLM Playground**: test and iterate on prompts and model configurations
  directly from a trace.
- **Comprehensive API**: OpenAPI spec and typed SDKs for Python and JS/TS.

## 📦 Running this fork

This is an internal fork — see this repo's `AGENTS.md` for the current local
development and deployment workflow (Docker Compose build, environment
setup, and seed data). It is not distributed as a standalone open source
project, so the standalone `git clone` / `docker compose up` quickstart from
upstream Langfuse does not apply here.

## 🔌 Integrations

The underlying platform supports the same integrations as upstream Langfuse
(SDK instrumentation, OpenAI, LangChain, LlamaIndex, Haystack, LiteLLM,
Vercel AI SDK, Mastra, and more). See the
[Langfuse integrations docs](https://langfuse.com/docs/integrations) for
usage — this fork has not modified the SDK/integration layer.

## 🚀 Quickstart

Instrument your app and start ingesting traces, tracking LLM calls and other
relevant logic such as retrieval, embedding, or agent actions.

```bash
pip install langfuse openai
```

```bash filename=".env"
LANGFUSE_SECRET_KEY="sk-lf-..."
LANGFUSE_PUBLIC_KEY="pk-lf-..."
LANGFUSE_BASE_URL="<this instance's URL>"
```

```python /@observe()/ /from langfuse.openai import openai/ filename="main.py"
from langfuse import observe
from langfuse.openai import openai # OpenAI integration

@observe()
def story():
    return openai.chat.completions.create(
        model="gpt-4o",
        messages=[{"role": "user", "content": "What is Deloitte AgentOps?"}],
    ).choices[0].message.content

@observe()
def main():
    return story()

main()
```

The SDK package is still named `langfuse` upstream — this fork only changes
the deployed application's branding and UI, not the client SDK.

## 🔒 Security & Privacy

### Telemetry

By default, self-hosted Langfuse reports basic usage statistics to a
centralized server (PostHog). This does not include raw traces, prompts,
observations, scores, or dataset contents — see the
[telemetry docs](https://langfuse.com/self-hosting/security/telemetry) for
the exact fields collected. Opt out by setting `TELEMETRY_ENABLED=false`.

## 🥇 License

This repository is MIT licensed, **except** for the `ee/`, `web/src/ee/`,
and `worker/src/ee/` directories, which are licensed separately under
[`ee/LICENSE`](ee/LICENSE). **This fork has not obtained a license for that
Enterprise Edition code** — treat it as off-limits: do not build, enable, or
ship any functionality that lives under those directories. See
[LICENSE](LICENSE) for the full terms.

## Dependencies

This code base deploys in Docker containers based on the Linux Alpine image.
See [web/Dockerfile](web/Dockerfile) and [worker/Dockerfile](worker/Dockerfile).
