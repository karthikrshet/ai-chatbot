import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { currentBot } from '../api.js';
import { number } from '../format.js';
import { Button, Field, Segmented } from '../ui.jsx';

const escape = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function Preview({ options }) {
  // Wait until typing pauses before loading the widget again.
  const [query, setQuery] = useState(() => new URLSearchParams(options).toString());
  const next = new URLSearchParams(options).toString();
  useEffect(() => {
    const timer = setTimeout(() => setQuery(next), 500);
    return () => clearTimeout(timer);
  }, [next]);
  return (
    <div className="preview">
      <iframe title="Preview of the chat" src={`./preview.html?${query}`} />
    </div>
  );
}

export default function Setup({ overview }) {
  const [look, setLook] = useState({ title: 'Ask us anything', color: '#007a99', theme: 'auto', position: 'right', suggestions: '' });
  const [copied, setCopied] = useState(false);
  const set = (key) => (value) => setLook({ ...look, [key]: value });
  const bot = currentBot();

  const options = {
    ...(bot !== 'default' ? { bot } : {}),
    title: look.title,
    color: look.color,
    theme: look.theme,
    ...(look.position === 'left' ? { position: 'left' } : {}),
    ...(look.suggestions.trim() ? { suggestions: look.suggestions.split('\n').map((s) => s.trim()).filter(Boolean).join('|') } : {}),
  };
  const attributes = [['src', `${location.origin}/widget.js`], ...Object.entries(options).map(([k, v]) => [`data-${k}`, v])];
  const code = `<script\n${attributes.map(([k, v]) => `  ${k}="${escape(v)}"`).join('\n')}\n  defer\n></script>`;

  const { provider, budget } = overview;
  const status = [
    ['AI model', provider.name === 'mock' ? 'Offline mode, quotes your content' : `${provider.name}, ${provider.model}`],
    ['Backup model', provider.fallback || 'None'],
    ['Search', overview.semanticSearch ? 'By words and meaning' : 'By words'],
    ['AI calls today', budget.limit ? `${number(budget.used)} of ${number(budget.limit)}` : `${number(budget.used)}, no daily limit`],
    ['Contact form', overview.contact ? 'On' : 'Off'],
    ['Saved about chats', { off: 'Nothing', basic: 'Numbers only', full: 'Questions and answers' }[overview.stats.mode]],
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Setup</h1>
          <p className="lead">Choose a look, then paste the code into your website.</p>
        </div>
      </div>
      <div className="setup">
        <div className="look">
          <Field label="Title">{(props) => <input {...props} type="text" value={look.title} onChange={(e) => set('title')(e.target.value)} />}</Field>
          <Field label="Brand color">
            {(props) => (
              <div className="color">
                <input {...props} type="color" value={look.color} onChange={(e) => set('color')(e.target.value)} />
                <span>{look.color}</span>
              </div>
            )}
          </Field>
          <div className="field">
            <span className="label">Theme</span>
            <Segmented label="Theme" value={look.theme} options={[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]} onChange={set('theme')} />
          </div>
          <div className="field">
            <span className="label">Side of the page</span>
            <Segmented label="Side of the page" value={look.position} options={[['left', 'Left'], ['right', 'Right']]} onChange={set('position')} />
          </div>
          <Field label="Suggested questions" hint="One per line, up to four.">
            {(props) => <textarea {...props} rows={3} value={look.suggestions} placeholder="How much is shipping?" onChange={(e) => set('suggestions')(e.target.value)} />}
          </Field>
        </div>
        <Preview options={options} />
      </div>

      <section className="section">
        <div className="page-head">
          <div>
            <h2>Your code</h2>
            <p className="lead">Paste it before <code>&lt;/body&gt;</code>, and add your website’s address to <code>ALLOWED_ORIGINS</code> on the server.</p>
          </div>
          <Button
            kind="primary"
            icon={copied ? Check : Copy}
            onClick={async () => {
              if (!navigator.clipboard) throw new Error('Copying only works over https. Select the code and copy it by hand.');
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? 'Copied' : 'Copy code'}
          </Button>
        </div>
        <pre tabIndex={0}>{code}</pre>
      </section>

      <section className="section">
        <h2>How your chatbot is set up</h2>
        <dl className="status">
          {status.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="muted">Change these in the <code>.env</code> file on your server.</p>
      </section>
    </>
  );
}
