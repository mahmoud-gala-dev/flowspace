import React, { useMemo, useRef, useState } from 'react';
import { Icon, cls, Checkbox } from '../shared/ui';
import { statusOf, isClosed, totalTracked, fmtClock } from './seed';
import { fmtDate, todayISO, uid } from '../shared/store';

const nowISO = () => new Date().toISOString();
const allListsFlat = (doc) => (doc.spaces || []).flatMap(sp => [
  ...(sp.lists || []).map(l => ({ space: sp, folder: null, list: l })),
  ...(sp.folders || []).flatMap(f => (f.lists || []).map(l => ({ space: sp, folder: f, list: l }))),
]);

function Composer({ placeholder, onSend, lang }) {
  const [v, setV] = useState('');
  const ref = useRef(null);
  const send = () => {
    const text = v.trim();
    if (!text) return;
    onSend(text);
    setV('');
    if (ref.current) ref.current.focus();
  };
  return (
    <div className="ms-composer">
      <input ref={ref} className="ms-input" value={v} placeholder={placeholder}
        onChange={e => setV(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); send(); } }} />
      <button className="btn btn-primary btn-sm" onClick={send}><Icon name="chevron" size={14} style={{ transform: lang === 'ar' ? 'none' : 'rotate(180deg)' }} />{lang === 'ar' ? 'إرسال' : 'Send'}</button>
    </div>
  );
}

