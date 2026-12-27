import { useState } from 'react';
import { CircleAlert, FileText, Globe, Pencil, PenLine, Plus, RefreshCw, SendHorizontal, Trash2 } from 'lucide-react';
import { get, send } from '../api.js';
import { count, number } from '../format.js';
import { Button, Confirm, Dialog, Field, Form, GrowingText, IconButton, Loaded, useData, useToast } from '../ui.jsx';

/** Ask the bot, without the question showing up in the statistics. */
function TryIt() {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  return (
    <section className="try">
      <h2>Ask your chatbot</h2>
      <Form className="ask-line" onSubmit={async () => setResult({ question, ...(await send('POST', '/try', { message: question })) })}>
        {(busy) => (
          <>
            <input type="text" aria-label="Question" placeholder="How much is shipping?" required maxLength={1000} value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button className="button primary" disabled={busy}>
              <SendHorizontal size={17} />
              {busy ? 'Thinking' : 'Ask'}
            </button>
          </>
        )}
      </Form>
      {result ? (
        <div className="bubbles" aria-live="polite">
          <div className="bubble asked" dir="auto">{result.question}</div>
          <div className="bubble answered" dir="auto">{result.reply}</div>
          <details>
            <summary>{result.passages.length ? `Found in ${count(result.passages.length, 'passage', 'passages')}` : 'Nothing in your content matches'}</summary>
            {result.passages.map((p) => (
              <blockquote key={p.id}>
                <strong>{[p.title, p.heading].filter((t, i, all) => t && all.indexOf(t) === i).join(', ')}</strong>
                <p dir="auto">{p.text.slice(0, 320)}</p>
              </blockquote>
            ))}
          </details>
        </div>
      ) : (
        <p className="muted">Check an answer before your visitors do. This does not count in your statistics.</p>
      )}
    </section>
  );
}

function Editor({ page, source, onClose, onSaved }) {
  const [title, setTitle] = useState(page.title || '');
  const [text, setText] = useState(page.text || '');
  const [url, setUrl] = useState(page.url || '');
  const toast = useToast();
  return (
    <Dialog title={source ? 'Edit page' : 'New page'} onClose={onClose} wide>
      <Form
        onSubmit={async () => {
          await send('POST', '/content', { title, text, url: url.trim(), replaces: source });
          toast('Page saved. Your chatbot knows it now.');
          onSaved();
          onClose();
        }}
      >
        {(busy) => (
          <>
            <Field label="Title" hint="A topic or a question, such as “Opening hours”.">
              {(props) => <input {...props} type="text" required maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />}
            </Field>
            <Field label="Text">{(props) => <GrowingText {...props} minRows={8} required value={text} onChange={setText} />}</Field>
            <Field label="Link (optional)" hint="Shown to visitors below answers from this page.">
              {(props) => <input {...props} type="text" inputMode="url" placeholder="https://your-site.com/page" value={url} onChange={(e) => setUrl(e.target.value)} />}
            </Field>
            <div className="actions end">
              <Button onClick={onClose}>Cancel</Button>
              <button className="button primary" disabled={busy}>Save page</button>
            </div>
          </>
        )}
      </Form>
    </Dialog>
  );
}

const GROUPS = [
  ['Written here', PenLine, (s) => s.editable],
  ['Read from your website', Globe, (s) => s.source.startsWith('_crawled/')],
  ['Files in the content folder', FileText, () => true],
];

export default function Content() {
  const content = useData(() => get('/content'), []);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const toast = useToast();

  return (
    <Loaded from={content}>
      {(c) => {
        const problems = [...c.warnings, ...c.skipped.map((s) => `Not used: ${s}`)];
        const matches = c.sources.filter((s) => `${s.title} ${s.source}`.toLowerCase().includes(filter.toLowerCase()));
        const left = new Set(matches);
        const groups = GROUPS.map(([name, icon, belongs]) => {
          const pages = [...left].filter(belongs);
          pages.forEach((p) => left.delete(p));
          return { name, icon, pages };
        }).filter((g) => g.pages.length);
        return (
          <>
            <div className="page-head">
              <div>
                <h1>Content</h1>
                <p className="lead">Your chatbot only answers from these {count(c.files, 'page', 'pages')}.</p>
              </div>
              <Button kind="primary" icon={Plus} onClick={() => setEditing({ page: {} })}>Add page</Button>
            </div>
            <TryIt />
            {problems.length > 0 && (
              <div className="notice">
                <CircleAlert size={18} />
                <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
              </div>
            )}
            <section className="section">
              <div className="toolbar">
                <input type="search" aria-label="Find a page" placeholder="Find a page" value={filter} onChange={(e) => setFilter(e.target.value)} />
                {c.crawlUrl && (
                  <Button
                    icon={Globe}
                    busyText="Reading your website"
                    onClick={async () => {
                      const result = await send('POST', '/crawl');
                      if (result.status !== 'ok') throw new Error(`Could not read ${c.crawlUrl}: ${result.error}`);
                      toast(`Read ${count(result.pages, 'page', 'pages')} from your website.`);
                      content.reload();
                    }}
                  >
                    Read website again
                  </Button>
                )}
                <Button
                  icon={RefreshCw}
                  busyText="Loading files"
                  onClick={async () => {
                    const result = await send('POST', '/reload');
                    toast(`Loaded ${count(result.files, 'file', 'files')}.`);
                    content.reload();
                  }}
                >
                  Reload files
                </Button>
              </div>
              {groups.map(({ name, icon: Icon, pages }) => (
                <div className="file-group" key={name}>
                  <h2>{name} <span className="muted">{number(pages.length)}</span></h2>
                  <ul>
                    {pages.map((p) => (
                      <li key={p.source}>
                        <Icon size={18} strokeWidth={1.75} />
                        <div>
                          <span dir="auto">{p.title || p.source}</span>
                          {!p.editable && <span className="muted">{p.source}</span>}
                        </div>
                        {p.editable && (
                          <>
                            <IconButton icon={Pencil} label={`Edit ${p.title}`} onClick={async () => {
                              try {
                                setEditing({ page: await get(`/content/file?source=${encodeURIComponent(p.source)}`), source: p.source });
                              } catch (err) {
                                toast(err.message, 'bad');
                              }
                            }} />
                            <IconButton icon={Trash2} label={`Delete ${p.title}`} onClick={() => setDeleting(p)} />
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {groups.length === 0 && <p className="muted">{c.files ? 'No page matches.' : 'There are no pages yet. Add one above, or put files into the content folder.'}</p>}
            </section>
            {editing && <Editor {...editing} onClose={() => setEditing(null)} onSaved={content.reload} />}
            {deleting && (
              <Confirm
                title="Delete this page?"
                text={`Your chatbot will no longer know “${deleting.title}”. You cannot undo this.`}
                action="Delete page"
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                  await send('DELETE', `/content?source=${encodeURIComponent(deleting.source)}`);
                  toast('Page deleted.');
                  content.reload();
                }}
              />
            )}
          </>
        );
      }}
    </Loaded>
  );
}
