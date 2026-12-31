/* Interactive Gantt: drag bars to move dates, dependency arrows, baselines and a simple
   critical path. Plus a separate read-only Timeline across every list. */
import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Icon, cls, EmptyState } from '../shared/ui';
import { statusOf, isClosed, allLists } from './seed';
import { fmtDate, todayISO } from '../shared/store';
import { criticalPath, daysBetween } from './tasks';

const ROW_H = 38;
const isoOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };
const parseISO = (iso) => new Date(iso + 'T00:00:00');

function rangeOf(tasks, pad = 3, minDays = 24) {
  const dates = tasks.flatMap(x => [x.start, x.due]).filter(Boolean).sort();
  const first = dates.length ? dates[0] : todayISO();
  const last = dates.length ? dates[dates.length - 1] : addDays(todayISO(), 14);
  const start = addDays(first, -pad);
  const days = Math.max(minDays, daysBetween(start, last) + pad + 2);
  return { start, days };
}

function dayList(start, days) {
  return Array.from({ length: days }, (_, i) => parseISO(addDays(start, i)));
}

export function GanttView({ entry, t, lang, onOpen, onPatch, doc, update, toast }) {
  const { list } = entry;
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [zoom, setZoom] = useState(() => Number(localStorage.getItem('cu-gantt-zoom') || 30));
  const [showDeps, setShowDeps] = useState(true);
  const [showCritical, setShowCritical] = useState(true);
  const [drag, setDrag] = useState(null);          // { id, delta }
  const dragged = useRef(false);
  const gridRef = useRef(null);
  const dayW = zoom;
  useEffect(() => { localStorage.setItem('cu-gantt-zoom', String(zoom)); }, [zoom]);

  const rows = useMemo(() => (list.tasks || []).filter(x => x.start || x.due), [list]);
  const { start, days } = useMemo(() => rangeOf(rows), [rows]);
  const dates = useMemo(() => dayList(start, days), [start, days]);
  const baseline = (doc.baselines || {})[list.id] || null;
  const crit = useMemo(() => criticalPath(list), [list]);
  const critSet = new Set(showCritical ? crit.ids : []);

  if (!rows.length) {
    return <div className="lv-wrap"><EmptyState icon="calendar" title={t('no_tasks')} sub={L('حدّد تاريخ بداية أو استحقاق لأي مهمة وبتظهر هنا.', 'Give a task a start or due date and it shows up here.')} /></div>;
  }

  const idx = (iso) => daysBetween(start, iso);
  const barGeom = (task) => {
    const s = task.start || task.due;
    const e = task.due || task.start;
    const i0 = Math.max(0, idx(s));
    const i1 = Math.max(i0, idx(e));
    return { left: i0 * dayW, width: Math.max(dayW, (i1 - i0 + 1) * dayW) };
  };

  const onBarPointerDown = (e, task) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const baseStart = task.start;
    const baseDue = task.due;
    const move = (ev) => {
      const delta = Math.round((ev.clientX - startX) / dayW) * (document.documentElement.dir === 'rtl' ? -1 : 1);
      if (delta) dragged.current = true;
      setDrag({ id: task.id, delta });
    };
    const up = (ev) => {
      const delta = Math.round((ev.clientX - startX) / dayW) * (document.documentElement.dir === 'rtl' ? -1 : 1);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      if (!delta) return;
      const patch = {};
      if (baseStart) patch.start = addDays(baseStart, delta);
      if (baseDue) patch.due = addDays(baseDue, delta);
      onPatch(task, patch, delta);
      toast?.(L('اتغيّر التاريخ', 'Dates moved'));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const saveBaseline = () => update(d => {
    d.baselines = d.baselines || {};
    d.baselines[list.id] = {
      at: new Date().toISOString(),
      items: Object.fromEntries(rows.map(x => [x.id, { start: x.start || x.due, due: x.due || x.start }])),
    };
  }, { noHistory: true });

  const monthLabels = useMemo(() => {
    const out = [];
    dates.forEach((d, i) => {
      const key = d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' });
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, at: i });
      else out[out.length - 1].span = i - out[out.length - 1].at + 1;
    });
    return out;
  }, [dates, lang]);

  const rowIndexOf = (id) => rows.findIndex(x => x.id === id);
  const arrows = [];
  if (showDeps) {
    rows.forEach((task, ri) => {
      (task.deps || []).forEach(depId => {
        const di = rowIndexOf(depId);
        if (di < 0) return;
        const dep = rows[di];
        const a = barGeom(dep);
        const b = barGeom(task);
        const x1 = a.left + a.width;
        const y1 = di * ROW_H + ROW_H / 2;
        const x2 = b.left;
        const y2 = ri * ROW_H + ROW_H / 2;
        const midX = x2 > x1 ? x1 + Math.min(24, (x2 - x1) / 2) : x1 + 16;
        arrows.push({ key: depId + '-' + task.id, d: `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`, danger: showCritical && critSet.has(task.id) && critSet.has(depId) });
      });
    });
  }

  const todayIdx = idx(todayISO());

  return (
    <div className="gantt-wrap">
      <div className="gantt-tools">
        <div className="segmented">
          <button onClick={() => setZoom(z => Math.max(18, z - 8))} title={L('تصغير', 'Zoom out')}>−</button>
          <button onClick={() => setZoom(z => Math.min(56, z + 8))} title={L('تكبير', 'Zoom in')}>+</button>
        </div>
        <button className={cls('tool-btn', showDeps && 'is-on')} onClick={() => setShowDeps(v => !v)}><Icon name="subtask" />{L('الاعتماديات', 'Dependencies')}</button>
        <button className={cls('tool-btn', showCritical && 'is-on')} onClick={() => setShowCritical(v => !v)}><Icon name="alert" />{L('المسار الحرج', 'Critical path')}{showCritical && crit.days ? ' · ' + crit.days + L(' يوم', 'd') : ''}</button>
        <div className="grow" />
        <span className="tiny muted">{baseline ? L('خط الأساس: ', 'Baseline: ') + fmtDate(baseline.at.slice(0, 10), lang) : L('مفيش خط أساس', 'No baseline')}</span>
        <button className="btn btn-sm" onClick={saveBaseline}><Icon name="archive" size={13} />{L('احفظ خط الأساس', 'Save baseline')}</button>
        {baseline ? (
          <button className="btn btn-sm" onClick={() => update(d => { delete (d.baselines || {})[list.id]; })}><Icon name="x" size={13} />{L('امسحه', 'Clear')}</button>
        ) : null}
      </div>

      <div className="gantt-scroll">
        <div className="gantt-grid" style={{ minWidth: 240 + days * dayW }}>
          <div className="gantt-left">
            <div className="gantt-left-head">{t('task_title')}</div>
            {rows.map(task => {
              const st = statusOf(list, task.statusId);
              return (
                <div key={task.id} className={cls('gantt-left-row', isClosed(st) && 'is-done')} onClick={() => onOpen(task)}>
                  <span className="dot" style={{ background: st.color }} />
                  <span className="truncate">{task.title}</span>
                </div>
              );
            })}
          </div>

          <div className="gantt-right" ref={gridRef}>
            <div className="gantt-months" style={{ width: days * dayW }}>
              {monthLabels.map(m => (
                <div key={m.key + m.at} className="gantt-month" style={{ insetInlineStart: m.at * dayW, width: (m.span || 1) * dayW }}>{m.key}</div>
              ))}
            </div>
            <div className="gantt-days" style={{ width: days * dayW }}>
              {dates.map((d, i) => (
                <div key={i} className={cls('gantt-daycell', [0, 6].includes(d.getDay()) && 'is-weekend', isoOf(d) === todayISO() && 'is-today')} style={{ width: dayW }}>
                  <span>{d.getDate()}</span>
                </div>
              ))}
            </div>
            <div className="gantt-body" style={{ height: rows.length * ROW_H, width: days * dayW }}>
              {dates.map((d, i) => (
                <div key={i} className={cls('gantt-col', [0, 6].includes(d.getDay()) && 'is-weekend', isoOf(d) === todayISO() && 'is-today')} style={{ insetInlineStart: i * dayW, width: dayW }} />
              ))}
              {todayIdx >= 0 && todayIdx < days ? <div className="gantt-today" style={{ insetInlineStart: todayIdx * dayW + dayW / 2 }} /> : null}
              <svg className="gantt-arrows" width={days * dayW} height={rows.length * ROW_H}>
                {arrows.map(a => <path key={a.key} d={a.d} className={cls('gantt-arrow', a.danger && 'is-critical')} />)}
              </svg>
              {rows.map((task, ri) => {
                const st = statusOf(list, task.statusId);
                const g = barGeom(task);
                const delta = drag && drag.id === task.id ? drag.delta : 0;
                const base = baseline && baseline.items ? baseline.items[task.id] : null;
                const baseGeom = base ? barGeom({ start: base.start, due: base.due }) : null;
                return (
                  <div key={task.id} className="gantt-row-layer" style={{ top: ri * ROW_H, height: ROW_H }}>
                    {baseGeom ? <div className="gantt-base" style={{ insetInlineStart: baseGeom.left, width: baseGeom.width }} /> : null}
                    <div
                      className={cls('gantt-bar', isClosed(st) && 'is-done', critSet.has(task.id) && 'is-critical')}
                      style={{ insetInlineStart: g.left + delta * dayW, width: g.width, background: st.color }}
                      onPointerDown={(e) => onBarPointerDown(e, task)}
                      onClick={() => { if (dragged.current) { dragged.current = false; return; } onOpen(task); }}
                      title={task.title + ' · ' + (task.start || '—') + ' → ' + (task.due || '—')}>
                      <span className="gantt-bar-label">{task.title}</span>
                    </div>
                    {g.width < 90 ? (
                      <span className="gantt-bar-tag" style={{ insetInlineStart: g.left + g.width + delta * dayW + 5 }}>{task.title}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="cal-hint">{L('اسحب الشريط أفقيًا لتغيير البداية والاستحقاق مع بعض. الأسهم بتوضّح الاعتماديات، والشريط الباهت تحت هو خط الأساس.', 'Drag a bar sideways to move start and due together. Arrows are dependencies; the faint bar underneath is the baseline.')}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ timeline (all lists) */
export function TimelineView({ doc, lang, t, onOpenTask }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [zoom, setZoom] = useState(28);
  const [offset, setOffset] = useState(0);
  const today = todayISO();
  const start = addDays(today, -7 + offset);
  const days = 60;
  const dates = dayList(start, days);
  const groups = useMemo(() => allLists(doc).map(({ space, list }) => ({
    space, list,
    tasks: (list.tasks || []).filter(x => x.due || x.start).sort((a, b) => String(a.start || a.due).localeCompare(String(b.start || b.due))),
  })).filter(g => g.tasks.length), [doc]);

  const total = groups.reduce((n, g) => n + g.tasks.length, 0);
  if (!total) return <div className="lv-wrap"><EmptyState icon="calendar" title={t('no_tasks')} /></div>;

  return (
    <div className="gantt-wrap">
      <div className="gantt-tools">
        <div className="segmented">
          <button onClick={() => setZoom(z => Math.max(16, z - 6))}>−</button>
          <button onClick={() => setZoom(z => Math.min(48, z + 6))}>+</button>
        </div>
        <button className="btn btn-sm" onClick={() => setOffset(o => o - 14)}><Icon name="chevron" size={13} style={{ transform: 'rotate(180deg)' }} />{L('أسبوعين قبل', 'Back 2 weeks')}</button>
        <button className="btn btn-sm" onClick={() => setOffset(0)}>{L('النهارده', 'Today')}</button>
        <button className="btn btn-sm" onClick={() => setOffset(o => o + 14)}>{L('أسبوعين بعد', 'Forward 2 weeks')}<Icon name="chevron" size={13} /></button>
        <div className="grow" />
        <span className="tiny muted">{fmtDate(start, lang)} → {fmtDate(addDays(start, days - 1), lang)}</span>
      </div>
      <div className="gantt-scroll">
        <div className="tl-grid">
          <div className="tl-left">
            {groups.map(g => (
              <div key={g.list.id}>
                <div className="tl-group">{g.space.name} › {g.list.name}</div>
                {g.tasks.map(tk => (
                  <button key={tk.id} className="tl-left-row" onClick={() => onOpenTask(tk, g.list.id)}>
                    <span className="truncate">{tk.title}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="tl-right">
            <div className="gantt-days" style={{ width: days * zoom }}>
              {dates.map((d, i) => (
                <div key={i} className={cls('gantt-daycell', [0, 6].includes(d.getDay()) && 'is-weekend', isoOf(d) === today && 'is-today')} style={{ width: zoom }}>
                  {d.getDate() === 1 || i === 0 ? <span className="tl-month">{d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'short' })}</span> : null}
                  <span>{d.getDate()}</span>
                </div>
              ))}
            </div>
            <div className="tl-body">
              {dates.map((d, i) => (
                <div key={i} className={cls('gantt-col', [0, 6].includes(d.getDay()) && 'is-weekend', isoOf(d) === today && 'is-today')} style={{ insetInlineStart: i * zoom, width: zoom }} />
              ))}
              {groups.map(g => (
                <div key={g.list.id} className="tl-group-rows">
                  {g.tasks.map(tk => {
                    const st = statusOf(g.list, tk.statusId);
                    const s = tk.start || tk.due;
                    const e = tk.due || tk.start;
                    const i0 = Math.max(0, daysBetween(start, s));
                    const i1 = Math.max(i0, daysBetween(start, e));
                    const offscreen = i1 < 0 || i0 >= days;
                    return (
                      <div key={tk.id} className="tl-row">
                        {!offscreen ? (
                          <button className={cls('tl-bar', isClosed(st) && 'is-done')}
                            style={{ insetInlineStart: i0 * zoom, width: Math.max(zoom, (i1 - i0 + 1) * zoom), background: st.color }}
                            onClick={() => onOpenTask(tk, g.list.id)} title={tk.title}>
                            <span className="truncate">{tk.title}</span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
