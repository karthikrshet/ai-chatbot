'use strict';

/** Prometheus counters, kept in memory. */
function createMetrics() {
  const messages = { answered: 0, unanswered: 0, blocked: 0, error: 0 };
  return {
    count(status) {
      messages[status] += 1;
    },
    render({ budget, bots }) {
      const lines = ['# HELP chatbot_messages_total Chat messages by outcome.', '# TYPE chatbot_messages_total counter'];
      for (const [status, n] of Object.entries(messages)) lines.push(`chatbot_messages_total{status="${status}"} ${n}`);
      lines.push('# HELP chatbot_llm_calls_today Paid model calls since midnight UTC.', '# TYPE chatbot_llm_calls_today gauge', `chatbot_llm_calls_today ${budget.used}`);
      lines.push('# HELP chatbot_chunks Indexed content chunks.', '# TYPE chatbot_chunks gauge');
      for (const bot of bots.values()) lines.push(`chatbot_chunks{bot="${bot.id}"} ${bot.knowledge.index.size}`);
      lines.push('# HELP process_uptime_seconds Process uptime.', '# TYPE process_uptime_seconds gauge', `process_uptime_seconds ${process.uptime().toFixed(0)}`);
      return `${lines.join('\n')}\n`;
    },
  };
}

module.exports = { createMetrics };
