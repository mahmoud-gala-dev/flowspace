/* Deeper automations: triggers, conditions, several actions, an editor and a run log.
   Runs entirely on the device. Old simple rules ({when:{status}, then:{...}}) keep working. */
import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal, Checkbox } from '../shared/ui';
import { PRIORITIES, allLists, findList, isClosed, statusOf } from './seed';
import { uid, todayISO } from '../shared/store';

export const TRIGGERS = [
  { id: 'status', ar: 'لما الحالة تتغيّر', en: 'Status changes' },
  { id: 'added', ar: 'لما مهمة تتضاف', en: 'Task is created' },
  { id: 'updated', ar: 'لما مهمة تتعدّل', en: 'Task is updated' },
  { id: 'moved', ar: 'لما مهمة تتنقل لقايمة', en: 'Task moves to a list' },
  { id: 'due', ar: 'لما تاريخ الاستحقاق يوصل', en: 'Due date arrives' },
  { id: 'comment', ar: 'لما يتضاف تعليق', en: 'Comment is added' },
  { id: 'form', ar: 'لما فورم يتملا', en: 'Form is submitted' },
];

export const ACTIONS = [
  { id: 'priority', ar: 'حدّد الأولوية', en: 'Set priority' },
  { id: 'status', ar: 'غيّر الحالة', en: 'Set status' },
  { id: 'due', ar: 'حدّد الاستحقاق (+أيام)', en: 'Set due (+days)' },
  { id: 'start', ar: 'حدّد البداية (+أيام)', en: 'Set start (+days)' },
  { id: 'tag', ar: 'ضيف ملصق', en: 'Add label' },
  { id: 'move', ar: 'انقل لقايمة', en: 'Move to list' },
  { id: 'comment', ar: 'ضيف تعليق', en: 'Add a comment' },
  { id: 'subtask', ar: 'ضيف مهمة فرعية', en: 'Add a subtask' },
  { id: 'estimate', ar: 'حدّد تقدير الوقت (+ساعات)', en: 'Set estimate (+hours)' },
  { id: 'notify', ar: 'نبّهني', en: 'Notify me' },
];

const isoPlus = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + Number(days || 0));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** Normalise old-style rules into the new shape. */
export function normalizeRule(r) {
  if (r && r.trigger) return { enabled: true, actions: [], cond: {}, ...r };
  const then = (r && r.then) || {};
  return {
    id: (r && r.id) || uid('rule'),
    name: '',
    enabled: true,
    trigger: { type: 'status', statusId: (r && r.when && r.when.status) || '' },
    cond: {},
    actions: [{ kind: then.kind || 'notify', value: then.value }],
  };
}

export function rulesOf(doc) {
  return (doc.automations || []).map(normalizeRule);
}

function matchesCond(rule, task, list, statusId) {
  const c = rule.cond || {};
  if (c.listId && list && list.id !== c.listId) return false;
  if (c.priority && task.priority !== c.priority) return false;
  if (c.tag && !(task.tags || []).includes(c.tag)) return false;
  if (c.statusId && (statusId || task.statusId) !== c.statusId) return false;
  return true;
}

function fireTrigger(rule, ev) {
  const tr = rule.trigger || {};
  if (tr.type !== ev.type) return false;
  if (tr.type === 'status' && tr.statusId && ev.statusId !== tr.statusId) return false;
  if (tr.listId && ev.listId !== tr.listId) return false;
  return true;
}

const actionText = (a, lang, doc, list) => {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  switch (a.kind) {
    case 'priority': return L('أولوية ', 'priority ') + (a.value || '');
    case 'status': {
      const st = list ? (list.statuses || []).find(s => s.id === a.value) : null;
      return L('حالة ', 'status ') + (st ? (st.name[lang] || st.name.ar) : a.value || '');
    }
    case 'due': return L('استحقاق +', 'due +') + (a.value || 0) + L(' يوم', ' days');
    case 'start': return L('بداية +', 'start +') + (a.value || 0) + L(' يوم', ' days');
    case 'tag': return L('ملصق ', 'label ') + (a.value || '');
    case 'move': {
      const e = findList(doc, a.value);
      return L('نقل لـ ', 'move to ') + (e ? e.list.name : '—');
    }
    case 'comment': return L('تعليق: ', 'comment: ') + (a.value || '');
    case 'subtask': return L('مهمة فرعية: ', 'subtask: ') + (a.value || '');
    case 'estimate': return L('تقدير +', 'estimate +') + (a.value || 0) + L(' ساعة', 'h');
    case 'notify': return L('تنبيه: ', 'notify: ') + (a.value || '');
    default: return a.kind;
  }
};

