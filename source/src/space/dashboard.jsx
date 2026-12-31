/* Customisable dashboard: pick your cards, filter the whole board, save it by name. */
import React, { useMemo, useState } from 'react';
import { Icon, cls } from '../shared/ui';
import { allLists, statusOf, isClosed, PRIORITIES, fmtClock } from './seed';
import { todayISO, uid, fmtDate } from '../shared/store';

const isoOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const CARD_TYPES = [
  { id: 'stats', ar: 'أرقام (مفتوح/مكتمل/متأخر/نسبة)', en: 'Numbers (open/done/overdue/%)' },
  { id: 'listbars', ar: 'أعمدة لكل قايمة', en: 'Bars per list' },
  { id: 'tasks', ar: 'قايمة مهام', en: 'Task list' },
  { id: 'time', ar: 'رسم وقت مسجّل', en: 'Tracked-time chart' },
  { id: 'status', ar: 'توزيع الحالات', en: 'Status split' },
  { id: 'space', ar: 'توزيع المساحات', en: 'Space split' },
];

const defaultConfig = () => ({
  id: 'dash-default',
  name: '',
  filters: { spaceId: '', priority: '', tag: '', assignee: 'me' },
  cards: [
    { id: uid('card'), type: 'stats' },
    { id: uid('card'), type: 'listbars' },
    { id: uid('card'), type: 'time' },
    { id: uid('card'), type: 'tasks', opts: { which: 'today', limit: 6 } },
  ],
});

