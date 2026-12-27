# Architecture

```mermaid
flowchart TB
  subgraph Browser["Your website (any platform)"]
    W["widget.js<br/>Shadow DOM · Lucide icons"]
  end
  subgraph Server["AI Chatbot server (Node.js)"]
    API["Express API<br/>helmet · CORS · rate limit"]
    SEC["Security layer<br/>sanitize · detect · sign · guard"]
    KB["Knowledge base<br/>BM25 index in memory"]
    LLM["LLM adapter<br/>mock · OpenAI · Claude · Ollama"]
  end
  C["content/<br/>.md .html .txt .json"]
  CR["Crawler<br/>robots.txt · sitemap · SSRF guard"]
  SITE["Your public website"]

  W -- "POST /api/chat (SSE)" --> API
  API --> SEC --> KB
  SEC --> LLM
  C --> KB
  SITE --> CR --> C
```

## Project layout

```
src/
  server.js            starts the server, cleans up old records, schedules crawls
  app.js               puts the parts together
  config.js            reads and checks settings
  routes/              public API, admin API, error responses
  bots/registry.js     one or more bots, each with its own content and settings
  chat/                chat pipeline, answer cache, daily budget, small talk
  knowledge/           file loading (incl. PDF and Word), chunking, keyword and semantic search
  security/            input cleaning, injection detector, prompt, output checks, history signing, PII masking
  llm/                 AI providers, retries and failover
  storage/store.js     SQLite: chat records, contact requests, stored embeddings
  handoff/             contact requests and webhook
  crawler/             crawler, robots.txt, private network guard
public/widget.js       the chat widget, no dependencies
dashboard/             the dashboard (React, lucide-react), built into public/admin/
evals/                 questions and attacks for `npm run eval`
e2e/                   browser test
```

## Decisions

**Keyword search first, embeddings optional.** For the content of one website, keyword
search is fast, free and private. Embeddings add search by meaning for those who want it.
Both rankings are merged by position (reciprocal rank fusion), so their different scores
never have to be compared.

**SQLite from Node.js.** One file, no database server, no extra dependency. It suits one
server process. To run several, put them behind a load balancer that keeps each visitor on
one of them, and note that caches, rate limits and the daily budget are counted per process.

**No model call without content.** If the search finds nothing, the only allowed answer is
the fallback, so the model is not asked. That saves money and gives attackers less to work with.
