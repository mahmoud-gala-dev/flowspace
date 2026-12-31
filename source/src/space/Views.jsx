import React, { useMemo, useState, useEffect } from 'react';
import { labelStyle, cbModeOn } from './labels';
import { Icon, cls, EmptyState, Checkbox } from '../shared/ui';
import { PRIORITIES, statusOf, isClosed, taskDueState, totalTracked, fmtClock } from './seed';
import { fmtDate, todayISO } from '../shared/store';

const iso = (d) => { const x = new Date(d); return x.toISOString().slice(0, 10); };

export function ListView({ entry, t, lang, groupBy, sortBy, hideDone, prioFilter, dnd, onOpen, onPatch, onAdd, onDelete, menu, onArchive }) {
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const { list } = entry;
  const [quickAdd, setQuickAdd] = useState(null);
  const groups = useMemo(() => buildGroups(list, groupBy, t, lang), [list, groupBy, lang, t]);
  const filtered = (tasks) => {
    let out = tasks;
    if (hideDone) out = out.filter(x => !isClosed(statusOf(list, x.statusId)));
    if (prioFilter) out = out.filter(x => x.priority === prioFilter);
    return sortTasks(out, sortBy);
  };

  return (
    <div className="lv-wrap">
      <div className="row-head">
        <span />
        <span>{t('task_title')}</span>
        <span className="hide-sm">{t('status')}</span>
        <span className="hide-sm">{t('assignee')}</span>
        <span className="hide-sm">{t('due')}</span>
        <span className="hide-sm">{t('priority')}</span>
        <span className="hide-sm">{t('tags')}</span>
        <span />
      </div>
      {groups.map(group => {
        const tasks = filtered(group.tasks);
        const hintIndex = dnd.hintFor('group', group.id);
        return (
          <div className="group" key={group.id} data-zone="group" data-zone-id={group.id}>
            <div className="group-head">
              <button className="icon-btn" title={t('collapse')} onClick={() => setCollapsedGroups(g => ({ ...g, [group.id]: !g[group.id] }))}>
                <Icon name="chevronDown" style={{ transform: collapsedGroups[group.id] ? 'rotate(-90deg)' : 'none', transition: 'transform .16s' }} />
              </button>
              {groupBy === 'status' ? (
                <span className="status-pill" style={{ background: group.color }}><span className="dot" />{group.label}</span>
              ) : (
                <span className="row" style={{ gap: 6 }}>
                  <span className="dot" style={{ background: group.color }} />
                  <span className="group-name">{group.label}</span>
                </span>
              )}
              <span className="group-count">{tasks.length}</span>
              <div className="grow" />
              <button className="icon-btn" onClick={() => setQuickAdd(group.id)}><Icon name="plus" /></button>
            </div>
            {!collapsedGroups[group.id] && tasks.map((task, i) => (
              <React.Fragment key={task.id}>
                {hintIndex === i && <div className="drop-line" style={{ margin: '0 12px' }} />}
                <TaskRow task={task} list={list} t={t} lang={lang} menu={menu}
                  hideStatus={groupBy === 'status'}
                  onOpen={onOpen}
                  onArchive={onArchive}
                  onPatch={(patch) => patch.__delete ? onDelete(task) : onPatch(task, patch)}
                  onBeginDrag={(e) => dnd.begin(e, {
                    axis: 'y',
                    accepts: (z) => z === 'group',
                    onDrop: ({ zoneId }) => {
                      if (groupBy === 'status') onPatch(task, { statusId: zoneId });
                      else if (groupBy === 'priority') onPatch(task, { priority: zoneId === 'none' ? null : zoneId });
                    },
                  })} />
              </React.Fragment>
            ))}
            {hintIndex === tasks.length && tasks.length > 0 && <div className="drop-line" style={{ margin: '0 12px' }} />}
            {quickAdd === group.id ? (
              <div className="quick-add">
                <Icon name="plus" size={14} />
                <input className="input input-sm" autoFocus placeholder={t('quick_add_ph')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.target.value.trim()) {
                      onAdd(e.target.value.trim(), group.id);
                      e.target.value = '';
                    }
                    if (e.key === 'Escape') setQuickAdd(null);
                  }}
                  onBlur={(e) => { if (e.target.value.trim()) onAdd(e.target.value.trim(), group.id); setQuickAdd(null); }} />
              </div>
            ) : (
              <button className="add-row" onClick={() => setQuickAdd(group.id)}><Icon name="plus" />{t('new_task')}</button>
            )}
          </div>
        );
      })}
      {list.tasks.length === 0 && <EmptyState icon="list" title={t('empty_tasks')} sub={t('empty_tasks_sub')} />}
    </div>
  );
}

