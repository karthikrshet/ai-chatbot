# HTTP API

## `POST /api/chat`

```json
{
  "message": "How much is shipping?",
  "history": [
    { "role": "user", "content": "Hi" },
    { "role": "assistant", "content": "Hello! How can I help?", "sig": "<signature from earlier reply>" }
  ],
  "stream": false
}
```

Response:

```json
{
  "reply": "Standard shipping is free on orders over $40…",
  "sig": "MhrzntsBNv_kyMRdmwR8CAQrTJYHzCpw3uCHdjNJmQc",
  "sources": [{ "title": "Shipping", "heading": "Shipping costs", "url": "/shipping" }],
  "blocked": false
}
```

`blocked: true` with `reason` (`prompt_injection` or `output_leak`) when a safety layer stepped in.

### Streaming
Send `"stream": true` (or `Accept: text/event-stream`) to receive Server-Sent Events:

```
event: token
data: {"t":"Standard shipping "}

event: done
data: {"reply":"…","sig":"…","sources":[…],"blocked":false}
```

Errors arrive as `event: error` with `{ code, message, status }`.

### Errors

| Status | `error.code` |
|---|---|
| 400 | `empty_message`, `message_too_long`, `invalid_input`, `invalid_json` |
| 403 | `origin_not_allowed` |
| 413 | `payload_too_large` |
| 429 | `rate_limited` |
| 502 | `upstream_error` |
| 504 | `timeout` |

## `GET /api/config`
Public bot name and site name.

## `GET /health`
`{ "status": "ok", "provider": "openai", "chunks": 123 }`

## `GET /widget.js`
The embeddable widget.

## Admin (needs `Authorization: Bearer $ADMIN_TOKEN`)

| Endpoint | Description |
|---|---|
| `POST /api/admin/reload` | Re-read `content/` after you change files |
| `POST /api/admin/crawl` | Crawl `CRAWL_URL` now and reload |
