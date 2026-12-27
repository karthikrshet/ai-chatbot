import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';

// ---------- Toasts ----------
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((text, kind = 'good') => setToast({ text, kind, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), toast.kind === 'bad' ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toasts" role="status">
        {toast && (
          <div className={`toast ${toast.kind}`} key={toast.id}>
            {toast.kind === 'bad' ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
            <span>{toast.text}</span>
            <button className="icon-button" aria-label="Close message" onClick={() => setToast(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </ToastContext>
  );
}

// ---------- Data ----------
/** Load data, keep showing the old data while it reloads. */
export function useData(load, deps) {
  const [state, setState] = useState({ data: null, error: null });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    load().then(
      (data) => current && setState({ data, error: null }),
      (error) => current && setState((s) => ({ data: s.data, error }))
    );
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}

/** Shows a loading, error or ready state for useData. */
export function Loaded({ from, children }) {
  if (from.data) return children(from.data);
  if (from.error) {
    return (
      <div className="notice bad" role="alert">
        <CircleAlert size={18} />
        <p>{from.error.message}</p>
        <Button onClick={from.reload}>Try again</Button>
      </div>
    );
  }
  return (
    <div className="skeleton" role="status" aria-label="Loading">
      <i />
      <i />
      <i />
    </div>
  );
}

// ---------- Controls ----------
/** Button that disables itself and reports problems while its action runs. */
export function Button({ kind = '', icon: Icon, onClick, children, busyText, className = '', ...props }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function run(event) {
    const result = onClick?.(event);
    if (!(result instanceof Promise)) return;
    setBusy(true);
    try {
      await result;
    } catch (err) {
      toast(err.message, 'bad');
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className={`button ${kind} ${className}`} disabled={busy} onClick={run} {...props}>
      {Icon && <Icon size={17} />}
      {busy && busyText ? busyText : children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, onClick, ...props }) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} onClick={onClick} {...props}>
      <Icon size={18} />
    </button>
  );
}

/** Form whose submit button waits for an async action. */
export function Form({ onSubmit, children, ...props }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onSubmit(event);
    } catch (err) {
      toast(err.message, 'bad');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-busy={busy} {...props}>
      {typeof children === 'function' ? children(busy) : children}
    </form>
  );
}

export function Field({ label, hint, children }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && (
        <p className="hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function Segmented({ label, value, options, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button type="button" key={id} aria-pressed={id === value} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Text area that grows with its text. */
export function GrowingText({ value, onChange, minRows = 3, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight + 2, 480)}px`;
  }, [value]);
  return <textarea ref={ref} rows={minRows} value={value} onChange={(e) => onChange(e.target.value)} dir="auto" {...props} />;
}

// ---------- Dialogs ----------
export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  const heading = useId();
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-labelledby={heading} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="dialog-head">
        <h2 id={heading}>{title}</h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </div>
      {children}
    </dialog>
  );
}

/** Ask before something that cannot be undone. */
export function Confirm({ title, text, action, onConfirm, onClose }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="actions end">
        <Button onClick={onClose}>Keep</Button>
        <Button kind="danger" onClick={async () => { await onConfirm(); onClose(); }}>
          {action}
        </Button>
      </div>
    </Dialog>
  );
}

// ---------- Small pieces ----------
export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      <Icon size={28} strokeWidth={1.5} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

export function PageLink({ url }) {
  if (!/^https?:\/\//i.test(url || '')) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {url.replace(/^https?:\/\/(www\.)?/, '')}
    </a>
  );
}

export function NeedsText() {
  return (
    <div className="notice">
      <CircleAlert size={18} />
      <p>
        The bot is counting messages but not saving what they say. To see questions here, set <code>ANALYTICS=full</code> in your <code>.env</code> file and restart. Emails, phone numbers and card numbers are hidden before anything is saved.
      </p>
    </div>
  );
}
