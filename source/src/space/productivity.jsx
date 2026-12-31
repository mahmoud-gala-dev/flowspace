/* Docs, Goals and Forms — the three ClickUp surfaces Flowspace was missing.
   Everything is stored in the local Flowspace document (IndexedDB), like the rest of the app. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, cls, EmptyState, Modal, Progress, Checkbox } from '../shared/ui';
import { PRIORITIES, allLists, findList, isClosed, newTask, statusOf, fmtClock, RECUR_FREQS, nextOccurrenceISO, totalTracked } from './seed';
import { uid, todayISO, fmtDate } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const nowISO = () => new Date().toISOString();

/* ================================================================== DOCS */
export function DocsView({ doc, update, lang, t }) {
  const spaces = doc.spaces || [];
  const [spaceId, setSpaceId] = useState(spaces[0]?.id || '');
  const [activeId, setActiveId] = useState(null);
  const allDocs = doc.docs || [];
  const docs = useMemo(() => allDocs.filter(d => !spaceId || d.spaceId === spaceId), [allDocs, spaceId]);
  const active = docs.find(d => d.id === activeId) || docs[0] || null;

  const addDoc = () => {
    const id = uid('doc');
    update(d => {
      d.docs = [{
        id, spaceId: spaceId || (d.spaces[0] || {}).id || null,
        title: L(lang, 'مستند جديد', 'New doc'), body: '',
        createdAt: nowISO(), updatedAt: nowISO(),
      }, ...(d.docs || [])];
    });
    setActiveId(id);
  };
  const patchDoc = (id, patch) => update(d => {
    const x = (d.docs || []).find(y => y.id === id);
    if (x) Object.assign(x, patch, { updatedAt: nowISO() });
  }, { noHistory: true });
  const delDoc = (id) => {
    update(d => { d.docs = (d.docs || []).filter(y => y.id !== id); });
    setActiveId(null);
  };
  const spaceName = (id) => (spaces.find(s => s.id === id) || {}).name || L(lang, 'بدون مساحة', 'No space');

  return (
    <div className="docs-wrap">
      <aside className="docs-side">
        <div className="docs-side-head">
          <select className="select input-sm" value={spaceId} onChange={e => { setSpaceId(e.target.value); setActiveId(null); }}>
            <option value="">{L(lang, 'كل المساحات', 'All spaces')}</option>
            {spaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button className="btn btn-primary btn-sm" onClick={addDoc}><Icon name="plus" size={14} />{t('new_doc')}</button>
        </div>
        <div className="docs-list">
          {docs.length === 0 && <div className="small muted" style={{ padding: '10px 6px' }}>{t('no_docs')}</div>}
          {docs.map(d => (
            <button key={d.id} className={cls('docs-item', active && active.id === d.id && 'is-active')} onClick={() => setActiveId(d.id)}>
              <Icon name="file" size={15} />
              <span className="grow truncate">{d.title || '—'}</span>
              <span className="tiny muted hide-sm">{fmtDate((d.updatedAt || '').slice(0, 10), lang)}</span>
            </button>
          ))}
        </div>
      </aside>
      <section className="doc-editor">
        {!active ? (
          <EmptyState icon="file" title={t('no_docs')} sub={t('no_docs_sub')}
            action={<button className="btn btn-primary" onClick={addDoc}><Icon name="plus" size={15} />{t('new_doc')}</button>} />
        ) : (
          <>
            <div className="doc-toolbar">
              <input className="doc-title-input" value={active.title} placeholder={t('doc_title')}
                onChange={e => patchDoc(active.id, { title: e.target.value })} />
              <span className="tiny muted hide-sm">{spaceName(active.spaceId)}</span>
              <button className="icon-btn" title={t('delete')} onClick={() => delDoc(active.id)}><Icon name="trash" size={16} /></button>
            </div>
            <div className="tiny muted doc-meta">
              {L(lang, 'آخر تعديل', 'Updated')} · {new Date(active.updatedAt || Date.now()).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
            </div>
            <textarea className="doc-body" value={active.body} placeholder={t('doc_body_ph')}
              onChange={e => patchDoc(active.id, { body: e.target.value })} />
          </>
        )}
      </section>
    </div>
  );
}

/* ================================================================== GOALS */
export function periodStart(period) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (period === 'month') return new Date(d.getFullYear(), d.getMonth(), 1);
  if (period === 'day') return d;
  const dow = d.getDay();               // 0 = Sunday
  const sinceMonday = (dow + 6) % 7;    // ClickUp's default week starts on Monday
  const s = new Date(d);
  s.setDate(s.getDate() - sinceMonday);
  return s;
}

export function goalValue(doc, goal) {
  if (goal.type === 'manual') return Number(goal.value || 0);
  const from = periodStart(goal.period || 'week').getTime();
  let value = 0;
  allLists(doc).forEach(({ space, list }) => {
    if (goal.spaceId && goal.spaceId !== space.id) return;
    (list.tasks || []).forEach(task => {
      if (goal.type === 'time') {
        (task.timeEntries || []).forEach(en => {
          const ts = new Date(en.start || en.end || 0).getTime();
          if (ts >= from) value += (en.secs || 0) / 3600;
        });
      } else if (goal.type === 'tasks') {
        if (!task.closedAt) return;
        if (new Date(task.closedAt).getTime() >= from) value += 1;
      }
    });
  });
  return goal.type === 'time' ? Math.round(value * 10) / 10 : value;
}

export function GoalsView({ doc, update, lang, t }) {
  const spaces = doc.spaces || [];
  const goals = doc.goals || [];
  const [draft, setDraft] = useState(null);

  const patchGoal = (id, patch) => update(d => {
    const g = (d.goals || []).find(x => x.id === id);
    if (g) Object.assign(g, patch);
  });
  const delGoal = (id) => update(d => { d.goals = (d.goals || []).filter(x => x.id !== id); });
  const saveDraft = () => {
    if (!draft || !draft.name.trim()) return;
    update(d => {
      d.goals = [...(d.goals || []), {
        id: uid('goal'), name: draft.name.trim(), type: draft.type, period: draft.period,
        spaceId: draft.spaceId || null, target: Math.max(1, Number(draft.target) || 1),
        value: 0, createdAt: nowISO(),
      }];
    });
    setDraft(null);
  };

  const typeLabel = (type) => type === 'tasks' ? L(lang, 'مهام مكتملة', 'Tasks completed')
    : type === 'time' ? L(lang, 'ساعات مسجّلة', 'Hours tracked') : L(lang, 'يدوي', 'Manual');
  const periodLabel = (p) => p === 'month' ? L(lang, 'الشهر ده', 'This month') : p === 'day' ? L(lang, 'النهارده', 'Today') : L(lang, 'الأسبوع ده', 'This week');

  return (
    <div className="goals-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{t('goals')}</div>
          <div className="page-sub">{t('goals_sub')}</div>
        </div>
        <button className="btn btn-primary" onClick={() => setDraft({ name: '', type: 'tasks', period: 'week', spaceId: '', target: 10 })}>
          <Icon name="plus" size={15} />{t('new_goal')}
        </button>
      </div>

      {goals.length === 0 && <EmptyState icon="target" title={t('no_goals')} sub={t('no_goals_sub')} />}

      <div className="goals-grid">
        {goals.map(goal => {
          const value = goalValue(doc, goal);
          const target = Math.max(1, Number(goal.target) || 1);
          const pct = Math.min(100, Math.round((value / target) * 100));
          const done = value >= target;
          return (
            <div key={goal.id} className={cls('goal-card', done && 'is-done')}>
              <div className="goal-head">
                <span className="goal-icon"><Icon name="target" size={16} /></span>
                <div className="grow">
                  <div className="goal-name">{goal.name}</div>
                  <div className="tiny muted">{typeLabel(goal.type)} · {periodLabel(goal.period)}
                    {goal.spaceId ? ' · ' + ((spaces.find(s => s.id === goal.spaceId) || {}).name || '') : ''}</div>
                </div>
                <button className="icon-btn" title={t('delete')} onClick={() => delGoal(goal.id)}><Icon name="trash" size={15} /></button>
              </div>
              <div className="goal-bar"><span style={{ width: pct + '%' }} className={cls('goal-fill', done && 'is-done')} /></div>
              <div className="goal-foot">
                <span className="goal-num" dir="ltr">{value}<span className="muted"> / {target}</span></span>
                <span className="tiny muted">{goal.type === 'time' ? L(lang, 'ساعة', 'h') : goal.type === 'tasks' ? L(lang, 'مهمة', 'tasks') : ''}</span>
                <div className="grow" />
                <span className="tiny" style={{ color: done ? 'var(--ok)' : 'var(--text-3)' }}>{pct}%</span>
              </div>
              <div className="goal-edit">
                <label className="tiny muted">{t('target')}</label>
                <input className="input input-sm" type="number" min="1" value={goal.target}
                  onChange={e => patchGoal(goal.id, { target: Math.max(1, Number(e.target.value) || 1) })} />
                <select className="select input-sm" value={goal.period} onChange={e => patchGoal(goal.id, { period: e.target.value })}>
                  <option value="day">{L(lang, 'يومي', 'Daily')}</option>
                  <option value="week">{L(lang, 'أسبوعي', 'Weekly')}</option>
                  <option value="month">{L(lang, 'شهري', 'Monthly')}</option>
                </select>
                {goal.type === 'manual' && (
                  <>
                    <button className="btn btn-sm" onClick={() => patchGoal(goal.id, { value: Math.max(0, Number(goal.value || 0) - 1) })}>−</button>
                    <button className="btn btn-sm" onClick={() => patchGoal(goal.id, { value: Number(goal.value || 0) + 1 })}>+</button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={t('new_goal')} size="sm"
        footer={<>
          <button className="btn" onClick={() => setDraft(null)}>{t('cancel')}</button>
          <button className="btn btn-primary" onClick={saveDraft}>{t('create')}</button>
        </>}>
        {draft && (
          <div className="col" style={{ gap: 10 }}>
            <label className="label">{t('goal_name')}</label>
            <input className="input" autoFocus value={draft.name} placeholder={t('goal_name_ph')}
              onChange={e => setDraft({ ...draft, name: e.target.value })} />
            <div className="row" style={{ gap: 8 }}>
              <div className="grow">
                <label className="label">{t('type')}</label>
                <select className="select" value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value })}>
                  <option value="tasks">{L(lang, 'مهام مكتملة', 'Tasks completed')}</option>
                  <option value="time">{L(lang, 'ساعات مسجّلة', 'Hours tracked')}</option>
                  <option value="manual">{L(lang, 'يدوي', 'Manual')}</option>
                </select>
              </div>
              <div className="grow">
                <label className="label">{t('period')}</label>
                <select className="select" value={draft.period} onChange={e => setDraft({ ...draft, period: e.target.value })}>
                  <option value="day">{L(lang, 'كل يوم', 'Every day')}</option>
                  <option value="week">{L(lang, 'كل أسبوع', 'Every week')}</option>
                  <option value="month">{L(lang, 'كل شهر', 'Every month')}</option>
                </select>
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <div className="grow">
                <label className="label">{t('target')}</label>
                <input className="input" type="number" min="1" value={draft.target}
                  onChange={e => setDraft({ ...draft, target: e.target.value })} />
              </div>
              <div className="grow">
                <label className="label">{L(lang, 'المساحة', 'Space')}</label>
                <select className="select" value={draft.spaceId} onChange={e => setDraft({ ...draft, spaceId: e.target.value })}>
                  <option value="">{L(lang, 'كل المساحات', 'All spaces')}</option>
                  {spaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ================================================================== FORMS */
export const FORM_FIELD_TYPES = ['text', 'long', 'date', 'priority', 'select', 'number'];

const emptyForm = (lang, listId) => ({
  id: uid('form'), name: L(lang, 'فورم جديد', 'New form'), listId: listId || '',
  fields: [{ id: uid('fld'), label: L(lang, 'اسم الطلب', 'Request title'), type: 'text', required: true, options: [] }],
  submissions: [], createdAt: nowISO(),
});

export function FormsView({ doc, update, lang, t, toast }) {
  const forms = doc.forms || [];
  const lists = allLists(doc);
  const [activeId, setActiveId] = useState(null);
  const active = forms.find(f => f.id === activeId) || forms[0] || null;
  const [mode, setMode] = useState('build');   // build | fill
  const [answers, setAnswers] = useState({});
  const [err, setErr] = useState('');

  useEffect(() => { setAnswers({}); setErr(''); }, [activeId, mode]);

  const addForm = () => {
    const f = emptyForm(lang, lists[0]?.list.id || '');
    update(d => { d.forms = [f, ...(d.forms || [])]; });
    setActiveId(f.id);
    setMode('build');
  };
  const patchForm = (id, patch) => update(d => {
    const f = (d.forms || []).find(x => x.id === id);
    if (f) Object.assign(f, patch);
  });
  const delForm = (id) => { update(d => { d.forms = (d.forms || []).filter(x => x.id !== id); }); setActiveId(null); };
  const setFields = (fields) => patchForm(active.id, { fields });
  const patchField = (fid, patch) => setFields(active.fields.map(f => f.id === fid ? { ...f, ...patch } : f));

  const listLabel = (id) => {
    const e = lists.find(x => x.list.id === id);
    return e ? `${e.space.name} › ${e.list.name}` : L(lang, 'اختار قايمة', 'Pick a list');
  };

  const submit = () => {
    const missing = (active.fields || []).filter(f => f.required && !String(answers[f.id] ?? '').trim());
    if (missing.length) { setErr(L(lang, 'لازم تكمّل: ', 'Required: ') + missing.map(f => f.label).join('، ')); return; }
    const target = findList(doc, active.listId);
    if (!target) { setErr(L(lang, 'الفورم مش مربوط بقايمة', 'This form has no list yet')); return; }
    const byType = (type) => (active.fields || []).find(f => f.type === type);
    const titleField = byType('text') || (active.fields || [])[0];
    const title = String(answers[titleField?.id] || L(lang, 'طلب جديد', 'New request')).trim();
    const longField = byType('long');
    const dateField = byType('date');
    const prioField = byType('priority');
    const extra = (active.fields || [])
      .filter(f => f !== titleField && f !== longField && f !== dateField && f !== prioField)
      .map(f => f.label + ': ' + (answers[f.id] || '—'));
    const desc = [longField ? String(answers[longField.id] || '') : '', extra.length ? extra.join('\n') : '']
      .filter(Boolean).join('\n\n');

    update(d => {
      const e = findList(d, active.listId);
      if (!e) return;
      d.counter = (d.counter || 0) + 1;
      const task = newTask(title, e.list.statuses[0].id, 'CU-' + d.counter, {
        desc,
        due: dateField && answers[dateField.id] ? String(answers[dateField.id]) : null,
        priority: prioField && answers[prioField.id] ? answers[prioField.id] : null,
        tags: [active.name],
        source: { formId: active.id, formName: active.name },
      });
      e.list.tasks.unshift(task);
      const f = (d.forms || []).find(x => x.id === active.id);
      if (f) f.submissions = [{ id: uid('sub'), at: nowISO(), answers: { ...answers }, taskId: task.id, title }, ...(f.submissions || [])];
    });
    setAnswers({});
    setErr('');
    toast?.(L(lang, 'اتسجل — اتعملت مهمة في ', 'Submitted — task created in ') + listLabel(active.listId));
  };

  const typeLabel = (type) => ({
    text: L(lang, 'نص قصير', 'Short text'), long: L(lang, 'نص طويل', 'Long text'),
    date: L(lang, 'تاريخ', 'Date'), priority: L(lang, 'أولوية', 'Priority'),
    select: L(lang, 'اختيار', 'Dropdown'), number: L(lang, 'رقم', 'Number'),
  }[type] || type);

  if (!active) {
    return (
      <div className="forms-wrap">
        <div className="page-head">
          <div><div className="page-title">{t('forms')}</div><div className="page-sub">{t('forms_sub')}</div></div>
          <button className="btn btn-primary" onClick={addForm}><Icon name="plus" size={15} />{t('new_form')}</button>
        </div>
        <EmptyState icon="form" title={t('no_forms')} sub={t('no_forms_sub')}
          action={<button className="btn btn-primary" onClick={addForm}><Icon name="plus" size={15} />{t('new_form')}</button>} />
      </div>
    );
  }

  return (
    <div className="forms-wrap">
      <div className="page-head">
        <div><div className="page-title">{t('forms')}</div><div className="page-sub">{t('forms_sub')}</div></div>
        <div className="row" style={{ gap: 8 }}>
          <select className="select input-sm" value={active.id} onChange={e => { setActiveId(e.target.value); setMode('build'); }}>
            {forms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <button className="btn btn-sm" onClick={addForm}><Icon name="plus" size={14} />{t('new_form')}</button>
        </div>
      </div>

      <div className="form-shell">
        <div className="form-main">
          <div className="form-head">
            <input className="doc-title-input" value={active.name} onChange={e => patchForm(active.id, { name: e.target.value })} />
            <div className="segmented" style={{ marginInlineStart: 'auto' }}>
              <button className={cls(mode === 'build' && 'is-active')} onClick={() => setMode('build')}><Icon name="settings" size={14} />{t('build')}</button>
              <button className={cls(mode === 'fill' && 'is-active')} onClick={() => setMode('fill')}><Icon name="form" size={14} />{t('fill')}</button>
            </div>
          </div>

          <div className="form-row">
            <label className="label">{L(lang, 'بيسجّل في قايمة', 'Saves into list')}</label>
            <select className="select input-sm" value={active.listId} onChange={e => patchForm(active.id, { listId: e.target.value })}>
              <option value="">{L(lang, 'اختار قايمة', 'Pick a list')}</option>
              {lists.map(({ space, folder, list: l }) => (
                <option key={l.id} value={l.id}>{space.name}{folder ? ' › ' + folder.name : ''} › {l.name}</option>
              ))}
            </select>
          </div>

          {mode === 'build' ? (
            <div className="col" style={{ gap: 10 }}>
              <div className="label">{t('fields')}</div>
              {(active.fields || []).map((f, i) => (
                <div key={f.id} className="field-row">
                  <span className="tiny muted" style={{ width: 18 }}>{i + 1}</span>
                  <input className="input input-sm grow" value={f.label} onChange={e => patchField(f.id, { label: e.target.value })} />
                  <select className="select input-sm" style={{ width: 130 }} value={f.type} onChange={e => patchField(f.id, { type: e.target.value })}>
                    {FORM_FIELD_TYPES.map(x => <option key={x} value={x}>{typeLabel(x)}</option>)}
                  </select>
                  <label className="row tiny muted" style={{ gap: 4 }}>
                    <input type="checkbox" checked={!!f.required} onChange={e => patchField(f.id, { required: e.target.checked })} />
                    {t('required')}
                  </label>
                  <button className="icon-btn" onClick={() => setFields(active.fields.filter(x => x.id !== f.id))}><Icon name="x" size={14} /></button>
                </div>
              ))}
              <div className="row wrap" style={{ gap: 6 }}>
                {FORM_FIELD_TYPES.map(type => (
                  <button key={type} className="chip" onClick={() => setFields([...(active.fields || []), { id: uid('fld'), label: typeLabel(type), type, required: false, options: [] }])}>
                    <Icon name="plus" size={12} />{typeLabel(type)}
                  </button>
                ))}
              </div>
              <div className="divider" />
              <div className="row-between">
                <span className="small muted">{L(lang, 'الردود', 'Submissions')}: {(active.submissions || []).length}</span>
                <button className="btn btn-ghost btn-danger btn-sm" onClick={() => delForm(active.id)}><Icon name="trash" size={14} />{t('delete')}</button>
              </div>
              {(active.submissions || []).slice(0, 8).map(s => (
                <div key={s.id} className="sub-row">
                  <Icon name="inbox" size={14} />
                  <span className="small grow truncate">{s.title}</span>
                  <span className="tiny muted">{new Date(s.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="form-preview">
              <div className="form-preview-title">{active.name}</div>
              <div className="tiny muted" style={{ marginBottom: 12 }}>{listLabel(active.listId)}</div>
              {(active.fields || []).map(f => (
                <div key={f.id} className="form-field">
                  <label className="label">{f.label}{f.required ? ' *' : ''}</label>
                  {f.type === 'long' ? (
                    <textarea className="textarea" rows={3} value={answers[f.id] || ''} onChange={e => setAnswers({ ...answers, [f.id]: e.target.value })} />
                  ) : f.type === 'date' ? (
                    <input className="input input-sm" type="date" value={answers[f.id] || ''} onChange={e => setAnswers({ ...answers, [f.id]: e.target.value })} />
                  ) : f.type === 'priority' ? (
                    <select className="select input-sm" value={answers[f.id] || ''} onChange={e => setAnswers({ ...answers, [f.id]: e.target.value })}>
                      <option value="">{t('no_priority')}</option>
                      {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
                    </select>
                  ) : f.type === 'select' ? (
                    <select className="select input-sm" value={answers[f.id] || ''} onChange={e => setAnswers({ ...answers, [f.id]: e.target.value })}>
                      <option value="">—</option>
                      {(f.options && f.options.length ? f.options : ['A', 'B', 'C']).map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input className="input input-sm" type={f.type === 'number' ? 'number' : 'text'} value={answers[f.id] || ''}
                      onChange={e => setAnswers({ ...answers, [f.id]: e.target.value })} />
                  )}
                </div>
              ))}
              {err && <div className="small" style={{ color: 'var(--danger)', marginTop: 8 }}>{err}</div>}
              <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={submit}><Icon name="check" size={15} />{t('submit')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
