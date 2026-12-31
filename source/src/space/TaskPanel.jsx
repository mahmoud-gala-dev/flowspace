import React, { useEffect, useRef, useState } from 'react';
import { Icon, cls, Checkbox, Progress } from '../shared/ui';
import { PRIORITIES, statusOf, isClosed, totalTracked, fmtClock, nextOccurrenceISO } from './seed';
import { uid, fmtDate } from '../shared/store';

const renderMentions = (text) => String(text || '').split(/(@[\w\u0600-\u06FF._-]+)/g).map((part, i) => (
  part.startsWith('@') ? <span key={i} className="mention">{part}</span> : part
));

export default function TaskPanel({ task, list, space, folder, allLists, t, lang, onClose, onPatch, onDelete, onOpenList, onMoveToList, onOpenTask }) {
  const [tagText, setTagText] = useState('');
  const [subText, setSubText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [checkText, setCheckText] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const fileInput = useRef(null);
  const [depPick, setDepPick] = useState('');
  const [manualMin, setManualMin] = useState('');
  const [, setTick] = useState(0);
  const ref = useRef(null);
  const L = (ar, en) => (lang === 'ar' ? ar : en);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const st = statusOf(list, task.statusId);
  const closed = isClosed(st);
  const running = !!task.timerStartedAt;
  const tracked = totalTracked(task);
  const rec = task.recurrence;
  const weekdays = lang === 'ar' ? ['أحد', 'اثنين', 'ثلاثا', 'أربعا', 'خميس', 'جمعة', 'سبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* the running timer only needs a local tick to redraw the clock */
  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(iv);
  }, [running]);

  const startTimer = () => onPatch({ timerStartedAt: new Date().toISOString() });
  const stopTimer = () => {
    const startedAt = task.timerStartedAt ? new Date(task.timerStartedAt).getTime() : Date.now();
    const endedAt = Date.now();
    const secs = Math.max(1, Math.round((endedAt - startedAt) / 1000));
    onPatch({
      timerStartedAt: null,
      timeEntries: [...(task.timeEntries || []), { id: uid('te'), start: new Date(startedAt).toISOString(), end: new Date(endedAt).toISOString(), secs }],
    });
  };
  const addManual = () => {
    const m = Number(manualMin);
    if (!m) return;
    onPatch({ timeEntries: [...(task.timeEntries || []), { id: uid('te'), start: new Date().toISOString(), end: new Date().toISOString(), secs: Math.round(m * 60), manual: true }] });
    setManualMin('');
  };
  const doneSubs = (task.subtasks || []).filter(s => s.done).length;
  const pct = (task.subtasks || []).length ? Math.round((doneSubs / task.subtasks.length) * 100) : 0;

  const addTag = () => { const v = tagText.trim(); if (!v) return; if (!(task.tags || []).includes(v)) onPatch({ tags: [...(task.tags || []), v] }); setTagText(''); };
  const addSub = () => { const v = subText.trim(); if (!v) return; onPatch({ subtasks: [...(task.subtasks || []), { id: uid('s'), title: v, done: false }] }); setSubText(''); };
  const addComment = () => { const v = commentText.trim(); if (!v) return; onPatch({ comments: [{ id: uid('cm'), text: v, at: new Date().toISOString() }, ...(task.comments || [])] }); setCommentText(''); };

  const depTasks = (task.deps || []).map(id => {
    for (const e of allLists) { const found = e.list.tasks.find(x => x.id === id); if (found) return { task: found, list: e.list }; }
    return null;
  }).filter(Boolean);
  const depOptions = allLists.flatMap(e => e.list.tasks.filter(x => x.id !== task.id)).slice(0, 60);

  return (
    <>
      <div className="sheet-overlay" onClick={onClose} />
      <aside className="sheet" ref={ref} role="dialog" aria-modal="true">
        <div className="sheet-head">
          <div className="crumbs">
            <span>{space?.name}</span>
            {folder ? <><Icon name="chevron" /><span>{folder.name}</span></> : null}
            <Icon name="chevron" />
            <b onClick={onOpenList} style={{ cursor: 'pointer' }}>{list.name}</b>
          </div>
          <div className="topbar-spacer" />
          <button className={cls('icon-btn', task.watch && 'is-on')} title={L('متابعة', 'Watch')} onClick={() => onPatch({ watch: !task.watch })}>
            <Icon name="bell" size={15} />
          </button>
          <span className="task-id">{task.key}</span>
          <button className="icon-btn" onClick={onClose}><Icon name="x" /></button>
        </div>
        <div className="sheet-body">
          <div className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
            <Checkbox checked={closed} onChange={(v) => {
              const closedStatus = list.statuses.find(s => s.group === 'closed');
              const openStatus = list.statuses.find(s => s.group === 'notstarted') || list.statuses[0];
              onPatch({ statusId: v ? (closedStatus || openStatus).id : openStatus.id });
            }} />
            <input className="sheet-title" value={task.title} placeholder={t('task_title_ph')}
              onChange={e => onPatch({ title: e.target.value }, { noHistory: true })} />
          </div>

          <div className="sheet-fields">
            <div className="field">
              <label className="label"><Icon name="check" />{t('status')}</label>
              <select className="select input-sm" value={task.statusId} onChange={e => onPatch({ statusId: e.target.value })}>
                {list.statuses.map(s => <option key={s.id} value={s.id}>{s.name[lang] || s.name.ar}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label"><Icon name="flag" />{t('priority')}</label>
              <select className="select input-sm" value={task.priority || ''} onChange={e => onPatch({ priority: e.target.value || null })}>
                <option value="">{t('no_priority')}</option>
                {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label"><Icon name="home" />{t('assignee')}</label>
              <div className="row"><span className="avatar avatar-sm">م</span><span className="small">{t('me')}</span></div>
            </div>
            <div className="field">
              <label className="label"><Icon name="calendar" />{t('start_date')}</label>
              <input type="date" className="input input-sm" value={task.start || ''} onChange={e => onPatch({ start: e.target.value || null })} />
            </div>
            <div className="field">
              <label className="label"><Icon name="calendar" />{t('due')}</label>
              <input type="date" className="input input-sm" value={task.due || ''} onChange={e => onPatch({ due: e.target.value || null })} />
            </div>
            <div className="field">
              <label className="label"><Icon name="clock" />{L('تقدير الوقت (س)', 'Time estimate (h)')}</label>
              <input type="number" min="0" step="0.5" className="input input-sm" value={task.estimate ?? ''} onChange={e => onPatch({ estimate: e.target.value ? Number(e.target.value) : null })} />
            </div>
            <div className="field">
              <label className="label"><Icon name="list" />{L('القايمة', 'List')}</label>
              <select className="select input-sm" value={list.id} onChange={e => onMoveToList(e.target.value)}>
                {allLists.map(e => <option key={e.list.id} value={e.list.id}>{e.space.name} · {e.list.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label"><Icon name="tag" />{t('tags')}</label>
              <div className="row wrap">
                {(task.tags || []).map(tag => (
                  <span key={tag} className="tag">{tag}
                    <button style={{ marginInlineStart: 4 }} onClick={() => onPatch({ tags: task.tags.filter(x => x !== tag) })}><Icon name="x" size={10} /></button>
                  </span>
                ))}
                <input className="input input-sm" style={{ width: 100 }} value={tagText} placeholder={t('tag_ph')}
                  onChange={e => setTagText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} />
              </div>
            </div>
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="clock" />{t('time_tracking')}
              <span className="muted tiny">{fmtClock(tracked)}</span>
            </div>
            <div className="timer-row">
              <button className={cls('btn btn-sm', running ? 'btn-danger' : 'btn-primary')} onClick={running ? stopTimer : startTimer}>
                <Icon name={running ? 'stop' : 'play'} size={14} />{running ? t('timer_stop') : t('timer_start')}
              </button>
              <span className={cls('timer-clock', running && 'is-running')}>{fmtClock(tracked)}</span>
              <div className="grow" />
              <input className="input input-sm" type="number" min="0" step="5" style={{ width: 84 }} placeholder={t('minutes')}
                value={manualMin} onChange={e => setManualMin(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addManual(); } }} />
              <button className="btn btn-sm" onClick={addManual} title={t('add_manual')}><Icon name="plus" size={14} /></button>
            </div>
            {(task.timeEntries || []).length === 0 ? <div className="tiny muted">{t('no_entries')}</div> : (
              <div className="time-entries">
                {[...(task.timeEntries || [])].reverse().map(en => (
                  <div key={en.id} className="time-entry">
                    <Icon name="clock" size={13} />
                    <span className="small grow truncate">
                      {new Date(en.start).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}
                      {en.manual ? ' · ' + L('يدوي', 'manual') : ''}
                    </span>
                    <span className="small">{fmtClock(en.secs)}</span>
                    <button className="icon-btn" style={{ width: 22, height: 22 }}
                      onClick={() => onPatch({ timeEntries: (task.timeEntries || []).filter(x => x.id !== en.id) })}><Icon name="x" size={11} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="repeat" />{t('repeat')}</div>
            <div className="repeat-row">
              <select className="select input-sm" value={rec ? rec.freq : 'off'} onChange={e => {
                const v = e.target.value;
                if (v === 'off') onPatch({ recurrence: null });
                else onPatch({ recurrence: { freq: v, interval: (rec && rec.interval) || 1, weekdays: (rec && rec.weekdays) || [] } });
              }}>
                <option value="off">{t('repeat_off')}</option>
                <option value="daily">{t('freq_daily')}</option>
                <option value="weekly">{t('freq_weekly')}</option>
                <option value="monthly">{t('freq_monthly')}</option>
                <option value="custom">{t('freq_custom')}</option>
              </select>
              {rec && (
                <>
                  <span className="tiny muted">{t('every')}</span>
                  <input className="input input-sm" type="number" min="1" style={{ width: 62 }} value={rec.interval || 1}
                    onChange={e => onPatch({ recurrence: { ...rec, interval: Math.max(1, Number(e.target.value) || 1) } })} />
                  <span className="tiny muted">
                    {rec.freq === 'weekly' ? ((rec.interval || 1) > 1 ? t('weeks') : t('week'))
                      : rec.freq === 'monthly' ? ((rec.interval || 1) > 1 ? t('months') : t('month'))
                        : ((rec.interval || 1) > 1 ? t('days') : t('day'))}
                  </span>
                </>
              )}
            </div>
            {rec && rec.freq === 'weekly' && (
              <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                {weekdays.map((nm, i) => (
                  <button key={nm} className={cls('chip', (rec.weekdays || []).includes(i) && 'chip-accent')}
                    onClick={() => {
                      const cur = rec.weekdays || [];
                      onPatch({ recurrence: { ...rec, weekdays: cur.includes(i) ? cur.filter(x => x !== i) : [...cur, i] } });
                    }}>{nm}</button>
                ))}
              </div>
            )}
            {rec && (
              <div className="tiny muted" style={{ marginTop: 8 }}>
                {t('next_occurrence')}: {nextOccurrenceISO(task) ? fmtDate(nextOccurrenceISO(task), lang) : '—'}
              </div>
            )}
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="list" />{t('task_desc')}</div>
            <textarea className="textarea" value={task.desc} placeholder={t('task_desc_ph')}
              onChange={e => onPatch({ desc: e.target.value }, { noHistory: true })} />
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="subtask" />{t('subtasks')}
              {(task.subtasks || []).length > 0 && <span className="muted tiny">{doneSubs}/{(task.subtasks || []).length}</span>}
            </div>
            {(task.subtasks || []).length > 0 && <div className="mb-2"><Progress value={pct} /></div>}
            {(task.subtasks || []).map(sub => (
              <div key={sub.id} className={cls('subtask-row', sub.done && 'is-done')}>
                <Checkbox checked={sub.done} onChange={(v) => onPatch({ subtasks: task.subtasks.map(x => x.id === sub.id ? { ...x, done: v } : x) })} />
                <span className="check-text">{sub.title}</span>
                <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => onPatch({ subtasks: task.subtasks.filter(x => x.id !== sub.id) })}><Icon name="x" size={13} /></button>
              </div>
            ))}
            <div className="sheet-section-title" style={{ marginTop: 14 }}><Icon name="check" />{L('تشيك ليست', 'Checklist')}
              {((task.checklist || []).length > 0) && <span className="muted tiny">{(task.checklist || []).filter(x => x.done).length}/{(task.checklist || []).length}</span>}
            </div>
            {(task.checklist || []).map(item => (
              <div key={item.id} className={cls('subtask-row', item.done && 'is-done')}>
                <Checkbox checked={item.done} onChange={(v) => onPatch({ checklist: task.checklist.map(x => x.id === item.id ? { ...x, done: v } : x) })} />
                <span className="check-text">{item.title}</span>
                <input className="input input-sm" type="date" style={{ width: 130 }} value={item.due || ''}
                  onChange={e => onPatch({ checklist: task.checklist.map(x => x.id === item.id ? { ...x, due: e.target.value || null } : x) })} />
                <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => onPatch({ checklist: task.checklist.filter(x => x.id !== item.id) })}><Icon name="x" size={13} /></button>
              </div>
            ))}
            <div className="row mt-2">
              <input className="input input-sm" value={checkText} placeholder={L('عنصر في التشيك ليست…', 'Checklist item…')}
                onChange={e => setCheckText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { const v = checkText.trim(); if (v) { onPatch({ checklist: [...(task.checklist || []), { id: uid('ck'), title: v, done: false, due: null }] }); setCheckText(''); } } }} />
              <button className="btn btn-sm" onClick={() => { const v = checkText.trim(); if (!v) return; onPatch({ checklist: [...(task.checklist || []), { id: uid('ck'), title: v, done: false, due: null }] }); setCheckText(''); }}><Icon name="plus" size={14} /></button>
            </div>

            <div className="sheet-section-title" style={{ marginTop: 14 }}><Icon name="bell" />{L('تذكير', 'Reminder')}</div>
            <input className="input input-sm" type="datetime-local" value={task.remindAt || ''}
              onChange={e => onPatch({ remindAt: e.target.value || null, reminded: false })} />

            <div className="row mt-2">
              <input className="input input-sm" value={subText} placeholder={t('subtask_ph')}
                onChange={e => setSubText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } }} />
              <button className="btn btn-sm" onClick={addSub}><Icon name="plus" size={14} />{t('add')}</button>
            </div>
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="link" />{L('الاعتماديات', 'Dependencies')}</div>
            {depTasks.length === 0 ? <div className="tiny muted">{L('مفيش اعتماديات', 'No dependencies')}</div> : depTasks.map(d => (
              <div key={d.task.id} className="row" style={{ padding: '4px 0' }}>
                <Icon name="alert" size={14} />
                <span className="small grow truncate" onClick={() => onOpenTask(d.task.id, d.list.id)} style={{ cursor: 'pointer' }}>{d.task.title}</span>
                <span className="tiny muted">{d.list.name}</span>
                <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => onPatch({ deps: (task.deps || []).filter(x => x !== d.task.id) })}><Icon name="x" size={12} /></button>
              </div>
            ))}
            <div className="row mt-2">
              <select className="select input-sm" value={depPick} onChange={e => { setDepPick(e.target.value); if (e.target.value) { onPatch({ deps: [...(task.deps || []), e.target.value] }); setDepPick(''); } }}>
                <option value="">{L('اربط بمهمة…', 'Link a task…')}</option>
                {depOptions.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            </div>
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="link" />{L('المرفقات', 'Attachments')}</div>
            {(task.attachments || []).map(a => (
              <div key={a.id} className="row" style={{ padding: '4px 0' }}>
                <Icon name="link" size={14} />
                <a className="small grow truncate" href={a.url} target="_blank" rel="noreferrer">{a.name}</a>
                <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => onPatch({ attachments: task.attachments.filter(x => x.id !== a.id) })}><Icon name="x" size={12} /></button>
              </div>
            ))}
            <div className="row mt-2">
              <input className="input input-sm" placeholder="https://…" value={attUrl} onChange={e => setAttUrl(e.target.value)} />
              <button className="btn btn-sm" onClick={() => {
                const v = attUrl.trim(); if (!v) return;
                const url = v.startsWith('http') ? v : 'https://' + v;
                onPatch({ attachments: [...(task.attachments || []), { id: uid('at'), name: url, url }] }); setAttUrl('');
              }}><Icon name="plus" size={14} /></button>
              <input ref={fileInput} type="file" hidden onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                if (f.size > 1.5 * 1024 * 1024) return;
                const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
                onPatch({ attachments: [...(task.attachments || []), { id: uid('at'), name: f.name, url: data }] });
              }} />
              <button className="btn btn-sm" title={L('ارفع ملف', 'Upload file')} onClick={() => fileInput.current?.click()}><Icon name="upload" size={14} /></button>
            </div>
          </div>

          {(list.customFields || []).length > 0 && (
            <div className="sheet-section">
              <div className="sheet-section-title"><Icon name="settings" />{L('حقول مخصصة', 'Custom fields')}</div>
              <div className="field-grid">
                {list.customFields.map(f => (
                  <div className="field" key={f.id}>
                    <label className="label">{f.name[lang] || f.name.ar}</label>
                    {f.type === 'checkbox' ? (
                      <label className="row" style={{ gap: 6 }}>
                        <input type="checkbox" checked={!!(task.fields || {})[f.id]}
                          onChange={e => onPatch({ fields: { ...(task.fields || {}), [f.id]: e.target.checked } }, { noHistory: true })} />
                        <span className="small">{(task.fields || {})[f.id] ? L('تم', 'Yes') : L('لأ', 'No')}</span>
                      </label>
                    ) : f.type === 'dropdown' ? (
                      <select className="select input-sm" value={(task.fields || {})[f.id] || ''}
                        onChange={e => onPatch({ fields: { ...(task.fields || {}), [f.id]: e.target.value } }, { noHistory: true })}>
                        <option value="">—</option>
                        {(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input className="input input-sm" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                        value={(task.fields || {})[f.id] ?? ''}
                        onChange={e => onPatch({ fields: { ...(task.fields || {}), [f.id]: f.type === 'number' ? Number(e.target.value) : e.target.value } }, { noHistory: true })} />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="edit" />{L('تعليقات', 'Comments')}</div>
            <div className="row mb-2">
              <input className="input input-sm" value={commentText} placeholder={L('اكتب تعليق…', 'Write a comment…')}
                onChange={e => setCommentText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addComment(); } }} />
              <button className="btn btn-sm" onClick={addComment}><Icon name="plus" size={14} /></button>
            </div>
            {(task.comments || []).map(c => (
              <div key={c.id} className="comment-row">
                <span className="avatar avatar-sm">م</span>
                <div className="grow">
                  <div className="small">{c.text}</div>
                  <div className="tiny muted">{new Date(c.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div>
                </div>
                <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onPatch({ comments: task.comments.filter(x => x.id !== c.id) })}><Icon name="x" size={11} /></button>
              </div>
            ))}
          </div>

          <div className="sheet-section">
            <div className="sheet-section-title"><Icon name="clock" />{t('activity')}</div>
            <div className="activity">
              <div className="act"><Icon name="plus" />{t('created_at')} · {new Date(task.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
              <div className="act"><Icon name="edit" />{t('updated_at')} · {new Date(task.updatedAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
              {task.due ? <div className="act"><Icon name="calendar" />{t('due')} · {fmtDate(task.due, lang)}</div> : null}
            </div>
          </div>

          <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <button className="btn btn-ghost btn-danger" onClick={onDelete}><Icon name="trash" size={15} />{t('delete')}</button>
            <div className="grow" />
            <button className="btn" onClick={onClose}>{t('close')}</button>
          </div>
        </div>
      </aside>
    </>
  );
}