/* ------------------------------------------------------------------ board view */
export function BoardView({ entry, t, lang, dnd, onOpen, onPatch, onAdd, hideDone, prioFilter, sortBy }) {
  const { list } = entry;
  return (
    <div className="board-cols">
      {list.statuses.map(st => {
        let tasks = list.tasks.filter(x => x.statusId === st.id);
        if (hideDone && isClosed(st)) tasks = [];
        if (prioFilter) tasks = tasks.filter(x => x.priority === prioFilter);
        tasks = sortTasks(tasks, sortBy);
        const hintIndex = dnd.hintFor('col', st.id);
        return (
          <section className="status-col" key={st.id} data-zone="col" data-zone-id={st.id}>
            <div className="status-col-head">
              <span className="status-pill" style={{ background: st.color }}><span className="dot" />{st.name[lang] || st.name.ar}</span>
              <span className="group-count">{tasks.length}</span>
              <div className="grow" />
              <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => onAdd('', st.id)}><Icon name="plus" size={15} /></button>
            </div>
            <div className="status-col-body">
              {tasks.map((task, i) => (
                <React.Fragment key={task.id}>
                  {hintIndex === i && <div className="drop-line" />}
                  <article className={cls('kcard', isClosed(st) && 'is-done')} data-item={task.id}
                    onPointerDown={(e) => { if (e.target.closest('button')) return; dnd.begin(e, {
                      axis: 'y',
                      accepts: (z) => z === 'col',
                      onDrop: ({ zoneId }) => onPatch(task, { statusId: zoneId }),
                    }); }}
                    onClick={() => onOpen(task)}>
                    <div className="kcard-title">{task.title || '—'}</div>
                    <div className="kcard-foot">
                      <span className="ico"><Icon name="flag" style={{ color: prioColor(task.priority) }} />{task.priority ? t(task.priority) : ''}</span>
                      {task.due && <span className={cls('ico', taskDueState(task, list) === 'overdue' && 'overdue')}><Icon name="calendar" />{fmtDate(task.due, lang)}</span>}
                      {(task.subtasks || []).length > 0 && <span className="ico"><Icon name="subtask" />{(task.subtasks || []).filter(s => s.done).length}/{(task.subtasks || []).length}</span>}
                      {task.recurrence && <span className="ico"><Icon name="repeat" /></span>}
                      {totalTracked(task) > 0 && <span className="ico"><Icon name="clock" />{fmtClock(totalTracked(task))}</span>}
                      {(task.tags || []).slice(0, 1).map(tag => <span key={tag} className="tag tag-colored" style={labelStyle(tag, cbModeOn())}>{tag}</span>)}
                    </div>
                  </article>
                </React.Fragment>
              ))}
              {hintIndex === tasks.length && tasks.length > 0 && <div className="drop-line" />}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ calendar */
export function CalendarView({ entry, t, lang, onOpen, onPatch }) {
  const { list } = entry;
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [mode, setMode] = useState(() => localStorage.getItem('cu-cal-mode') || 'month');
  useEffect(() => { localStorage.setItem('cu-cal-mode', mode); }, [mode]);
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); });
  const [dragId, setDragId] = useState(null);
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const dows = lang === 'ar' ? ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dowsShort = lang === 'ar' ? ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hours = Array.from({ length: 16 }, (_, i) => i + 7);   // 07:00 - 22:00

  const step = (dir) => {
    const d = new Date(cursor);
    if (mode === 'month') d.setMonth(d.getMonth() + dir);
    else if (mode === 'week') d.setDate(d.getDate() + 7 * dir);
    else d.setDate(d.getDate() + dir);
    setCursor(d);
  };
  const title = mode === 'month'
    ? cursor.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' })
    : mode === 'week'
      ? (() => { const s = new Date(cursor); s.setDate(s.getDate() - s.getDay());
        const e = new Date(s); e.setDate(e.getDate() + 6);
        const f = (x) => x.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' });
        return f(s) + ' – ' + f(e); })()
      : cursor.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const dropOn = (e, dateKey, hour) => {
    e.preventDefault();
    const id = dragId || e.dataTransfer.getData('text/plain');
    const task = list.tasks.find(x => x.id === id);
    if (!task) return;
    const patch = { due: dateKey };
    patch.time = hour === null || hour === undefined ? '' : String(hour).padStart(2, '0') + ':00';
    onPatch(task, patch);
    setDragId(null);
  };

  const Card = ({ task, withTime }) => {
    const st = statusOf(list, task.statusId);
    return (
      <div className="cal-task" draggable
        onDragStart={(e) => { setDragId(task.id); try { e.dataTransfer.setData('text/plain', task.id); } catch (err) { /* ignore */ } e.dataTransfer.effectAllowed = 'move'; }}
        onClick={() => onOpen(task)} title={task.title}>
        <span className="dot" style={{ background: st.color }} />
        {withTime && task.time ? <span className="cal-time">{task.time}</span> : null}
        <span>{task.title}</span>
      </div>
    );
  };

  const head = (
    <div className="cal-head">
      <button className="icon-btn" onClick={() => step(-1)}><Icon name="chevron" style={{ transform: lang === 'ar' ? 'rotate(180deg)' : 'none' }} /></button>
      <div className="cal-month">{title}</div>
      <button className="icon-btn" onClick={() => step(1)}><Icon name="chevron" style={{ transform: lang === 'ar' ? 'rotate(0deg)' : 'rotate(180deg)' }} /></button>
      <button className="btn btn-sm" onClick={() => setCursor(new Date())}>{t('today')}</button>
      <div className="grow" />
      <div className="segmented cal-seg">
        {[['day', L('يوم', 'Day')], ['week', L('أسبوع', 'Week')], ['month', L('شهر', 'Month')]].map(([k, label]) => (
          <button key={k} className={cls(mode === k && 'is-active')} onClick={() => setMode(k)}>{label}</button>
        ))}
      </div>
    </div>
  );

  if (mode === 'month') {
    const year = cursor.getFullYear(); const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startDow = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push({ date: new Date(year, month, i - startDow + 1), out: true });
    for (let i = 1; i <= daysInMonth; i++) cells.push({ date: new Date(year, month, i), out: false });
    while (cells.length % 7 !== 0) cells.push({ date: new Date(year, month + 1, cells.length - daysInMonth - startDow + 1), out: true });
    return (
      <div className="cal-wrap">
        {head}
        <div className="cal-grid">
          {dowsShort.map(d => <div className="cal-dow" key={d}>{d}</div>)}
          {cells.map((cell, i) => {
            const key = iso(cell.date);
            const dayTasks = list.tasks.filter(x => x.due === key);
            const isToday = key === todayISO();
            return (
              <div key={i} className={cls('cal-cell', cell.out && 'is-out', isToday && 'is-today')}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                onDrop={(e) => dropOn(e, key, null)}>
                <div className="cal-num">{cell.date.getDate()}</div>
                {dayTasks.slice(0, 3).map(task => <Card key={task.id} task={task} />)}
                {dayTasks.length > 3 && <div className="tiny muted">+{dayTasks.length - 3}</div>}
              </div>
            );
          })}
        </div>
        <div className="cal-hint">{L('اسحب أي مهمة وحطها على يوم تاني لتغيير تاريخها.', 'Drag a task onto another day to reschedule it.')}</div>
      </div>
    );
  }

  const days = mode === 'week'
    ? (() => { const s = new Date(cursor); s.setDate(s.getDate() - s.getDay()); return Array.from({ length: 7 }, (_, i) => { const d = new Date(s); d.setDate(d.getDate() + i); return d; }); })()
    : [cursor];

  return (
    <div className="cal-wrap">
      {head}
      <div className={cls('cal-time-grid', mode === 'day' && 'is-day')}>
        <div className="cal-tg-corner" />
        {days.map(d => (
          <div key={'h' + iso(d)} className={cls('cal-tg-dayhead', iso(d) === todayISO() && 'is-today')}>
            <span className="dow">{dows[d.getDay()]}</span>
            <span className="num">{d.getDate()}</span>
          </div>
        ))}
        <div className="cal-tg-allday-label">{L('طول اليوم', 'All day')}</div>
        {days.map(d => {
          const key = iso(d);
          const rows = list.tasks.filter(x => x.due === key && !x.time);
          return (
            <div key={'a' + key} className="cal-tg-allday"
              onDragOver={(e) => { e.preventDefault(); }}
              onDrop={(e) => dropOn(e, key, null)}>
              {rows.map(task => <Card key={task.id} task={task} />)}
            </div>
          );
        })}
        {hours.map(h => (
          <React.Fragment key={'r' + h}>
            <div className="cal-tg-hour">{String(h).padStart(2, '0')}:00</div>
            {days.map(d => {
              const key = iso(d);
              const rows = list.tasks.filter(x => x.due === key && x.time && Number(String(x.time).slice(0, 2)) === h);
              return (
                <div key={key + h} className={cls('cal-tg-cell', key === todayISO() && 'is-today')}
                  onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('is-over'); }}
                  onDragLeave={(e) => e.currentTarget.classList.remove('is-over')}
                  onDrop={(e) => { e.currentTarget.classList.remove('is-over'); dropOn(e, key, h); }}>
                  {rows.map(task => <Card key={task.id} task={task} withTime />)}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
      <div className="cal-hint">{L('اسحب المهمة على يوم أو ساعة تانية لتغيير ميعادها.', 'Drag a task to another day or hour to reschedule it.')}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ gantt */
export function GanttView({ entry, t, lang, onOpen }) {
  const { list } = entry;
  const tasks = list.tasks.filter(x => x.due || x.start);
  if (tasks.length === 0) {
    return <div className="lv-wrap"><EmptyState icon="calendar" title={t('no_tasks')} sub={t('empty_tasks_sub')} /></div>;
  }
  const allDates = tasks.flatMap(x => [x.start, x.due]).filter(Boolean).sort();
  const min = allDates[0];
  const max = allDates[allDates.length - 1];
  const start = new Date(min + 'T00:00:00');
  const end = new Date(max + 'T00:00:00');
  const totalDays = Math.max(7, Math.round((end - start) / 86400000) + 1);
  const dayW = 100 / totalDays;
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const days = Array.from({ length: totalDays }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i); return d;
  });
  return (
    <div className="gantt">
      <div className="gantt-head">
        <div className="gantt-name-col">{t('task_title')}</div>
        <div className="gantt-days">
          {days.map((d, i) => (
            <div key={i} className={cls('gantt-day', iso(d) === todayISO() && 'is-today')}>
              {i % 3 === 0 ? d.getDate() : ''}
            </div>
          ))}
        </div>
      </div>
      {tasks.map(task => {
        const s = task.start || task.due;
        const e = task.due || task.start;
        const sIdx = Math.max(0, Math.round((new Date(s + 'T00:00:00') - start) / 86400000));
        const eIdx = Math.max(sIdx, Math.round((new Date(e + 'T00:00:00') - start) / 86400000));
        const st = statusOf(list, task.statusId);
        return (
          <div className="gantt-row" key={task.id} onClick={() => onOpen(task)}>
            <div className="gantt-name-col truncate">
              <span className="dot" style={{ background: st.color }} /> {task.title}
            </div>
            <div className="gantt-days">
              <div className="gantt-bar" style={{
                insetInlineStart: (sIdx * dayW) + '%',
                width: Math.max(dayW, (eIdx - sIdx + 1) * dayW) + '%',
                background: st.color,
              }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}


/* ------------------------------------------------------------------ grouping & sorting */
function buildGroups(list, groupBy, t, lang) {
  const all = (list.tasks || []).map(task => ({ ...task, _status: statusOf(list, task.statusId) }));
  const nm = (s) => (s && s.name ? (s.name[lang] || s.name.ar || s.name.en) : '');
  if (groupBy === 'status') {
    return (list.statuses || []).map(s => ({
      id: s.id, label: nm(s), color: s.color, tasks: all.filter(x => x.statusId === s.id),
    }));
  }
  if (groupBy === 'priority') {
    const out = PRIORITIES.map(p => ({ id: p.id, label: t(p.id), color: p.color, tasks: all.filter(x => x.priority === p.id) }));
    out.push({ id: 'none', label: t('no_priority'), color: 'var(--text-3)', tasks: all.filter(x => !x.priority) });
    return out;
  }
  if (groupBy === 'due') {
    const today = todayISO();
    return [
      { id: 'overdue', label: t('overdue'), color: 'var(--danger)', tasks: all.filter(x => x.due && x.due < today) },
      { id: 'today', label: t('today'), color: '#F0A800', tasks: all.filter(x => x.due === today) },
      { id: 'upcoming', label: t('upcoming'), color: '#1090E0', tasks: all.filter(x => x.due && x.due > today) },
      { id: 'none', label: t('no_due'), color: 'var(--text-3)', tasks: all.filter(x => !x.due) },
    ];
  }
  if (groupBy === 'tag') {
    const tags = [...new Set(all.flatMap(x => x.tags || []))];
    const out = tags.map(tg => ({ id: 'tag-' + tg, label: tg, color: 'var(--accent)', tasks: all.filter(x => (x.tags || []).includes(tg)) }));
    out.push({ id: 'none', label: t('no_tags'), color: 'var(--text-3)', tasks: all.filter(x => !(x.tags || []).length) });
    return out;
  }
  return [{ id: 'all', label: t('all_tasks'), color: 'var(--text-3)', tasks: all }];
}

function sortTasks(tasks, sortBy) {
  const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
  const out = [...tasks];
  if (sortBy === 'due') out.sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0);
  else if (sortBy === 'priority') out.sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
  else if (sortBy === 'name') out.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  else out.sort((a, b) => (a.createdAt || '') < (b.createdAt || '') ? 1 : -1);
  return out;
}

/* ------------------------------------------------------------------ shared row bits */
function prioColor(id) {
  const p = PRIORITIES.find(x => x.id === id);
  return p ? p.color : 'var(--text-3)';
}

function TaskRow({ task, list, t, lang, menu, hideStatus, onOpen, onPatch, onBeginDrag, onArchive }) {
  const st = statusOf(list, task.statusId);
  const closed = isClosed(st);
  const overdue = taskDueState(task, list) === 'overdue';
  return (
    <div className={cls('task-row', closed && 'is-done', task.parentId && 'is-sub')} data-item={task.id}
      onPointerDown={(e) => { if (e.target.closest('button,input')) return; onBeginDrag?.(e); }}
      onClick={() => onOpen(task)}
      onContextMenu={(e) => menu?.open(e, [
        { label: task.title || '—' },
        { label: t('open'), icon: 'check', onClick: () => onOpen(task) },
        { label: lang === 'ar' ? 'أرشفة' : 'Archive', icon: 'archive', onClick: () => onArchive && onArchive(task) },
        { label: t('delete'), icon: 'trash', danger: true, onClick: () => onPatch({ __delete: true }) },
      ])}>
      <Checkbox checked={closed} onChange={() => onPatch({ statusId: closed ? list.statuses[0].id : list.statuses[list.statuses.length - 1].id })} />
      <div className="task-name">
        <span className="truncate">{task.title || '—'}</span>
        {task.recurrence ? <span className="ico muted" title={t('repeats')}><Icon name="repeat" size={13} /></span> : null}
        {task.parentId ? <span className="ico muted" title={t('subtasks')}><Icon name="subtask" size={12} /></span> : null}
        {totalTracked(task) > 0 ? <span className="ico muted"><Icon name="clock" size={13} />{fmtClock(totalTracked(task))}</span> : null}
      </div>
      {!hideStatus && (
        <div className="task-cell hide-sm">
          <span className="status-pill" style={{ background: st.color }}><span className="dot" />{st.name[lang] || st.name.ar}</span>
        </div>
      )}
      <div className="task-cell hide-sm task-assignee">
        <span className="avatar avatar-xs">{lang === 'ar' ? 'م' : 'M'}</span>
        <span>{t('me')}</span>
      </div>
      <div className={cls('task-cell hide-sm', overdue && 'overdue')}>
        {task.due ? <><Icon name="calendar" size={13} />{fmtDate(task.due, lang)}</> : <span className="muted">—</span>}
      </div>
      <div className="task-cell hide-sm">
        {task.priority ? <span className="ico" style={{ color: prioColor(task.priority) }}><Icon name="flag" size={13} />{t(task.priority)}</span> : <span className="muted">—</span>}
      </div>
      <div className="task-cell hide-sm">
        {(task.tags || []).slice(0, 2).map(tag => <span key={tag} className="tag tag-colored" style={labelStyle(tag, cbModeOn())}>{tag}</span>)}
        {!(task.tags || []).length && <span className="muted">—</span>}
      </div>
      <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={(e) => { e.stopPropagation(); onOpen(task); }}><Icon name="chevron" size={15} /></button>
    </div>
  );
}