import { useState } from 'react';
import { ArrowLeft, CircleAlert, CircleQuestionMark, FileText, MessagesSquare, ShieldCheck, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { get, send } from '../api.js';
import { ago, count, fullDate, number } from '../format.js';
import { Button, Confirm, Empty, IconButton, Loaded, NeedsText, PageLink, Segmented, useData, useToast } from '../ui.jsx';

const FILTERS = {
  all: ['All', () => true],
  unanswered: ['No answer', (c) => c.unanswered > 0],
  blocked: ['Refused', (c) => c.blocked > 0],
};

function Note({ message: m }) {
  if (m.status === 'blocked') return <span className="bubble-note"><ShieldCheck size={15} /> Refused as an attempt to manipulate the bot</span>;
  if (m.status === 'unanswered') return <span className="bubble-note"><CircleQuestionMark size={15} /> No answer found</span>;
  if (m.status === 'error') return <span className="bubble-note"><CircleAlert size={15} /> The AI model could not be reached</span>;
  return (
    <>
      {m.sources.length > 0 && <span className="bubble-note"><FileText size={15} /> {m.sources.map((s) => s.title).join(', ')}</span>}
      {m.rating === 1 && <span className="bubble-note"><ThumbsUp size={15} /> Rated helpful</span>}
      {m.rating === -1 && <span className="bubble-note"><ThumbsDown size={15} /> Rated not helpful</span>}
    </>
  );
}

function Thread({ chat, onDeleted }) {
  const thread = useData(() => get(`/conversations/${encodeURIComponent(chat.id)}`), [chat.id]);
  const [asking, setAsking] = useState(false);
  const toast = useToast();
  return (
    <section className="thread" aria-label="Conversation">
      <header>
        <a className="icon-button back" href="#/chats" aria-label="Back to all chats">
          <ArrowLeft size={18} />
        </a>
        <p>
          {fullDate(chat.startedAt)}
          {chat.page && (
            <>
              <br />
              <PageLink url={chat.page} />
            </>
          )}
        </p>
        <IconButton icon={Trash2} label="Delete chat" onClick={() => setAsking(true)} />
      </header>
      <Loaded from={thread}>
        {({ messages }) => (
          <div className="bubbles">
            {messages.map((m) => [
              <div className="bubble asked" dir="auto" key={`${m.id}q`}>{m.question}</div>,
              <div className="bubble answered" dir="auto" key={`${m.id}a`}>
                {m.answer}
                <Note message={m} />
              </div>,
            ])}
          </div>
        )}
      </Loaded>
      {asking && (
        <Confirm
          title="Delete this chat?"
          text="This also deletes any message the visitor sent from it. You cannot undo this."
          action="Delete chat"
          onClose={() => setAsking(false)}
          onConfirm={async () => {
            await send('DELETE', `/conversations/${encodeURIComponent(chat.id)}`);
            toast('Chat deleted.');
            onDeleted();
          }}
        />
      )}
    </section>
  );
}

export default function Chats({ overview, detail }) {
  const [filter, setFilter] = useState('all');
  const [older, setOlder] = useState([]);
  const [more, setMore] = useState(true);
  const list = useData(async () => {
    const result = await get('/conversations');
    setOlder([]);
    setMore(result.conversations.length === 50);
    return result;
  }, []);
  if (overview.stats.mode !== 'full') return <><h1>Chats</h1><NeedsText /></>;

  return (
    <Loaded from={list}>
      {({ conversations }) => {
        const all = [...conversations, ...older];
        const shown = all.filter(FILTERS[filter][1]);
        const open = all.find((c) => c.id === detail);
        return (
          <>
            <div className={`page-head ${open ? 'hide-small' : ''}`}>
              <h1>Chats</h1>
              <Segmented label="Show" value={filter} options={Object.entries(FILTERS).map(([id, [text]]) => [id, text])} onChange={setFilter} />
            </div>
            {all.length === 0 ? (
              <Empty icon={MessagesSquare} title="No chats yet">Conversations with your visitors show up here.</Empty>
            ) : (
              <div className={`split ${open ? 'has-open' : ''}`}>
                <div className="chat-list">
                  {shown.map((c) => (
                    <a key={c.id} href={`#/chats/${encodeURIComponent(c.id)}`} aria-current={c.id === open?.id ? 'true' : undefined}>
                      <span className="chat-title" dir="auto">{c.firstQuestion || 'Chat'}</span>
                      <span className="chat-meta">
                        {ago(c.updatedAt)}
                        <span>{count(c.messages, 'question', 'questions')}</span>
                        {c.unanswered > 0 && <span className="flag asked"><CircleQuestionMark size={14} /> {number(c.unanswered)} no answer</span>}
                        {c.blocked > 0 && <span className="flag"><ShieldCheck size={14} /> {number(c.blocked)} refused</span>}
                      </span>
                    </a>
                  ))}
                  {shown.length === 0 && <p className="muted pad">No chats match this filter.</p>}
                  {more && (
                    <Button
                      onClick={async () => {
                        const next = (await get(`/conversations?before=${all.at(-1).updatedAt}`)).conversations;
                        setOlder([...older, ...next]);
                        setMore(next.length === 50);
                      }}
                    >
                      Load older chats
                    </Button>
                  )}
                </div>
                {open ? (
                  <Thread key={open.id} chat={open} onDeleted={() => { location.hash = '#/chats'; list.reload(); }} />
                ) : (
                  <div className="thread placeholder">
                    <MessagesSquare size={28} strokeWidth={1.5} />
                    <p>Choose a chat to read it.</p>
                  </div>
                )}
              </div>
            )}
          </>
        );
      }}
    </Loaded>
  );
}
