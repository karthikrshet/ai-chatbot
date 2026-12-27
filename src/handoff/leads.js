'use strict';

const crypto = require('node:crypto');
const { sanitizeInput, InputError } = require('../security/sanitize');

const EMAIL = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\.]{2,}$/;
// Slack treats <...>, & as markup: escape so visitors cannot forge links or pings.
const plain = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function parseLead(body) {
  const email = sanitizeInput(body?.email, { maxChars: 254 });
  if (!EMAIL.test(email)) throw new InputError('Please enter a valid email address.', 'invalid_email');
  return {
    email,
    name: body.name ? sanitizeInput(body.name, { maxChars: 100 }).replace(/\n/g, ' ') : '',
    message: sanitizeInput(body?.message, { maxChars: 2000 }),
  };
}

/** Contact requests: saved for the dashboard and sent to the webhook. */
function createHandoff({ store, webhook }) {
  return {
    async submit(body, context) {
      const lead = { id: crypto.randomUUID(), ...parseLead(body), ...context };
      // Hidden form field: people never fill it in, simple spam bots do.
      if (body.website) return { id: lead.id };
      store.addLead(lead);
      const who = lead.name ? `${lead.name} (${lead.email})` : lead.email;
      const text = `New message from ${plain(who)} on ${plain(context.siteName)}:\n${plain(lead.message)}${lead.page ? `\nPage: ${plain(lead.page)}` : ''}`;
      const { siteName, ...data } = lead;
      if (webhook) webhook('lead.created', data, text).catch(() => {});
      return { id: lead.id };
    },
  };
}

module.exports = { createHandoff, parseLead };
