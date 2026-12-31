/* Real subtasks + dependency scheduling helpers.
   A subtask is a full task: its own status, dates, assignee, fields, timer, comments.
   Children point at their parent with `parentId`, so every existing view keeps working. */
import { newTask, findList, allLists, statusOf, isClosed } from './seed';

const isoOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const isChild = (task) => !!(task && task.parentId);

export function childrenOf(list, taskId) {
  return (list.tasks || []).filter(x => x.parentId === taskId);
}

/** every task under a parent, one level deep (subtasks are not nested deeper) */
export function childIds(list, taskId) {
  return childrenOf(list, taskId).map(x => x.id);
}

export function findTaskEverywhere(doc, taskId) {
  for (const e of allLists(doc)) {
    const found = (e.list.tasks || []).find(x => x.id === taskId);
    if (found) return { task: found, list: e.list, space: e.space, folder: e.folder };
  }
  return null;
}

/** Old builds stored subtasks as {id,title,done} rows inside the parent.
    Turn each one into a real task in the same list, once. */
export function migrateSubtasks(doc) {
  let changed = 0;
  allLists(doc).forEach(({ list }) => {
    const legacy = (list.tasks || []).filter(x => Array.isArray(x.subtasks) && x.subtasks.length);
    legacy.forEach(parent => {
      const openStatus = (list.statuses || []).find(s => s.group === 'notstarted') || (list.statuses || [])[0];
      const doneStatus = (list.statuses || []).find(s => isClosed(s)) || openStatus;
      parent.subtasks.forEach((sub, i) => {
        const child = newTask(sub.title || '', sub.done ? doneStatus.id : openStatus.id, (parent.key || 'CU') + '.' + (i + 1), {
          parentId: parent.id,
          due: sub.due || null,
          closedAt: sub.done ? new Date().toISOString() : null,
          createdAt: parent.createdAt || new Date().toISOString(),
        });
        child.statusLog = [{ statusId: child.statusId, at: child.createdAt }];
        list.tasks.push(child);
        changed++;
      });
      delete parent.subtasks;
    });
  });
  return changed;
}

/** Create a real subtask under a task. Returns the new task. */
export function addSubtask(d, listId, parentId, title, extra = {}) {
  const e = findList(d, listId);
  if (!e) return null;
  const parent = (e.list.tasks || []).find(x => x.id === parentId);
  if (!parent) return null;
  const openStatus = (e.list.statuses || []).find(s => s.group === 'notstarted') || (e.list.statuses || [])[0];
  const count = childrenOf(e.list, parentId).length;
  d.counter = (d.counter || 0) + 1;
  const child = newTask(title || '', openStatus.id, (parent.key || 'CU') + '.' + (count + 1), {
    parentId, ...extra,
  });
  child.statusLog = [{ statusId: child.statusId, at: child.createdAt }];
  const at = e.list.tasks.findIndex(x => x.id === parentId);
  e.list.tasks.splice(at + 1, 0, child);
  return child;
}

export function rollup(list, task) {
  const kids = childrenOf(list, task.id);
  const done = kids.filter(k => isClosed(statusOf(list, k.statusId))).length;
  return { done, total: kids.length, pct: kids.length ? Math.round((done / kids.length) * 100) : 0 };
}

/** Keep a parent's completion honest: when every subtask is closed the parent is closed too,
    and reopening a subtask reopens the parent. */
export function syncParentStatus(d, listId, parentId) {
  const e = findList(d, listId);
  if (!e) return;
  const parent = (e.list.tasks || []).find(x => x.id === parentId);
  if (!parent) return;
  const kids = childrenOf(e.list, parentId);
  if (!kids.length) return;
  const allDone = kids.every(k => isClosed(statusOf(e.list, k.statusId)));
  const anyOpen = kids.some(k => !isClosed(statusOf(e.list, k.statusId)));
  const closedStatus = (e.list.statuses || []).find(s => isClosed(s));
  const openStatus = (e.list.statuses || []).find(s => s.group === 'active') || (e.list.statuses || []).find(s => !isClosed(s));
  if (allDone && !isClosed(statusOf(e.list, parent.statusId)) && closedStatus) {
    parent.statusId = closedStatus.id;
    parent.closedAt = new Date().toISOString();
    (parent.statusLog = parent.statusLog || []).push({ statusId: closedStatus.id, at: parent.closedAt });
  } else if (anyOpen && isClosed(statusOf(e.list, parent.statusId)) && openStatus) {
    parent.statusId = openStatus.id;
    parent.closedAt = null;
    (parent.statusLog = parent.statusLog || []).push({ statusId: openStatus.id, at: new Date().toISOString() });
  }
}

