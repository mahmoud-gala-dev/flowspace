import React, { useMemo, useState } from 'react';
import { FIELD_TYPES, OPTION_COLORS, typeLabel, normOptions } from './fields';
import { Icon, cls, Modal, Checkbox } from '../shared/ui';
import { statusOf, isClosed, PRIORITIES } from './seed';
import { uid, fmtDate, todayISO } from '../shared/store';

/* ------------------------------------------------------------------ automations */
export function AutomationsModal({ open, onClose, doc, update, list, lang, t }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [draft, setDraft] = useState(null);
  const rules = doc.automations || [];
  const statuses = list ? list.statuses : [];
  const nm = (s) => (s && s.name ? (s.name[lang] || s.name.ar) : '');

  const save = (rule) => update(d => {
    d.automations = d.automations || [];
    const i = d.automations.findIndex(x => x.id === rule.id);
    if (i >= 0) d.automations[i] = rule; else d.automations.push(rule);
  });

  return (
    <Modal open={open} onClose={onClose} title={L('الأتمتة (زي Butler)', 'Automations (Butler-style)')}
      sub={L('لما يحصل كذا ← اعمل كذا. بتشتغل على الجهاز.', 'When this happens → do that. Runs locally.')} size="md"
      footer={<>
        <button className="btn" onClick={onClose}>{t('cancel')}</button>
        <button className="btn btn-primary" onClick={() => setDraft({ id: uid('rule'), when: { status: statuses[0]?.id || '' }, then: { kind: 'priority', value: 'high' } })}>
          <Icon name="plus" size={14} />{L('قاعدة جديدة', 'New rule')}
        </button>
      </>}>
      <div className="col" style={{ gap: 10 }}>
        {draft && (
          <div className="rule-editor">
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="small muted">{L('لما الحالة تبقى', 'When status becomes')}</span>
              <select className="select input-sm" value={draft.when.status} onChange={e => setDraft({ ...draft, when: { status: e.target.value } })}>
                {statuses.map(s => <option key={s.id} value={s.id}>{nm(s)}</option>)}
              </select>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <span className="small muted">{L('اعمل', 'Do')}</span>
              <select className="select input-sm" value={draft.then.kind} onChange={e => setDraft({ ...draft, then: { kind: e.target.value, value: e.target.value === 'priority' ? 'high' : e.target.value === 'due' ? '3' : e.target.value === 'notify' ? (lang === 'ar' ? 'المهمة اتحركت' : 'Task moved') : '' } })}>
                <option value="priority">{L('حدّد الأولوية', 'Set priority')}</option>
                <option value="due">{L('حدّد تاريخ استحقاق (+أيام)', 'Set due (+days)')}</option>
                <option value="tag">{L('ضيف تاج', 'Add tag')}</option>
                <option value="move">{L('انقل لقايمة', 'Move to list')}</option>
                <option value="notify">{L('نبّهني', 'Notify me')}</option>
              </select>
              {draft.then.kind === 'priority' && (
                <select className="select input-sm" value={draft.then.value} onChange={e => setDraft({ ...draft, then: { ...draft.then, value: e.target.value } })}>
                  {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
                </select>
              )}
              {draft.then.kind === 'due' && (
                <input className="input input-sm" type="number" min="0" max="60" style={{ width: 80 }} value={draft.then.value || 0}
                  onChange={e => setDraft({ ...draft, then: { ...draft.then, value: e.target.value } })} />
              )}
              {(draft.then.kind === 'tag' || draft.then.kind === 'notify') && (
                <input className="input input-sm" style={{ width: 160 }} placeholder={draft.then.kind === 'tag' ? L('اسم التاج', 'Tag name') : L('نص التنبيه', 'Notification text')}
                  value={draft.then.value || ''} onChange={e => setDraft({ ...draft, then: { ...draft.then, value: e.target.value } })} />
              )}
              {draft.then.kind === 'move' && (
                <select className="select input-sm" value={draft.then.value} onChange={e => setDraft({ ...draft, then: { ...draft.then, value: e.target.value } })}>
                  <option value="">{L('اختار قايمة', 'Pick a list')}</option>
                  {(doc.spaces || []).flatMap(sp => [
                    ...(sp.lists || []).map(l => ({ id: l.id, name: sp.name + ' › ' + l.name })),
                    ...(sp.folders || []).flatMap(f => (f.lists || []).map(l => ({ id: l.id, name: sp.name + ' › ' + f.name + ' › ' + l.name }))),
                  ]).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              )}
              <button className="btn btn-primary btn-sm" onClick={() => { save(draft); setDraft(null); }}>{t('add')}</button>
            </div>
          </div>
        )}
        {!rules.length && !draft && <div className="small muted">{L('مفيش قواعد لسه.', 'No rules yet.')}</div>}
        {rules.map(r => {
          const st = statuses.find(s => s.id === r.when.status);
          const label = {
            priority: () => L('أولوية ', 'priority ') + t(r.then.value),
            due: () => L('استحقاق +', 'due +') + r.then.value + L(' يوم', ' days'),
            tag: () => L('تاج ', 'tag ') + r.then.value,
            move: () => L('نقل لقايمة', 'move to list'),
            notify: () => L('تنبيه: ', 'notify: ') + (r.then.value || ''),
          }[r.then.kind]?.() || '';
          return (
            <div key={r.id} className="rule-row">
              <Icon name="sparkle" size={14} />
              <span className="small grow">{L('لما الحالة = ', 'When status = ')}<b>{nm(st)}</b> ← {label}</span>
              <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => update(d => { d.automations = (d.automations || []).filter(x => x.id !== r.id); })}><Icon name="x" size={12} /></button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ table view */
export function TableView({ entry, t, lang, onOpen, onPatch, sortBy }) {
  const { list } = entry;
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const tasks = list.tasks || [];
  return (
    <div className="table-wrap">
      <table className="cu-table">
        <thead>
          <tr>
            <th style={{ width: 34 }} />
            <th>{t('task_title')}</th>
            <th style={{ width: 130 }}>{t('status')}</th>
            <th style={{ width: 110 }}>{t('priority')}</th>
            <th style={{ width: 120 }}>{t('due')}</th>
            <th style={{ width: 150 }}>{t('tags')}</th>
            <th style={{ width: 70 }}>{L('تقدير', 'Est.')}</th>
            {(list.customFields || []).filter(f => !(list.hiddenFields || []).includes(f.id)).map(f => (
              <th key={f.id} style={{ width: 150 }}>{f.name[lang] || f.name.ar}{f.required ? <span className="pf-req"> *</span> : null}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tasks.map(task => {
            const st = statusOf(list, task.statusId);
            return (
              <tr key={task.id} className={cls(isClosed(st) && 'is-done')}>
                <td>
                  <Checkbox checked={isClosed(st)} onChange={() => onPatch(task, { statusId: isClosed(st) ? list.statuses[0].id : list.statuses[list.statuses.length - 1].id })} />
                </td>
                <td><button className="link-cell" onClick={() => onOpen(task)}>{task.title || '—'}</button></td>
                <td>
                  <select className="cell-select" value={task.statusId} onChange={e => onPatch(task, { statusId: e.target.value })}>
                    {list.statuses.map(s => <option key={s.id} value={s.id}>{s.name[lang] || s.name.ar}</option>)}
                  </select>
                </td>
                <td>
                  <select className="cell-select" value={task.priority || ''} onChange={e => onPatch(task, { priority: e.target.value || null })}>
                    <option value="">—</option>
                    {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
                  </select>
                </td>
                <td>
                  <input className="cell-input" type="date" value={task.due || ''} onChange={e => onPatch(task, { due: e.target.value || null })} />
                </td>
                <td>
                  <input className="cell-input" value={(task.tags || []).join(', ')} placeholder="—"
                    onChange={e => onPatch(task, { tags: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} />
                </td>
                <td>
                  <input className="cell-input" type="number" min="0" step="0.5" value={task.estimate ?? ''}
                    onChange={e => onPatch(task, { estimate: e.target.value ? Number(e.target.value) : null })} />
                </td>
                {(list.customFields || []).filter(f => !(list.hiddenFields || []).includes(f.id)).map(f => {
                  const v = (task.fields || {})[f.id];
                  const set = (nv) => onPatch(task, { fields: { ...(task.fields || {}), [f.id]: nv } });
                  const opts = normOptions(f);
                  if (f.type === 'checkbox') return <td key={f.id}><input type="checkbox" checked={!!v} onChange={e => set(e.target.checked)} /></td>;
                  if (f.type === 'dropdown') return (
                    <td key={f.id}>
                      <select className="cell-select" value={v || ''} onChange={e => set(e.target.value)}>
                        <option value="">—</option>
                        {opts.map(o => <option key={o.id} value={o.id}>{o.label[lang] || o.label.ar}</option>)}
                      </select>
                    </td>
                  );
                  if (f.type === 'labels') {
                    const arr = Array.isArray(v) ? v : [];
                    return (
                      <td key={f.id}>
                        <div className="cell-multi">
                          {opts.map(o => {
                            const on = arr.includes(o.id) || arr.includes(o.label.ar);
                            return (
                              <button key={o.id} className={cls('cell-chip', on && 'is-on')} style={on ? { background: o.color, borderColor: o.color, color: '#fff' } : { borderColor: o.color, color: o.color }}
                                onClick={() => set(on ? arr.filter(x => x !== o.id && x !== o.label.ar) : [...arr, o.id])}>{o.label[lang] || o.label.ar}</button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  }
                  if (f.type === 'rating') return (
                    <td key={f.id}>
                      <div className="cell-rating">
                        {[1, 2, 3, 4, 5].map(n => (
                          <button key={n} className={cls('cell-star', (v || 0) >= n && 'is-on')} onClick={() => set((v || 0) === n ? 0 : n)}><Icon name="star" size={12} /></button>
                        ))}
                      </div>
                    </td>
                  );
                  return (
                    <td key={f.id}>
                      <input className="cell-input"
                        type={f.type === 'number' || f.type === 'money' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : f.type === 'phone' ? 'tel' : 'text'}
                        value={v ?? ''}
                        onChange={e => set(f.type === 'number' || f.type === 'money' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!tasks.length && <div className="small muted" style={{ padding: 12 }}>{t('no_tasks')}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ custom fields editor */
export function FieldsEditor({ open, onClose, list, update, lang, t }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const fields = list.customFields || [];
  const [name, setName] = useState('');
  const [type, setType] = useState('text');
  const setFields = (next) => update(d => {
    const found = (d.spaces || []).flatMap(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])]).find(l => l.id === list.id);
    if (found) found.customFields = next;
  });
  return (
    <Modal open={open} onClose={onClose} title={L('حقول مخصصة', 'Custom fields')} size="sm"
      footer={<button className="btn" onClick={onClose}>{t('close')}</button>}>
      <div className="col" style={{ gap: 8 }}>
        {fields.map(f => (
          <div key={f.id} className="row-between">
            <span className="small">{f.name[lang] || f.name.ar}</span>
            <span className="row" style={{ gap: 6 }}>
              <span className="tag">{f.type}</span>
              <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setFields(fields.filter(x => x.id !== f.id))}><Icon name="x" size={12} /></button>
            </span>
          </div>
        ))}
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <input className="input input-sm grow" placeholder={L('اسم الحقل', 'Field name')} value={name} onChange={e => setName(e.target.value)} />
          <select className="select input-sm" value={type} onChange={e => setType(e.target.value)}>
            <option value="text">text</option>
            <option value="number">number</option>
            <option value="dropdown">dropdown</option>
            <option value="date">date</option>
            <option value="checkbox">checkbox</option>
          </select>
          <button className="btn btn-primary btn-sm" onClick={() => {
            if (!name.trim()) return;
            setFields([...fields, { id: uid('cf'), name: { ar: name.trim(), en: name.trim() }, type, options: type === 'dropdown' ? ['A', 'B', 'C'] : undefined }]);
            setName('');
          }}><Icon name="plus" size={14} /></button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ notifications */
export function snoozeReminder(update, n, mins) {
  const d = new Date(Date.now() + mins * 60000);
  const pad = (v) => String(v).padStart(2, '0');
  const at = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  update(doc => {
    (doc.notifs || []).forEach(x => { if (x.id === n.id) x.read = true; });
    (doc.spaces || []).forEach(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].forEach(l => {
      if (l.id !== n.listId) return;
      (l.tasks || []).forEach(tk => { if (tk.id === n.taskId) { tk.remindAt = at; tk.reminded = false; } });
    }));
  });
}

export function askNotifyPermission() {
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') Notification.requestPermission();
  } catch (e) { /* not supported */ }
}

function NotifRow({ n, lang, update, onOpenTask }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const isReminder = n.kind === 'reminder' && n.taskId && n.listId;
  return (
    <div className={cls('notif-row', !n.read && 'is-unread')}>
      <Icon name="bell" size={14} />
      <div className="grow">
        <div className="small">{n.text}</div>
        <div className="tiny muted">{fmtDate((n.at || '').slice(0, 10), lang)}</div>
        {isReminder && (
          <div className="notif-actions">
            <button className="btn btn-xs" onClick={() => snoozeReminder(update, n, 10)}>{L('تأجيل ١٠ دقايق', 'Snooze 10m')}</button>
            <button className="btn btn-xs" onClick={() => snoozeReminder(update, n, 60)}>{L('تأجيل ساعة', 'Snooze 1h')}</button>
            {onOpenTask && <button className="btn btn-xs" onClick={() => onOpenTask(n)}>{L('افتح المهمة', 'Open task')}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

export function NotifPanel({ open, onClose, doc, update, lang, t, onOpenTask }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const notifs = (doc.notifs || []).slice(0, 40);
  const canAsk = typeof Notification !== 'undefined' && Notification.permission === 'default';
  return (
    <Modal open={open} onClose={onClose} title={L('الإشعارات', 'Notifications')} size="sm"
      footer={<>
        {canAsk && <button className="btn" onClick={askNotifyPermission}>{L('فعّل تنبيهات المتصفح', 'Enable browser alerts')}</button>}
        <button className="btn" onClick={() => update(d => { d.notifs = (d.notifs || []).map(n => ({ ...n, read: true })); })}>{L('تحديد الكل كمقروء', 'Mark all read')}</button>
        <button className="btn btn-primary" onClick={onClose}>{t('close')}</button>
      </>}>
      <div className="col" style={{ gap: 6 }}>
        {!notifs.length && <div className="small muted">{L('مفيش إشعارات.', 'No notifications.')}</div>}
        {notifs.map(n => <NotifRow key={n.id} n={n} lang={lang} update={update} onOpenTask={onOpenTask} />)}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ inbox */
export function InboxView({ doc, update, lang, t, onOpenTask }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const flat = [];
  (doc.spaces || []).forEach(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].forEach(l => flat.push({ space: sp.name, list: l })));
  const today = todayISO();
  const tasks = flat.flatMap(({ list }) => (list.tasks || []).map(tk => ({ task: tk, list })));
  const overdue = tasks.filter(({ task, list }) => task.due && task.due < today && !isClosed(statusOf(list, task.statusId)));
  const dueToday = tasks.filter(({ task, list }) => task.due === today && !isClosed(statusOf(list, task.statusId)));
  const unread = (doc.notifs || []).filter(n => !n.read);
  const canAsk = typeof Notification !== 'undefined' && Notification.permission === 'default';

  const group = (title, icon, rows, tone) => (
    <div className="inbox-group">
      <div className="inbox-head"><Icon name={icon} size={15} /><span>{title}</span><span className="count">{rows.length}</span></div>
      {!rows.length && <div className="small muted inbox-empty">{L('مفيش حاجة هنا.', 'Nothing here.')}</div>}
      {rows.map(({ task, list }) => (
        <div key={list.id + task.id} className="task-row home-row" onClick={() => onOpenTask && onOpenTask({ task, list })}>
          <Checkbox checked={isClosed(statusOf(list, task.statusId))}
            onChange={() => {
              const closed = isClosed(statusOf(list, task.statusId));
              const target = closed ? (list.statuses || []).find(x => x.group === 'active') || (list.statuses || [])[0] : (list.statuses || [])[(list.statuses || []).length - 1];
              if (!target) return;
              update(d => {
                const ref = (d.spaces || []).flatMap(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])]).find(x => x.id === list.id);
                const tk = ref && (ref.tasks || []).find(x => x.id === task.id);
                if (tk) { tk.statusId = target.id; if (target.group === 'closed') tk.closedAt = new Date().toISOString(); }
              });
            }} />
          <div className="task-name"><span className="truncate">{task.title}</span></div>
          <div className="task-cell hide-sm small muted"><span className="truncate">{list.name}</span></div>
          <div className={cls('task-cell hide-sm', tone === 'overdue' && 'overdue')}>
            {task.due ? <><Icon name="calendar" size={13} />{fmtDate(task.due, lang)}</> : '—'}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="inbox-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('صندوق الوارد', 'Inbox')}</div>
          <div className="page-sub">{L('كل اللي محتاج انتباهك في مكان واحد: إشعارات، مهام متأخرة، ومستحقة النهارده.', 'Everything that needs your attention: notifications, overdue and due-today tasks.')}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {canAsk && <button className="btn" onClick={askNotifyPermission}><Icon name="bell" size={15} />{L('فعّل تنبيهات المتصفح', 'Enable browser alerts')}</button>}
          <button className="btn" onClick={() => update(d => { d.notifs = (d.notifs || []).map(n => ({ ...n, read: true })); })}>{L('تحديد الكل كمقروء', 'Mark all read')}</button>
        </div>
      </div>
      <div className="inbox-grid">
        <div className="inbox-col">
          <div className="inbox-group">
            <div className="inbox-head"><Icon name="bell" size={15} /><span>{L('إشعارات غير مقروءة', 'Unread notifications')}</span><span className="count">{unread.length}</span></div>
            {!unread.length && <div className="small muted inbox-empty">{L('مفيش إشعارات جديدة.', 'No new notifications.')}</div>}
            {unread.map(n => <NotifRow key={n.id} n={n} lang={lang} update={update} onOpenTask={(x) => {
              const l = flat.find(f => f.list.id === x.listId);
              if (l) onOpenTask && onOpenTask({ task: (l.list.tasks || []).find(tk => tk.id === x.taskId) || {}, list: l.list });
            }} />)}
          </div>
        </div>
        <div className="inbox-col">
          {group(L('متأخرة', 'Overdue'), 'clock', overdue, 'overdue')}
          {group(L('مستحقة النهارده', 'Due today'), 'calendar', dueToday, 'today')}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ dashboard */
export function Dashboard({ doc, lang, t, onOpenList }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const rows = useMemo(() => {
    const out = [];
    (doc.spaces || []).forEach(sp => {
      [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].forEach(l => {
        const tasks = l.tasks || [];
        const done = tasks.filter(x => isClosed(statusOf(l, x.statusId))).length;
        const overdue = tasks.filter(x => x.due && x.due < todayISO() && !isClosed(statusOf(l, x.statusId))).length;
        out.push({ id: l.id, space: sp.name, name: l.name, total: tasks.length, done, overdue, pct: tasks.length ? Math.round(done * 100 / tasks.length) : 0 });
      });
    });
    return out;
  }, [doc]);
  const total = rows.reduce((n, r) => n + r.total, 0);
  const done = rows.reduce((n, r) => n + r.done, 0);
  const late = rows.reduce((n, r) => n + r.overdue, 0);

  /* ---- time report: tracked hours this week / this month, per day and per task ---- */
  const [span, setSpan] = useState('week');
  const time = useMemo(() => {
    const now = new Date();
    const from = span === 'week'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
      : new Date(now.getFullYear(), now.getMonth(), 1);
    from.setHours(0, 0, 0, 0);
    const days = [];
    if (span === 'week') {
      for (let i = 0; i < 7; i++) {
        const d = new Date(from); d.setDate(from.getDate() + i);
        days.push({ key: d.toISOString().slice(0, 10), label: d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short' }), secs: 0 });
      }
    } else {
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      for (let i = 1; i <= last; i++) {
        const d = new Date(now.getFullYear(), now.getMonth(), i);
        days.push({ key: d.toISOString().slice(0, 10), label: String(i), secs: 0 });
      }
    }
    const byKey = Object.fromEntries(days.map(d => [d.key, d]));
    const perTask = [];
    (doc.spaces || []).forEach(sp => {
      [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].forEach(l => {
        (l.tasks || []).forEach(tk => {
          let secs = 0;
          (tk.timeEntries || []).forEach(en => {
            const when = new Date(en.start);
            if (isNaN(when) || when < from) return;
            secs += en.secs || 0;
            const k = when.toISOString().slice(0, 10);
            if (byKey[k]) byKey[k].secs += en.secs || 0;
          });
          if (secs > 0) perTask.push({ id: tk.id, title: tk.title, listId: l.id, list: l.name, space: sp.name, secs });
        });
      });
    });
    perTask.sort((a, b) => b.secs - a.secs);
    const totalSecs = perTask.reduce((n, x) => n + x.secs, 0);
    const max = Math.max(1, ...days.map(d => d.secs));
    return { days, perTask, totalSecs, max };
  }, [doc, span, lang]);
  const hrs = (secs) => (secs >= 3600 ? (Math.round(secs / 360) / 10) : Math.round(secs / 60)) + (secs >= 3600 ? 'h' : 'm');

  return (
    <div className="dash-wrap">
      <div className="dash-cards">
        <div className="dash-card"><div className="dash-num">{total}</div><div className="small muted">{L('إجمالي المهام', 'Total tasks')}</div></div>
        <div className="dash-card"><div className="dash-num" style={{ color: 'var(--success, #1e9e5a)' }}>{done}</div><div className="small muted">{L('مكتملة', 'Completed')}</div></div>
        <div className="dash-card"><div className="dash-num" style={{ color: 'var(--danger)' }}>{late}</div><div className="small muted">{L('متأخرة', 'Overdue')}</div></div>
        <div className="dash-card"><div className="dash-num">{total ? Math.round(done * 100 / total) : 0}%</div><div className="small muted">{L('نسبة الإنجاز', 'Completion')}</div></div>
      </div>
      <div className="dash-time">
        <div className="dash-time-head">
          <b>{L('تقرير الوقت', 'Time report')}</b>
          <div className="segmented">
            <button className={cls(span === 'week' && 'is-active')} onClick={() => setSpan('week')}>{L('الأسبوع', 'Week')}</button>
            <button className={cls(span === 'month' && 'is-active')} onClick={() => setSpan('month')}>{L('الشهر', 'Month')}</button>
          </div>
          <div className="grow" />
          <span className="dash-time-total">{hrs(time.totalSecs)}</span>
          <span className="tiny muted">{L('إجمالي متسجل', 'total tracked')}</span>
        </div>
        {(() => {
          const st = doc.settings || {};
          const ws = st.workStart || '09:00';
          const we = st.workEnd || '17:00';
          const target = Math.max(0, (Number(we.slice(0, 2)) + Number(we.slice(3, 5)) / 60) - (Number(ws.slice(0, 2)) + Number(ws.slice(3, 5)) / 60));
          const todayKey = todayISO();
          const todayRow = time.days.find(d => d.key === todayKey);
          const todaySecs = todayRow ? todayRow.secs : 0;
          const pct = target > 0 ? Math.min(100, Math.round((todaySecs / 3600) * 100 / target)) : 0;
          return (
            <div className="dash-hours">
              <span className="tiny muted">{L('ساعات العمل', 'Working hours')}: <b>{ws} – {we}</b></span>
              <span className="tiny muted">{L('الهدف اليومي', 'Daily target')}: <b>{target.toFixed(1)} {L('ساعة', 'h')}</b></span>
              <span className="dash-track" style={{ flex: 1, minWidth: 80 }}><span className="dash-fill" style={{ width: pct + '%' }} /></span>
              <span className="tiny">{hrs(todaySecs)} / {target.toFixed(1)}{L('س', 'h')}</span>
            </div>
          );
        })()}
        <div className="dash-days">
          {time.days.map(d => (
            <div key={d.key} className="dash-day" title={hrs(d.secs)}>
              <div className="dash-day-bar"><i style={{ height: Math.round((d.secs / time.max) * 100) + '%' }} /></div>
              <span className="tiny muted">{d.label}</span>
            </div>
          ))}
        </div>
        {time.perTask.length === 0 ? (
          <div className="small muted">{L('لسه مفيش وقت متسجل في الفترة دي — شغّل المؤقت من بانل أي مهمة.', 'No time tracked in this period yet — start the timer from a task panel.')}</div>
        ) : (
          <div className="dash-time-list">
            {time.perTask.slice(0, 8).map(x => (
              <button key={x.id} className="dash-row" onClick={() => onOpenList(x.listId)}>
                <span className="small truncate" style={{ flex: 1, textAlign: 'start' }}>{x.title}</span>
                <span className="tiny muted">{x.space} › {x.list}</span>
                <span className="dash-track" style={{ maxWidth: 160 }}><span className="dash-fill" style={{ width: Math.round((x.secs / (time.perTask[0].secs || 1)) * 100) + '%' }} /></span>
                <span className="tiny" style={{ width: 52, textAlign: 'end' }}>{hrs(x.secs)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="dash-bars">
        {rows.map(r => (
          <button key={r.id} className="dash-row" onClick={() => onOpenList(r.id)}>
            <span className="small truncate" style={{ width: 190, textAlign: 'start' }}>{r.space} › {r.name}</span>
            <span className="dash-track"><span className="dash-fill" style={{ width: r.pct + '%' }} /></span>
            <span className="tiny muted" style={{ width: 70, textAlign: 'end' }}>{r.done}/{r.total}</span>
            {r.overdue > 0 && <span className="tiny" style={{ color: 'var(--danger)' }}>{r.overdue} {L('متأخرة', 'late')}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
/* ------------------------------------------------------------------ archive */
export function ArchiveView({ doc, update, lang, t }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const rows = doc.archive || [];
  const restore = (row) => update(d => {
    if (row.kind === 'task') {
      const found = (d.spaces || []).flatMap(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])]).find(l => l.id === row.listId);
      if (found) found.tasks = [...(found.tasks || []), row.task];
    } else {
      const sp = (d.spaces || []).find(x => x.id === row.spaceId);
      if (sp) {
        if (row.folderId) {
          const f = (sp.folders || []).find(x => x.id === row.folderId);
          if (f) f.lists = [...(f.lists || []), row.list];
          else sp.lists = [...(sp.lists || []), row.list];
        } else {
          sp.lists = [...(sp.lists || []), row.list];
        }
      }
    }
    d.archive = (d.archive || []).filter(x => x.id !== row.id);
  });
  const drop = (row) => update(d => { d.archive = (d.archive || []).filter(x => x.id !== row.id); });
  return (
    <div className="archive-wrap">
      <div className="home-title">{L('الأرشيف', 'Archive')}</div>
      <div className="home-sub">{L('كل حاجة اتأرشفت — ترجّعها أو تمسحها نهائي.', 'Everything archived — restore it or delete it for good.')}</div>
      {rows.length === 0 ? (
        <div className="small muted" style={{ padding: '18px 2px' }}>{L('الأرشيف فاضي.', 'The archive is empty.')}</div>
      ) : (
        <div className="group" style={{ marginTop: 14 }}>
          {rows.map(row => (
            <div key={row.id} className="task-row archive-row">
              <Icon name={row.kind === 'task' ? 'check' : 'list'} size={15} />
              <div className="task-name"><span className="truncate">{row.kind === 'task' ? (row.task && row.task.title) : (row.list && row.list.name)}</span></div>
              <div className="task-cell hide-sm">{row.kind === 'task' ? L('مهمة', 'Task') : L('قايمة', 'List')}</div>
              <div className="task-cell hide-sm">{row.kind === 'task' ? row.listName : row.spaceName}</div>
              <div className="task-cell hide-sm">{row.at ? new Date(row.at).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</div>
              <button className="btn btn-sm" onClick={() => restore(row)}><Icon name="undo" size={13} />{L('استرجاع', 'Restore')}</button>
              <button className="icon-btn" title={L('حذف نهائي', 'Delete for good')} onClick={() => drop(row)}><Icon name="trash" size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ activity log */
export function ActivityView({ doc, lang, t }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [spaceId, setSpaceId] = useState('');
  const [kind, setKind] = useState('');
  const spaces = doc.spaces || [];

  const events = useMemo(() => {
    const out = [];
    const push = (e) => { if (e.at) out.push(e); };
    spaces.forEach(sp => {
      [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].forEach(l => {
        (l.tasks || []).forEach(tk => {
          const base = { spaceId: sp.id, space: sp.name, list: l.name, taskId: tk.id, listId: l.id, title: tk.title };
          push({ ...base, kind: 'created', at: tk.createdAt, text: L('أنشأ مهمة', 'created a task') });
          if (tk.closedAt) push({ ...base, kind: 'closed', at: tk.closedAt, text: L('أكمل مهمة', 'completed a task') });
          (tk.comments || []).forEach(c => push({ ...base, kind: 'comment', at: c.at, text: L('علّق: ', 'commented: ') + String(c.text || '').slice(0, 90) }));
          (tk.timeEntries || []).forEach(e => push({ ...base, kind: 'time', at: e.start, text: L('سجّل وقت', 'tracked time') + ' · ' + Math.round((e.secs || 0) / 60) + L(' د', ' min') }));
        });
      });
    });
    (doc.archive || []).forEach(a => push({ kind: 'archive', at: a.at, space: '', list: a.listName || '', title: a.task ? a.task.title : a.listName, text: L('أرشف', 'archived') }));
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }, [doc]);

  const filtered = events.filter(e => (!spaceId || e.spaceId === spaceId) && (!kind || e.kind === kind));
  const iconFor = { created: 'plus', closed: 'check', comment: 'comment', time: 'clock', archive: 'archive' };
  const labelFor = {
    created: L('إنشاء', 'Created'), closed: L('إكمال', 'Completed'), comment: L('تعليق', 'Comment'),
    time: L('وقت', 'Time'), archive: L('أرشفة', 'Archive'),
  };

  return (
    <div className="activity-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('سجل النشاط', 'Activity log')}</div>
          <div className="page-sub">{L('كل حركة حصلت في المساحة: مهام اتعملت، اكتملت، تعليقات، وقت متسجل، وأرشفة.', 'Everything that happened in the space: tasks created, completed, comments, tracked time, archiving.')}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <select className="select input-sm" value={spaceId} onChange={e => setSpaceId(e.target.value)}>
            <option value="">{L('كل المساحات', 'All spaces')}</option>
            {spaces.map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
          </select>
          <select className="select input-sm" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">{L('كل الأنواع', 'All types')}</option>
            {Object.keys(labelFor).map(k => <option key={k} value={k}>{labelFor[k]}</option>)}
          </select>
        </div>
      </div>
      <div className="activity-list">
        {!filtered.length && <div className="small muted">{L('مفيش نشاط في الفترة دي.', 'No activity yet.')}</div>}
        {filtered.slice(0, 120).map((e, i) => (
          <div key={i} className="activity-row">
            <span className={cls('activity-icon', 'is-' + e.kind)}><Icon name={iconFor[e.kind] || 'clock'} size={13} /></span>
            <span className="activity-text small">
              <b>{labelFor[e.kind]}</b> · {e.text} — <span className="muted">{e.title}</span>
            </span>
            <span className="tiny muted activity-where">{e.space ? e.space + ' › ' : ''}{e.list}</span>
            <span className="tiny muted activity-at">{fmtDate(String(e.at).slice(0, 10), lang)} · {String(e.at).slice(11, 16)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ list templates */
export function TemplatePicker({ open, onClose, doc, lang, onPick }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const tpls = doc.listTemplates || [];
  return (
    <Modal open={open} onClose={onClose} title={L('قايمة جديدة من قالب', 'New list from template')} size="sm"
      footer={<button className="btn" onClick={onClose}>{L('إغلاق', 'Close')}</button>}>
      <div className="col" style={{ gap: 8 }}>
        {!tpls.length && <div className="small muted">{L('مفيش قوالب محفوظة. احفظ أي قايمة كقالب من قائمة الزر الأيمن عليها.', 'No saved templates yet. Save any list as a template from its right-click menu.')}</div>}
        {tpls.map(tp => (
          <button key={tp.id} className="tpl-row" onClick={() => { onPick(tp); onClose(); }}>
            <Icon name="copy" size={15} />
            <span className="grow" style={{ textAlign: 'start' }}>{tp.name}</span>
            <span className="tiny muted">{((tp.list && tp.list.statuses) || []).length} {L('حالة', 'statuses')}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ fields drawer */
export function FieldsDrawer({ open, onClose, list, update, lang, t }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('existing');
  const [editing, setEditing] = useState(null); // field object being created/edited
  const fields = (list && list.customFields) || [];
  const setFields = (next) => update(d => {
    const found = (d.spaces || []).flatMap(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])]).find(l => l.id === list.id);
    if (found) found.customFields = next;
  });
  if (!open || !list) return null;

  const base = [
    { id: 'name', label: L('اسم المهمة', 'Task Name'), type: 'text', locked: true },
    { id: 'status', label: L('الحالة', 'Status'), type: 'status' },
    { id: 'assignee', label: L('المسؤول', 'Assignee'), type: 'user' },
    { id: 'due', label: L('تاريخ الاستحقاق', 'Due date'), type: 'date' },
    { id: 'priority', label: L('الأولوية', 'Priority'), type: 'priority' },
    { id: 'tags', label: L('التاجات', 'Tags'), type: 'tag' },
  ];
  const hidden = (list.hiddenFields || []);
  const rows = [...base.map(f => ({ ...f, custom: false })), ...fields.map(f => ({ id: f.id, label: f.name[lang] || f.name.ar, type: f.type, custom: true }))]
    .filter(f => !q || f.label.toLowerCase().includes(q.toLowerCase()));
  const shownCount = [...base, ...fields].length - hidden.length;

  const toggle = (f) => {
    if (f.locked) return;
    update(d => {
      const found = (d.spaces || []).flatMap(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(x => x.lists || [])]).find(l => l.id === list.id);
      if (!found) return;
      found.hiddenFields = found.hiddenFields || [];
      found.hiddenFields = found.hiddenFields.includes(f.id) ? found.hiddenFields.filter(x => x !== f.id) : [...found.hiddenFields, f.id];
    });
  };

  const startNew = () => { setEditing({ id: 'cf' + Math.random().toString(36).slice(2, 9), name: { ar: '', en: '' }, type: 'text', required: false, options: [] }); setTab('new'); };
  const startEdit = (f) => {
    const src = fields.find(x => x.id === f.id);
    if (!src) return;
    setEditing(JSON.parse(JSON.stringify({ ...src, options: normOptions(src) })));
    setTab('new');
  };
  const saveEditing = () => {
    if (!editing) return;
    const nm = (editing.name[lang] || editing.name.ar || editing.name.en || '').trim();
    if (!nm) return;
    const clean = {
      ...editing,
      name: { ar: (editing.name.ar || nm).trim(), en: (editing.name.en || editing.name.ar || nm).trim() },
      options: (editing.type === 'dropdown' || editing.type === 'labels')
        ? normOptions(editing).filter(o => (o.label.ar || o.label.en || '').trim())
        : undefined,
    };
    const exists = fields.some(x => x.id === clean.id);
    setFields(exists ? fields.map(x => (x.id === clean.id ? clean : x)) : [...fields, clean]);
    setEditing(null);
    setTab('existing');
  };
  const removeField = (id) => setFields(fields.filter(x => x.id !== id));
  const moveField = (id, dir) => {
    const i = fields.findIndex(x => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= fields.length) return;
    const next = fields.slice();
    const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
    setFields(next);
  };

  return (
    <aside className="fields-drawer">
      <div className="fd-head">
        <b>{L('حقول', 'Fields')}</b>
        <div className="grow" />
        <button className="icon-btn" title={L('حقل جديد', 'New field')} onClick={startNew}><Icon name="plus" size={15} /></button>
        <button className="icon-btn" title={t('close')} onClick={onClose}><Icon name="x" size={15} /></button>
      </div>
      <div className="fd-search">
        <Icon name="search" size={14} />
        <input className="fd-search-input" value={q} onChange={e => setQ(e.target.value)} placeholder={L('ابحث في حقول المهمة', 'Search Task Fields')} />
      </div>
      <div className="fd-tabs">
        <button className={cls('fd-tab', tab === 'new' && 'is-active')} onClick={() => (editing ? setTab('new') : startNew())}>{L('إنشاء جديد', 'Create new')}</button>
        <button className={cls('fd-tab', tab === 'existing' && 'is-active')} onClick={() => { setEditing(null); setTab('existing'); }}>{L('إضافة موجود', 'Add existing')}</button>
      </div>

      {tab === 'new' && editing ? (
        <div className="fd-body fd-editor">
          <label className="fd-label">{L('اسم الحقل', 'Field name')}</label>
          <input className="input input-sm" value={editing.name[lang] || editing.name.ar} placeholder={L('مثال: رقم العميل', 'e.g. Client number')}
            onChange={e => setEditing({ ...editing, name: { ...editing.name, [lang]: e.target.value, [(lang === 'ar' ? 'en' : 'ar')]: editing.name[lang === 'ar' ? 'en' : 'ar'] || e.target.value } })} />

          <label className="fd-label">{L('النوع', 'Type')}</label>
          <select className="select input-sm" value={editing.type}
            onChange={e => {
              const type = e.target.value;
              setEditing({ ...editing, type, options: (type === 'dropdown' || type === 'labels') ? (editing.options && editing.options.length ? editing.options : [{ id: 'op1', label: { ar: '', en: '' }, color: OPTION_COLORS[0] }]) : editing.options });
            }}>
            {FIELD_TYPES.map(ft => <option key={ft.id} value={ft.id}>{lang === 'ar' ? ft.ar : ft.en}</option>)}
          </select>

          {(editing.type === 'dropdown' || editing.type === 'labels') && (
            <div className="fd-options">
              <label className="fd-label">{L('الخيارات وألوانها', 'Options and colors')}</label>
              {normOptions(editing).map((o, i) => (
                <div key={o.id} className="fd-opt-row">
                  <button className="fd-opt-color" style={{ background: o.color }} title={L('غيّر اللون', 'Change color')}
                    onClick={() => {
                      const next = normOptions(editing);
                      const ci = OPTION_COLORS.indexOf(o.color);
                      next[i].color = OPTION_COLORS[(ci + 1) % OPTION_COLORS.length];
                      setEditing({ ...editing, options: next });
                    }} />
                  <input className="input input-sm grow" value={o.label[lang] || o.label.ar} placeholder={L('اسم الخيار', 'Option name')}
                    onChange={e => {
                      const next = normOptions(editing);
                      next[i].label = { ...next[i].label, [lang]: e.target.value };
                      if (!next[i].label.ar && !next[i].label.en) next[i].label.ar = e.target.value;
                      setEditing({ ...editing, options: next });
                    }} />
                  <button className="icon-btn" style={{ width: 24, height: 24 }} title={L('احذف الخيار', 'Delete option')}
                    onClick={() => setEditing({ ...editing, options: normOptions(editing).filter((_, k) => k !== i) })}><Icon name="x" size={12} /></button>
                </div>
              ))}
              <button className="btn btn-sm" onClick={() => setEditing({ ...editing, options: [...normOptions(editing), { id: 'op' + Math.random().toString(36).slice(2, 7), label: { ar: '', en: '' }, color: OPTION_COLORS[normOptions(editing).length % OPTION_COLORS.length] }] })}>
                <Icon name="plus" size={13} />{L('خيار جديد', 'Add option')}
              </button>
            </div>
          )}

          <label className="fd-required">
            <input type="checkbox" checked={!!editing.required} onChange={e => setEditing({ ...editing, required: e.target.checked })} />
            {L('حقل مطلوب', 'Required field')}
          </label>

          <div className="fd-editor-actions">
            <button className="btn btn-primary btn-sm" onClick={saveEditing}><Icon name="check" size={13} />{L('حفظ الحقل', 'Save field')}</button>
            <button className="btn btn-sm" onClick={() => { setEditing(null); setTab('existing'); }}>{L('إلغاء', 'Cancel')}</button>
            {fields.some(x => x.id === editing.id) && (
              <button className="btn btn-sm fd-danger" onClick={() => { removeField(editing.id); setEditing(null); setTab('existing'); }}><Icon name="trash" size={13} />{L('احذف', 'Delete')}</button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="fd-group">{L('ظاهر', 'Shown')} <span className="count">{shownCount}</span></div>
          <div className="fd-list">
            {rows.map(f => {
              const on = !hidden.includes(f.id);
              return (
                <div key={f.id} className="fd-row">
                  <span className="fd-aa">{f.custom ? 'Aa' : '≡'}</span>
                  <span className="fd-name truncate">{f.label}</span>
                  <span className="fd-type">{f.custom ? typeLabel(f.type, lang) : f.type}</span>
                  {f.custom && (
                    <span className="fd-row-actions">
                      <button className="icon-btn fd-mini" title={L('لأعلى', 'Move up')} onClick={() => moveField(f.id, -1)}><Icon name="chevron" size={12} /></button>
                      <button className="icon-btn fd-mini fd-flip" title={L('لأسفل', 'Move down')} onClick={() => moveField(f.id, 1)}><Icon name="chevron" size={12} /></button>
                      <button className="icon-btn fd-mini" title={L('تعديل', 'Edit')} onClick={() => startEdit(f)}><Icon name="edit" size={12} /></button>
                      <button className="icon-btn fd-mini fd-danger" title={L('احذف الحقل', 'Delete field')} onClick={() => removeField(f.id)}><Icon name="trash" size={12} /></button>
                    </span>
                  )}
                  <button className={cls('fd-toggle', on && 'is-on')} disabled={f.locked} onClick={() => toggle(f)} title={f.locked ? L('مقفول', 'Locked') : ''}>
                    <span />
                  </button>
                </div>
              );
            })}
            {!rows.length && <div className="small muted" style={{ padding: 10 }}>{L('مفيش نتايج.', 'No matches.')}</div>}
          </div>
        </>
      )}
    </aside>
  );
}
