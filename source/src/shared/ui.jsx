import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/* ------------------------------------------------------------------ icons */
const P = {
  plus: 'M12 5v14M5 12h14',
  check: 'M4.5 12.5l5 5L20 7',
  x: 'M6 6l12 12M18 6L6 18',
  chevron: 'M9 6l6 6-6 6',
  chevronDown: 'M6 9l6 6 6-6',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  more: 'M12 5.5h.01M12 12h.01M12 18.5h.01',
  trash: 'M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13',
  edit: 'M4 20h4l10-10-4-4L4 16v4z',
  star: 'M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.8l5.9-.9z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3 2',
  tag: 'M20.6 13.4L12 22l-9-9V3h10l7.6 7.6a2 2 0 010 2.8zM7.5 7.5h.01',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
  folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  home: 'M4 11l8-7 8 7v9a1 1 0 01-1 1h-5v-6H10v6H5a1 1 0 01-1-1z',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4',
  moon: 'M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.6 2.4 4 5.6 4 9s-1.4 6.6-4 9c-2.6-2.4-4-5.6-4-9s1.4-6.6 4-9z',
  download: 'M12 3v12M7 11l5 5 5-5M4 21h16',
  upload: 'M12 16V4M7 8l5-5 5 5M4 21h16',
  archive: 'M3 5h18v4H3zM5 9v11h14V9M10 13h4',
  copy: 'M9 9h11v11H9zM4 15V4h11',
  grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  arrowUp: 'M12 20V5M6 11l6-6 6 6',
  arrowDown: 'M12 4v15M6 13l6 6 6-6',
  flag: 'M5 21V4h9l-1 3h7l-2 5 2 5h-7l-1-3H5',
  subtask: 'M6 4v8a4 4 0 004 4h8M14 12l4 4-4 4',
  alert: 'M12 8v5M12 17h.01M10.3 3.9L2.6 17.3A1.6 1.6 0 004 19.8h16a1.6 1.6 0 001.4-2.5L13.7 3.9a1.6 1.6 0 00-2.8 0z',
  undo: 'M9 8H4V3M4 8a9 9 0 1115 7',
  redo: 'M15 8h5V3M20 8A9 9 0 105 15',
  settings: 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1A1.7 1.7 0 005 19.4l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.7 1.7 0 003 13.7H3a2 2 0 110-4h.1A1.7 1.7 0 004.6 6.8l-.1-.1a2 2 0 112.8-2.8l.1.1A1.7 1.7 0 0010 3.1V3a2 2 0 114 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 001.2 2.9H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  command: 'M9 3a3 3 0 013 3v12a3 3 0 11-3-3h6a3 3 0 11-3 3V6a3 3 0 113 3H9a3 3 0 01-3-3 3 3 0 013-3z',
  panel: 'M3 5h18v14H3zM9 5v14',
  inbox: 'M4 13h4l2 3h4l2-3h4M4 13l2-8h12l2 8v6H4z',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z',
  link: 'M10 14a4 4 0 015.7 0l1.6-1.6a4 4 0 10-5.7-5.7L10 8.3M14 10a4 4 0 00-5.7 0L6.7 11.6a4 4 0 105.7 5.7L14 15.7',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  calendarCheck: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  drag: 'M12 3v18M3 12h18M12 3l-2 2M12 3l2 2M12 21l-2-2M12 21l2-2M3 12l2-2M3 12l2 2M21 12l-2-2M21 12l-2 2',
  image: 'M3 5h18v14H3zM8.5 10.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 16.5l-5.5-5.5L9 17.5M3 18.5l4-4',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  form: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4',
  target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM12 13a1 1 0 100-2 1 1 0 000 2z',
  play: 'M7 5l12 7-12 7z',
  stop: 'M7 7h10v10H7z',
  repeat: 'M4 10V8a4 4 0 014-4h9M17 4l3 3-3 3M20 14v2a4 4 0 01-4 4H7M7 20l-3-3 3-3',
  bell: 'M12 3a5 5 0 00-5 5v4l-2 3h14l-2-3V8a5 5 0 00-5-5zM10 20a2 2 0 004 0',
  chart: 'M4 20V11M10 20V4M16 20v-6M2 20h20',
  columns: 'M4 5h16v14H4zM10 5v14M16 5v14',
  filterList: 'M4 6h16M7 12h10M10 18h4',
};

