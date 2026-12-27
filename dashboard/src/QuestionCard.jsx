import { useState } from 'react';
import { Check, Link2, PenLine, ThumbsDown, X } from 'lucide-react';
import { send } from './api.js';
import { ago, count, fullDate } from './format.js';
import { Button, Form, GrowingText, useToast } from './ui.jsx';

/** Why this question is on the list. */
function Reason({ question: q }) {
  if (q.notHelpful === q.count) {
    return (
      <span className="muted with-icon" title={fullDate(q.lastAsked)}>
        <ThumbsDown size={15} />
        {q.count === 1 ? 'A visitor' : `${count(q.count, 'visitor', 'visitors')}`} rated the answer not helpful
      </span>
    );
  }
  return (
    <span className="muted" title={fullDate(q.lastAsked)}>
      Asked {q.count === 1 ? 'once' : count(q.count, 'time', 'times')}, most recently {ago(q.lastAsked)}
    </span>
  );
}

/** A visitor's open question, with room to answer it right below. */
export default function QuestionCard({ question, onDone }) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState('');
  const [link, setLink] = useState(null);
  const [saved, setSaved] = useState(false);
  const toast = useToast();

  async function save() {
    await send('POST', '/questions/answer', { question: question.question, answer, url: link?.trim() || undefined });
    setSaved(true);
    toast('Saved. Your chatbot knows this now.');
    setTimeout(onDone, 1600);
  }

  return (
    <article className="qa">
      <div className="bubble asked" dir="auto">
        {question.question}
      </div>
      {saved ? (
        <div className="bubble answered settle" dir="auto">
          {answer}
          <span className="bubble-note">
            <Check size={15} /> Saved
          </span>
        </div>
      ) : open ? (
        <Form onSubmit={save} className="reply">
          {(busy) => (
            <>
              <GrowingText value={answer} onChange={setAnswer} required autoFocus aria-label="Your answer" placeholder="Write what visitors should hear" />
              {link !== null && <input type="text" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Link to a page" placeholder="https://your-site.com/page" />}
              <div className="actions">
                <button className="button primary" disabled={busy}>
                  Save answer
                </button>
                {link === null && (
                  <Button kind="quiet" icon={Link2} onClick={() => setLink('')}>
                    Add link
                  </Button>
                )}
                <Button kind="quiet" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              </div>
            </>
          )}
        </Form>
      ) : (
        <div className="qa-foot">
          <Button kind="soft" icon={PenLine} onClick={() => setOpen(true)}>
            Write answer
          </Button>
          <Button
            kind="quiet"
            icon={X}
            onClick={async () => {
              await send('POST', '/questions/dismiss', { question: question.question });
              onDone();
            }}
          >
            Dismiss
          </Button>
          <Reason question={question} />
        </div>
      )}
    </article>
  );
}