function applyAction(d, list, task, a, ctx) {
  const L = (ar, en) => (ctx.lang === 'ar' ? ar : en);
  switch (a.kind) {
    case 'priority': task.priority = a.value || null; break;
    case 'status': {
      if (!a.value) break;
      const st = (list.statuses || []).find(s => s.id === a.value);
      if (!st) break;
      task.statusId = st.id;
      task.closedAt = isClosed(st) ? new Date().toISOString() : null;
      (task.statusLog = task.statusLog || []).push({ statusId: st.id, at: new Date().toISOString() });
      break;
    }
    case 'due': task.due = isoPlus(a.value); break;
    case 'start': task.start = isoPlus(a.value); break;
    case 'tag': if (a.value) task.tags = [...new Set([...(task.tags || []), a.value])]; break;
    case 'move': {
      const from = list;
      const to = findList(d, a.value);
      if (to && from && to.list.id !== from.id) {
        from.tasks = from.tasks.filter(x => x.id !== task.id);
        to.list.tasks.unshift(task);
      }
      break;
    }
    case 'comment': (task.comments = task.comments || []).unshift({ id: uid('cm'), text: a.value || '', at: new Date().toISOString(), byRule: true }); break;
    case 'subtask': {
      const open = (list.statuses || []).find(s => s.group === 'notstarted') || (list.statuses || [])[0];
      d.counter = (d.counter || 0) + 1;
      list.tasks.push({
        id: uid('t'), key: 'CU-' + d.counter, title: a.value || L('خطوة', 'Step'), desc: '', statusId: open.id,
        priority: null, tags: [], start: null, due: null, parentId: task.id, subtasks: [], estimate: null,
        deps: [], timeEntries: [], timerStartedAt: null, closedAt: null, attachments: [], comments: [], fields: {},
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      });
      break;
    }
    case 'estimate': task.estimate = Number(a.value || 0); break;
    case 'notify': {
      d.notifs = [{ id: 'n-' + Math.random().toString(36).slice(2, 9), text: (a.value || L('قاعدة اشتغلت', 'Rule fired')) + ' — ' + task.title, at: new Date().toISOString(), read: false }, ...(d.notifs || [])].slice(0, 60);
      break;
    }
    default: break;
  }
}

/** Fire every matching rule for one event. Mutates `d` (a draft). Returns the log rows. */
export function runRules(d, ev, ctx = {}) {
  const lang = ctx.lang || 'ar';
  const rules = rulesOf(d).filter(r => r.enabled !== false);
  const rows = [];
  rules.forEach(rule => {
    if (!fireTrigger(rule, ev)) return;
    let list = ev.listId ? findList(d, ev.listId) : null;
    if (!list) return;
    list = list.list;
    const task = (list.tasks || []).find(x => x.id === ev.taskId);
    if (!task) return;
    if (!matchesCond(rule, task, list, ev.statusId)) return;
    if (ev.type === 'due') {
      const key = rule.id + ':' + task.id;
      d.automationFired = d.automationFired || {};
      if (d.automationFired[key] === todayISO()) return;
      d.automationFired[key] = todayISO();
    }
    const acts = (rule.actions || []).map(a => {
      const before = list.id;
      applyAction(d, list, task, a, { lang });
      /* a move action relocates the task; keep the list pointer honest for later actions */
      if (a.kind === 'move') {
        const dest = findList(d, a.value);
        if (dest) list = dest.list;
      }
      return actionText(a, lang, d, list) + (before !== list.id ? '' : '');
    });
    d.automationLog = [{ id: uid('al'), ruleId: rule.id, ruleName: rule.name || '', at: new Date().toISOString(), taskTitle: task.title, taskId: task.id, listId: ev.listId, trigger: ev.type, actions: acts }, ...(d.automationLog || [])].slice(0, 200);
    rows.push({ ruleId: rule.id, taskTitle: task.title, actions: acts });
  });
  return rows;
}