function Thread({ messages, lang, me }) {
  if (!messages.length) return <div className="small muted ms-empty">{lang === 'ar' ? 'مفيش رسائل لسه — اكتب أول واحدة.' : 'No messages yet — write the first one.'}</div>;
  return (
    <div className="ms-thread">
      {messages.map(m => (
        <div key={m.id} className={cls('ms-msg', m.mine && 'is-mine', m.ai && 'is-ai')}>
          <div className="ms-meta"><b>{m.author || me}</b> <span className="tiny muted">{String(m.at).slice(11, 16)}</span></div>
          <div className="ms-text">{m.text}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- chat */
export function ChatView({ doc, update, lang }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const msgs = doc.chat || [];
  return (
    <div className="ms-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('محادثة', 'Chat')}</div>
          <div className="page-sub">{L('محادثة سريعة مع نفسك أو مع فريقك — محفوظة على جهازك.', 'A quick local chat for you and your team — stored on this device.')}</div>
        </div>
      </div>
      <Thread messages={msgs} lang={lang} me={L('أنا', 'Me')} />
      <Composer lang={lang} placeholder={L('اكتب رسالة…', 'Write a message…')}
        onSend={(text) => update(d => { d.chat = [...(d.chat || []), { id: uid('msg'), at: nowISO(), mine: true, author: lang === 'ar' ? 'أنا' : 'Me', text }]; })} />
    </div>
  );
}

/* ---------------------------------------------------------------- channels */
export function ChannelsView({ doc, update, lang }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const channels = doc.channels || [];
  const [activeId, setActiveId] = useState(channels[0] ? channels[0].id : null);
  const active = channels.find(c => c.id === activeId) || channels[0];
  const addChannel = () => {
    const name = window.prompt(L('اسم القناة', 'Channel name'));
    if (!name || !name.trim()) return;
    const ch = { id: uid('ch'), name: name.trim(), messages: [] };
    update(d => { d.channels = [...(d.channels || []), ch]; });
    setActiveId(ch.id);
  };
  return (
    <div className="ms-wrap ms-split">
      <aside className="ms-side">
        <div className="ms-side-head">
          <b>{L('القنوات', 'Channels')}</b>
          <button className="icon-btn" onClick={addChannel} title={L('قناة جديدة', 'New channel')}><Icon name="plus" size={14} /></button>
        </div>
        {channels.map(c => (
          <button key={c.id} className={cls('ms-side-row', active && c.id === active.id && 'is-active')} onClick={() => setActiveId(c.id)}>
            <span className="ms-hash">#</span><span className="truncate">{c.name}</span>
            {c.messages.length > 0 && <span className="count">{c.messages.length}</span>}
          </button>
        ))}
      </aside>
      <div className="ms-main">
        {!active ? <div className="small muted" style={{ padding: 16 }}>{L('اعمل قناة الأول.', 'Create a channel first.')}</div> : (
          <>
            <div className="ms-main-head"><span className="ms-hash">#</span>{active.name}</div>
            <Thread messages={active.messages || []} lang={lang} me={L('أنا', 'Me')} />
            <Composer lang={lang} placeholder={L('اكتب في القناة…', 'Message the channel…')}
              onSend={(text) => update(d => {
                const ch = (d.channels || []).find(c => c.id === active.id);
                if (ch) ch.messages = [...(ch.messages || []), { id: uid('msg'), at: nowISO(), mine: true, author: lang === 'ar' ? 'أنا' : 'Me', text }];
              })} />
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- direct messages */
export function DmView({ doc, update, lang }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const dms = doc.dms || [];
  const [activeId, setActiveId] = useState(dms[0] ? dms[0].id : null);
  const active = dms.find(x => x.id === activeId) || dms[0];
  const addDm = () => {
    const name = window.prompt(L('اسم الشخص', 'Person name'));
    if (!name || !name.trim()) return;
    const dm = { id: uid('dm'), name: name.trim(), messages: [] };
    update(d => { d.dms = [...(d.dms || []), dm]; });
    setActiveId(dm.id);
  };
  return (
    <div className="ms-wrap ms-split">
      <aside className="ms-side">
        <div className="ms-side-head">
          <b>{L('رسايل مباشرة', 'Direct messages')}</b>
          <button className="icon-btn" onClick={addDm} title={L('شخص جديد', 'New person')}><Icon name="plus" size={14} /></button>
        </div>
        {dms.map(x => (
          <button key={x.id} className={cls('ms-side-row', active && x.id === active.id && 'is-active')} onClick={() => setActiveId(x.id)}>
            <span className="avatar avatar-xs">{(x.name || '?').trim().charAt(0)}</span>
            <span className="truncate">{x.name}</span>
          </button>
        ))}
      </aside>
      <div className="ms-main">
        {!active ? <div className="small muted" style={{ padding: 16 }}>{L('ضيف شخص الأول.', 'Add a person first.')}</div> : (
          <>
            <div className="ms-main-head"><span className="avatar avatar-xs">{(active.name || '?').charAt(0)}</span>{active.name}</div>
            <Thread messages={active.messages || []} lang={lang} me={L('أنا', 'Me')} />
            <Composer lang={lang} placeholder={L('اكتب رسالة…', 'Write a message…')}
              onSend={(text) => update(d => {
                const dm = (d.dms || []).find(x => x.id === active.id);
                if (dm) dm.messages = [...(dm.messages || []), { id: uid('msg'), at: nowISO(), mine: true, author: lang === 'ar' ? 'أنا' : 'Me', text }];
              })} />
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- planner */
export function PlannerView({ doc, update, lang, onOpenTask }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const today = todayISO();
  const start = new Date(today + 'T00:00:00');
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d.toISOString().slice(0, 10); });
  const rows = useMemo(() => allListsFlat(doc).flatMap(({ list }) => (list.tasks || []).map(task => ({ task, list }))), [doc]);
  const label = (key) => new Date(key + 'T00:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  const unscheduled = rows.filter(r => !r.task.due && !isClosed(statusOf(r.list, r.task.statusId)));
  return (
    <div className="planner-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('خطة الأسبوع', 'Planner')}</div>
          <div className="page-sub">{L('كل مهام الأسبوع باليوم، واسحب المهمة على يوم تاني لو حبيت.', 'Your week day by day. Drag a task to another day to reschedule.')}</div>
        </div>
      </div>
      <div className="planner-grid">
        {days.map(day => {
          const dayRows = rows.filter(r => r.task.due === day);
          return (
            <div key={day} className={cls('planner-col', day === today && 'is-today')}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/plain');
                const row = rows.find(r => r.task.id === id);
                if (!row) return;
                update(d => {
                  const l = allListsFlat(d).find(x => x.list.id === row.list.id);
                  const tk = l && (l.list.tasks || []).find(x => x.id === id);
                  if (tk) tk.due = day;
                });
              }}>
              <div className="planner-head">{label(day)}</div>
              {dayRows.map(({ task, list }) => (
                <div key={task.id} className="planner-card" draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)}
                  onClick={() => onOpenTask && onOpenTask({ task, list })}>
                  <span className="dot" style={{ background: statusOf(list, task.statusId).color }} />
                  <span className="truncate">{task.title}</span>
                </div>
              ))}
              {!dayRows.length && <div className="tiny muted planner-empty">{L('فاضي', 'Free')}</div>}
            </div>
          );
        })}
      </div>
      <div className="planner-unscheduled">
        <div className="planner-head">{L('بدون تاريخ', 'Unscheduled')} · {unscheduled.length}</div>
        {unscheduled.slice(0, 12).map(({ task, list }) => (
          <div key={task.id} className="planner-card" draggable
            onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)}
            onClick={() => onOpenTask && onOpenTask({ task, list })}>
            <span className="dot" style={{ background: statusOf(list, task.statusId).color }} />
            <span className="truncate">{task.title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- local assistant */
export function AiView({ doc, lang, prefill, onConsumePrefill }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [q, setQ] = useState('');
  const [log, setLog] = useState([]);
  const today = todayISO();
  const rows = allListsFlat(doc).flatMap(({ space, list }) => (list.tasks || []).map(task => ({ task, list, space })));

  const answer = (question) => {
    const text = question.trim();
    const t = text.toLowerCase();
    const open = rows.filter(r => !isClosed(statusOf(r.list, r.task.statusId)));
    const late = open.filter(r => r.task.due && r.task.due < today);
    const dueToday = open.filter(r => r.task.due === today);
    const tracked = rows.reduce((n, r) => n + totalTracked(r.task), 0);
    const weekStart = new Date(today + 'T00:00:00');
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekTracked = rows.reduce((n, r) => n + (r.task.timeEntries || []).reduce((m, en) => (new Date(en.start) >= weekStart ? m + (en.secs || 0) : m), 0), 0);
    if (/متأخر|late|overdue/.test(t)) {
      return late.length
        ? L(`عندك ${late.length} مهمة متأخرة:\n`, `You have ${late.length} overdue tasks:\n`) + late.slice(0, 8).map(r => '· ' + r.task.title + ' (' + fmtDate(r.task.due, lang) + ' · ' + r.list.name + ')').join('\n')
        : L('مفيش مهام متأخرة.', 'No overdue tasks.');
    }
    if (/النهارده|today/.test(t)) {
      return dueToday.length
        ? L(`مستحق النهارده ${dueToday.length}:\n`, `${dueToday.length} due today:\n`) + dueToday.slice(0, 10).map(r => '· ' + r.task.title + ' · ' + r.list.name).join('\n')
        : L('مفيش حاجة مستحقة النهارده.', 'Nothing due today.');
    }
    if (/وقت|ساعات|time|hours/.test(t)) {
      return L(`إجمالي الوقت المتسجل ${Math.round(tracked / 60)} دقيقة، منهم ${Math.round(weekTracked / 60)} دقيقة الأسبوع ده، على ${rows.filter(r => totalTracked(r.task) > 0).length} مهمة.`,
        `Tracked ${Math.round(tracked / 60)} minutes in total, ${Math.round(weekTracked / 60)} of them this week, across ${rows.filter(r => totalTracked(r.task) > 0).length} tasks.`);
    }
    if (/مساح|space/.test(t)) {
      return (doc.spaces || []).map(sp => {
        const own = rows.filter(r => r.space && r.space.id === sp.id);
        return '· ' + sp.name + ': ' + own.filter(r => !isClosed(statusOf(r.list, r.task.statusId))).length + L(' مفتوحة', ' open') + ' · ' + own.length + L(' إجمالي', ' total');
      }).join('\n');
    }
    if (/مهام فرعية|subtask/.test(t)) {
      const parents = rows.filter(r => (r.list.tasks || []).some(x => x.parentId === r.task.id));
      return parents.length
        ? L('مهام فيها مهام فرعية:\n', 'Tasks with subtasks:\n') + parents.slice(0, 10).map(r => {
          const kids = (r.list.tasks || []).filter(x => x.parentId === r.task.id);
          const done = kids.filter(k => isClosed(statusOf(r.list, k.statusId))).length;
          return '· ' + r.task.title + ' — ' + done + '/' + kids.length;
        }).join('\n')
        : L('مفيش مهام فرعية لسه.', 'No subtasks yet.');
    }
    if (/اعتمادي|depend/.test(t)) {
      const withDeps = rows.filter(r => (r.task.deps || []).length);
      return withDeps.length
        ? L('مهام لها اعتماديات:\n', 'Tasks with dependencies:\n') + withDeps.slice(0, 10).map(r => '· ' + r.task.title + ' (' + r.task.deps.length + ')').join('\n')
        : L('مفيش اعتماديات مسجلة.', 'No dependencies recorded.');
    }
    if (/أولوية|priority|مهم/.test(t)) {
      const urgent = open.filter(r => r.task.priority === 'urgent' || r.task.priority === 'high');
      return urgent.length ? L('الأهم دلوقتي:\n', 'Most important now:\n') + urgent.slice(0, 8).map(r => '· ' + r.task.title + ' · ' + r.list.name).join('\n') : L('مفيش حاجة بأولوية عالية.', 'Nothing high priority.');
    }
    if (/اتعمل|انجز|done|completed/.test(t)) {
      const done = rows.filter(r => r.task.closedAt && String(r.task.closedAt).slice(0, 10) === today);
      return done.length ? L('خلصت النهارده:\n', 'Completed today:\n') + done.map(r => '· ' + r.task.title).join('\n') : L('لسه مفيش مهام اتقفلت النهارده.', 'Nothing closed today yet.');
    }
    const list = open.filter(r => (r.task.title || '').toLowerCase().includes(t) && t.length > 2);
    if (list.length) {
      return L('لقيت ', 'Found ') + list.length + L(':\n', ':\n') + list.slice(0, 10).map(r => '· ' + r.task.title + ' · ' + r.space.name + ' › ' + r.list.name + (r.task.due ? ' · ' + fmtDate(r.task.due, lang) : '')).join('\n');
    }
    return L(`عندك ${open.length} مهمة مفتوحة، ${late.length} متأخرة، ${dueToday.length} مستحقة النهارده، و${Math.round(tracked / 60)} دقيقة متسجلة. جرّب: "المتأخر"، "النهارده"، "الوقت"، "المساحات"، "الأولوية"، "مهام فرعية"، "اعتماديات"، أو اكتب جزء من اسم مهمة.`,
      `You have ${open.length} open tasks, ${late.length} overdue, ${dueToday.length} due today and ${Math.round(tracked / 60)} tracked minutes. Try: "overdue", "today", "time", "spaces", "priority", "subtasks", "dependencies", or part of a task name.`);
  };

  const ask = (text) => {
    if (!text.trim()) return;
    setLog(l => [...l, { id: uid('a'), q: text, a: answer(text) }]);
    setQ('');
  };

  React.useEffect(() => {
    if (prefill) {
      ask(prefill);
      onConsumePrefill && onConsumePrefill();
    }
  }, [prefill]);

  return (
    <div className="ai-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('المساعد المحلي', 'Local assistant')}</div>
          <div className="page-sub">{L('بيجاوب من بياناتك على الجهاز بقواعد واضحة — مفيش نموذج ذكاء اصطناعي ومفيش إنترنت، وكل رقم هنا محسوب من مهامك فعلاً.', 'Answers from your own on-device data with plain rules — no AI model, no internet, and every number is computed from your real tasks.')}</div>
        </div>
      </div>
      <div className="ai-prompts">
        {[L('المتأخر', 'Overdue'), L('النهارده', 'Today'), L('الوقت', 'Time'), L('المساحات', 'Spaces'), L('الأولوية', 'Priority'), L('مهام فرعية', 'Subtasks'), L('اعتماديات', 'Dependencies'), L('خلصت النهارده', 'Completed today')].map(p => (
          <button key={p} className="ai-prompt" onClick={() => ask(p)}>{p}</button>
        ))}
      </div>
      <div className="ai-log">
        {!log.length && <div className="small muted">{L('اسأل أي حاجة عن شغلك.', 'Ask anything about your work.')}</div>}
        {log.map(item => (
          <div key={item.id} className="ai-item">
            <div className="ai-q">{item.q}</div>
            <div className="ai-a">{item.a}</div>
          </div>
        ))}
      </div>
      <Composer lang={lang} placeholder={L('اسأل عن مهامك…', 'Ask about your tasks…')} onSend={ask} />
    </div>
  );
}

/* ---------------------------------------------------------------- teams */
export function TeamsView({ doc, update, lang }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const team = doc.team || [];
  const [name, setName] = useState('');
  const [role, setRole] = useState('member');
  const add = () => {
    if (!name.trim()) return;
    update(d => { d.team = [...(d.team || []), { id: uid('tm'), name: name.trim(), role, joinedAt: nowISO() }]; });
    setName('');
  };
  return (
    <div className="team-wrap">
      <div className="page-head">
        <div>
          <div className="page-title">{L('الفريق', 'Teams')}</div>
          <div className="page-sub">{L('أعضاء الفريق وأدوارهم. الأعضاء هنا بيظهروا في خانة المسؤول.', 'Team members and roles. Members show up as assignees.')}</div>
        </div>
      </div>
      <div className="team-add">
        <input className="input input-sm grow" placeholder={L('اسم العضو', 'Member name')} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} />
        <select className="select input-sm" value={role} onChange={e => setRole(e.target.value)}>
          <option value="owner">{L('مالك', 'Owner')}</option>
          <option value="admin">{L('أدمن', 'Admin')}</option>
          <option value="member">{L('عضو', 'Member')}</option>
          <option value="guest">{L('ضيف', 'Guest')}</option>
        </select>
        <button className="btn btn-primary btn-sm" onClick={add}><Icon name="plus" size={14} />{L('إضافة', 'Add')}</button>
      </div>
      <div className="team-list">
        {!team.length && <div className="small muted" style={{ padding: 12 }}>{L('مفيش أعضاء لسه.', 'No members yet.')}</div>}
        {team.map(m => (
          <div key={m.id} className="team-row">
            <span className="avatar avatar-xs">{(m.name || '?').charAt(0)}</span>
            <span className="grow truncate">{m.name}</span>
            <span className="tag">{m.role}</span>
            <button className="icon-btn" onClick={() => update(d => { d.team = (d.team || []).filter(x => x.id !== m.id); })}><Icon name="trash" size={13} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
