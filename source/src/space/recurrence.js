/* Repeat rules and time-tracking maths. No React and no store import — plain functions,
   so `node --test` can check them directly. */

const isoOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const todayISO = () => isoOf(new Date());

export const RECUR_FREQS = ['daily', 'weekly', 'monthly', 'custom'];

/** The due date ClickUp would give the next occurrence, from this task's repeat rule. */
export function nextOccurrenceISO(task) {
  const rec = task && task.recurrence;
  if (!rec) return null;
  const baseISO = task.due || task.start || todayISO();
  const base = new Date(baseISO + 'T00:00:00');
  const interval = Math.max(1, Number(rec.interval) || 1);
  if (rec.freq === 'weekly' && (rec.weekdays || []).length) {
    const days = rec.weekdays.map(Number);
    for (let i = 1; i <= 7 * interval; i++) {
      const d = new Date(base); d.setDate(d.getDate() + i);
      if (days.includes(d.getDay())) return isoOf(d);
    }
  }
  if (rec.freq === 'monthly') {
    const d = new Date(base);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + interval);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return isoOf(d);
  }
  const step = rec.freq === 'daily' ? interval : rec.freq === 'weekly' ? 7 * interval : interval;
  const d = new Date(base);
  d.setDate(d.getDate() + step);
  return isoOf(d);
}

export function totalTracked(task) {
  const saved = (task.timeEntries || []).reduce((n, e) => n + (Number(e.secs) || 0), 0);
  const running = task.timerStartedAt ? Math.max(0, Math.round((Date.now() - new Date(task.timerStartedAt).getTime()) / 1000)) : 0;
  return saved + running;
}

export function fmtClock(secs) {
  const s = Math.max(0, Math.round(Number(secs) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}

/** Hours with up to two decimals, the way ClickUp shows a tracked total. */
export function fmtHours(secs) {
  const h = (Number(secs) || 0) / 3600;
  return (Math.round(h * 100) / 100) + 'h';
}
