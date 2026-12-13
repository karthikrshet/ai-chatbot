'use strict';

class ProviderError extends Error {
  constructor(provider, status, detail) {
    // Never include upstream bodies in the public message: they can contain
    // account details. They are kept on `detail` for server logs only.
    super(`${provider} request failed with status ${status}`);
    this.provider = provider;
    this.status = status;
    this.detail = detail;
  }

  static async fromResponse(provider, res) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 500);
    } catch {
      /* ignore */
    }
    return new ProviderError(provider, res.status, detail);
  }
}

module.exports = { ProviderError };