/** Rules whose trigger is the due date: checked on the app's minute tick. */
export function runDueRules(d, lang) {
  const today = todayISO();
  const fired = [];
  rulesOf(d).filter(r => r.enabled !== false && (r.trigger || {}).type === 'due').forEach(rule => {
    allLists(d).forEach(({ list }) => {
      (list.tasks || []).forEach(tk => {
        if (!tk.due || tk.due !== today) return;
        if (isClosed(statusOf(list, tk.statusId))) return;
        const out = runRules(d, { type: 'due', taskId: tk.id, listId: list.id }, { lang });
        out.forEach(o => fired.push(o));
      });
    });
  });
  return fired;
}

/* ------------------------------------------------------------------ editor */
export function AutomationsModal({ open, onClose, doc, update, list, lang, t, scopeTaskId }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [tab, setTab] = useState('rules');
  const [draft, setDraft] = useState(null);
  const rules = useMemo(() => rulesOf(doc), [doc]);
  const log = doc.automationLog || [];
  const lists = allLists(doc);
  const statuses = list ? list.statuses : (lists[0] ? lists[0].list.statuses : []);
  const nm = (s) => (s && s.name ? (s.name[lang] || s.name.ar) : '');

  const blank = () => ({
    id: uid('rule'), name: '', enabled: true,
    trigger: { type: 'status', statusId: (statuses[0] || {}).id || '' },
    cond: {}, actions: [{ kind: 'priority', value: 'high' }],
  });

  const save = (rule) => update(d => {
    d.automations = d.automations || [];
    const raw = d.automations;
    const i = raw.findIndex(x => x.id === rule.id);
    if (i >= 0) raw[i] = rule; else raw.push(rule);
  });
  const remove = (id) => update(d => { d.automations = (d.automations || []).filter(x => x.id !== id); });
  const toggle = (rule) => save({ ...rule, enabled: rule.enabled === false });

  const actionValue = (a, setA) => {
    if (a.kind === 'priority') return (
      <select className="select input-sm" value={a.value || ''} onChange={e => setA({ ...a, value: e.target.value })}>
        {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
      </select>
    );
    if (a.kind === 'status') return (
      <select className="select input-sm" value={a.value || ''} onChange={e => setA({ ...a, value: e.target.value })}>
        {statuses.map(s => <option key={s.id} value={s.id}>{nm(s)}</option>)}
      </select>
    );
    if (a.kind === 'move') return (
      <select className="select input-sm" value={a.value || ''} onChange={e => setA({ ...a, value: e.target.value })}>
        <option value="">{L('اختار قايمة', 'Pick a list')}</option>
        {lists.map(({ space, list: l }) => <option key={l.id} value={l.id}>{space.name} › {l.name}</option>)}
      </select>
    );
    if (['due', 'start', 'estimate'].includes(a.kind)) return (
      <input className="input input-sm" style={{ width: 80 }} type="number" value={a.value ?? 0} onChange={e => setA({ ...a, value: Number(e.target.value) })} />
    );
    return <input className="input input-sm" style={{ width: 190 }} value={a.value || ''} onChange={e => setA({ ...a, value: e.target.value })}
      placeholder={a.kind === 'tag' ? L('اسم الملصق', 'Label') : a.kind === 'comment' ? L('نص التعليق', 'Comment text') : a.kind === 'subtask' ? L('عنوان المهمة الفرعية', 'Subtask title') : L('نص التنبيه', 'Notification text')} />;
  };

  return (
    <Modal open={open} onClose={onClose} title={L('الأتمتة', 'Automations')} size="modal-lg"
      sub={L('مشغّل + شروط + أكتر من إجراء. بتشتغل على الجهاز من غير سيرفر.', 'Trigger + conditions + several actions. Runs on this device, no server.')}
      footer={<>
        <button className="btn" onClick={onClose}>{t('close')}</button>
        <button className="btn btn-primary" onClick={() => { setDraft(blank()); setTab('edit'); }}><Icon name="plus" size={14} />{L('قاعدة جديدة', 'New rule')}</button>
      </>}>
      <div className="auto-tabs">
        <button className={cls('fd-tab', tab === 'rules' && 'is-active')} onClick={() => setTab('rules')}>{L('القواعد', 'Rules')} <span className="count">{rules.length}</span></button>
        <button className={cls('fd-tab', tab === 'log' && 'is-active')} onClick={() => setTab('log')}>{L('سجل التنفيذ', 'Run log')} <span className="count">{log.length}</span></button>
      </div>

      {tab === 'rules' && (
        <div className="col" style={{ gap: 8 }}>
          {!rules.length && <div className="small muted">{L('مفيش قواعد لسه — اعمل قاعدة توفّر عليك شغل متكرر.', 'No rules yet — create one to take repeated work off your hands.')}</div>}
          {rules.map(r => (
            <div key={r.id} className={cls('auto-rule', r.enabled === false && 'is-off')}>
              <div className="auto-rule-head">
                <Icon name="sparkle" size={14} />
                <b className="grow truncate">{r.name || L('قاعدة بدون اسم', 'Untitled rule')}</b>
                <span className="auto-chip">{TRIGGERS.find(x => x.id === r.trigger.type) ? (lang === 'ar' ? TRIGGERS.find(x => x.id === r.trigger.type).ar : TRIGGERS.find(x => x.id === r.trigger.type).en) : r.trigger.type}</span>
                <label className="auto-switch" title={L('تشغيل/إيقاف', 'Enable/disable')}>
                  <input type="checkbox" checked={r.enabled !== false} onChange={() => toggle(r)} /><span />
                </label>
                <button className="icon-btn" title={L('تعديل', 'Edit')} onClick={() => { setDraft(JSON.parse(JSON.stringify(r))); setTab('edit'); }}><Icon name="edit" size={14} /></button>
                <button className="icon-btn" title={L('حذف', 'Delete')} onClick={() => remove(r.id)}><Icon name="trash" size={14} /></button>
              </div>
              <div className="auto-rule-body small muted">
                {(r.actions || []).map(a => actionText(a, lang, doc, list)).join(' · ') || '—'}
                {r.cond && (r.cond.priority || r.cond.tag || r.cond.listId) ? <span className="auto-cond"> · {L('بشرط', 'when')} {r.cond.priority ? t(r.cond.priority) : r.cond.tag ? r.cond.tag : ''}</span> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'log' && (
        <div className="col" style={{ gap: 4 }}>
          {!log.length && <div className="small muted">{L('لسه مفيش تنفيذ. جرّب تعدّل مهمة وقاعدة مطابقة هتشتغل.', 'Nothing has run yet. Change a task and a matching rule will fire.')}</div>}
          {log.slice(0, 60).map(row => (
            <div key={row.id} className="auto-log-row">
              <span className="activity-icon is-time"><Icon name="sparkle" size={12} /></span>
              <span className="small grow"><b>{row.ruleName || L('قاعدة', 'Rule')}</b> → {row.taskTitle} — <span className="muted">{(row.actions || []).join(' · ')}</span></span>
              <span className="tiny muted">{new Date(row.at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'edit' && draft && (
        <div className="col auto-editor" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" placeholder={L('اسم القاعدة', 'Rule name')} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
            <label className="auto-switch" title={L('مفعّلة', 'Enabled')}>
              <input type="checkbox" checked={draft.enabled !== false} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} /><span />
            </label>
          </div>

          <div className="auto-block">
            <div className="auto-block-title"><Icon name="play" size={13} />{L('المشغّل', 'Trigger')}</div>
            <div className="row wrap" style={{ gap: 8 }}>
              <select className="select input-sm" value={draft.trigger.type} onChange={e => setDraft({ ...draft, trigger: { ...draft.trigger, type: e.target.value } })}>
                {TRIGGERS.map(tr => <option key={tr.id} value={tr.id}>{lang === 'ar' ? tr.ar : tr.en}</option>)}
              </select>
              {draft.trigger.type === 'status' && (
                <select className="select input-sm" value={draft.trigger.statusId || ''} onChange={e => setDraft({ ...draft, trigger: { ...draft.trigger, statusId: e.target.value } })}>
                  {statuses.map(s => <option key={s.id} value={s.id}>{nm(s)}</option>)}
                </select>
              )}
              <select className="select input-sm" value={draft.trigger.listId || ''} onChange={e => setDraft({ ...draft, trigger: { ...draft.trigger, listId: e.target.value } })}>
                <option value="">{L('كل القوايم', 'All lists')}</option>
                {lists.map(({ space, list: l }) => <option key={l.id} value={l.id}>{space.name} › {l.name}</option>)}
              </select>
            </div>
          </div>

          <div className="auto-block">
            <div className="auto-block-title"><Icon name="filter" size={13} />{L('شروط (اختياري)', 'Conditions (optional)')}</div>
            <div className="row wrap" style={{ gap: 8 }}>
              <select className="select input-sm" value={draft.cond.priority || ''} onChange={e => setDraft({ ...draft, cond: { ...draft.cond, priority: e.target.value || undefined } })}>
                <option value="">{L('أي أولوية', 'Any priority')}</option>
                {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
              </select>
              <input className="input input-sm" style={{ width: 150 }} placeholder={L('ملصق معيّن', 'Specific label')} value={draft.cond.tag || ''}
                onChange={e => setDraft({ ...draft, cond: { ...draft.cond, tag: e.target.value || undefined } })} />
              <select className="select input-sm" value={draft.cond.statusId || ''} onChange={e => setDraft({ ...draft, cond: { ...draft.cond, statusId: e.target.value || undefined } })}>
                <option value="">{L('أي حالة', 'Any status')}</option>
                {statuses.map(s => <option key={s.id} value={s.id}>{nm(s)}</option>)}
              </select>
            </div>
          </div>

          <div className="auto-block">
            <div className="auto-block-title"><Icon name="sparkle" size={13} />{L('الإجراءات', 'Actions')}
              <div className="grow" />
              <button className="btn btn-sm" onClick={() => setDraft({ ...draft, actions: [...draft.actions, { kind: 'notify', value: '' }] })}>
                <Icon name="plus" size={13} />{L('إجراء', 'Action')}
              </button>
            </div>
            {(draft.actions || []).map((a, i) => (
              <div key={i} className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                <select className="select input-sm" value={a.kind} onChange={e => {
                  const kind = e.target.value;
                  const next = [...draft.actions];
                  next[i] = { kind, value: kind === 'priority' ? 'high' : kind === 'status' ? (statuses[0] || {}).id : kind === 'due' || kind === 'start' ? 3 : '' };
                  setDraft({ ...draft, actions: next });
                }}>
                  {ACTIONS.map(x => <option key={x.id} value={x.id}>{lang === 'ar' ? x.ar : x.en}</option>)}
                </select>
                {actionValue(a, (nv) => { const next = [...draft.actions]; next[i] = nv; setDraft({ ...draft, actions: next }); })}
                <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setDraft({ ...draft, actions: draft.actions.filter((_, k) => k !== i) })}><Icon name="x" size={12} /></button>
              </div>
            ))}
          </div>

          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-primary" onClick={() => { save(draft); setDraft(null); setTab('rules'); }}><Icon name="check" size={14} />{L('احفظ القاعدة', 'Save rule')}</button>
            <button className="btn" onClick={() => { setDraft(null); setTab('rules'); }}>{t('cancel')}</button>
            {scopeTaskId ? <span className="tiny muted">{L('بتشتغل على كل المهام المطابقة.', 'Applies to every matching task.')}</span> : null}
          </div>
        </div>
      )}
    </Modal>
  );
}