const addDays = (iso, n) => {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return isoOf(d);
};

export function daysBetween(a, b) {
  if (!a || !b) return 0;
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}

/** When a task's dates move, every task that depends on it moves with it (and so on). */
export function shiftDependents(d, sourceTaskId, deltaDays, opts = {}) {
  if (!deltaDays) return 0;
  const moved = [];
  const seen = new Set([sourceTaskId]);
  const walk = (taskId) => {
    allLists(d).forEach(({ list }) => {
      (list.tasks || []).forEach(tk => {
        if (!(tk.deps || []).includes(taskId)) return;
        if (seen.has(tk.id)) return;
        seen.add(tk.id);
        if (tk.start || tk.due) {
          if (tk.start) tk.start = addDays(tk.start, deltaDays);
          if (tk.due) tk.due = addDays(tk.due, deltaDays);
          moved.push({ title: tk.title, due: tk.due });
        }
        walk(tk.id);
      });
    });
  };
  walk(sourceTaskId);
  if (moved.length && opts.log) opts.log(moved);
  return moved.length;
}

/** A dependent with no dates at all gets a start the day after the task it waits for. */
export function seedDependentDates(d, sourceTaskId) {
  const src = findTaskEverywhere(d, sourceTaskId);
  if (!src || !src.task.due) return 0;
  let n = 0;
  allLists(d).forEach(({ list }) => {
    (list.tasks || []).forEach(tk => {
      if (!(tk.deps || []).includes(sourceTaskId)) return;
      if (tk.start || tk.due) return;
      tk.start = addDays(src.task.due, 1);
      tk.due = addDays(src.task.due, 2);
      n++;
    });
  });
  return n;
}

/** Simple critical path: the longest dependency chain by working days in one list. */
export function criticalPath(list) {
  const tasks = (list.tasks || []).filter(x => !x.parentId || x.parentId);
  const byId = Object.fromEntries(tasks.map(x => [x.id, x]));
  const dur = (tk) => {
    if (tk.start && tk.due) return Math.max(1, daysBetween(tk.start, tk.due) + 1);
    return 1;
  };
  const memo = new Map();
  const depth = (tk, guard = new Set()) => {
    if (memo.has(tk.id)) return memo.get(tk.id);
    if (guard.has(tk.id)) return { len: dur(tk), chain: [tk.id] };
    guard.add(tk.id);
    const parents = (tk.deps || []).map(id => byId[id]).filter(Boolean);
    let best = { len: 0, chain: [] };
    parents.forEach(p => {
      const r = depth(p, guard);
      if (r.len > best.len) best = r;
    });
    const out = { len: best.len + dur(tk), chain: [...best.chain, tk.id] };
    memo.set(tk.id, out);
    return out;
  };
  let winner = { len: 0, chain: [] };
  tasks.forEach(tk => {
    const r = depth(tk);
    if (r.len > winner.len) winner = r;
  });
  return { ids: winner.chain, days: winner.len };
}

/** Durations of every status a task sat in, from its status log. */
export function timeInStatus(list, task, now = Date.now()) {
  const log = Array.isArray(task.statusLog) && task.statusLog.length
    ? task.statusLog
    : [{ statusId: task.statusId, at: task.createdAt || new Date().toISOString() }];
  const out = [];
  for (let i = 0; i < log.length; i++) {
    const from = new Date(log[i].at).getTime();
    const to = i + 1 < log.length ? new Date(log[i + 1].at).getTime() : now;
    if (isNaN(from)) continue;
    out.push({ statusId: log[i].statusId, from, to, secs: Math.max(0, Math.round((to - from) / 1000)) });
  }
  const last = out[out.length - 1];
  const current = last ? { ...last, secs: Math.max(0, Math.round((now - last.from) / 1000)) } : null;
  return { entries: out, current };
}