export function Icon({ name, size = 18, className = '', style }) {
  const d = P[name] || P.dots;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ------------------------------------------------------------------ helpers */
export const cls = (...xs) => xs.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ i18n context */
const I18nCtx = createContext({ lang: 'ar', t: (k) => k, setLang: () => {} });
export const useI18n = () => useContext(I18nCtx);
export function I18nProvider({ lang, setLang, t, children }) {
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

/* ------------------------------------------------------------------ modal */
export function Modal({ open, onClose, title, sub, children, footer, size = '', closeOnOverlay = true }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); } };
    document.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector('input, textarea, select, button');
    if (first) setTimeout(() => first.focus(), 40);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="overlay" onMouseDown={(e) => { if (closeOnOverlay && e.target === e.currentTarget) onClose?.(); }}>
      <div className={cls('modal', size)} ref={ref} role="dialog" aria-modal="true">
        {(title || sub) && (
          <div className="modal-head">
            <div className="grow">
              {title && <div className="modal-title">{title}</div>}
              {sub && <div className="modal-sub">{sub}</div>}
            </div>
            <button className="icon-btn modal-close" onClick={onClose} aria-label="close"><Icon name="x" /></button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ context menu */
export function useMenu() {
  const [state, setState] = useState(null);
  const open = useCallback((e, items, opts = {}) => {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.stopPropagation) e.stopPropagation();
    const x = e?.clientX ?? (opts.x ?? 120);
    const y = e?.clientY ?? (opts.y ?? 120);
    setState({ x, y, items, minWidth: opts.minWidth });
  }, []);
  const close = useCallback(() => setState(null), []);

  useEffect(() => {
    if (!state) return;
    const onDown = (e) => { if (!e.target.closest('.menu')) close(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const onScroll = () => close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [state, close]);

  const node = state ? createPortal(
    <div className="menu" style={{ top: Math.min(state.y, window.innerHeight - 80), left: Math.min(state.x, window.innerWidth - 240), minWidth: state.minWidth }}
      onContextMenu={(e) => e.preventDefault()}>
      {state.items.map((it, i) => {
        if (it === '-' || it.sep) return <div className="menu-sep" key={'s' + i} />;
        if (it.label && !it.onClick && !it.run) return <div className="menu-label" key={'l' + i}>{it.label}</div>;
        if (it.custom) return <div key={'c' + i}>{it.custom}</div>;
        return (
          <button key={i} className={cls('menu-item', it.danger && 'danger')}
            onClick={() => { close(); (it.onClick || it.run)?.(); }}>
            {it.icon ? <Icon name={it.icon} /> : null}
            <span className="grow truncate">{it.label}</span>
            {it.checked ? <Icon name="check" className="menu-check" /> : null}
            {it.kbd ? <span className="kbd">{it.kbd}</span> : null}
          </button>
        );
      })}
    </div>,
    document.body
  ) : null;

  return { open, close, node, isOpen: !!state };
}

/* ------------------------------------------------------------------ toasts */
export function useToasts() {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, opts = {}) => {
    const id = Math.random().toString(36).slice(2);
    setItems(list => [...list, { id, msg, action: opts.action, actionLabel: opts.actionLabel }]);
    setTimeout(() => setItems(list => list.filter(x => x.id !== id)), opts.ms || 3200);
  }, []);
  const node = createPortal(
    <div className="toasts">
      {items.map(it => (
        <div className="toast" key={it.id}>
          <span className="grow">{it.msg}</span>
          {it.action ? <button onClick={() => { it.action(); setItems(l => l.filter(x => x.id !== it.id)); }}>{it.actionLabel}</button> : null}
        </div>
      ))}
    </div>,
    document.body
  );
  return { push, node };
}

/* ------------------------------------------------------------------ confirm */
export function useConfirm() {
  const [req, setReq] = useState(null);
  const ask = useCallback((opts) => new Promise(resolve => {
    setReq({ ...opts, resolve });
  }), []);
  const finish = (val) => { req?.resolve(val); setReq(null); };
  const node = req ? createPortal(
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) finish(false); }}>
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal-head">
          <div className="grow">
            <div className="modal-title">{req.title}</div>
            {req.body && <div className="modal-sub">{req.body}</div>}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={() => finish(false)}>{req.cancelText || 'إلغاء'}</button>
          <button className={cls('btn', req.danger === false ? 'btn-primary' : 'btn-primary')}
            style={req.danger === false ? undefined : { background: 'var(--danger)' }}
            onClick={() => finish(true)}>{req.confirmText || 'تأكيد'}</button>
        </div>
      </div>
    </div>,
    document.body
  ) : null;
  return { ask, node };
}

