import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import { PRIORITIES, statusOf } from './seed';
import { fmtDate, todayISO } from '../shared/store';

const allListsFlat = (doc) => (doc.spaces || []).flatMap(sp => [
  ...(sp.lists || []).map(l => ({ space: sp.name, folder: null, list: l })),
  ...(sp.folders || []).flatMap(f => (f.lists || []).map(l => ({ space: sp.name, folder: f.name, list: l }))),
]);

/* ClickUp-style quick create modal: Task / Doc / Reminder tabs, list + status chips,
   name, description, field chips and a create split button. */
export default function QuickCreate({ open, onClose, doc, lang, t, list, defaultStatusId, onCreate, onOpenDoc }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [tab, setTab] = useState('task');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [listId, setListId] = useState(list ? list.id : '');
  const [statusId, setStatusId] = useState(defaultStatusId || '');
  const [assignee, setAssignee] = useState(true);         // this build has one person: "me"
  const [due, setDue] = useState('');
  const [priority, setPriority] = useState(null);
  const [tags, setTags] = useState([]);
  const [remindAt, setRemindAt] = useState('');
  const [menu, setMenu] = useState(null);                 // 'list' | 'status' | 'more'
  const inputRef = useRef(null);
  const dateRef = useRef(null);
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const [wbImage, setWbImage] = useState('');
  const [wbNote, setWbNote] = useState('');
  const lists = useMemo(() => allListsFlat(doc), [doc]);
  const current = lists.find(x => x.list.id === listId) || lists[0];
  const statuses = current ? (current.list.statuses || []) : [];

  useEffect(() => {
    if (!open) return;
    setTitle(''); setDesc(''); setDue(''); setPriority(null); setTags([]); setRemindAt('');
    setTab('task'); setMenu(null); setWbImage(''); setWbNote('');
    const lid = list ? list.id : (lists[0] ? lists[0].list.id : '');
    setListId(lid);
    const e = lists.find(x => x.list.id === lid);
    setStatusId(defaultStatusId || (e && e.list.statuses && e.list.statuses[0] ? e.list.statuses[0].id : ''));
    setTimeout(() => inputRef.current && inputRef.current.focus(), 60);
  }, [open]);

  useEffect(() => {
    if (!statuses.length) return;
    if (!statuses.some(s => s.id === statusId)) setStatusId(statuses[0].id);
  }, [listId, doc]);

  if (!open) return null;

  const submit = () => {
    const name = title.trim() || L('مهمة بدون عنوان', 'Untitled task');
    onCreate({
      title: name, desc, listId, statusId: statusId || (statuses[0] && statuses[0].id),
      due: due || null, priority, tags, remindAt: remindAt || null,
      whiteboard: wbImage || null, boardNote: wbNote || '',
    });
    onClose();
  };

  const chip = (icon, label, onClick, on, extra) => (
    <button className={cls('qc-chip', on && 'is-on')} onClick={onClick} {...extra}>
      <Icon name={icon} size={14} />{label}
    </button>
  );

  return (
    <div className="qc-overlay" onMouseDown={(e) => { if (e.target.classList.contains('qc-overlay')) onClose(); }}>
      <div className="qc-card" onMouseDown={() => setMenu(null)}>
        <div className="qc-tabs">
          {[['task', L('مهمة', 'Task')], ['doc', L('مستند', 'Doc')], ['reminder', L('تذكير', 'Reminder')], ['whiteboard', L('سبورة', 'Whiteboard')], ['dashboard', L('لوحة', 'Dashboard')]].map(([id, label]) => (
            <button key={id} className={cls('qc-tab', tab === id && 'is-active')}
              onClick={() => { if (id === 'doc') { onClose(); onOpenDoc && onOpenDoc(); return; } setTab(id); }}>{label}</button>
          ))}
          <div className="grow" />
          <button className="icon-btn" title={L('تكبير', 'Expand')} onClick={() => inputRef.current && inputRef.current.focus()}><Icon name="drag" size={15} /></button>
          <button className="icon-btn" title={t('close')} onClick={onClose}><Icon name="x" size={15} /></button>
        </div>

        <div className="qc-body">
          {tab === 'whiteboard' && (
            <div className="qc-wb">
              <div className="qc-wb-bar">
                <span className="tiny muted">{L('ارسم أو الصق ملاحظات لاصقة على المهمة.', 'Draw or jot sticky notes for the task.')}</span>
                <div className="grow" />
                <button className="btn btn-sm" onClick={() => {
                  const c = canvasRef.current; if (!c) return;
                  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height);
                }}>{L('امسح السبورة', 'Clear board')}</button>
              </div>
              <canvas ref={canvasRef} width={560} height={240} className="qc-wb-canvas"
                onPointerDown={(e) => {
                  const c = canvasRef.current; const r = c.getBoundingClientRect();
                  drawing.current = true;
                  const ctx = c.getContext('2d');
                  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#7B68EE';
                  ctx.lineWidth = 2; ctx.lineCap = 'round';
                  ctx.beginPath(); ctx.moveTo(e.clientX - r.left, e.clientY - r.top);
                }}
                onPointerMove={(e) => {
                  if (!drawing.current) return;
                  const c = canvasRef.current; const r = c.getBoundingClientRect();
                  const ctx = c.getContext('2d');
                  ctx.lineTo(e.clientX - r.left, e.clientY - r.top); ctx.stroke();
                }}
                onPointerUp={() => { drawing.current = false; const c = canvasRef.current; if (c) setWbImage(c.toDataURL('image/png')); }}
                onPointerLeave={() => { drawing.current = false; }}
              />
              <textarea className="input qc-wb-note" rows={3} value={wbNote} onChange={e => setWbNote(e.target.value)}
                placeholder={L('ملاحظة لاصقة على السبورة…', 'Sticky note on the board…')} />
            </div>
          )}
          {tab === 'dashboard' && (
            <div className="qc-dash">
              <div className="qc-dash-title">{L('ملخص قبل الإنشاء', 'Summary before you create')}</div>
              <div className="qc-dash-grid">
                <div><span className="tiny muted">{L('القايمة', 'List')}</span><b>{current ? current.list.name : '—'}</b></div>
                <div><span className="tiny muted">{L('الحالة', 'Status')}</span><b>{(statuses.find(x => x.id === statusId) || {}).name ? (statuses.find(x => x.id === statusId).name[lang] || statuses.find(x => x.id === statusId).name.ar) : '—'}</b></div>
                <div><span className="tiny muted">{L('الاستحقاق', 'Due')}</span><b>{due ? fmtDate(due, lang) : '—'}</b></div>
                <div><span className="tiny muted">{L('الأولوية', 'Priority')}</span><b>{priority ? t(priority) : '—'}</b></div>
                <div><span className="tiny muted">{L('التاجات', 'Tags')}</span><b>{tags.length ? tags.join(', ') : '—'}</b></div>
                <div><span className="tiny muted">{L('التذكير', 'Reminder')}</span><b>{remindAt ? remindAt.replace('T', ' ') : '—'}</b></div>
                <div><span className="tiny muted">{L('المهام في القايمة', 'Tasks in list')}</span><b>{(current && current.list.tasks ? current.list.tasks.length : 0)}</b></div>
                <div><span className="tiny muted">{L('سبورة', 'Whiteboard')}</span><b>{wbImage ? L('فيها رسم', 'has drawing') : '—'}</b></div>
              </div>
            </div>
          )}
          {tab === 'task' && (<>
          <div className="qc-chips">
            <button className="qc-select" onClick={(e) => { e.stopPropagation(); setMenu(menu === 'list' ? null : 'list'); }}>
              <Icon name="list" size={14} />
              <span className="truncate">{current ? current.list.name : L('اختر قايمة', 'Pick a list')}</span>
              <Icon name="chevron" size={13} />
            </button>
            <button className="qc-select" onClick={(e) => { e.stopPropagation(); setMenu(menu === 'status' ? null : 'status'); }}>
              <span className="dot" style={{ background: (statusOf(current ? current.list : { statuses: [] }, statusId) || {}).color || 'var(--text-3)' }} />
              <span className="truncate">{(statuses.find(s => s.id === statusId) ? (statuses.find(s => s.id === statusId).name[lang] || statuses.find(s => s.id === statusId).name.ar) : L('الحالة', 'Status'))}</span>
              <Icon name="chevron" size={13} />
            </button>
            {menu === 'list' && (
              <div className="qc-menu" onClick={(e) => e.stopPropagation()}>
                {lists.map(x => (
                  <button key={x.list.id} className={cls('qc-menu-row', x.list.id === listId && 'is-on')}
                    onClick={() => { setListId(x.list.id); setMenu(null); }}>
                    <Icon name="list" size={13} />
                    <span className="truncate">{x.space}{x.folder ? ' › ' + x.folder : ''} › {x.list.name}</span>
                  </button>
                ))}
              </div>
            )}
            {menu === 'status' && (
              <div className="qc-menu" onClick={(e) => e.stopPropagation()}>
                {statuses.map(s => (
                  <button key={s.id} className={cls('qc-menu-row', s.id === statusId && 'is-on')}
                    onClick={() => { setStatusId(s.id); setMenu(null); }}>
                    <span className="dot" style={{ background: s.color }} />
                    <span className="truncate">{s.name[lang] || s.name.ar}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <input ref={inputRef} className="qc-title" value={title} onChange={e => setTitle(e.target.value)}
            placeholder={L("اسم المهمة أو اكتب / للأوامر", "Task name or type '/' for commands")}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } if (e.key === 'Escape') onClose(); }} />

          <textarea className="qc-desc" value={desc} onChange={e => setDesc(e.target.value)} rows={3}
            placeholder={L('أضف وصف للمهمة', 'Add a description')} />

          <div className="qc-chips qc-chips-fields">
            {chip('flag', assignee ? L('أنا', 'Me') : L('المسؤول', 'Assignee'), () => setAssignee(v => !v), assignee)}
            {chip('calendar', due ? fmtDate(due, lang) : L('تاريخ الاستحقاق', 'Due date'), (e) => { e.stopPropagation(); if (dateRef.current) { dateRef.current.showPicker ? dateRef.current.showPicker() : dateRef.current.click(); } }, !!due)}
            {chip('flag', priority ? t(priority) : L('الأولوية', 'Priority'), (e) => { e.stopPropagation(); setMenu(menu === 'prio' ? null : 'prio'); }, !!priority)}
            {chip('tag', tags.length ? tags.join(', ') : L('تاكات', 'Tags'), (e) => { e.stopPropagation(); setMenu(menu === 'tags' ? null : 'tags'); }, tags.length > 0)}
            {chip('clock', remindAt ? L('فيه تذكير', 'Reminder set') : L('تذكير', 'Reminder'), (e) => { e.stopPropagation(); setMenu(menu === 'rem' ? null : 'rem'); }, !!remindAt)}
            {menu === 'prio' && (
              <div className="qc-menu" onClick={e => e.stopPropagation()}>
                <button className="qc-menu-row" onClick={() => { setPriority(null); setMenu(null); }}>{L('بدون أولوية', 'No priority')}</button>
                {PRIORITIES.map(p => (
                  <button key={p.id} className={cls('qc-menu-row', priority === p.id && 'is-on')} onClick={() => { setPriority(p.id); setMenu(null); }}>
                    <Icon name="flag" size={13} /><span>{t(p.id)}</span>
                  </button>
                ))}
              </div>
            )}
            {menu === 'tags' && (
              <div className="qc-menu" onClick={e => e.stopPropagation()}>
                <input className="input input-sm" placeholder={L('اكتب تاج واضغط إنتر', 'Type a tag and press Enter')}
                  onKeyDown={e => {
                    if (e.key !== 'Enter') return;
                    const v = e.currentTarget.value.trim();
                    if (v) setTags(ts => ts.includes(v) ? ts : [...ts, v]);
                    e.currentTarget.value = '';
                  }} />
                {tags.map(tg => (
                  <button key={tg} className="qc-menu-row" onClick={() => setTags(ts => ts.filter(x => x !== tg))}>
                    <Icon name="x" size={12} /><span>{tg}</span>
                  </button>
                ))}
              </div>
            )}
            {menu === 'rem' && (
              <div className="qc-menu" onClick={e => e.stopPropagation()}>
                <div className="qc-menu-label">{L('وقت التذكير', 'Remind me at')}</div>
                <input className="input input-sm" type="datetime-local" value={remindAt} onChange={e => setRemindAt(e.target.value)} />
              </div>
            )}
          </div>

          <div className="qc-fields">
            <div className="qc-fields-label">{L('حقول', 'Fields')}</div>
            <button className="btn btn-sm">{L('+ إنشاء حقل جديد', '+ Create new field')}</button>
          </div>
          </>)}
        </div>

        <div className="qc-foot">
          <button className="btn btn-ghost btn-sm"><Icon name="sparkle" size={14} />{L('قوالب', 'Templates')}</button>
          <div className="grow" />
          <button className="icon-btn" title={L('إرفاق', 'Attach')}><Icon name="link" size={15} /></button>
          <button className={cls('icon-btn', remindAt && 'is-on')} title={L('تذكير', 'Reminder')} onClick={() => setMenu(menu === 'rem' ? null : 'rem')}><Icon name="bell" size={15} /></button>
          <div className="qc-create">
            <button className="btn btn-primary" onClick={submit}>{L('إنشاء مهمة', 'Create Task')}</button>
            <button className="btn btn-primary qc-create-more" onClick={(e) => { e.stopPropagation(); setMenu(menu === 'more' ? null : 'more'); }}><Icon name="chevron" size={13} /></button>
            {menu === 'more' && (
              <div className="qc-menu qc-menu-end" onClick={e => e.stopPropagation()}>
                <button className="qc-menu-row" onClick={submit}>{L('إنشاء ومهمة تانية', 'Create and add another')}</button>
                <button className="qc-menu-row" onClick={() => { submit(); }}>{L('إنشاء وفتح', 'Create and open')}</button>
              </div>
            )}
          </div>
        </div>
      </div>
      <input ref={dateRef} type="date" className="qc-date-hidden" value={due} onChange={e => setDue(e.target.value)} />
    </div>
  );
}
