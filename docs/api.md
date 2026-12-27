# HTTP API

## `POST /api/chat`

```json
{
  "message": "How much is shipping?",
  "history": [
    { "role": "user", "content": "Hi" },
    { "role": "assistant", "content": "Hello! How can I help?", "sig": "<signature from earlier reply>" }
  ],
  "stream": false,
  "conversation": "8f14e45fceea167a5a36dedd4bea2543",
  "page": "https://www.your-site.com/shop"
}
```

Response:

```json
{
  "id": "3d0f1d5e-…",
  "reply": "Standard shipping is free on orders over $40…",
  "sig": "MhrzntsBNv_kyMRdmwR8CAQrTJYHzCpw3uCHdjNJmQc",
  "sources": [{ "title": "Shipping", "heading": "Shipping costs", "url": "/shipping" }],
  "answered": true,
  "blocked": false
}
```

`conversation` and `page` are optional and only used for the dashboard. With several
bots, add `?bot=<id>` to every address.

`answered: false` means the content had no answer. `blocked: true` with `reason` (`prompt_injection` or `output_leak`) when a safety layer stepped in.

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

## `POST /api/feedback`
`{ "id": "<id of the reply>", "rating": 1 }` with `1` (helpful), `-1` (not helpful) or `0` (undo).

## `POST /api/contact`
`{ "email": "ana@example.com", "message": "…", "name": "Ana" }`. Returns `201`, or `404` when
the contact form is off. Limited to 5 messages per hour and address.

## `GET /api/config`
Bot name, website name, enabled features and widget options.

## `GET /health`
`{ "status": "ok", "provider": "openai", "chunks": 123 }`

## `GET /widget.js`
The widget.

## Contact webhook

New contact requests are sent to `HANDOFF_WEBHOOK_URL`:

```json
{
  "event": "lead.created",
  "text": "New message from Ana (ana@example.com) on Acme: …",
  "content": "…the same text, for Discord…",
  "data": { "id": "…", "email": "ana@example.com", "name": "Ana", "message": "…", "page": "…", "bot": "default" }
}
```

With `HANDOFF_WEBHOOK_SECRET` set, check that a request is genuine:

```js
const expected = 'sha256=' + crypto.createHmac('sha256', SECRET)
  .update(`${req.headers['x-chatbot-timestamp']}.${rawBody}`).digest('hex');
crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers['x-chatbot-signature']));
```

Also refuse timestamps older than a few minutes.

## Admin

Send `Authorization: Bearer $ADMIN_TOKEN`. After 10 wrong tokens an address has to wait 15 minutes.

| Endpoint | |
|---|---|
| `GET /api/admin/overview?days=30` | Totals and numbers per day |
| `GET /api/admin/questions` | Questions without a good answer |
| `POST /api/admin/questions/answer` | `{ question, answer, url? }` teaches the bot |
| `POST /api/admin/questions/dismiss` | `{ question }` |
| `GET /api/admin/conversations`, `GET` or `DELETE …/:id` | Read or erase a conversation |
| `GET /api/admin/leads`, `GET …/leads.csv` | Contact requests |
| `PATCH` or `DELETE /api/admin/leads/:id` | `{ status: "new" \| "done" }` |
| `GET /api/admin/content` | Files, warnings and skipped files |
| `POST /api/admin/content` | `{ title, text, url? }` adds or updates a page |
| `DELETE /api/admin/content?source=…` | Deletes a page made in the dashboard |
| `GET /api/admin/search?q=…` | What the bot would find |
| `POST /api/admin/try` | `{ message }` asks the bot without counting in the statistics |
| `POST /api/admin/reload` | Read `content/` again after changing files |
| `POST /api/admin/crawl` | Read the website now |
| `GET /metrics` | Prometheus metrics |
