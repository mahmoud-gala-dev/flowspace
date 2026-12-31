/* "All tasks": every task in the workspace, with filters, grouping and saved views of its own. */
import React, { useMemo, useState } from 'react';
import { Icon, cls, Checkbox, EmptyState } from '../shared/ui';
import { allLists, statusOf, isClosed, PRIORITIES, GROUP_ORDER } from './seed';
import { fmtDate, todayISO, uid } from '../shared/store';
import { labelStyle, cbModeOn } from './labels';

const emptyFilters = () => ({ q: '', spaceId: '', listId: '', status: '', priority: '', tag: '', due: '', hideDone: false });

export function AllTasksView({ doc, update, lang, t, onOpenTask, toast }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [filters, setFilters] = useState(emptyFilters);
  const [groupBy, setGroupBy] = useState('space');
  const [sortBy, setSortBy] = useState('due');
  const [collapsed, setCollapsed] = useState({});
  const savedViews = doc.globalViews || [];

  const all = useMemo(() => allLists(doc).flatMap(({ space, folder, list }) =>
    (list.tasks || []).map(task => ({ task, list, space, folder, status: statusOf(list, task.statusId) }))), [doc]);

  const rows = useMemo(() => {
    const today = todayISO();
    const weekEnd = new Date(today + 'T00:00:00'); weekEnd.setDate(weekEnd.getDate() + 7);
    const q = filters.q.trim().toLowerCase();
    let out = all.filter(r => {
      if (filters.spaceId && r.space.id !== filters.spaceId) return false;
      if (filters.listId && r.list.id !== filters.listId) return false;
      if (filters.priority && r.task.priority !== filters.priority) return false;
      if (filters.tag && !(r.task.tags || []).includes(filters.tag)) return false;
      if (filters.hideDone && isClosed(r.status)) return false;
      if (filters.status === 'open' && isClosed(r.status)) return false;
      if (filters.status === 'done' && !isClosed(r.status)) return false;
      if (filters.status && GROUP_ORDER.includes(filters.status) && r.status.group !== filters.status) return false;
      if (filters.due === 'overdue' && !(r.task.due && r.task.due < today && !isClosed(r.status))) return false;
      if (filters.due === 'today' && r.task.due !== today) return false;
      if (filters.due === 'week' && !(r.task.due && r.task.due >= today && r.task.due <= weekEnd.toISOString().slice(0, 10))) return false;
      if (filters.due === 'none' && r.task.due) return false;
      if (q && !((r.task.title || '').toLowerCase().includes(q) || (r.task.desc || '').toLowerCase().includes(q) || (r.task.tags || []).join(' ').toLowerCase().includes(q))) return false;
      return true;
    });
    const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
    if (sortBy === 'due') out = out.sort((a, b) => String(a.task.due || '9999').localeCompare(String(b.task.due || '9999')));
    else if (sortBy === 'priority') out = out.sort((a, b) => (rank[a.task.priority] ?? 9) - (rank[b.task.priority] ?? 9));
    else if (sortBy === 'name') out = out.sort((a, b) => String(a.task.title).localeCompare(String(b.task.title)));
    else out = out.sort((a, b) => String(b.task.createdAt || '').localeCompare(String(a.task.createdAt || '')));
    return out;
  }, [all, filters, sortBy]);

  const groups = useMemo(() => {
    const today = todayISO();
    const key = (r) => {
      if (groupBy === 'space') return { id: r.space.id, label: r.space.name, color: r.space.color };
      if (groupBy === 'list') return { id: r.list.id, label: r.space.name + ' › ' + r.list.name, color: r.space.color };
      if (groupBy === 'status') return { id: r.status.id, label: r.status.name[lang] || r.status.name.ar, color: r.status.color };
      if (groupBy === 'priority') return { id: r.task.priority || 'none', label: r.task.priority ? t(r.task.priority) : t('no_priority'), color: (PRIORITIES.find(p => p.id === r.task.priority) || {}).color || 'var(--text-3)' };
      if (groupBy === 'due') {
        if (!r.task.due) return { id: 'none', label: t('no_due'), color: 'var(--text-3)' };
        if (r.task.due < today) return { id: 'overdue', label: t('overdue'), color: 'var(--danger)' };
        if (r.task.due === today) return { id: 'today', label: t('today'), color: '#F0A800' };
        return { id: 'upcoming', label: t('upcoming'), color: '#1090E0' };
      }
      if (groupBy === 'tag') {
        const tag = (r.task.tags || [])[0];
        return { id: tag ? 'tag-' + tag : 'none', label: tag || t('no_tags'), color: 'var(--accent)' };
      }
      return { id: 'all', label: t('all_tasks'), color: 'var(--text-3)' };
    };
    const map = new Map();
    rows.forEach(r => {
      const k = key(r);
      const cur = map.get(k.id) || { ...k, rows: [] };
      cur.rows.push(r);
      map.set(k.id, cur);
    });
    return [...map.values()];
  }, [rows, groupBy, lang, t]);

  const toggleDone = (r) => update(d => {
    const e = allLists(d).find(x => x.list.id === r.list.id);
    if (!e) return;
    const tk = (e.list.tasks || []).find(x => x.id === r.task.id);
    if (!tk) return;
    const closedNow = isClosed(statusOf(e.list, tk.statusId));
    const target = closedNow
      ? (e.list.statuses || []).find(s => s.group === 'active') || (e.list.statuses || [])[0]
      : (e.list.statuses || [])[(e.list.statuses || []).length - 1];
    if (!target) return;
    tk.statusId = target.id;
    tk.closedAt = isClosed(target) ? new Date().toISOString() : null;
    (tk.statusLog = tk.statusLog || []).push({ statusId: target.id, at: new Date().toISOString() });
    tk.updatedAt = new Date().toISOString();
  });

  const saveView = (name) => update(d => {
    d.globalViews = [...(d.globalViews || []), { id: uid('gv'), name, filters, groupBy, sortBy }];
  });

  const setF = (patch) => setFilters({ ...filters, ...patch });
  const active = (filters.q || filters.spaceId || filters.listId || filters.status || filters.priority || filters.tag || filters.due || filters.hideDone);

  return (
    <div className="at-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('كل المهام', 'All tasks')}</div>
          <div className="page-sub">{L('كل مهمة في كل المساحات، بفلترة وتجميع، وتقدر تحفظ العرض بأسم.', 'Every task in every space, with filters and grouping — and you can save the view.')}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <select className="select input-sm" value="" onChange={e => {
            const v = savedViews.find(x => x.id === e.target.value);
            if (!v) return;
            setFilters({ ...emptyFilters(), ...v.filters });
            setGroupBy(v.groupBy || 'space');
            setSortBy(v.sortBy || 'due');
          }}>
            <option value="">{L('عروض محفوظة', 'Saved views')} ({savedViews.length})</option>
            {savedViews.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button className="btn btn-sm" onClick={() => {
            const name = window.prompt(L('اسم العرض', 'View name'), L('عرض', 'View'));
            if (name && name.trim()) { saveView(name.trim()); toast?.(L('اتحفظ العرض', 'View saved')); }
          }}><Icon name="plus" size={13} />{L('احفظ العرض', 'Save view')}</button>
        </div>
      </div>

      <div className="at-filters">
        <div className="at-search">
          <Icon name="search" size={14} />
          <input className="input input-sm" placeholder={L('ابحث في المهام والوصف والملصقات…', 'Search titles, descriptions, labels…')} value={filters.q} onChange={e => setF({ q: e.target.value })} />
        </div>
        <select className="select input-sm" value={filters.spaceId} onChange={e => setF({ spaceId: e.target.value, listId: '' })}>
          <option value="">{L('كل المساحات', 'All spaces')}</option>
          {(doc.spaces || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="select input-sm" value={filters.listId} onChange={e => setF({ listId: e.target.value })}>
          <option value="">{L('كل القوايم', 'All lists')}</option>
          {allLists(doc).filter(x => !filters.spaceId || x.space.id === filters.spaceId).map(x => <option key={x.list.id} value={x.list.id}>{x.list.name}</option>)}
        </select>
        <select className="select input-sm" value={filters.status} onChange={e => setF({ status: e.target.value })}>
          <option value="">{L('كل الحالات', 'All statuses')}</option>
          <option value="open">{L('مفتوحة', 'Open')}</option>
          <option value="done">{L('مكتملة', 'Done')}</option>
          {GROUP_ORDER.map(g => <option key={g} value={g}>{t('group_' + g)}</option>)}
        </select>
        <select className="select input-sm" value={filters.priority} onChange={e => setF({ priority: e.target.value })}>
          <option value="">{L('كل الأولويات', 'All priorities')}</option>
          {PRIORITIES.map(p => <option key={p.id} value={p.id}>{t(p.id)}</option>)}
        </select>
        <input className="input input-sm" style={{ width: 130 }} placeholder={L('ملصق', 'Label')} value={filters.tag} onChange={e => setF({ tag: e.target.value })} />
        <select className="select input-sm" value={filters.due} onChange={e => setF({ due: e.target.value })}>
          <option value="">{L('أي تاريخ', 'Any date')}</option>
          <option value="overdue">{L('متأخرة', 'Overdue')}</option>
          <option value="today">{L('النهارده', 'Today')}</option>
          <option value="week">{L('الأسبوع ده', 'This week')}</option>
          <option value="none">{L('من غير تاريخ', 'No date')}</option>
        </select>
        <label className="row" style={{ gap: 6 }}>
          <input type="checkbox" checked={filters.hideDone} onChange={e => setF({ hideDone: e.target.checked })} />
          <span className="small">{L('اخفي المكتمل', 'Hide done')}</span>
        </label>
        <div className="grow" />
        <select className="select input-sm" value={groupBy} onChange={e => setGroupBy(e.target.value)}>
          <option value="space">{L('تجميع: مساحة', 'Group: space')}</option>
          <option value="list">{L('تجميع: قايمة', 'Group: list')}</option>
          <option value="status">{L('تجميع: حالة', 'Group: status')}</option>
          <option value="priority">{L('تجميع: أولوية', 'Group: priority')}</option>
          <option value="due">{L('تجميع: تاريخ', 'Group: date')}</option>
          <option value="tag">{L('تجميع: ملصق', 'Group: label')}</option>
          <option value="none">{L('من غير تجميع', 'No grouping')}</option>
        </select>
        <select className="select input-sm" value={sortBy} onChange={e => setSortBy(e.target.value)}>
          <option value="due">{L('ترتيب: تاريخ', 'Sort: date')}</option>
          <option value="priority">{L('ترتيب: أولوية', 'Sort: priority')}</option>
          <option value="name">{L('ترتيب: اسم', 'Sort: name')}</option>
          <option value="created">{L('ترتيب: إنشاء', 'Sort: created')}</option>
        </select>
        {active ? <button className="btn btn-sm" onClick={() => setFilters(emptyFilters())}><Icon name="x" size={13} />{L('امسح الفلاتر', 'Clear filters')}</button> : null}
      </div>

      <div className="at-count">{rows.length} {L('مهمة', 'tasks')} · {all.length} {L('في المساحة', 'in the workspace')}</div>

      {!rows.length ? <EmptyState icon="search" title={L('مفيش نتايج', 'Nothing matches')} sub={L('جرّب تشيل بعض الفلاتر.', 'Try removing a filter.')} /> : null}

      {groups.map(g => (
        <div key={g.id} className="group">
          <div className="group-head">
            <button className="icon-btn" onClick={() => setCollapsed({ ...collapsed, [g.id]: !collapsed[g.id] })}>
              <Icon name="chevronDown" style={{ transform: collapsed[g.id] ? 'rotate(-90deg)' : 'none' }} />
            </button>
            <span className="dot" style={{ background: g.color }} />
            <span className="group-name">{g.label}</span>
            <span className="group-count">{g.rows.length}</span>
          </div>
          {!collapsed[g.id] && g.rows.map(r => (
            <div key={r.task.id} className={cls('task-row at-row', isClosed(r.status) && 'is-done')} onClick={() => onOpenTask(r.task, r.list.id)}>
              <Checkbox checked={isClosed(r.status)} onChange={() => toggleDone(r)} />
              <div className="task-name">
                <span className="truncate">{r.task.title}</span>
                {r.task.parentId ? <span className="ico muted"><Icon name="subtask" size={12} /></span> : null}
                {r.task.recurrence ? <span className="ico muted"><Icon name="repeat" size={12} /></span> : null}
              </div>
              <div className="task-cell hide-sm small muted"><span className="truncate">{r.space.name} › {r.list.name}</span></div>
              <div className="task-cell hide-sm">
                <span className="status-pill" style={{ background: r.status.color }}><span className="dot" />{r.status.name[lang] || r.status.name.ar}</span>
              </div>
              <div className={cls('task-cell hide-sm', r.task.due && r.task.due < todayISO() && !isClosed(r.status) && 'overdue')}>
                {r.task.due ? <><Icon name="calendar" size={13} />{fmtDate(r.task.due, lang)}</> : <span className="muted">—</span>}
              </div>
              <div className="task-cell hide-sm">
                {(r.task.tags || []).slice(0, 2).map(tag => <span key={tag} className="tag tag-colored" style={labelStyle(tag, cbModeOn())}>{tag}</span>)}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
