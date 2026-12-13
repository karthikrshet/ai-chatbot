# LLM providers

| Provider | `LLM_PROVIDER` | Needs key | Notes |
|---|---|---|---|
| Offline mock | `mock` | No | Extractive answers from your content. Free, private, instant. Great for testing and CI. |
| OpenAI | `openai` | Yes | Default model `gpt-4o-mini`. |
| Anthropic Claude | `anthropic` | Yes | Default model `claude-haiku-4-5`. |
| Ollama (local) | `ollama` | No | Default `llama3.2` at `http://localhost:11434/v1`. 100% on your own server. |
| Any OpenAI-compatible API | `openai` + `LLM_BASE_URL` | Usually | Groq, OpenRouter, Together, Azure OpenAI, LM Studio, vLLM… |

## Examples

```env
# OpenAI
LLM_PROVIDER=openai
LLM_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini

# Anthropic
LLM_PROVIDER=anthropic
LLM_API_KEY=sk-ant-...
LLM_MODEL=claude-haiku-4-5

# Ollama (run `ollama pull llama3.2` first)
LLM_PROVIDER=ollama

# Groq (OpenAI-compatible)
LLM_PROVIDER=openai
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=gsk_...
LLM_MODEL=llama-3.1-8b-instant

# OpenRouter
LLM_PROVIDER=openai
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=sk-or-...
LLM_MODEL=meta-llama/llama-3.1-8b-instruct
```

Model names change often — check your provider's model list.

## Tips for fast, good answers
- Small, fast models are ideal: answers are grounded in your content, so you don't need a huge model.
- Keep `LLM_TEMPERATURE` low (0–0.3) for factual answers.
- Responses are streamed token by token, so the first words appear almost instantly.
- Set a monthly spending limit with your provider.

## Adding a provider
Create `src/llm/<name>.js` exporting an object with `name` and an async generator
`stream({ system, messages, signal })` that yields text chunks, then register it in
`src/llm/index.js` and `validateConfig()`.
