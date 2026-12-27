# AI models

| Provider | `LLM_PROVIDER` | Needs a key | Default model |
|---|---|---|---|
| Offline mode | `mock` | No | Quotes sentences from your content |
| OpenAI | `openai` | Yes | `gpt-6-luna` |
| Anthropic Claude | `anthropic` | Yes | `claude-haiku-5-5` |
| Ollama (your own machine) | `ollama` | No | `llama3.2` |
| Any OpenAI-compatible API | `openai` + `LLM_BASE_URL` | Usually | – |

> **Using `gpt-4o-mini`?** OpenAI [shuts it down on 14 January 2027](https://developers.openai.com/api/docs/deprecations).
> It was the default in version 1. Remove `LLM_MODEL` or set it to `gpt-6-luna`.

```env
# OpenAI
LLM_PROVIDER=openai
LLM_API_KEY=sk-...

# Anthropic
LLM_PROVIDER=anthropic
LLM_API_KEY=sk-ant-...

# Ollama (run `ollama pull llama3.2` first)
LLM_PROVIDER=ollama

# Groq, OpenRouter, LM Studio, vLLM...
LLM_PROVIDER=openai
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=gsk_...
LLM_MODEL=<a model from the provider's list>
```

The server sends each OpenAI model only the settings it accepts. If a model still
rejects one, the request is repeated without the optional settings.

## Backup provider

```env
LLM_FALLBACK_PROVIDER=anthropic
LLM_FALLBACK_API_KEY=sk-ant-...
```

Temporary errors are retried (`LLM_RETRIES`, default 1), then the backup takes
over. `LLM_FALLBACK_PROVIDER=mock` keeps the bot answering for free. An answer
that already started is never restarted.

## Search by meaning

Keyword search handles plurals, one-letter typos and a few common synonyms.
To find "is my car checked" in a page about "vehicle inspection", turn on
embeddings:

```env
EMBEDDINGS_PROVIDER=openai       # or ollama, with `ollama pull nomic-embed-text`
```

Both searches then run and their results are combined. Vectors are stored in the
database, so only changed text is sent again. If the embedding service is down,
keyword search keeps working. Irrelevant pages showing up? Raise `MIN_SIMILARITY`.

It also helps when visitors write in another language than your content.

## Tips
- Small, fast models are enough, because answers come from your content.
- Set a spending limit at your provider, and `DAILY_LLM_LIMIT` here.
- Compare models on your own questions: `npm run eval -- --live --questions my-questions.json`

## Add a provider
Create `src/llm/<name>.js` that exports an object with `name` and an async generator
`stream({ system, messages, signal })` yielding text, then register it in
`src/llm/index.js` and `validateConfig()`.
