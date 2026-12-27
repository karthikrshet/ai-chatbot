'use strict';

const { InputError } = require('../security/sanitize');

const body = (code, message) => ({ error: { code, message } });

/** Map any error to a safe public response. Details only go to the log. */
function toErrorResponse(err, logger, req) {
  if (err instanceof InputError) return { status: 400, body: body(err.code, err.message) };
  if (err?.type === 'entity.too.large') return { status: 413, body: body('payload_too_large', 'Request is too large.') };
  if (err?.type === 'entity.parse.failed') return { status: 400, body: body('invalid_json', 'Invalid JSON body.') };
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return { status: 504, body: body('timeout', 'The assistant took too long. Please try again.') };
  }
  logger.error('request failed', { requestId: req?.id, error: err?.message, detail: err?.detail });
  return { status: 502, body: body('upstream_error', 'The assistant is unavailable right now. Please try again.') };
}

const fail = (res, status, code, message) => res.status(status).json(body(code, message));

module.exports = { toErrorResponse, fail };
