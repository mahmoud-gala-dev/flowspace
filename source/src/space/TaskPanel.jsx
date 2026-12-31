import React, { useEffect, useRef, useState } from 'react';
import { normOptions, typeIcon } from './fields';
import { labelStyle, cbModeOn, setCbMode, LABEL_SWATCHES } from './labels';
import { Icon, cls, Checkbox, Progress } from '../shared/ui';
import { PRIORITIES, statusOf, isClosed, totalTracked, fmtClock, nextOccurrenceISO } from './seed';
import { uid } from '../shared/store';

const renderMentions = (text) => String(text || '').split(/(@[\w\u0600-\u06FF._-]+)/g).map((part, i) => (
  part.startsWith('@') ? <span key={i} className="mention">{part}</span> : part
));

/* one calendar format for the whole panel: Latin digits, localized month names */
const LOCALE = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' };
const fmtDay = (iso, lang) => {
  if (!iso) return '';
  const d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso);
  if (isNaN(d)) return '';
  try {
    return d.toLocaleDateString(LOCALE[lang] || LOCALE.ar, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) { return String(iso); }
};
const fmtDayTime = (iso, lang) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  try {
    return d.toLocaleString(LOCALE[lang] || LOCALE.ar, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return String(iso); }
};

/* A date field that reads in Arabic/English and still opens the native picker */
function DateField({ value, onChange, lang, placeholder, withTime, small, ariaLabel }) {
  const nativeRef = useRef(null);
  const open = () => {
    const el = nativeRef.current;
    if (!el) return;
    try { if (el.showPicker) el.showPicker(); else el.click(); } catch (e) { el.click(); }
  };
  const shown = withTime ? fmtDayTime(value, lang) : fmtDay(value, lang);
  return (
    <div className={cls('datefield', small && 'datefield-sm', !value && 'is-empty')}>
      <button type="button" className="datefield-btn" onClick={open} aria-label={ariaLabel || placeholder}>
        <Icon name="calendar" size={14} />
        <span className="datefield-text">{shown || placeholder}</span>
      </button>
      {value ? (
        <button type="button" className="datefield-clear" title={lang === 'ar' ? 'مسح' : 'Clear'}
          onClick={(e) => { e.stopPropagation(); onChange(null); }}>
          <Icon name="x" size={11} />
        </button>
      ) : null}
      <input ref={nativeRef} className="datefield-native" type={withTime ? 'datetime-local' : 'date'}
        value={value || ''} onChange={(e) => onChange(e.target.value || null)} tabIndex={-1} aria-hidden="true" />
    </div>
  );
}

function Field({ icon, label, hint, children, wide, className }) {
  return (
    <div className={cls('pf-field', wide && 'pf-wide', className)}>
      <div className="pf-label">
        {icon ? <Icon name={icon} size={13} /> : null}
        <span>{label}</span>
      </div>
      <div className="pf-control">{children}</div>
      {hint ? <div className="pf-hint">{hint}</div> : null}
    </div>
  );
}

function Section({ icon, title, meta, hint, children, sec }) {
  return (
    <section className="pf-section" data-sec={sec || undefined}>
      <div className="pf-section-head">
        <Icon name={icon} size={15} />
        <h3>{title}</h3>
        {meta ? <span className="pf-section-meta">{meta}</span> : null}
      </div>
      {hint ? <p className="pf-section-hint">{hint}</p> : null}
      <div className="pf-section-body">{children}</div>
    </section>
  );
}

