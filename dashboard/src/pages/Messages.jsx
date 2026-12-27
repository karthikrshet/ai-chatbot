import { useState } from 'react';
import { Check, Download, Inbox, Reply, RotateCcw, Trash2 } from 'lucide-react';
import { get, request, send } from '../api.js';
import { ago, fullDate, number } from '../format.js';
import { Button, Confirm, Empty, IconButton, Loaded, PageLink, Segmented, useData, useToast } from '../ui.jsx';

async function download() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await (await request('GET', '/leads.csv')).blob());
  link.download = 'messages.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function Messages({ reload }) {
  const [filter, setFilter] = useState('new');
  const [deleting, setDeleting] = useState(null);
  const list = useData(() => get('/leads'), []);
  const toast = useToast();
  const refresh = () => {
    list.reload();
    reload();
  };
  return (
    <Loaded from={list}>
      {({ enabled, leads }) => {
        const shown = leads.filter((l) => l.status === filter);
        const waiting = leads.filter((l) => l.status === 'new').length;
        return (
          <>
            <div className="page-head">
              <div>
                <h1>Messages</h1>
                <p className="lead">Visitors who wanted to talk to a person.</p>
              </div>
              <div className="actions">
                <Segmented label="Show" value={filter} options={[['new', waiting ? `New (${number(waiting)})` : 'New'], ['done', 'Done']]} onChange={setFilter} />
                {leads.length > 0 && <Button icon={Download} onClick={download}>Export</Button>}
              </div>
            </div>
            {!enabled && <div className="notice"><p>The contact form is turned off. Remove <code>HANDOFF_ENABLED=false</code> from your <code>.env</code> file to show it to visitors.</p></div>}
            {shown.length === 0 ? (
              <Empty icon={Inbox} title={filter === 'new' ? 'No new messages' : 'Nothing marked as done'}>
                {filter === 'new' ? 'Visitors can write to you from the envelope in the chat, or when the bot has no answer.' : 'Messages move here when you mark them as done.'}
              </Empty>
            ) : (
              <ul className="message-list">
                {shown.map((l) => (
                  <li key={l.id}>
                    <header>
                      <h2>{l.name || l.email}</h2>
                      <span className="muted" title={fullDate(l.createdAt)}>{ago(l.createdAt)}</span>
                    </header>
                    <p className="message-text" dir="auto">{l.message}</p>
                    <p className="muted">
                      {l.name && <>{l.email}<br /></>}
                      {l.page && <>Sent from <PageLink url={l.page} /></>}
                    </p>
                    <div className="actions">
                      <a className="button primary" href={`mailto:${encodeURIComponent(l.email).replace(/%40/g, '@')}`}><Reply size={17} />Reply</a>
                      <Button
                        icon={l.status === 'new' ? Check : RotateCcw}
                        onClick={async () => {
                          await send('PATCH', `/leads/${l.id}`, { status: l.status === 'new' ? 'done' : 'new' });
                          refresh();
                        }}
                      >
                        {l.status === 'new' ? 'Mark as done' : 'Move back to new'}
                      </Button>
                      <IconButton icon={Trash2} label="Delete message" onClick={() => setDeleting(l)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {deleting && (
              <Confirm
                title="Delete this message?"
                text={`The message from ${deleting.name || deleting.email} will be gone for good.`}
                action="Delete message"
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                  await send('DELETE', `/leads/${deleting.id}`);
                  toast('Message deleted.');
                  refresh();
                }}
              />
            )}
          </>
        );
      }}
    </Loaded>
  );
}
