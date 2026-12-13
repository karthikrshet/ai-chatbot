'use strict';

/**
 * Parse a Server-Sent Events byte stream (from fetch) into {event, data}
 * objects. Handles events split across network chunks.
 */
async function* parseSSE(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
      const evt = { event: 'message', data: '' };
      const data = [];
      for (const line of raw.split(/\r?\n/)) {
        if (line.startsWith(':')) continue;
        const colon = line.indexOf(':');
        const field = colon === -1 ? line : line.slice(0, colon);
        const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
        if (field === 'event') evt.event = value;
        else if (field === 'data') data.push(value);
      }
      evt.data = data.join('\n');
      if (evt.data || evt.event !== 'message') yield evt;
    }
  }
}

module.exports = { parseSSE };