export default function TaskPanel({ task, list, space, folder, allLists, t, lang, onClose, onPatch, onDelete, onOpenList, onMoveToList, onOpenTask, onDuplicate, onArchive, subtasks, onAddSubtask, onPatchTask, onAsk, onAutomate, onShare }) {
  const [tagText, setTagText] = useState('');
  const [subText, setSubText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [checkText, setCheckText] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const fileInput = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelSearch, setLabelSearch] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [cbMode, setCb] = useState(() => cbModeOn());
  const [editingLabel, setEditingLabel] = useState(null);
  const [editText, setEditText] = useState('');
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
  const kids = subtasks || [];
  const kidsDone = kids.filter(k => isClosed(statusOf(list, k.statusId))).length;
  const doneChecks = (task.checklist || []).filter(x => x.done).length;

  const allLabels = Array.from(new Set([
    ...(task.tags || []),
    ...allLists.flatMap(e => (e.list.tasks || []).flatMap(x => x.tags || [])),
  ])).filter(Boolean);
  const toggleLabel = (name) => {
    const has = (task.tags || []).includes(name);
    onPatch({ tags: has ? task.tags.filter(x => x !== name) : [...(task.tags || []), name] });
  };
  const renameLabel = (from, to) => {
    const v = (to || '').trim();
    if (!v || v === from) { setEditingLabel(null); return; }
    onPatch({ tags: (task.tags || []).map(x => (x === from ? v : x)) });
    setEditingLabel(null);
  };
  const addTag = () => { const v = tagText.trim(); if (!v) return; if (!(task.tags || []).includes(v)) onPatch({ tags: [...(task.tags || []), v] }); setTagText(''); };
  const addComment = () => { const v = commentText.trim(); if (!v) return; onPatch({ comments: [{ id: uid('cm'), text: v, at: new Date().toISOString() }, ...(task.comments || [])] }); setCommentText(''); };
  const addCheck = () => {
    const v = checkText.trim();
    if (!v) return;
    onPatch({ checklist: [...(task.checklist || []), { id: uid('ck'), title: v, done: false, due: null }] });
    setCheckText('');
  };

  const depTasks = (task.deps || []).map(id => {
    for (const e of allLists) { const found = e.list.tasks.find(x => x.id === id); if (found) return { task: found, list: e.list }; }
    return null;
  }).filter(Boolean);
  const depOptions = allLists.flatMap(e => e.list.tasks.filter(x => x.id !== task.id)).slice(0, 60);

  return (
    <>
      <div className="sheet-overlay" onClick={onClose} />
      <aside className="sheet pf-sheet" ref={ref} role="dialog" aria-modal="true" aria-label={task.title}>
        <div className="sheet-head">
          <div className="crumbs">
            <span>{space?.name}</span>
            {folder ? <><Icon name="chevron" /><span>{folder.name}</span></> : null}
            <Icon name="chevron" />
            <b onClick={onOpenList} style={{ cursor: 'pointer' }}>{list.name}</b>
          </div>
          <div className="topbar-spacer" />
          <div className="pf-actions">
            <button className="pf-act" onClick={() => onAsk && onAsk(task)} title={L('يفتح المساعد المحلي على بياناتك', 'Opens the local assistant over your data')}><Icon name="sparkle" size={14} />{L('اسأل بياناتي', 'Ask my data')}</button>
            <button className="pf-act" onClick={() => onAutomate && onAutomate(task)} title={L('قواعد الأتمتة', 'Automation rules')}><Icon name="repeat" size={14} />{L('أتمتة', 'Automate')}</button>
            <button className="pf-act" onClick={() => onShare && onShare(task)} title={L('لينك المهمة ونسخها', 'Task link and copies')}><Icon name="link" size={14} />{L('مشاركة', 'Share')}</button>
            <button className={cls('icon-btn', menuOpen && 'is-on')} title={L('المزيد', 'More')} onClick={() => setMenuOpen(v => !v)}><Icon name="dots" size={16} /></button>
            <button className={cls('icon-btn', task.favorite && 'is-on')} title={L('مفضلة', 'Favorite')} onClick={() => onPatch({ favorite: !task.favorite })}><Icon name="star" size={15} /></button>
            <button className="icon-btn" title={L('قفل', 'Lock')} onClick={() => onPatch({ locked: !task.locked })}><Icon name={task.locked ? 'archive' : 'file'} size={15} /></button>
            <span className="task-id">{task.key}</span>
            <button className="icon-btn" onClick={onClose} title={t('close')}><Icon name="x" /></button>
          </div>
          {menuOpen && (
            <div className="pf-menu" onMouseLeave={() => setMenuOpen(false)}>
              {[
                ['link', L('انسخ اللينك', 'Copy link'), () => { navigator.clipboard && navigator.clipboard.writeText(location.href.split('#')[0] + '#' + task.id); }],
                ['copy', L('انسخ الـ ID', 'Copy ID'), () => { navigator.clipboard && navigator.clipboard.writeText(task.key || task.id); }],
                ['star', task.favorite ? L('شيل من المفضلة', 'Unfavorite') : L('ضيف للمفضلة', 'Favorite'), () => onPatch({ favorite: !task.favorite })],
                ['bell', L('ذكّرني بعد ساعة', 'Remind me in 1 hour'), () => { const d = new Date(Date.now() + 3600000); const pad = v => String(v).padStart(2, '0'); onPatch({ remindAt: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`, reminded: false }); }],
                ['layers', L('انقل لقايمة تانية', 'Move to'), () => { const el = document.querySelector('[data-sec="basics"]'); el && el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }],
                ['copy', L('كرّر المهمة', 'Duplicate'), () => onDuplicate && onDuplicate(task, list)],
                ['columns', L('الحقول المخصصة', 'Custom fields'), () => { const el = document.querySelector('[data-sec="fields"]'); el && el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }],
                ['calendar', L('اطبع', 'Print'), () => window.print()],
                ['archive', L('أرشف', 'Archive'), () => onArchive && onArchive(task, list)],
                ['trash', L('احذف', 'Delete'), () => onDelete()],
              ].map(([icon, label, run]) => (
                <button key={label} className="pf-menu-row" onClick={() => { setMenuOpen(false); run(); }}>
                  <Icon name={icon} size={14} />{label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sheet-body pf-body">
          <div className="pf-main">
          <div className="pf-title-row">
            <Checkbox checked={closed} onChange={(v) => {
              const closedStatus = list.statuses.find(s => s.group === 'closed');
              const openStatus = list.statuses.find(s => s.group === 'notstarted') || list.statuses[0];
              onPatch({ statusId: v ? (closedStatus || openStatus).id : openStatus.id });
            }} />
            <input className="sheet-title" value={task.title} placeholder={t('task_title_ph')}
              onChange={e => onPatch({ title: e.target.value }, { noHistory: true })} />
          </div>

          <div className="pf-summary">
            <Icon name="sparkle" size={14} />
            <span className="small">{L('ملخص المهمة', 'Task summary')}:</span>
            <span className="small muted">
              {L('الحالة', 'Status')} {st.name[lang] || st.name.ar}
              {' · '}{L('المهام الفرعية', 'subtasks')} {kidsDone}/{kids.length}
              {' · '}{L('الوقت المسجّل', 'tracked')} {fmtClock(tracked)}
              {task.due ? ' · ' + L('الاستحقاق', 'due') + ' ' + fmtDay(task.due, lang) : ' · ' + L('من غير استحقاق', 'no due date')}
              {(task.deps || []).length ? ' · ' + (task.deps || []).length + L(' اعتمادية', ' dependencies') : ''}
            </span>
          </div>

          <Section icon="list" title={L('أساسي', 'Basics')} sec="basics">
            <div className="pf-grid">
              <Field icon="check" label={t('status')} hint={L('بتحدد مكان المهمة على البورد وفي التجميع.', 'Sets where the task sits on the board and in groupings.')}>
                <select className="select" value={task.statusId} onChange={e => onPatch({ statusId: e.target.value })}>
                  {list.statuses.map(s => <option key={s.id} value={s.id}>{s.name[lang] || s.name.ar}</option>)}
                </select>
              </Field>
              <Field icon="flag" label={t('priority')} hint={L('قد إيه المهمة مستعجلة مقارنة بغيرها.', 'How urgent this is next to everything else.')}>
                <select className="select" value={task.priority || ''} onChange={e => onPatch({ priority: e.target.value || null })}>
                  <option value="">{t('no_priority')}</option>
                  {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
                </select>
              </Field>
              <Field icon="home" label={t('assignee')} hint={L('مين شايل المهمة — في النسخة دي أنت بس.', 'Who owns it. This build has one person: you.')}>
                <div className="pf-person"><span className="avatar avatar-sm">{L('م', 'M')}</span><span className="small">{t('me')}</span></div>
              </Field>
              <Field icon="layers" label={L('القايمة', 'List')} hint={L('المكان اللي المهمة متسجلة فيه جوه المساحة.', 'Where the task lives inside the space.')}>
                <select className="select" value={list.id} onChange={e => onMoveToList(e.target.value)}>
                  {allLists.map(e => <option key={e.list.id} value={e.list.id}>{e.space.name} · {e.list.name}</option>)}
                </select>
              </Field>
              <Field icon="tag" label={t('tags')} wide hint={L('كلمات مفتاحية للفلترة والبحث.', 'Keywords you can filter and search by.')}>
                <div className="pf-labels-wrap">
                  <div className="pf-tags">
                    {(task.tags || []).map(tag => (
                      <span key={tag} className="tag tag-colored" style={labelStyle(tag, cbMode)}>{tag}
                        <button className="tag-x" onClick={() => onPatch({ tags: task.tags.filter(x => x !== tag) })} title={L('شيل الملصق', 'Remove label')}><Icon name="x" size={10} /></button>
                      </span>
                    ))}
                    <input className="input pf-tag-input" value={tagText} placeholder={t('tag_ph')}
                      onChange={e => setTagText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} />
                    <button className={cls('pf-labels-btn', labelsOpen && 'is-on')} onClick={() => setLabelsOpen(v => !v)} title={L('الملصقات', 'Labels')}>
                      <Icon name="tag" size={14} />
                    </button>
                  </div>

                  {labelsOpen && (
                    <div className="pf-labels-pop">
                      <div className="pf-labels-head">
                        <Icon name="search" size={13} />
                        <input className="pf-labels-search" autoFocus value={labelSearch} onChange={e => setLabelSearch(e.target.value)}
                          placeholder={L('ابحث أو أنشئ ملصق…', 'Search or create a label…')} />
                      </div>
                      <div className="pf-labels-list">
                        {allLabels.filter(x => x.toLowerCase().includes(labelSearch.toLowerCase())).map(name => {
                          const on = (task.tags || []).includes(name);
                          return (
                            <div key={name} className="pf-label-row">
                              <button className="pf-label-chip" style={labelStyle(name, cbMode)} onClick={() => toggleLabel(name)}>
                                <span className="pf-label-name">{editingLabel === name ? (
                                  <input className="pf-label-edit" value={editText} autoFocus onChange={e => setEditText(e.target.value)}
                                    onBlur={() => renameLabel(name, editText)}
                                    onKeyDown={e => { if (e.key === 'Enter') renameLabel(name, editText); if (e.key === 'Escape') setEditingLabel(null); }} />
                                ) : name}</span>
                              </button>
                              <button className="pf-label-pen" title={L('تعديل الاسم', 'Edit name')}
                                onClick={() => { setEditingLabel(name); setEditText(name); }}><Icon name="edit" size={12} /></button>
                              <span className={cls('pf-label-check', on && 'is-on')}>{on ? <Icon name="check" size={12} /> : null}</span>
                            </div>
                          );
                        })}
                        {labelSearch.trim() && !allLabels.some(x => x.toLowerCase() === labelSearch.trim().toLowerCase()) && (
                          <button className="pf-label-create" onClick={() => { toggleLabel(labelSearch.trim()); setLabelSearch(''); }}>
                            <Icon name="plus" size={12} />{L(`إنشاء «${labelSearch.trim()}»`, `Create "${labelSearch.trim()}"`)}
                          </button>
                        )}
                      </div>
                      <div className="pf-labels-new">
                        <input className="pf-labels-search" value={newLabel} onChange={e => setNewLabel(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') { const v = newLabel.trim(); if (v) { toggleLabel(v); setNewLabel(''); } } }}
                          placeholder={L('اسم ملصق جديد', 'New label name')} />
                        <div className="pf-labels-swatches">
                          {LABEL_SWATCHES.slice(0, 6).map(c => (
                            <button key={c} className="pf-swatch" style={{ background: c }} title={L('لون متاح', 'Available color')}
                              onClick={() => { const v = newLabel.trim() || L('ملصق', 'Label'); toggleLabel(v); setNewLabel(''); }} />
                          ))}
                        </div>
                      </div>
                      <label className="pf-labels-cb">
                        <input type="checkbox" checked={cbMode} onChange={e => { setCb(e.target.checked); setCbMode(e.target.checked); }} />
                        {L('وضع صديق عمى الألوان', 'Color-blind friendly mode')}
                      </label>
                    </div>
                  )}
                </div>
              </Field>
            </div>
          </Section>

          <Section icon="clock" title={L('الوقت', 'Time')} sec="time" hint={L('مواعيد المهمة، تقدير الوقت، التذكير، والتكرار.', 'Dates, the time you expect, the reminder and the repeat rule.')}>
            <div className="pf-grid">
              <Field icon="calendar" label={t('start_date')} hint={L('أول يوم تبدأ فيه المهمة.', 'The day you start working on it.')}>
                <DateField value={task.start || null} lang={lang} onChange={(v) => onPatch({ start: v })}
                  placeholder={L('اختار تاريخ', 'Pick a date')} ariaLabel={t('start_date')} />
              </Field>
              <Field icon="calendarCheck" label={t('due')} hint={L('آخر يوم مسموح — بيتعلّم عليه لو عدّى.', 'The deadline. It turns late after this day.')}>
                <DateField value={task.due || null} lang={lang} onChange={(v) => onPatch({ due: v })}
                  placeholder={L('اختار تاريخ', 'Pick a date')} ariaLabel={t('due')} />
              </Field>
              <Field icon="clock" label={L('تقدير الوقت', 'Time estimate')} hint={L('كام ساعة متوقعة للمهمة.', 'How many hours you expect it to take.')}>
                <div className="pf-suffixed">
                  <input className="input" type="number" min="0" step="0.5" value={task.estimate ?? ''}
                    placeholder="0" onChange={e => onPatch({ estimate: e.target.value ? Number(e.target.value) : null })} />
                  <span className="pf-suffix">{L('ساعة', 'h')}</span>
                </div>
              </Field>
              <Field icon="bell" label={L('التذكير', 'Reminder')} hint={L('وقت يفتكّرك فيه التطبيق بالمهمة.', 'When the app should nudge you about it.')}>
                <DateField withTime value={task.remindAt || null} lang={lang}
                  onChange={(v) => onPatch({ remindAt: v, reminded: false })}
                  placeholder={L('مفيش تذكير', 'No reminder')} ariaLabel={L('التذكير', 'Reminder')} />
              </Field>
              <Field icon="repeat" label={t('repeat')} wide hint={L('لما تخلّص المهمة بيتعمل نسخة جديدة بالموعد الجاي.', 'Completing the task creates the next copy.')}>
                <div className="pf-repeat">
                  <select className="select pf-repeat-select" value={rec ? rec.freq : 'off'} onChange={e => {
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
                  {rec ? (
                    <>
                      <span className="pf-repeat-word">{t('every')}</span>
                      <input className="input pf-repeat-num" type="number" min="1" value={rec.interval || 1}
                        onChange={e => onPatch({ recurrence: { ...rec, interval: Math.max(1, Number(e.target.value) || 1) } })} />
                      <span className="pf-repeat-word">
                        {rec.freq === 'weekly' ? ((rec.interval || 1) > 1 ? t('weeks') : t('week'))
                          : rec.freq === 'monthly' ? ((rec.interval || 1) > 1 ? t('months') : t('month'))
                            : ((rec.interval || 1) > 1 ? t('days') : t('day'))}
                      </span>
                    </>
                  ) : null}
                  {rec && rec.freq === 'weekly' ? (
                    <div className="pf-weekdays">
                      {weekdays.map((nm, i) => (
                        <button key={nm} className={cls('chip', (rec.weekdays || []).includes(i) && 'chip-accent')}
                          onClick={() => {
                            const cur = rec.weekdays || [];
                            onPatch({ recurrence: { ...rec, weekdays: cur.includes(i) ? cur.filter(x => x !== i) : [...cur, i] } });
                          }}>{nm}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
                {rec ? (
                  <div className="pf-next">{t('next_occurrence')}: <b>{nextOccurrenceISO(task) ? fmtDay(nextOccurrenceISO(task), lang) : '—'}</b></div>
                ) : null}
              </Field>
            </div>

            <div className="pf-timer">
              <div className="pf-timer-head">
                <Icon name="clock" size={14} />
                <b>{t('time_tracking')}</b>
                <span className="pf-timer-state">
                  {running ? L('شغال دلوقتي', 'Running now') : tracked ? L('متسجل على المهمة', 'Logged on this task') : L('لسه مفيش وقت مسجّل', 'No time logged yet')}
                </span>
              </div>
              <div className="pf-timer-main">
                <span className={cls('pf-clock', running && 'is-running')}>{fmtClock(tracked)}</span>
                <div className="pf-timer-actions">
                  <div className="pf-suffixed pf-timer-manual">
                    <input className="input" type="number" min="0" step="5" value={manualMin} placeholder="0"
                      onChange={e => setManualMin(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addManual(); } }} />
                    <span className="pf-suffix">{L('دقيقة', 'min')}</span>
                  </div>
                  <button className="btn btn-sm" onClick={addManual} title={t('add_manual')}><Icon name="plus" size={14} />{L('إضافة وقت', 'Add time')}</button>
                  <button className={cls('btn', running ? 'btn-danger' : 'btn-primary')} onClick={running ? stopTimer : startTimer}>
                    <Icon name={running ? 'stop' : 'play'} size={14} />{running ? t('timer_stop') : t('timer_start')}
                  </button>
                </div>
              </div>
              {(task.timeEntries || []).length === 0 ? <div className="pf-empty-line">{t('no_entries')}</div> : (
                <div className="pf-entries">
                  {[...(task.timeEntries || [])].reverse().map(en => (
                    <div key={en.id} className="pf-entry">
                      <Icon name="clock" size={13} />
                      <span className="pf-entry-when">
                        {fmtDayTime(en.start, lang)}{en.manual ? ' · ' + L('يدوي', 'manual') : ''}
                      </span>
                      <span className="pf-entry-secs">{fmtClock(en.secs)}</span>
                      <button className="pf-row-x" title={L('امسح السجل', 'Remove entry')}
                        onClick={() => onPatch({ timeEntries: (task.timeEntries || []).filter(x => x.id !== en.id) })}><Icon name="x" size={11} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Section>

          <Section icon="edit" title={L('تفاصيل', 'Details')} sec="fields">
            <Field label={t('task_desc')} hint={L('إيه شكل «خلصت»؟ تفاصيل، روابط، معايير قبول.', 'What does done look like? Details, links, acceptance notes.')}>
              <textarea className="textarea" value={task.desc} placeholder={t('task_desc_ph')}
                onChange={e => onPatch({ desc: e.target.value }, { noHistory: true })} />
            </Field>

            <div className="pf-sub-block">
              <div className="pf-sub-head">
                <Icon name="subtask" size={14} />
                <h4>{t('subtasks')}</h4>
                {kids.length > 0 ? <span className="pf-count">{kidsDone}/{kids.length}</span> : null}
              </div>
              <p className="pf-section-hint">{L('كل مهمة فرعية مهمة كاملة: ليها حالتها وتاريخها ووقتها وتعليقاتها. لما كلهم يخلصوا الأب بيخلص لوحده.', 'Each subtask is a full task with its own status, dates, time and comments. When they are all done the parent closes itself.')}</p>
              {kids.length > 0 ? <div className="pf-progress"><Progress value={kids.length ? Math.round(kidsDone * 100 / kids.length) : 0} /></div> : null}
              <div className="pf-rows">
                {kids.map(kid => {
                  const kst = statusOf(list, kid.statusId);
                  const kdone = isClosed(kst);
                  return (
                    <div key={kid.id} className={cls('pf-row pf-kid', kdone && 'is-done')}>
                      <Checkbox checked={kdone} onChange={(v) => {
                        const target = v
                          ? (list.statuses.find(x => x.group === 'closed') || list.statuses[list.statuses.length - 1])
                          : (list.statuses.find(x => x.group === 'notstarted') || list.statuses[0]);
                        onPatchTask && onPatchTask(kid.id, { statusId: target.id });
                      }} />
                      <span className="pf-row-text pf-link" onClick={() => onOpenTask && onOpenTask(kid.id, list.id)}>{kid.title || '—'}</span>
                      <span className="status-pill pf-kid-pill" style={{ background: kst.color }}><span className="dot" />{kst.name[lang] || kst.name.ar}</span>
                      {kid.due ? <span className="pf-row-chip">{fmtDay(kid.due, lang)}</span> : null}
                      {totalTracked(kid) > 0 ? <span className="pf-row-chip">{fmtClock(totalTracked(kid))}</span> : null}
                      <button className="pf-row-x" title={L('احذف', 'Delete')} onClick={() => onPatchTask && onPatchTask(kid.id, { __remove: true })}><Icon name="x" size={12} /></button>
                    </div>
                  );
                })}
              </div>
              <div className="pf-addrow">
                <input className="input" value={subText} placeholder={L('مهمة فرعية جديدة واضغط إنتر…', 'New subtask, press Enter…')}
                  onChange={e => setSubText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const v = subText.trim(); if (!v) return; onAddSubtask && onAddSubtask(v); setSubText(''); } }} />
                <button className="btn" onClick={() => { const v = subText.trim(); if (!v) return; onAddSubtask && onAddSubtask(v); setSubText(''); }}><Icon name="plus" size={14} />{t('add')}</button>
              </div>
            </div>

            <div className="pf-sub-block">
              <div className="pf-sub-head">
                <Icon name="check" size={14} />
                <h4>{L('تشيك ليست', 'Checklist')}</h4>
                {(task.checklist || []).length > 0 ? <span className="pf-count">{doneChecks}/{(task.checklist || []).length}</span> : null}
              </div>
              <p className="pf-section-hint">{L('بنود سريعة، ولكل بند تاريخ اختياري.', 'Quick items, each with an optional date.')}</p>
              <div className="pf-rows">
                {(task.checklist || []).map(item => (
                  <div key={item.id} className={cls('pf-row', item.done && 'is-done')}>
                    <Checkbox checked={item.done} onChange={(v) => onPatch({ checklist: task.checklist.map(x => x.id === item.id ? { ...x, done: v } : x) })} />
                    <span className="pf-row-text">{item.title}</span>
                    <div className="pf-row-date">
                      <DateField small value={item.due || null} lang={lang}
                        onChange={(v) => onPatch({ checklist: task.checklist.map(x => x.id === item.id ? { ...x, due: v } : x) })}
                        placeholder={L('تاريخ', 'Date')} ariaLabel={L('تاريخ البند', 'Item date')} />
                    </div>
                    <button className="pf-row-x" title={L('حذف', 'Delete')} onClick={() => onPatch({ checklist: task.checklist.filter(x => x.id !== item.id) })}><Icon name="x" size={12} /></button>
                  </div>
                ))}
              </div>
              <div className="pf-addrow">
                <input className="input" value={checkText} placeholder={L('بند جديد واضغط إنتر…', 'New checklist item, press Enter…')}
                  onChange={e => setCheckText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCheck(); } }} />
                <button className="btn" onClick={addCheck}><Icon name="plus" size={14} />{t('add')}</button>
              </div>
            </div>

            {(list.customFields || []).length > 0 && (
              <div className="pf-sub-block">
                <div className="pf-sub-head"><Icon name="settings" size={14} /><h4>{L('حقول مخصصة', 'Custom fields')}</h4></div>
                <p className="pf-section-hint">{L('حقول خاصة بالقايمة دي بس.', 'Extra fields that belong to this list only.')}</p>
                <div className="pf-grid">
                  {list.customFields.filter(f => !(list.hiddenFields || []).includes(f.id)).map(f => {
                    const val = (task.fields || {})[f.id];
                    const set = (v) => onPatch({ fields: { ...(task.fields || {}), [f.id]: v } }, { noHistory: true });
                    const opts = normOptions(f);
                    const label = (
                      <>{f.name[lang] || f.name.ar}{f.required ? <span className="pf-req"> *</span> : null}</>
                    );
                    return (
                      <Field key={f.id} icon={typeIcon(f.type)} label={label}>
                        {f.type === 'checkbox' ? (
                          <label className="pf-check-line">
                            <input type="checkbox" checked={!!val} onChange={e => set(e.target.checked)} />
                            <span className="small">{val ? L('تم', 'Yes') : L('لأ', 'No')}</span>
                          </label>
                        ) : f.type === 'rating' ? (
                          <div className="pf-rating">
                            {[1, 2, 3, 4, 5].map(n => (
                              <button key={n} className={cls('pf-star', (val || 0) >= n && 'is-on')} onClick={() => set((val || 0) === n ? 0 : n)} title={String(n)}>
                                <Icon name="star" size={15} />
                              </button>
                            ))}
                          </div>
                        ) : f.type === 'dropdown' ? (
                          <select className="select" value={val || ''} onChange={e => set(e.target.value)}>
                            <option value="">—</option>
                            {opts.map(o => <option key={o.id} value={o.id}>{o.label[lang] || o.label.ar}</option>)}
                          </select>
                        ) : f.type === 'labels' ? (
                          <div className="pf-multi">
                            {opts.map(o => {
                              const arr = Array.isArray(val) ? val : [];
                              const on = arr.includes(o.id) || arr.includes(o.label.ar);
                              return (
                                <button key={o.id} className={cls('pf-opt-chip', on && 'is-on')}
                                  style={on ? { background: o.color, borderColor: o.color, color: '#fff' } : { borderColor: o.color, color: o.color }}
                                  onClick={() => set(on ? arr.filter(x => x !== o.id && x !== o.label.ar) : [...arr, o.id])}>
                                  {o.label[lang] || o.label.ar}
                                </button>
                              );
                            })}
                            {!opts.length ? <span className="pf-empty-line">{L('مفيش خيارات', 'No options')}</span> : null}
                          </div>
                        ) : f.type === 'longtext' ? (
                          <textarea className="input pf-textarea" rows={3} value={val || ''} onChange={e => set(e.target.value)} />
                        ) : f.type === 'date' ? (
                          <DateField value={val || null} lang={lang} onChange={set} placeholder={L('اختار تاريخ', 'Pick a date')} ariaLabel={f.name[lang] || f.name.ar} />
                        ) : f.type === 'money' ? (
                          <div className="pf-suffixed">
                            <input className="input" type="number" step="0.01" value={val ?? ''} onChange={e => set(e.target.value === '' ? '' : Number(e.target.value))} />
                            <span className="pf-suffix">{L('ج.م', 'EGP')}</span>
                          </div>
                        ) : (
                          <input className="input"
                            type={f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : f.type === 'phone' ? 'tel' : 'text'}
                            value={val ?? ''}
                            onChange={e => set(f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />
                        )}
                      </Field>
                    );
                  })}
                </div>
              </div>
            )}

          </Section>

          <Section icon="link" title={L('الاعتماديات', 'Dependencies')} sec="deps"
            hint={L('المهمة دي مستنية المهام اللي تحت تخلص الأول.', 'This task waits for the tasks below to finish first.')}>
            {depTasks.length === 0 ? <div className="pf-empty-line">{L('مفيش اعتماديات', 'No dependencies')}</div> : (
              <div className="pf-rows">
                {depTasks.map(d => (
                  <div key={d.task.id} className="pf-row">
                    <Icon name="alert" size={14} />
                    <span className="pf-row-text pf-link" onClick={() => onOpenTask(d.task.id, d.list.id)}>{d.task.title}</span>
                    <span className="pf-row-chip">{d.list.name}</span>
                    <button className="pf-row-x" title={L('فك الارتباط', 'Unlink')}
                      onClick={() => onPatch({ deps: (task.deps || []).filter(x => x !== d.task.id) })}><Icon name="x" size={12} /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="pf-addrow">
              <select className="select" value={depPick} onChange={e => { setDepPick(e.target.value); if (e.target.value) { onPatch({ deps: [...(task.deps || []), e.target.value] }); setDepPick(''); } }}>
                <option value="">{L('اربط بمهمة…', 'Link a task…')}</option>
                {depOptions.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            </div>
          </Section>

          {(task.whiteboard || task.boardNote) && (
            <Section icon="edit" title={L('السبورة', 'Whiteboard')} hint={L('رسم وملاحظات اتعملت من مودال الإنشاء.', 'Drawing and notes made in the create modal.')}>
              <div className="pf-wb">
                {task.whiteboard && <img src={task.whiteboard} alt="whiteboard" />}
                {task.boardNote && <div className="pf-wb-note">{task.boardNote}</div>}
              </div>
            </Section>
          )}
          <Section icon="file" title={L('المرفقات', 'Attachments')} sec="attach"
            hint={L('روابط أو ملفات صغيرة (أقل من 1.5 ميجا) بتتحفظ مع المهمة.', 'Links or small files (under 1.5 MB) saved with the task.')}>
            {(task.attachments || []).length === 0 ? <div className="pf-empty-line">{L('مفيش مرفقات', 'No attachments')}</div> : (
              <div className="pf-rows">
                {(task.attachments || []).map(a => (
                  <div key={a.id} className="pf-row">
                    <Icon name="link" size={14} />
                    <a className="pf-row-text pf-link" href={a.url} target="_blank" rel="noreferrer">{a.name}</a>
                    <button className="pf-row-x" title={L('حذف', 'Delete')}
                      onClick={() => onPatch({ attachments: task.attachments.filter(x => x.id !== a.id) })}><Icon name="x" size={12} /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="pf-addrow">
              <input className="input" placeholder={L('الصق رابط…', 'Paste a link…')} value={attUrl} onChange={e => setAttUrl(e.target.value)}
                onKeyDown={e => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  const v = attUrl.trim(); if (!v) return;
                  const url = v.startsWith('http') ? v : 'https://' + v;
                  onPatch({ attachments: [...(task.attachments || []), { id: uid('at'), name: url, url }] });
                  setAttUrl('');
                }} />
              <button className="btn" onClick={() => {
                const v = attUrl.trim(); if (!v) return;
                const url = v.startsWith('http') ? v : 'https://' + v;
                onPatch({ attachments: [...(task.attachments || []), { id: uid('at'), name: url, url }] }); setAttUrl('');
              }}><Icon name="plus" size={14} />{t('add')}</button>
              <input ref={fileInput} type="file" hidden onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                if (f.size > 1.5 * 1024 * 1024) return;
                const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
                onPatch({ attachments: [...(task.attachments || []), { id: uid('at'), name: f.name, url: data }] });
              }} />
              <button className="btn pf-upload" title={L('ارفع ملف', 'Upload file')} onClick={() => fileInput.current?.click()}>
                <Icon name="upload" size={14} />{L('ملف', 'File')}
              </button>
            </div>
          </Section>

          <div className="pf-stack">
            {[['columns', L('إضافة حقول', 'Add fields'), 'fields'], ['subtask', L('إضافة مهمة فرعية', 'Add subtask'), 'fields'], ['link', L('ربط عناصر أو اعتماديات', 'Relate items or add dependencies'), 'deps'], ['check', L('إنشاء قائمة تحقق', 'Create checklist'), 'checklist'], ['upload', L('إرفاق ملف', 'Attach file'), 'attach']].map(([icon, label, sec]) => (
              <button key={sec} className="pf-stack-btn" onClick={() => { const el = document.querySelector('[data-sec="' + sec + '"]'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('is-flash'); setTimeout(() => el.classList.remove('is-flash'), 900); } }}>
                <Icon name={icon} size={15} />{label}
              </button>
            ))}
          </div>
          </div>
          <div className="pf-rail">
          <Section icon="edit" title={L('تعليقات', 'Comments')}
            hint={L('ملاحظات ومناقشة على المهمة، الأحدث فوق.', 'Notes and discussion on the task, newest first.')}>
            <div className="pf-addrow">
              <input className="input" value={commentText} placeholder={L('اكتب تعليق واضغط إنتر…', 'Write a comment, press Enter…')}
                onChange={e => setCommentText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addComment(); } }} />
              <button className="btn" onClick={addComment}><Icon name="plus" size={14} />{t('add')}</button>
            </div>
            {(task.comments || []).length === 0 ? <div className="pf-empty-line">{L('مفيش تعليقات لسه', 'No comments yet')}</div> : (
              <div className="pf-comments">
                {(task.comments || []).map(c => (
                  <div key={c.id} className="pf-comment">
                    <span className="avatar avatar-sm">{L('م', 'M')}</span>
                    <div className="pf-comment-body">
                      <div className="pf-comment-text">{renderMentions(c.text)}</div>
                      <div className="pf-comment-meta">{fmtDayTime(c.at, lang)}</div>
                    </div>
                    <button className="pf-row-x" title={L('حذف', 'Delete')}
                      onClick={() => onPatch({ comments: task.comments.filter(x => x.id !== c.id) })}><Icon name="x" size={12} /></button>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section icon="clock" title={t('activity')}>
            <div className="pf-activity">
              <div className="act"><Icon name="plus" size={14} />{t('created_at')} · {fmtDayTime(task.createdAt, lang)}</div>
              <div className="act"><Icon name="edit" size={14} />{t('updated_at')} · {fmtDayTime(task.updatedAt, lang)}</div>
              {task.due ? <div className="act"><Icon name="calendar" size={14} />{t('due')} · {fmtDay(task.due, lang)}</div> : null}
            </div>
          </Section>
          </div>
        </div>

        <div className="pf-foot">
          <button className="btn btn-ghost btn-danger" onClick={onDelete}><Icon name="trash" size={15} />{t('delete')}</button>
          <div className="grow" />
          <button className="btn" onClick={onClose}>{t('close')}</button>
        </div>
      </aside>
    </>
  );
}
