import React, { useMemo, useState } from 'react';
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
export function NotifPanel({ open, onClose, doc, update, lang, t }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const notifs = (doc.notifs || []).slice(0, 40);
  return (
    <Modal open={open} onClose={onClose} title={L('الإشعارات', 'Notifications')} size="sm"
      footer={<>
        <button className="btn" onClick={() => update(d => { d.notifs = (d.notifs || []).map(n => ({ ...n, read: true })); })}>{L('تحديد الكل كمقروء', 'Mark all read')}</button>
        <button className="btn btn-primary" onClick={onClose}>{t('close')}</button>
      </>}>
      <div className="col" style={{ gap: 6 }}>
        {!notifs.length && <div className="small muted">{L('مفيش إشعارات.', 'No notifications.')}</div>}
        {notifs.map(n => (
          <div key={n.id} className={cls('notif-row', !n.read && 'is-unread')}>
            <Icon name="bell" size={14} />
            <div className="grow">
              <div className="small">{n.text}</div>
              <div className="tiny muted">{fmtDate((n.at || '').slice(0, 10), lang)}</div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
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
