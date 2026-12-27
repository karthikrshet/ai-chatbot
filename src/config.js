'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/**
 * Minimal .env loader (no dependency). Existing environment variables win.
 */
function loadDotEnv(file = path.join(process.cwd(), '.env')) {
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

// Every setting the app reads. Nothing else from the environment is touched.
const SETTINGS = `
  ADMIN_TOKEN ALLOWED_ORIGINS ANALYTICS ANTHROPIC_API_KEY BOTS_FILE BOT_FALLBACK BOT_LANGUAGE BOT_NAME
  BOT_PERSONA CACHE_MAX CACHE_TTL_SECONDS CHUNK_OVERLAP CHUNK_SIZE CONTENT_DIR CRAWL_ALLOW_PRIVATE
  CRAWL_DELAY_MS CRAWL_EXCLUDE CRAWL_INCLUDE CRAWL_INTERVAL_HOURS CRAWL_MAX_PAGES CRAWL_OUT_DIR CRAWL_URL
  DAILY_LLM_LIMIT DATABASE_FILE EMBEDDINGS_API_KEY EMBEDDINGS_BASE_URL EMBEDDINGS_MODEL EMBEDDINGS_PROVIDER
  HANDOFF_ENABLED HANDOFF_WEBHOOK_SECRET HANDOFF_WEBHOOK_URL HISTORY_SECRET HOST INJECTION_MODE
  INJECTION_THRESHOLD LLM_API_KEY LLM_BASE_URL LLM_FALLBACK_API_KEY LLM_FALLBACK_BASE_URL LLM_FALLBACK_MODEL
  LLM_FALLBACK_PROVIDER LLM_MAX_TOKENS LLM_MODEL LLM_PROVIDER LLM_REASONING_EFFORT LLM_RETRIES
  LLM_TEMPERATURE LLM_TIMEOUT_MS LOG_LEVEL LOG_MESSAGES MAX_HISTORY MAX_MESSAGE_CHARS MIN_SCORE
  MIN_SIMILARITY MOCK_DELAY_MS NODE_ENV OPENAI_API_KEY PORT RATE_LIMIT_MAX RATE_LIMIT_WINDOW_MS
  REDACT_PII_FOR_LLM RETENTION_DAYS SITE_NAME TOP_K TRUST_PROXY
`.trim().split(/\s+/);

const DEFAULT_MODELS = {
  openai: 'gpt-6-luna',
  anthropic: 'claude-haiku-5-5',
  ollama: 'llama3.2',
  mock: 'mock',
};

const DEFAULT_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  ollama: 'http://localhost:11434/v1',
};

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function list(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

/**
 * Build the runtime configuration. Accepts overrides so tests can create
 * isolated apps without touching process.env.
 */
function loadConfig(overrides = {}) {
  loadDotEnv();
  const env = Object.fromEntries(SETTINGS.map((name) => [name, overrides.env && name in overrides.env ? overrides.env[name] : process.env[name]]));

  const provider = (env.LLM_PROVIDER || 'mock').toLowerCase();
  const embeddingsProvider = (env.EMBEDDINGS_PROVIDER || '').toLowerCase().replace(/^off$/, '');
  const fallbackProvider = (env.LLM_FALLBACK_PROVIDER || '').toLowerCase();

  const config = {
    port: int(env.PORT, 8787),
    host: env.HOST || '0.0.0.0',
    trustProxy: int(env.TRUST_PROXY, 0),
    env: env.NODE_ENV || 'development',

    bot: {
      name: env.BOT_NAME || 'AI Assistant',
      siteName: env.SITE_NAME || 'our website',
      // Extra owner-provided guidance appended to the system prompt.
      persona: env.BOT_PERSONA || 'friendly, concise and professional',
      fallback:
        env.BOT_FALLBACK ||
        "I couldn't find that in our content. Please contact us and a human will help.",
      language: env.BOT_LANGUAGE || 'the same language the user writes in',
    },

    content: {
      dir: path.resolve(env.CONTENT_DIR || path.join(__dirname, '..', 'content')),
      chunkSize: int(env.CHUNK_SIZE, 900),
      chunkOverlap: int(env.CHUNK_OVERLAP, 150),
      topK: int(env.TOP_K, 4),
      minScore: Number(env.MIN_SCORE || 0.5),
      minSimilarity: Number(env.MIN_SIMILARITY || 0.35),
    },

    // Search by meaning as well as keywords (optional).
    embeddings: {
      provider: embeddingsProvider,
      apiKey: env.EMBEDDINGS_API_KEY || (embeddingsProvider === provider ? env.LLM_API_KEY : '') || env.OPENAI_API_KEY || '',
      model: env.EMBEDDINGS_MODEL || (embeddingsProvider === 'ollama' ? 'nomic-embed-text' : 'text-embedding-3-small'),
      baseUrl: env.EMBEDDINGS_BASE_URL || DEFAULT_BASE_URLS[embeddingsProvider] || '',
    },

    // What is remembered about chats: off | basic (numbers only) | full (text, personal data masked)
    storage: {
      mode: (env.ANALYTICS || 'basic').toLowerCase(),
      file: env.DATABASE_FILE === ':memory:' ? ':memory:' : path.resolve(env.DATABASE_FILE || path.join(__dirname, '..', 'data', 'chatbot.db')),
      retentionDays: int(env.RETENTION_DAYS, 90),
    },

    handoff: {
      // Without a dashboard or a webhook nobody would ever see the messages.
      enabled: bool(env.HANDOFF_ENABLED, Boolean(env.ADMIN_TOKEN || env.HANDOFF_WEBHOOK_URL)),
      webhookUrl: env.HANDOFF_WEBHOOK_URL || '',
      webhookSecret: env.HANDOFF_WEBHOOK_SECRET || '',
    },

    cache: {
      max: int(env.CACHE_MAX, 500),
      ttlMs: int(env.CACHE_TTL_SECONDS, 3600) * 1000,
    },

    botsFile: env.BOTS_FILE ? path.resolve(env.BOTS_FILE) : '',

    llm: {
      provider,
      apiKey: env.LLM_API_KEY || env.OPENAI_API_KEY || env.ANTHROPIC_API_KEY || '',
      model: env.LLM_MODEL || DEFAULT_MODELS[provider] || 'mock',
      baseUrl: env.LLM_BASE_URL || DEFAULT_BASE_URLS[provider] || '',
      maxTokens: int(env.LLM_MAX_TOKENS, 600),
      temperature: env.LLM_TEMPERATURE ? Number(env.LLM_TEMPERATURE) : undefined,
      reasoningEffort: (env.LLM_REASONING_EFFORT || '').toLowerCase(),
      retries: int(env.LLM_RETRIES, 1),
      timeoutMs: int(env.LLM_TIMEOUT_MS, 30000),
      // Word delay for the offline mock provider (demo typing effect).
      mockDelayMs: int(env.MOCK_DELAY_MS, 12),
      // Optional second provider, used when the first one is down.
      fallback: fallbackProvider
        ? {
            provider: fallbackProvider,
            apiKey: env.LLM_FALLBACK_API_KEY || (fallbackProvider === provider ? env.LLM_API_KEY : '') || '',
            model: env.LLM_FALLBACK_MODEL || DEFAULT_MODELS[fallbackProvider] || 'mock',
            baseUrl: env.LLM_FALLBACK_BASE_URL || DEFAULT_BASE_URLS[fallbackProvider] || '',
          }
        : null,
    },

    security: {
      allowedOrigins: list(env.ALLOWED_ORIGINS),
      maxMessageChars: int(env.MAX_MESSAGE_CHARS, 1000),
      maxHistory: int(env.MAX_HISTORY, 8),
      rateLimitWindowMs: int(env.RATE_LIMIT_WINDOW_MS, 60_000),
      rateLimitMax: int(env.RATE_LIMIT_MAX, 20),
      // block = refuse suspicious messages, flag = log only
      injectionMode: (env.INJECTION_MODE || 'block').toLowerCase(),
      injectionThreshold: Number(env.INJECTION_THRESHOLD || 0.7),
      // Secret used to sign assistant turns so clients cannot forge history.
      historySecret: env.HISTORY_SECRET || crypto.randomBytes(32).toString('hex'),
      historySecretProvided: Boolean(env.HISTORY_SECRET),
      adminToken: env.ADMIN_TOKEN || '',
      // Most paid model calls per UTC day for all visitors together (0 = no limit).
      dailyLimit: int(env.DAILY_LLM_LIMIT, 0),
      // Mask emails, phone and card numbers before they reach the LLM provider.
      redactForLlm: bool(env.REDACT_PII_FOR_LLM, false),
    },

    crawl: {
      // Website to crawl automatically (e.g. https://www.example.com). Optional.
      url: env.CRAWL_URL || '',
      maxPages: int(env.CRAWL_MAX_PAGES, 50),
      delayMs: int(env.CRAWL_DELAY_MS, 500),
      // Re-crawl every N hours while the server runs (0 = only at startup).
      intervalHours: Number(env.CRAWL_INTERVAL_HOURS || 24),
      include: list(env.CRAWL_INCLUDE),
      exclude: list(env.CRAWL_EXCLUDE),
      // Only for local development: allow crawling localhost / private IPs.
      allowPrivate: bool(env.CRAWL_ALLOW_PRIVATE, false),
      outDir: path.resolve(env.CRAWL_OUT_DIR || path.join(env.CONTENT_DIR || path.join(__dirname, '..', 'content'), '_crawled')),
    },

    logging: {
      level: env.LOG_LEVEL || 'info',
      logMessages: bool(env.LOG_MESSAGES, false),
    },
  };

  return deepMerge(config, overrides.config || {});
}

function deepMerge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = deepMerge(target[key] || {}, value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

function validateConfig(config) {
  const errors = [];
  if (!['mock', 'openai', 'anthropic', 'ollama'].includes(config.llm.provider)) {
    errors.push(`Unknown LLM_PROVIDER "${config.llm.provider}" (use mock, openai, anthropic or ollama)`);
  }
  if (['openai', 'anthropic'].includes(config.llm.provider) && !config.llm.apiKey) {
    errors.push(`LLM_API_KEY is required for provider "${config.llm.provider}"`);
  }
  const fallback = config.llm.fallback;
  if (fallback && !['mock', 'openai', 'anthropic', 'ollama'].includes(fallback.provider)) {
    errors.push(`Unknown LLM_FALLBACK_PROVIDER "${fallback.provider}"`);
  }
  if (fallback && ['openai', 'anthropic'].includes(fallback.provider) && !fallback.apiKey) {
    errors.push(`LLM_FALLBACK_API_KEY is required for fallback provider "${fallback.provider}"`);
  }
  if (!['', 'openai', 'ollama'].includes(config.embeddings.provider)) {
    errors.push('EMBEDDINGS_PROVIDER must be "openai" (or any compatible API), "ollama" or "off"');
  }
  if (config.embeddings.provider === 'openai' && !config.embeddings.apiKey) {
    errors.push('EMBEDDINGS_API_KEY is required when EMBEDDINGS_PROVIDER=openai');
  }
  if (!['off', 'basic', 'full'].includes(config.storage.mode)) {
    errors.push('ANALYTICS must be "off", "basic" or "full"');
  }
  if (config.security.adminToken && config.security.adminToken.length < 16) {
    errors.push('ADMIN_TOKEN is too short: use at least 16 characters (openssl rand -hex 24)');
  }
  if (!['block', 'flag'].includes(config.security.injectionMode)) {
    errors.push('INJECTION_MODE must be "block" or "flag"');
  }
  if (config.env === 'production' && config.security.allowedOrigins.length === 0) {
    errors.push('ALLOWED_ORIGINS must be set in production (comma-separated list of your site origins)');
  }
  if (config.crawl.url && !/^https?:\/\//i.test(config.crawl.url)) {
    errors.push('CRAWL_URL must start with http:// or https://');
  }
  if (config.env === 'production' && !config.security.historySecretProvided) {
    errors.push('HISTORY_SECRET must be set in production (openssl rand -hex 32)');
  }
  return errors;
}

module.exports = { SETTINGS, deepMerge, loadConfig, validateConfig, loadDotEnv };
