/* Weekly timesheet: per task and per day, CSV export, and time in status. */
import React, { useMemo, useState } from 'react';
import { Icon, cls, EmptyState } from '../shared/ui';
import { allLists, statusOf, isClosed, fmtClock } from './seed';
import { todayISO } from '../shared/store';
import { timeInStatus, daysBetween } from './tasks';

const isoOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };
const mondayOf = (iso) => {
  const d = new Date(iso + 'T00:00:00');
  return addDays(iso, -((d.getDay() + 6) % 7));
};

export function weekDays(startISO) {
  return Array.from({ length: 7 }, (_, i) => addDays(startISO, i));
}

export function downloadCSV(rows, filename) {
  const body = rows.map(r => r.map(cell => {
    const v = String(cell ?? '');
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function TimesheetView({ doc, lang, t, onOpenTask }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [weekStart, setWeekStart] = useState(() => mondayOf(todayISO()));
  const [scope, setScope] = useState('all');
  const days = weekDays(weekStart);
  const dow = lang === 'ar' ? ['الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت', 'الأحد'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const rows = useMemo(() => {
    const out = [];
    allLists(doc).forEach(({ space, list }) => {
      if (scope !== 'all' && space.id !== scope) return;
      (list.tasks || []).forEach(task => {
        const per = days.map(d => (task.timeEntries || []).reduce((n, en) => {
          const key = String(en.start || '').slice(0, 10);
          return key === d ? n + (en.secs || 0) : n;
        }, 0));
        const total = per.reduce((a, b) => a + b, 0);
        const running = task.timerStartedAt ? 1 : 0;
        if (total > 0 || running) out.push({ task, list, space, per, total, status: statusOf(list, task.statusId) });
      });
    });
    return out.sort((a, b) => b.total - a.total);
  }, [doc, weekStart, scope]);

  const dayTotals = days.map((_, i) => rows.reduce((n, r) => n + r.per[i], 0));
  const grand = dayTotals.reduce((a, b) => a + b, 0);

  const statusRows = useMemo(() => {
    const out = [];
    allLists(doc).forEach(({ space, list }) => {
      if (scope !== 'all' && space.id !== scope) return;
      (list.tasks || []).forEach(task => {
        const { entries, current } = timeInStatus(list, task);
        const touchedThisWeek = entries.some(e => String(new Date(e.from).toISOString().slice(0, 10)) >= weekStart);
        if (!touchedThisWeek && !task.closedAt) return;
        out.push({ task, list, space, entries, current, status: statusOf(list, task.statusId) });
      });
    });
    return out.slice(0, 200);
  }, [doc, weekStart, scope]);

  const exportSheet = () => {
    const head = [L('المساحة', 'Space'), L('القايمة', 'List'), L('المهمة', 'Task'), L('الحالة', 'Status'), ...days, L('الإجمالي (ساعة)', 'Total (h)')];
    const body = rows.map(r => [
      r.space.name, r.list.name, r.task.title, (r.status.name[lang] || r.status.name.ar),
      ...r.per.map(s => (s ? (Math.round(s / 60) / 60).toFixed(2) : '')),
      (r.total / 3600).toFixed(2),
    ]);
    const foot = ['', '', L('إجمالي اليوم', 'Day total'), '', ...dayTotals.map(s => (s / 3600).toFixed(2)), (grand / 3600).toFixed(2)];
    downloadCSV([head, ...body, foot], 'flowspace-timesheet-' + weekStart + '.csv');
  };

  const exportStatus = () => {
    const head = [L('المهمة', 'Task'), L('القايمة', 'List'), L('الحالة الحالية', 'Current status'), L('من امتى', 'Since'), L('وقت في الحالة الحالية', 'Time in current status'), L('مرات تغيير الحالة', 'Status changes')];
    const body = statusRows.map(r => [
      r.task.title, r.list.name, (r.status.name[lang] || r.status.name.ar),
      r.current ? new Date(r.current.from).toISOString().slice(0, 16).replace('T', ' ') : '',
      r.current ? fmtClock(r.current.secs) : '', (r.entries || []).length,
    ]);
    downloadCSV([head, ...body], 'flowspace-time-in-status.csv');
  };

  const weekLabel = L('أسبوع ', 'Week ') + days[0] + ' → ' + days[6];

  return (
    <div className="ts-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('تقرير الوقت', 'Time report')}</div>
          <div className="page-sub">{L('Timesheet أسبوعي بالتفصيل لكل مهمة ولكل يوم، وتصدير CSV، ووقت كل مهمة في كل حالة.', 'A weekly timesheet per task and per day, CSV export, and how long each task sat in each status.')}</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="select input-sm" value={scope} onChange={e => setScope(e.target.value)}>
            <option value="all">{L('كل المساحات', 'All spaces')}</option>
            {(doc.spaces || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button className="btn btn-sm" onClick={() => setWeekStart(addDays(weekStart, -7))}><Icon name="chevron" size={13} style={{ transform: 'rotate(180deg)' }} /></button>
          <button className="btn btn-sm" onClick={() => setWeekStart(mondayOf(todayISO()))}>{L('الأسبوع ده', 'This week')}</button>
          <button className="btn btn-sm" onClick={() => setWeekStart(addDays(weekStart, 7))}><Icon name="chevron" size={13} /></button>
          <button className="btn btn-sm btn-primary" onClick={exportSheet}><Icon name="download" size={13} />CSV</button>
        </div>
      </div>

      <div className="ts-week">{weekLabel}</div>

      <div className="ts-scroll">
        <table className="ts-table">
          <thead>
            <tr>
              <th className="ts-task-col">{L('المهمة', 'Task')}</th>
              {days.map((d, i) => (
                <th key={d} className={cls(d === todayISO() && 'is-today')}>
                  <div className="ts-dow">{dow[i]}</div>
                  <div className="ts-daynum">{d.slice(5)}</div>
                </th>
              ))}
              <th>{L('الإجمالي', 'Total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.task.id}>
                <td className="ts-task-col">
                  <button className="link-cell" onClick={() => onOpenTask(r.task, r.list.id)}>
                    <span className="dot" style={{ background: r.status.color }} />{r.task.title}
                  </button>
                  <div className="tiny muted">{r.space.name} › {r.list.name}</div>
                </td>
                {r.per.map((secs, i) => (
                  <td key={i} className={cls('ts-cell', secs > 0 && 'has', days[i] === todayISO() && 'is-today')}>
                    {secs ? (Math.round(secs / 60) / 60).toFixed(1) : ''}
                  </td>
                ))}
                <td className="ts-total">{fmtClock(r.total)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={9}><div className="small muted" style={{ padding: 14 }}>{L('مفيش وقت متسجل في الأسبوع ده — شغّل المؤقت من بانل أي مهمة.', 'No time logged this week — start the timer from a task panel.')}</div></td></tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td className="ts-task-col">{L('إجمالي اليوم', 'Day total')}</td>
              {dayTotals.map((s, i) => <td key={i} className="ts-cell ts-foot">{s ? (Math.round(s / 60) / 60).toFixed(1) : ''}</td>)}
              <td className="ts-total ts-foot">{fmtClock(grand)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="ts-status">
        <div className="ts-status-head">
          <b>{L('وقت في الحالة', 'Time in status')}</b>
          <div className="grow" />
          <button className="btn btn-sm" onClick={exportStatus}><Icon name="download" size={13} />CSV</button>
        </div>
        {!statusRows.length ? <div className="small muted">{L('مفيش بيانات لسه.', 'Nothing yet.')}</div> : (
          <div className="ts-status-list">
            {statusRows.slice(0, 40).map(r => (
              <div key={r.task.id} className="ts-status-row">
                <button className="link-cell truncate" style={{ width: 220, textAlign: 'start' }} onClick={() => onOpenTask(r.task, r.list.id)}>{r.task.title}</button>
                <span className="status-pill" style={{ background: r.status.color }}><span className="dot" />{r.status.name[lang] || r.status.name.ar}</span>
                <div className="ts-status-bar">
                  {(r.entries || []).slice(-6).map((e, i) => {
                    const st = (r.list.statuses || []).find(s => s.id === e.statusId) || r.status;
                    const total = (r.entries || []).slice(-6).reduce((n, x) => n + x.secs, 0) || 1;
                    return <span key={i} style={{ width: Math.max(2, Math.round((e.secs / total) * 100)) + '%', background: st.color }} title={(st.name[lang] || st.name.ar) + ' · ' + fmtClock(e.secs)} />;
                  })}
                </div>
                <span className="tiny muted" style={{ width: 90, textAlign: 'end' }}>{r.current ? fmtClock(r.current.secs) : '—'}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