/* ------------------------------------------------------------------ palette */
export function CommandPalette({ open, onClose, items, placeholder, emptyText }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef(null);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items.slice(0, 30);
    const ops = {}; const words = [];
    s.split(/\s+/).forEach(tok => {
      const m = tok.match(/^(tag|status|priority|due|assignee|label|member|list|space):(.+)$/);
      if (m) ops[m[1]] = m[2]; else if (tok) words.push(tok);
    });
    return items.filter(it => {
      const hay = (it.label + ' ' + (it.hint || '')).toLowerCase();
      if (words.length && !words.every(w => hay.includes(w))) return false;
      const tags = (it.tags || []).join(' ').toLowerCase();
      return Object.entries(ops).every(([k, v]) => tags.includes(k + ':' + v) || tags.includes(v));
    }).slice(0, 30);
  }, [q, items]);

  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => inputRef.current?.focus(), 30); } }, [open]);
  useEffect(() => { setIdx(0); }, [q]);

  if (!open) return null;
  const run = (it) => { onClose?.(); it?.run?.(); };
  return createPortal(
    <div className="palette" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="palette-box">
        <input ref={inputRef} className="palette-input" value={q} placeholder={placeholder}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, list.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); run(list[idx]); }
            else if (e.key === 'Escape') { e.preventDefault(); onClose?.(); }
          }} />
        <div className="palette-list">
          {list.length === 0 && <div className="palette-empty">{emptyText}</div>}
          {list.map((it, i) => (
            <div key={it.id || i} className={cls('palette-item', i === idx && 'is-active')}
              onMouseEnter={() => setIdx(i)} onClick={() => run(it)}>
              <Icon name={it.icon || 'search'} />
              <span className="truncate">{it.label}</span>
              {it.hint ? <span className="where">{it.hint}</span> : null}
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ small bits */
export function Checkbox({ checked, onChange, label, className }) {
  return (
    <label className={cls('checkbox', className)} onClick={(e) => e.stopPropagation()}>
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="box"><Icon name="check" /></span>
      {label ? <span>{label}</span> : null}
    </label>
  );
}

export function EmptyState({ icon = 'inbox', title, sub, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={24} /></div>
      {title ? <div className="empty-title">{title}</div> : null}
      {sub ? <div className="empty-sub">{sub}</div> : null}
      {action}
    </div>
  );
}

export function ThemeToggle({ theme, setTheme, lang = 'ar' }) {
  const dark = theme === 'dark';
  const label = dark ? (lang === 'ar' ? 'فاتح' : 'Light') : (lang === 'ar' ? 'غامق' : 'Dark');
  return (
    <button className="btn btn-sm theme-toggle" title={label} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <Icon name={dark ? 'sun' : 'moon'} size={15} />
      <span className="theme-toggle-label">{label}</span>
    </button>
  );
}

export function LangToggle({ lang, setLang }) {
  return (
    <div className="lang-switch" role="group" aria-label={lang === 'ar' ? 'اللغة' : 'Language'}>
      <button className={cls('btn btn-sm', lang === 'ar' && 'btn-primary')} title="العربية" onClick={() => setLang('ar')}>عربي</button>
      <button className={cls('btn btn-sm', lang === 'en' && 'btn-primary')} title="English" onClick={() => setLang('en')}>English</button>
    </div>
  );
}

export function Progress({ value }) {
  return <div className="progress"><i style={{ width: Math.max(0, Math.min(100, value)) + '%' }} /></div>;
}

export function useTheme(initial = 'light') {
  const [theme, setTheme] = useState(() => localStorage.getItem('flow-theme') || initial);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('flow-theme', theme);
  }, [theme]);
  return [theme, setTheme];
}

export function useLang(initial = 'ar') {
  const [lang, setLang] = useState(() => localStorage.getItem('flow-lang') || initial);
  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    localStorage.setItem('flow-lang', lang);
  }, [lang]);
  return [lang, setLang];
}