export function DashboardView({ doc, update, lang, t, onOpenTask, onOpenList }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const saved = doc.dashboards || [];
  const activeId = (doc.settings && doc.settings.dashActiveId) || 'dash-default';
  const savedCfg = saved.find(d => d.id === activeId);
  const config = savedCfg || (doc.settings && doc.settings.dashConfig) || defaultConfig();
  const [customizing, setCustomizing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const setConfig = (next) => update(d => {
    d.settings = { ...(d.settings || {}) };
    if (next.id && next.id !== 'dash-default' && (d.dashboards || []).some(x => x.id === next.id)) {
      d.dashboards = (d.dashboards || []).map(x => (x.id === next.id ? { ...next } : x));
    } else {
      d.settings.dashConfig = next;
    }
  }, { noHistory: true });

  const filters = config.filters || {};
  const rows = useMemo(() => {
    const out = [];
    allLists(doc).forEach(({ space, folder, list }) => {
      if (filters.spaceId && space.id !== filters.spaceId) return;
      (list.tasks || []).forEach(task => {
        if (filters.priority && task.priority !== filters.priority) return;
        if (filters.tag && !(task.tags || []).includes(filters.tag)) return;
        out.push({ task, list, space, folder, status: statusOf(list, task.statusId) });
      });
    });
    return out;
  }, [doc, filters.spaceId, filters.priority, filters.tag]);

  const today = todayISO();
  const open = rows.filter(r => !isClosed(r.status));
  const done = rows.filter(r => isClosed(r.status));
  const overdue = open.filter(r => r.task.due && r.task.due < today);
  const dueToday = open.filter(r => r.task.due === today);

  const perList = useMemo(() => {
    const map = new Map();
    rows.forEach(r => {
      const key = r.list.id;
      const cur = map.get(key) || { id: key, name: r.list.name, space: r.space.name, total: 0, done: 0, overdue: 0 };
      cur.total++;
      if (isClosed(r.status)) cur.done++;
      else if (r.task.due && r.task.due < today) cur.overdue++;
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [rows, today]);

  const timeSeries = useMemo(() => {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    from.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(from); d.setDate(from.getDate() + i);
      return { key: isoOf(d), label: d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short' }), secs: 0 };
    });
    const byKey = Object.fromEntries(days.map(d => [d.key, d]));
    rows.forEach(r => (r.task.timeEntries || []).forEach(en => {
      const key = String(en.start || '').slice(0, 10);
      if (byKey[key]) byKey[key].secs += en.secs || 0;
    }));
    const total = days.reduce((n, d) => n + d.secs, 0);
    const max = Math.max(1, ...days.map(d => d.secs));
    return { days, total, max };
  }, [rows, lang]);

  const statusSplit = useMemo(() => {
    const map = new Map();
    rows.forEach(r => {
      const key = r.list.id + ':' + r.status.id;
      const cur = map.get(key) || { id: key, name: r.status.name[lang] || r.status.name.ar, color: r.status.color, n: 0 };
      cur.n++;
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.n - a.n);
  }, [rows, lang]);

  const spaceSplit = useMemo(() => {
    const map = new Map();
    rows.forEach(r => {
      const cur = map.get(r.space.id) || { id: r.space.id, name: r.space.name, color: r.space.color, n: 0, done: 0 };
      cur.n++;
      if (isClosed(r.status)) cur.done++;
      map.set(r.space.id, cur);
    });
    return [...map.values()].sort((a, b) => b.n - a.n);
  }, [rows]);

  const hrs = (secs) => (secs >= 3600 ? (Math.round(secs / 360) / 10) + 'h' : Math.round(secs / 60) + 'm');

  const addCard = (type) => setConfig({ ...config, cards: [...config.cards, { id: uid('card'), type, opts: type === 'tasks' ? { which: 'today', limit: 6 } : {} }] });
  const removeCard = (id) => setConfig({ ...config, cards: config.cards.filter(c => c.id !== id) });
  const moveCard = (id, dir) => {
    const i = config.cards.findIndex(c => c.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= config.cards.length) return;
    const next = config.cards.slice();
    const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
    setConfig({ ...config, cards: next });
  };
  const patchCard = (id, opts) => setConfig({ ...config, cards: config.cards.map(c => (c.id === id ? { ...c, opts: { ...c.opts, ...opts } } : c)) });
  const setFilters = (patch) => setConfig({ ...config, filters: { ...filters, ...patch } });
  const saveAs = () => {
    const name = nameDraft.trim() || L('لوحة جديدة', 'New dashboard');
    const id = uid('dash');
    update(d => {
      d.dashboards = [...(d.dashboards || []), { ...config, id, name }];
      d.settings = { ...(d.settings || {}), dashActiveId: id };
    });
    setNameDraft('');
  };
  const pickDashboard = (id) => update(d => { d.settings = { ...(d.settings || {}), dashActiveId: id }; }, { noHistory: true });
  const deleteDashboard = (id) => update(d => {
    d.dashboards = (d.dashboards || []).filter(x => x.id !== id);
    if ((d.settings || {}).dashActiveId === id) d.settings.dashActiveId = 'dash-default';
  });

  const taskListFor = (which, limit) => {
    const src = which === 'overdue' ? overdue : which === 'today' ? dueToday : which === 'done' ? done : open.filter(r => r.task.due && r.task.due > today);
    return src.slice(0, limit || 6);
  };

  return (
    <div className="dash-wrap">
      <div className="dash-toolbar">
        <select className="select input-sm" value={activeId} onChange={e => pickDashboard(e.target.value)}>
          <option value="dash-default">{L('لوحة افتراضية', 'Default dashboard')}</option>
          {saved.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className={cls('tool-btn', customizing && 'is-on')} onClick={() => setCustomizing(v => !v)}>
          <Icon name="settings" />{L('تخصيص', 'Customize')}
        </button>
        <div className="grow" />
        {saved.length ? (
          <button className="btn btn-sm" onClick={() => deleteDashboard(activeId)}><Icon name="trash" size={13} />{L('امسح اللوحة', 'Delete dashboard')}</button>
        ) : null}
        <input className="input input-sm" style={{ width: 170 }} placeholder={L('اسم اللوحة', 'Dashboard name')} value={nameDraft} onChange={e => setNameDraft(e.target.value)} />
        <button className="btn btn-sm btn-primary" onClick={saveAs}><Icon name="plus" size={13} />{L('احفظ اللوحة', 'Save dashboard')}</button>
      </div>

      <div className="dash-filters">
        <select className="select input-sm" value={filters.spaceId || ''} onChange={e => setFilters({ spaceId: e.target.value })}>
          <option value="">{L('كل المساحات', 'All spaces')}</option>
          {(doc.spaces || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="select input-sm" value={filters.priority || ''} onChange={e => setFilters({ priority: e.target.value })}>
          <option value="">{L('كل الأولويات', 'All priorities')}</option>
          {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
        </select>
        <input className="input input-sm" style={{ width: 150 }} placeholder={L('ملصق', 'Label')} value={filters.tag || ''} onChange={e => setFilters({ tag: e.target.value })} />
        <span className="tiny muted">{rows.length} {L('مهمة في اللوحة', 'tasks on this board')}</span>
      </div>

      {customizing && (
        <div className="dash-custom">
          <div className="dash-custom-head"><b>{L('الكروت', 'Cards')}</b><div className="grow" /></div>
          {config.cards.map((c, i) => (
            <div key={c.id} className="dash-custom-row">
              <Icon name="board" size={13} />
              <span className="small grow">{L(CARD_TYPES.find(x => x.id === c.type)?.ar || c.type, CARD_TYPES.find(x => x.id === c.type)?.en || c.type)}</span>
              <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => moveCard(c.id, -1)}><Icon name="chevron" size={12} style={{ transform: 'rotate(-90deg)' }} /></button>
              <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => moveCard(c.id, 1)}><Icon name="chevron" size={12} style={{ transform: 'rotate(90deg)' }} /></button>
              <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => removeCard(c.id)}><Icon name="x" size={12} /></button>
            </div>
          ))}
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
            {CARD_TYPES.map(ct => (
              <button key={ct.id} className="chip" onClick={() => addCard(ct.id)}><Icon name="plus" size={12} />{lang === 'ar' ? ct.ar : ct.en}</button>
            ))}
          </div>
        </div>
      )}

      <div className="dash-grid">
        {config.cards.map(card => {
          if (card.type === 'stats') return (
            <div key={card.id} className="dash-cards dash-span">
              <div className="dash-card"><div className="dash-num">{rows.length}</div><div className="small muted">{L('إجمالي المهام', 'Total tasks')}</div></div>
              <div className="dash-card"><div className="dash-num">{open.length}</div><div className="small muted">{L('مفتوحة', 'Open')}</div></div>
              <div className="dash-card"><div className="dash-num" style={{ color: 'var(--success, #1e9e5a)' }}>{done.length}</div><div className="small muted">{L('مكتملة', 'Completed')}</div></div>
              <div className="dash-card"><div className="dash-num" style={{ color: 'var(--danger)' }}>{overdue.length}</div><div className="small muted">{L('متأخرة', 'Overdue')}</div></div>
              <div className="dash-card"><div className="dash-num">{rows.length ? Math.round(done.length * 100 / rows.length) : 0}%</div><div className="small muted">{L('نسبة الإنجاز', 'Completion')}</div></div>
            </div>
          );
          if (card.type === 'listbars') return (
            <div key={card.id} className="dash-panel">
              <div className="dash-panel-head"><b>{L('تقدم القوايم', 'List progress')}</b></div>
              {!perList.length && <div className="small muted">{L('مفيش بيانات.', 'No data.')}</div>}
              {perList.map(r => (
                <button key={r.id} className="dash-row" onClick={() => onOpenList(r.id)}>
                  <span className="small truncate" style={{ width: 170, textAlign: 'start' }}>{r.space} › {r.name}</span>
                  <span className="dash-track"><span className="dash-fill" style={{ width: (r.total ? Math.round(r.done * 100 / r.total) : 0) + '%' }} /></span>
                  <span className="tiny muted" style={{ width: 64, textAlign: 'end' }}>{r.done}/{r.total}</span>
                  {r.overdue ? <span className="tiny" style={{ color: 'var(--danger)' }}>{r.overdue} {L('متأخرة', 'late')}</span> : null}
                </button>
              ))}
            </div>
          );
          if (card.type === 'time') return (
            <div key={card.id} className="dash-panel">
              <div className="dash-panel-head"><b>{L('الوقت المسجّل', 'Tracked time')}</b><div className="grow" /><span className="tiny muted">{hrs(timeSeries.total)} {L('الأسبوع ده', 'this week')}</span></div>
              <div className="dash-days">
                {timeSeries.days.map(d => (
                  <div key={d.key} className="dash-day" title={hrs(d.secs)}>
                    <div className="dash-day-bar"><i style={{ height: Math.round((d.secs / timeSeries.max) * 100) + '%' }} /></div>
                    <span className="tiny muted">{d.label}</span>
                  </div>
                ))}
              </div>
            </div>
          );
          if (card.type === 'status') return (
            <div key={card.id} className="dash-panel">
              <div className="dash-panel-head"><b>{L('توزيع الحالات', 'Status split')}</b></div>
              <div className="dash-split">
                {statusSplit.map(s => (
                  <div key={s.id} className="dash-split-row">
                    <span className="dot" style={{ background: s.color }} />
                    <span className="small grow truncate">{s.name}</span>
                    <span className="tiny muted">{s.n}</span>
                  </div>
                ))}
              </div>
            </div>
          );
          if (card.type === 'space') return (
            <div key={card.id} className="dash-panel">
              <div className="dash-panel-head"><b>{L('توزيع المساحات', 'Space split')}</b></div>
              <div className="dash-split">
                {spaceSplit.map(s => (
                  <div key={s.id} className="dash-split-row">
                    <span className="dot" style={{ background: s.color }} />
                    <span className="small grow truncate">{s.name}</span>
                    <span className="dash-track" style={{ maxWidth: 110 }}><span className="dash-fill" style={{ width: Math.round(s.done * 100 / (s.n || 1)) + '%' }} /></span>
                    <span className="tiny muted">{s.done}/{s.n}</span>
                  </div>
                ))}
              </div>
            </div>
          );
          const which = (card.opts && card.opts.which) || 'today';
          const list = taskListFor(which, (card.opts && card.opts.limit) || 6);
          return (
            <div key={card.id} className="dash-panel">
              <div className="dash-panel-head">
                <b>{L('مهام', 'Tasks')}</b>
                <select className="select input-sm" style={{ width: 130 }} value={which} onChange={e => patchCard(card.id, { which: e.target.value })}>
                  <option value="today">{L('النهارده', 'Today')}</option>
                  <option value="overdue">{L('متأخرة', 'Overdue')}</option>
                  <option value="upcoming">{L('جاية', 'Upcoming')}</option>
                  <option value="open">{L('مفتوحة', 'Open')}</option>
                  <option value="done">{L('مكتملة', 'Done')}</option>
                </select>
              </div>
              {!list.length && <div className="small muted">{L('مفيش مهام هنا.', 'No tasks here.')}</div>}
              {list.map(r => (
                <button key={r.task.id} className="dash-task" onClick={() => onOpenTask(r.task, r.list.id)}>
                  <span className="dot" style={{ background: r.status.color }} />
                  <span className="small truncate grow" style={{ textAlign: 'start' }}>{r.task.title}</span>
                  <span className="tiny muted">{r.task.due ? fmtDate(r.task.due, lang) : ''}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
