import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFlowDoc, downloadJSON, readJSONFile, fmtDate, todayISO } from '../shared/store';
import { makeT } from '../shared/i18n';
import {
  Icon, cls, I18nProvider, useTheme, useLang, useToasts, useConfirm, useMenu,
  CommandPalette, Modal, EmptyState, ThemeToggle, LangToggle, Checkbox,
} from '../shared/ui';
import { useDnd } from '../shared/dnd';
import { seedSpace, findList, allLists, newTask, newList, statusOf, isClosed, taskDueState, SPACE_COLORS, STATUS_COLORS, PRIORITIES, GROUP_ORDER, spawnNextOccurrence } from './seed';
import { GoalsView, FormsView } from './productivity';
import { DocsView, migrateDocs } from './wiki';
import { ListView, BoardView, CalendarView } from './Views';
import { GanttView, TimelineView } from './gantt';
import { DashboardView } from './dashboard';
import { AllTasksView } from './alltasks';
import { TimesheetView } from './timesheet';
import { BackupModal, saveSnapshot, getToken, gistPull, gistPush } from './backup';
import { IntegrationsModal, ShareModal } from './calemail';
import { AutomationsModal, runRules, runDueRules } from './automation';
import { migrateSubtasks, addSubtask, syncParentStatus, shiftDependents, seedDependentDates, childIds, findTaskEverywhere, daysBetween } from './tasks';
import { TableView, NotifPanel, ArchiveView, InboxView, ActivityView, TemplatePicker, FieldsDrawer, askNotifyPermission } from './extras';
import { CU_THEMES, CU_LOCATION_COLORS, SPACE_ICONS, DEFAULT_THEME, applyTheme, resolveAppearance, themeName } from './themes';
import TaskPanel from './TaskPanel';
import QuickCreate from './QuickCreate';
import { ChatView, ChannelsView, DmView, PlannerView, AiView, TeamsView } from './collab';

export default function SpaceApp() {
  const [theme, setTheme] = useTheme();
  const [lang, setLang] = useLang();
  const t = useMemo(() => makeT(lang), [lang]);
  const { doc, ready, update, replace, undo, redo, canUndo, canRedo } = useFlowDoc('flowspace-v1', seedSpace);
  const [sel, setSel] = useState({ type: 'home', listId: null });
  const [view, setView] = useState(() => localStorage.getItem('cu-view') || 'list');
  const [groupBy, setGroupBy] = useState('status');
  const [sortBy, setSortBy] = useState('due');
  const [hideDone, setHideDone] = useState(false);
  const [prioFilter, setPrioFilter] = useState(null);
  const [openTaskId, setOpenTaskId] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newTaskDraft, setNewTaskDraft] = useState(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [tplDialog, setTplDialog] = useState(null);   // { spaceId, folderId }
  const [railCollapsed, setRailCollapsed] = useState(() => localStorage.getItem('cu-rail') === '1');
  const [bannerHidden, setBannerHidden] = useState(() => localStorage.getItem('cu-banner') === '1' || Number(localStorage.getItem('cu-banner-snooze') || 0) > Date.now());
  const [installEvt, setInstallEvt] = useState(null);
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvt(e); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  const installApp = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    try {
      const choice = await installEvt.userChoice;
      toasts.push(choice && choice.outcome === 'accepted'
        ? (lang === 'ar' ? 'اتثبت Flowspace على جهازك' : 'Flowspace is installed')
        : (lang === 'ar' ? 'اتلغى التثبيت' : 'Install cancelled'));
    } catch (e) {}
    setInstallEvt(null);
  };
  const [collapsed, setCollapsed] = useState({});
  const [nameDialog, setNameDialog] = useState(null);
  const [statusDialog, setStatusDialog] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [integOpen, setIntegOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [assistantQ, setAssistantQ] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [spaceDialog, setSpaceDialog] = useState(null);   // space id whose colour & icon is open
  const [themeColor, setThemeColor] = useState(() => localStorage.getItem('cu-theme-color') || DEFAULT_THEME);
  const [appearance, setAppearance] = useState(() => localStorage.getItem('cu-appearance') || 'light');
  const fileRef = useRef(null);
  const dnd = useDnd();
  const toasts = useToasts();
  const confirm = useConfirm();
  const menu = useMenu();

  useEffect(() => { localStorage.setItem('cu-view', view); }, [view]);

  /* one-time migrations: legacy subtask rows become real tasks, plain doc bodies become blocks */
  useEffect(() => {
    if (!doc) return;
    const legacyKids = (doc.spaces || []).some(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].some(l => (l.tasks || []).some(x => Array.isArray(x.subtasks) && x.subtasks.length)));
    const legacyDocs = (doc.docs || []).some(x => !Array.isArray(x.blocks));
    if (!legacyKids && !legacyDocs) return;
    update(d => { migrateSubtasks(d); migrateDocs(d); }, { noHistory: true });
  }, [doc]);

  /* automatic snapshots + optional gist sync + due-date automations */
  const lastSnap = useRef(0);
  useEffect(() => {
    if (!doc) return;
    const auto = (doc.settings && doc.settings.autoBackup) || { enabled: true, minutes: 15 };
    if (auto.enabled === false) return;
    const every = Math.max(1, Number(auto.minutes) || 15) * 60000;
    const now = Date.now();
    if (now - lastSnap.current < every) return;
    lastSnap.current = now;
    saveSnapshot(doc, 'auto');
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const tick = () => {
      update(d => {
        const fired = runDueRules(d, lang);
        if (fired.length) {
          d.notifs = [{ id: 'n-' + Math.random().toString(36).slice(2, 9), text: (lang === 'ar' ? 'أتمتة الاستحقاق اشتغلت على ' : 'Due-date automation ran on ') + fired.length + (lang === 'ar' ? ' مهمة' : ' tasks'), at: new Date().toISOString(), read: false }, ...(d.notifs || [])].slice(0, 60);
        }
      }, { noHistory: true });
    };
    const iv = setInterval(tick, 60000);
    tick();
    return () => clearInterval(iv);
  }, [doc && doc.automations, lang]);

  useEffect(() => {
    if (!doc || !(doc.settings && doc.settings.gistAuto)) return;
    const token = getToken();
    const gistId = doc.settings.gistId;
    if (!token || !gistId) return;
    let alive = true;
    const run = async () => {
      try {
        const remote = await gistPull(token, gistId);
        if (!alive) return;
        const localAt = new Date(doc.updatedAt || 0).getTime();
        const remoteAt = new Date(remote.savedAt || 0).getTime();
        if (remoteAt > localAt + 2000) {
          await saveSnapshot(doc, 'before-auto-merge');
          replace(remote.doc);
          toasts.push(lang === 'ar' ? 'اتزامنت من الـGist' : 'Synced from the Gist');
        } else if (localAt > remoteAt + 2000) {
          await saveSnapshot(doc, 'before-auto-push');
          await gistPush(token, gistId, doc);
          update(d => { d.settings = { ...(d.settings || {}), lastSyncAt: new Date().toISOString() }; }, { noHistory: true });
        }
      } catch (e) { /* offline or token issue — the manual button reports it */ }
    };
    const iv = setInterval(run, 5 * 60000);
    return () => { alive = false; clearInterval(iv); };
  }, [doc && doc.settings && doc.settings.gistAuto, doc && doc.settings && doc.settings.gistId]);

  /* ClickUp's Light / Dark / Auto setting plus its ten workspace theme colours. */
  useEffect(() => {
    localStorage.setItem('cu-theme-color', themeColor);
    applyTheme(themeColor, theme);
  }, [themeColor, theme]);
  useEffect(() => {
    localStorage.setItem('cu-appearance', appearance);
    const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const sync = () => {
      const resolved = resolveAppearance(appearance, mq ? mq.matches : false);
      setTheme(resolved);
    };
    sync();
    if (appearance === 'auto' && mq) {
      if (mq.addEventListener) mq.addEventListener('change', sync);
      return () => { if (mq.removeEventListener) mq.removeEventListener('change', sync); };
    }
  }, [appearance, setTheme]);
  useEffect(() => { localStorage.setItem('cu-rail', railCollapsed ? '1' : '0'); }, [railCollapsed]);

  useEffect(() => {
    if (!doc) return;
    const allListsFlat = (d) => (d.spaces || []).flatMap(sp => [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])]);
    const tick = () => {
      const now = new Date().toISOString().slice(0, 16);
      const fired = [];
      allListsFlat(doc).forEach(l => (l.tasks || []).forEach(tk => {
        if (tk.remindAt && !tk.reminded && tk.remindAt <= now) fired.push({ listId: l.id, taskId: tk.id, title: tk.title, listName: l.name });
      }));
      if (!fired.length) return;
      update(d => {
        d.notifs = d.notifs || [];
        fired.forEach(f => {
          const l = allListsFlat(d).find(x => x.id === f.listId);
          const tk = l && (l.tasks || []).find(x => x.id === f.taskId);
          if (!tk || !tk.remindAt || tk.reminded) return;
          tk.reminded = true;
          d.notifs.unshift({
            id: 'n-' + Math.random().toString(36).slice(2, 9),
            kind: 'reminder', taskId: f.taskId, listId: f.listId,
            text: (lang === 'ar' ? 'تذكير: ' : 'Reminder: ') + f.title,
            at: new Date().toISOString(), read: false,
          });
        });
      });
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        fired.forEach(f => {
          try {
            const n = new Notification(lang === 'ar' ? 'تذكير: ' + f.title : 'Reminder: ' + f.title, {
              body: (lang === 'ar' ? 'القائمة: ' : 'List: ') + (f.listName || ''), icon: './icon-192.png', tag: 'fs-' + f.taskId, lang,
            });
            n.onclick = () => { window.focus(); n.close(); };
          } catch (e) { /* notification not available */ }
        });
      }
    };
    tick();
    const iv = setInterval(tick, 60000);
    return () => clearInterval(iv);
  }, [doc, lang]);

  const entry = sel.type === 'list' && doc ? findList(doc, sel.listId) : null;
  const list = entry?.list || null;

  /* ---------------- ops ---------------- */
  const nextKey = (d) => { d.counter = (d.counter || 0) + 1; return 'CU-' + d.counter; };

  const addTask = (listId, title, statusId, extra) => {
    if (!title || !title.trim()) return null;
    const e0 = findList(doc, listId);
    if (!e0) return null;
    const task = newTask(title.trim(), statusId || e0.list.statuses[0].id, 'CU-' + ((doc.counter || 0) + 1), extra || {});
    task.statusLog = [{ statusId: task.statusId, at: task.createdAt }];
    update(d => {
      const e = findList(d, listId);
      if (!e) return;
      d.counter = (d.counter || 0) + 1;
      e.list.tasks.unshift({ ...task });
      runRules(d, { type: 'added', taskId: task.id, listId }, { lang });
    });
    return task;
  };
  const patchTask = (taskId, patch, opts = {}) => update(d => {
    const found = findTaskEverywhere(d, taskId);
    if (!found) return;
    if (patch.__remove) {
      found.list.tasks = (found.list.tasks || []).filter(x => x.id !== taskId && x.parentId !== taskId);
      if (found.task.parentId) syncParentStatus(d, found.list.id, found.task.parentId);
      return;
    }
    const ownerList = found.list;
    const task = found.task;
    const prevStatus = task.statusId;
    const prevDue = task.due;
    const prevComments = (task.comments || []).length;
    const wasClosed = !!task.closedAt;
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    if (patch.statusId && patch.statusId !== prevStatus) {
      const st = statusOf(ownerList, patch.statusId);
      const closedNow = isClosed(st);
      if (closedNow) { if (!task.closedAt) task.closedAt = new Date().toISOString(); }
      else task.closedAt = null;
      task.statusLog = [...(task.statusLog || []), { statusId: patch.statusId, at: new Date().toISOString() }];
      runRules(d, { type: 'status', taskId, listId: ownerList.id, statusId: patch.statusId }, { lang });
      /* ClickUp behaviour: finishing a repeating task drops the next occurrence into the same list. */
      if (closedNow && !wasClosed && task.recurrence) {
        const next = spawnNextOccurrence(d, ownerList.id, task);
        if (next) pushNotif(d, (lang === 'ar' ? 'اتعملت النسخة الجديدة من «' : 'Next occurrence created for «') + task.title + '» · ' + (next.due || ''));
      }
      /* a dependent with no dates gets scheduled after this one, and a parent follows its subtasks */
      seedDependentDates(d, taskId);
      if (task.parentId) syncParentStatus(d, ownerList.id, task.parentId);
    }
    if (patch.due !== undefined && patch.due !== prevDue) {
      const delta = opts.deltaDays !== undefined ? Number(opts.deltaDays) : daysBetween(prevDue, patch.due);
      if (delta) {
        const moved = shiftDependents(d, taskId, delta);
        if (moved) pushNotif(d, (lang === 'ar' ? 'اتعادت جدولة ' : 'Rescheduled ') + moved + (lang === 'ar' ? ' مهمة معتمدة على «' : ' dependent task(s) on «') + task.title + '»');
      }
    }
    if (patch.comments && patch.comments.length > prevComments) runRules(d, { type: 'comment', taskId, listId: ownerList.id }, { lang });
    if (opts.noHistory !== true) runRules(d, { type: 'updated', taskId, listId: ownerList.id }, { lang });
    if (patch.parentId) syncParentStatus(d, ownerList.id, patch.parentId);
  }, opts);

  const pushNotif = (d, text) => {
    d.notifs = [{ id: 'n-' + Math.random().toString(36).slice(2, 9), text, at: new Date().toISOString(), read: false }, ...(d.notifs || [])].slice(0, 60);
  };

  const runAutomations = (d, task, statusId, listId) => {
    /* kept for older callers; the engine lives in automation.jsx now */
    runRules(d, { type: 'status', taskId: task.id, listId, statusId }, { lang });
  };
  const deleteTask = async (task) => {
    const ok = await confirm.ask({ title: t('confirm_delete_task'), body: task.title, confirmText: t('yes_delete'), cancelText: t('cancel') });
    if (!ok) return;
    update(d => { const e = findList(d, list.id); e.list.tasks = e.list.tasks.filter(x => x.id !== task.id); });
    setOpenTaskId(null);
  };

  const addSpace = (name, color) => {
    const space = { id: 'sp-' + Math.random().toString(36).slice(2, 9), name, color: color || SPACE_COLORS[0], folders: [], lists: [newList(lang === 'ar' ? 'قايمة أولى' : 'First list')] };
    update(d => { d.spaces.push(space); });
    setSel({ type: 'list', listId: space.lists[0].id });
  };
  const addFolder = (spaceId, name) => update(d => {
    const s = d.spaces.find(x => x.id === spaceId);
    s.folders.push({ id: 'f-' + Math.random().toString(36).slice(2, 9), name, lists: [newList(lang === 'ar' ? 'قايمة أولى' : 'First list')] });
  });
  const addListTo = (spaceId, folderId, name) => {
    const nl = newList(name);
    update(d => {
      const s = d.spaces.find(x => x.id === spaceId);
      if (folderId) { const f = s.folders.find(x => x.id === folderId); f.lists.push(nl); }
      else s.lists.push(nl);
    });
    setSel({ type: 'list', listId: nl.id });
  };
  const addListFromTemplate = (spaceId, folderId, tpl) => {
    const src = tpl.list || {};
    const idMap = {};
    const statuses = (src.statuses || []).map(st => { const nid = 'st-' + Math.random().toString(36).slice(2, 7); idMap[st.id] = nid; return { ...st, id: nid }; });
    const nl = {
      ...JSON.parse(JSON.stringify(src)),
      id: 'l-' + Math.random().toString(36).slice(2, 9),
      name: tpl.name,
      statuses: statuses.length ? statuses : undefined,
      tasks: [],
    };
    if (!nl.statuses) delete nl.statuses;
    update(d => {
      const sp = d.spaces.find(x => x.id === spaceId);
      if (!sp) return;
      if (folderId) { const f = sp.folders.find(x => x.id === folderId); f.lists.push(nl); }
      else sp.lists.push(nl);
    });
    setSel({ type: 'list', listId: nl.id });
    toasts.push(lang === 'ar' ? 'اتعملت قايمة من القالب' : 'List created from template');
  };
  const deleteSpace = async (space) => {
    const ok = await confirm.ask({ title: t('confirm_delete_space'), body: space.name, confirmText: t('yes_delete'), cancelText: t('cancel') });
    if (!ok) return;
    update(d => { d.spaces = d.spaces.filter(x => x.id !== space.id); });
    setSel({ type: 'home', listId: null });
  };
  const deleteFolder = async (space, folder) => {
    const ok = await confirm.ask({ title: t('confirm_delete_folder'), body: folder.name, confirmText: t('yes_delete'), cancelText: t('cancel') });
    if (!ok) return;
    update(d => { const s = d.spaces.find(x => x.id === space.id); s.folders = s.folders.filter(f => f.id !== folder.id); });
  };
  const deleteList = async (l) => {
    const ok = await confirm.ask({ title: t('confirm_delete_list2'), body: l.name, confirmText: t('yes_delete'), cancelText: t('cancel') });
    if (!ok) return;
    update(d => {
      d.spaces.forEach(s => {
        s.lists = s.lists.filter(x => x.id !== l.id);
        s.folders.forEach(f => { f.lists = f.lists.filter(x => x.id !== l.id); });
      });
    });
    setSel({ type: 'home', listId: null });
  };

  const askName = (title, value, onSubmit) => setNameDialog({ title, value, onSubmit });

  /* ---------------- archive + saved views ---------------- */
  const archiveTask = (task, l) => update(d => {
    const ref = findList(d, l.id);
    if (!ref) return;
    const i = ref.list.tasks.findIndex(x => x.id === task.id);
    if (i < 0) return;
    const [moved] = ref.list.tasks.splice(i, 1);
    d.archive = [{ id: 'ar-' + Math.random().toString(36).slice(2, 8), kind: 'task', at: new Date().toISOString(), task: moved, listId: l.id, listName: l.name }, ...(d.archive || [])];
  });
  const archiveList = (space, l) => update(d => {
    const sp = (d.spaces || []).find(x => x.id === space.id);
    if (!sp) return;
    let removed = null, folderId = null;
    const idx = (sp.lists || []).findIndex(x => x.id === l.id);
    if (idx >= 0) { removed = sp.lists.splice(idx, 1)[0]; }
    else {
      (sp.folders || []).forEach(f => {
        const j = (f.lists || []).findIndex(x => x.id === l.id);
        if (j >= 0) { removed = f.lists.splice(j, 1)[0]; folderId = f.id; }
      });
    }
    if (!removed) return;
    d.archive = [{ id: 'ar-' + Math.random().toString(36).slice(2, 8), kind: 'list', at: new Date().toISOString(), list: removed, spaceId: space.id, spaceName: space.name, folderId }, ...(d.archive || [])];
  });
  const savedViews = (doc && doc.savedViews && list) ? (doc.savedViews[list.id] || []) : [];
  const currentView = { groupBy, sortBy, prioFilter, hideDone };
  const applyView = (v) => { setGroupBy(v.groupBy); setSortBy(v.sortBy); setPrioFilter(v.prioFilter); setHideDone(!!v.hideDone); };
  const saveView = (name) => update(d => {
    d.savedViews = d.savedViews || {};
    const arr = d.savedViews[list.id] || [];
    d.savedViews[list.id] = [...arr, { id: 'sv-' + Math.random().toString(36).slice(2, 8), name, ...currentView }];
  });

  /* ---------------- keyboard ---------------- */
  useEffect(() => {
    const onKey = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(v => !v); return; }
      if (typing) return;
      if (meta && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (meta && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
      if (e.key === '?') { setHelpOpen(true); return; }
      if (e.key.toLowerCase() === 'n' && !meta && list) {
        e.preventDefault();
        const created = addTask(list.id, lang === 'ar' ? 'مهمة جديدة' : 'New task', list.statuses[0].id);
        if (created) setOpenTaskId(created.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list, undo, redo, lang]);

  /* ---------------- palette ---------------- */
  const paletteItems = useMemo(() => {
    if (!doc) return [];
    const items = [];
    allLists(doc).forEach(({ space, folder, list: l }) => {
      items.push({ id: l.id, label: l.name, hint: folder ? `${space.name} · ${folder.name}` : space.name, icon: 'list', run: () => setSel({ type: 'list', listId: l.id }) });
      l.tasks.forEach(task => {
        const st = statusOf(l, task.statusId);
        const tags = ['list:' + l.name, 'space:' + space.name, 'status:' + ((st && (st.name[lang] || st.name.ar)) || '')];
        if (task.priority) tags.push('priority:' + task.priority);
        if (task.assignee) tags.push('assignee:' + task.assignee);
        (task.tags || []).forEach(tg => tags.push('tag:' + tg));
        if (task.due) {
          const today = new Date().toISOString().slice(0, 10);
          tags.push('due:' + task.due);
          if (task.due < today) tags.push('due:overdue');
          if (task.due === today) tags.push('due:today');
          if (task.due > today) tags.push('due:upcoming');
        }
        items.push({
          id: task.id, label: task.title || '—', hint: l.name, icon: 'check', tags,
          run: () => { setSel({ type: 'list', listId: l.id }); setOpenTaskId(task.id); },
        });
        (task.comments || []).forEach(c => {
          const txt = String(c.text || '').trim();
          if (!txt) return;
          items.push({
            id: task.id + ':' + c.id, label: txt.slice(0, 90), hint: (lang === 'ar' ? 'تعليق في: ' : 'Comment on: ') + (task.title || ''), icon: 'comment',
            tags: ['comment', 'list:' + l.name], run: () => { setSel({ type: 'list', listId: l.id }); setOpenTaskId(task.id); },
          });
        });
        if (task.desc && String(task.desc).trim()) {
          items.push({
            id: task.id + ':desc', label: (lang === 'ar' ? 'وصف: ' : 'Description: ') + String(task.desc).slice(0, 70), hint: task.title || '', icon: 'file',
            tags: ['desc', 'list:' + l.name], run: () => { setSel({ type: 'list', listId: l.id }); setOpenTaskId(task.id); },
          });
        }
      });
    });
    (doc.docs || []).forEach(dc => items.push({
      id: 'doc-' + dc.id, label: dc.title || dc.name || '—', hint: lang === 'ar' ? 'مستند' : 'Doc', icon: 'file',
      tags: ['doc'], run: () => setSel({ type: 'docs', listId: null }),
    }));
    return items;
  }, [doc]);

  const onImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = await readJSONFile(file);
      if (data && Array.isArray(data.boards) && !Array.isArray(data.spaces)) {
        // Trello JSON -> Flowspace
        const spaces = data.boards.map(b => {
          const sp = { id: 'sp-' + Math.random().toString(36).slice(2, 8), name: b.name || b.title || 'Imported', color: SPACE_COLORS[0], folders: [], lists: [] };
          sp.lists = (b.lists || []).map((l, i) => {
            const nl = newList(l.name || ('List ' + (i + 1)));
            nl.tasks = (l.cards || []).map((c, j) => newTask(c.name || c.title || '', nl.statuses[0].id, 'CU-' + (j + 1), {
              desc: c.desc || '', due: c.due ? String(c.due).slice(0, 10) : null,
              tags: (c.labels || []).map(x => (typeof x === 'string' ? x : x.name || x.title || '')).filter(Boolean),
            }));
            return nl;
          });
          if (!sp.lists.length) sp.lists = [newList(lang === 'ar' ? 'قايمة أولى' : 'First list')];
          return sp;
        });
        update(d => { d.spaces = [...spaces, ...(d.spaces || [])]; d.counter = (d.counter || 0) + spaces.reduce((n, sp) => n + sp.lists.reduce((m, l) => m + l.tasks.length, 0), 0); });
        setSel({ type: 'list', listId: spaces[0].lists[0].id });
        toasts.push(t('import_done'));
        return;
      }
      if (!data || !Array.isArray(data.spaces)) throw new Error('bad');
      replace(data);
      setSel({ type: 'home', listId: null });
      toasts.push(t('import_done'));
    } catch (err) { toasts.push(t('import_failed')); }
  };

  if (!ready || !doc) return <div className="app"><div className="empty"><div className="empty-title">{t('loading')}</div></div></div>;

  const openTask = openTaskId && list ? list.tasks.find(x => x.id === openTaskId) : null;

  const stats = (() => {
    const today = todayISO();
    let open = 0, dueToday = 0, overdue = 0, done = 0;
    allLists(doc).forEach(({ list: l }) => l.tasks.forEach(task => {
      const st = statusOf(l, task.statusId);
      if (isClosed(st)) { done++; return; }
      open++;
      if (task.due === today) dueToday++;
      if (task.due && task.due < today) overdue++;
    }));
    return { open, dueToday, overdue, done };
  })();

  const homeSections = (() => {
    const today = todayISO();
    const rows = [];
    allLists(doc).forEach(({ space, folder, list: l }) => l.tasks.forEach(task => {
      const st = statusOf(l, task.statusId);
      if (isClosed(st)) return;
      rows.push({ task, list: l, space, folder, state: taskDueState(task, l) });
    }));
    const byDate = (a, b) => (a.task.due || '9999') < (b.task.due || '9999') ? -1 : 1;
    return {
      overdue: rows.filter(r => r.state === 'overdue').sort(byDate),
      today: rows.filter(r => r.task.due === today).sort(byDate),
      upcoming: rows.filter(r => r.task.due && r.task.due > today).sort(byDate).slice(0, 8),
    };
  })();

  const openFromHome = (row) => { setSel({ type: 'list', listId: row.list.id }); setOpenTaskId(row.task.id); };

  return (
    <I18nProvider lang={lang} setLang={setLang} t={t}>
      <div className="app">
        <header className="appbar">
          <div className="appbar-brand">
            <span className="appbar-logo">F</span>
            <span className="appbar-name">{t('app_space')}</span>
            <Icon name="chevronDown" size={13} />
          </div>
          <div className="appbar-center">
            <button className="appbar-search" onClick={() => setPaletteOpen(true)}>
              <Icon name="search" size={15} />
              <span className="appbar-search-text">{t('search_all')}</span>
              <span className="kbd">Ctrl K</span>
            </button>
            <button className="appbar-ask" onClick={() => setPaletteOpen(true)}>
              <span>{lang === 'ar' ? 'اسأل عن أي حاجة' : 'Ask anything'}</span><span className="appbar-ask-spark">✦</span>
            </button>
          </div>
          <div className="topbar-spacer" />
          <button className="icon-btn appbar-icon" title={lang === 'ar' ? 'صندوق الوارد' : 'Inbox'} onClick={() => { setSel({ type: 'inbox', listId: null }); }}>
            <Icon name="inbox" />
          </button>
          <button className="icon-btn appbar-icon" title={lang === 'ar' ? 'التقويم' : 'Calendar'} onClick={() => { const e2 = allLists(doc)[0]; if (e2) { setSel({ type: 'list', listId: e2.list.id }); setView('calendar'); } }}>
            <Icon name="calendar" />
          </button>
          <button className="icon-btn appbar-icon" title={lang === 'ar' ? 'المستندات' : 'Docs'} onClick={() => setSel({ type: 'docs', listId: null })}>
            <Icon name="file" />
          </button>
          <button className="icon-btn appbar-icon" title={lang === 'ar' ? 'التكاملات والمزامنة' : 'Integrations and sync'} onClick={() => setIntegOpen(true)}>
            <Icon name="repeat" />
          </button>
          <ThemeToggle theme={theme} setTheme={setTheme} lang={lang} />
          <LangToggle lang={lang} setLang={setLang} />
          {installEvt && (
            <button className="icon-btn appbar-icon install-btn" title={lang === 'ar' ? 'ثبّت التطبيق' : 'Install app'} onClick={installApp}>
              <Icon name="download" />
            </button>
          )}
          <button className="icon-btn appbar-icon bell" title={lang === 'ar' ? 'الإشعارات' : 'Notifications'} onClick={() => setNotifOpen(true)}>
            <Icon name="bell" />
            {(doc.notifs || []).filter(n => !n.read).length > 0 && <span className="bell-dot">{(doc.notifs || []).filter(n => !n.read).length}</span>}
          </button>
          <button className="appbar-avatar" title={t('themes_title')} onClick={() => setThemesOpen(true)}>{lang === 'ar' ? 'م' : 'M'}</button>
        </header>
        <div className="app-body">
        <aside className={cls('rail', railOpen && 'is-open', railCollapsed && 'is-collapsed')}>
          <div className="rail-head">
            <div className="rail-logo">F</div>
            <div className="grow">
              <div className="rail-title">{t('app_space')}</div>
              <div className="rail-sub">{t('tagline_space')}</div>
            </div>
            <button className="icon-btn only-mobile" onClick={() => setRailOpen(false)}><Icon name="x" /></button>
          </div>
          <div className="rail-scroll">
            <button className={cls('rail-item', sel.type === 'home' && 'is-active')} onClick={() => setSel({ type: 'home', listId: null })}>
              <Icon name="home" />{t('home')}
            </button>
            <button className={cls('rail-item', sel.type === 'inbox' && 'is-active')} onClick={() => { setSel({ type: 'inbox', listId: null }); setRailOpen(false); }}>
              <Icon name="inbox" />{lang === 'ar' ? 'صندوق الوارد' : 'Inbox'}
              {(doc.notifs || []).filter(n => !n.read).length > 0 && <span className="count">{(doc.notifs || []).filter(n => !n.read).length}</span>}
            </button>
            <button className={cls('rail-item', sel.type === 'alltasks' && 'is-active')} onClick={() => { setSel({ type: 'alltasks', listId: null }); setRailOpen(false); }}>
              <Icon name="layers" />{lang === 'ar' ? 'كل المهام' : 'All tasks'}
            </button>
            <button className="rail-item" onClick={() => setPaletteOpen(true)}>
              <Icon name="search" />{t('search')}
              <span className="count"><span className="kbd">Ctrl K</span></span>
            </button>

            <div className="rail-group">
              <div className="rail-label"><span>{lang === 'ar' ? 'محادثات' : 'Chat'}</span></div>
              {[['chat', lang === 'ar' ? 'محادثة' : 'Chat', 'comment'], ['channels', lang === 'ar' ? 'قنوات' : 'Channels', 'layers'], ['dms', lang === 'ar' ? 'رسايل مباشرة' : 'Direct messages', 'inbox']].map(([id, label, icon]) => (
                <button key={id} className={cls('rail-item', sel.type === id && 'is-active')} onClick={() => { setSel({ type: id, listId: null }); setRailOpen(false); }}>
                  <Icon name={icon} />{label}
                </button>
              ))}
            </div>
            <div className="rail-group">
              <div className="rail-label"><span>{lang === 'ar' ? 'تخطيط' : 'Planning'}</span></div>
              {[['planner', lang === 'ar' ? 'خطة الأسبوع' : 'Planner', 'calendar'], ['timeline', lang === 'ar' ? 'تايم لاين' : 'Timeline', 'arrowDown'], ['timesheet', lang === 'ar' ? 'تقرير الوقت' : 'Time report', 'clock'], ['ai', lang === 'ar' ? 'المساعد المحلي' : 'Local assistant', 'sparkle'], ['team', lang === 'ar' ? 'الفريق' : 'Teams', 'users']].map(([id, label, icon]) => (
                <button key={id} className={cls('rail-item', sel.type === id && 'is-active')} onClick={() => { setSel({ type: id, listId: null }); setRailOpen(false); }}>
                  <Icon name={icon} />{label}
                </button>
              ))}
            </div>

            <div className="rail-group">
              <div className="rail-label"><span>{t('workspace')}</span></div>
              {[['docs', t('docs'), 'file', (doc.docs || []).length], ['goals', t('goals'), 'target', (doc.goals || []).length], ['forms', t('forms'), 'form', (doc.forms || []).length], ['activity', lang === 'ar' ? 'سجل النشاط' : 'Activity', 'clock', 0], ['archive', lang === 'ar' ? 'الأرشيف' : 'Archive', 'archive', (doc.archive || []).length]].map(([id, label, icon, count]) => (
                <button key={id} className={cls('rail-item', sel.type === id && 'is-active')}
                  onClick={() => { setSel({ type: id, listId: null }); setRailOpen(false); }}>
                  <Icon name={icon} />{label}
                  {count > 0 && <span className="count">{count}</span>}
                </button>
              ))}
            </div>

            <div className="rail-group">
              <div className="rail-label">
                <span>{t('spaces')}</span>
                <button className="icon-btn" style={{ width: 22, height: 22 }} title={t('add_space')}
                  onClick={() => askName(t('add_space'), '', (v) => addSpace(v, SPACE_COLORS[doc.spaces.length % SPACE_COLORS.length]))}>
                  <Icon name="plus" size={14} />
                </button>
              </div>
              {doc.spaces.map(space => {
                const isOpen = !collapsed[space.id];
                const count = [...space.lists, ...space.folders.flatMap(f => f.lists)].reduce((n, l) => n + l.tasks.filter(x => !isClosed(statusOf(l, x.statusId))).length, 0);
                return (
                  <div key={space.id}>
                    <button className="rail-item"
                      onClick={() => setCollapsed({ ...collapsed, [space.id]: isOpen })}
                      onContextMenu={(e) => menu.open(e, [
                        { label: space.name },
                        { label: t('add_folder'), icon: 'folder', onClick: () => askName(t('add_folder'), '', (v) => addFolder(space.id, v)) },
                        { label: t('add_list'), icon: 'list', onClick: () => askName(t('list_name'), '', (v) => addListTo(space.id, null, v)) },
                        { label: lang === 'ar' ? 'قايمة من قالب' : 'List from template', icon: 'copy', onClick: () => setTplDialog({ spaceId: space.id, folderId: null }) },
                        { label: t('rename'), icon: 'edit', onClick: () => askName(t('space_name'), space.name, (v) => update(d => { d.spaces.find(s => s.id === space.id).name = v; })) },
                        { label: t('space_color_icon'), icon: 'sparkle', onClick: () => setSpaceDialog(space.id) },
                        '-',
                        { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteSpace(space) },
                      ])}>
                      <Icon name="chevron" className={cls('chev', isOpen && 'open')} />
                      {space.icon ? <span className="rail-space-icon">{space.icon}</span>
                        : <span className="rail-space-dot" style={{ background: space.color }} />}
                      <span className="truncate">{space.name}</span>
                      <span className="count">{count || ''}</span>
                    </button>
                    {isOpen && (
                      <div className="rail-nested">
                        {space.folders.map(folder => {
                          const fOpen = !collapsed[folder.id];
                          return (
                            <div key={folder.id}>
                              <button className="rail-item" onClick={() => setCollapsed({ ...collapsed, [folder.id]: fOpen })}
                                onContextMenu={(e) => menu.open(e, [
                                  { label: folder.name },
                                  { label: t('add_list'), icon: 'list', onClick: () => askName(t('list_name'), '', (v) => addListTo(space.id, folder.id, v)) },
                                  { label: t('rename'), icon: 'edit', onClick: () => askName(t('folder_name'), folder.name, (v) => update(d => { d.spaces.find(s => s.id === space.id).folders.find(f => f.id === folder.id).name = v; })) },
                                  '-',
                                  { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteFolder(space, folder) },
                                ])}>
                                <Icon name="chevron" className={cls('chev', fOpen && 'open')} />
                                <Icon name="folder" />
                                <span className="truncate">{folder.name}</span>
                              </button>
                              {fOpen && (
                                <div className="rail-nested">
                                  {folder.lists.map(l => (
                                    <button key={l.id} className={cls('rail-item', sel.listId === l.id && 'is-active')}
                                      onClick={() => { setSel({ type: 'list', listId: l.id }); setRailOpen(false); }}
                                      onContextMenu={(e) => listMenu(e, l)}>
                                      <Icon name="list" />
                                      <span className="truncate">{l.name}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {space.lists.map(l => (
                          <button key={l.id} className={cls('rail-item', sel.listId === l.id && 'is-active')}
                            onClick={() => { setSel({ type: 'list', listId: l.id }); setRailOpen(false); }}
                            onContextMenu={(e) => listMenu(e, l)}>
                            <Icon name="list" />
                            <span className="truncate">{l.name}</span>
                          </button>
                        ))}
                        <button className="rail-item" style={{ color: 'var(--rail-muted)' }}
                          onClick={() => askName(t('list_name'), '', (v) => addListTo(space.id, null, v))}>
                          <Icon name="plus" />{t('new_list')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {doc.spaces.length === 0 && (
                <button className="rail-item" onClick={() => askName(t('add_space'), '', (v) => addSpace(v))}>
                  <Icon name="plus" />{t('add_space')}
                </button>
              )}
            </div>
          </div>
          <div className="rail-foot">
            <button className="icon-btn hide-mobile" title={t('sidebar_toggle')} onClick={() => setRailCollapsed(v => !v)}><Icon name="panel" /></button>
            <div className="grow" />
            <button className="icon-btn" title={t('data')} onClick={(e) => menu.open(e, [
              { label: t('themes_title'), icon: 'sparkle', onClick: () => setThemesOpen(true) },
              { label: t('data') },
              { label: lang === 'ar' ? 'تصدير ClickUp JSON' : 'Export ClickUp JSON', icon: 'download', onClick: () => { downloadJSON(doc, 'clickup-export.json'); toasts.push(t('export_done')); } },
              { label: t('export_json'), icon: 'download', onClick: () => { downloadJSON(doc, 'flowspace-backup.json'); toasts.push(t('export_done')); } },
              { label: t('import_json'), icon: 'upload', onClick: () => fileRef.current?.click() },
              '-',
              { label: t('undo'), icon: 'undo', onClick: undo },
              { label: t('redo'), icon: 'redo', onClick: redo },
              '-',
              { label: t('shortcuts'), icon: 'command', onClick: () => setHelpOpen(true) },
            ])}><Icon name="settings" /></button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
          </div>
        </aside>

        <main className="main">
          <div className="topbar">
            <button className="icon-btn only-mobile" onClick={() => setRailOpen(true)}><Icon name="panel" /></button>
            <div className="crumbs">
              {entry ? (
                <>
                  <span>{entry.space.name}</span>
                  <Icon name="chevron" />
                  {entry.folder ? <><span>{entry.folder.name}</span><Icon name="chevron" /></> : null}
                  <b>{list.name}</b>
                </>
              ) : <b>{sel.type === 'docs' ? t('docs') : sel.type === 'goals' ? t('goals') : sel.type === 'forms' ? t('forms') : sel.type === 'archive' ? (lang === 'ar' ? 'الأرشيف' : 'Archive') : sel.type === 'chat' ? (lang === 'ar' ? 'محادثة' : 'Chat') : sel.type === 'channels' ? (lang === 'ar' ? 'قنوات' : 'Channels') : sel.type === 'dms' ? (lang === 'ar' ? 'رسايل مباشرة' : 'Direct messages') : sel.type === 'planner' ? (lang === 'ar' ? 'خطة الأسبوع' : 'Planner') : sel.type === 'ai' ? (lang === 'ar' ? 'المساعد' : 'AI') : sel.type === 'team' ? (lang === 'ar' ? 'الفريق' : 'Teams') : sel.type === 'inbox' ? (lang === 'ar' ? 'صندوق الوارد' : 'Inbox') : sel.type === 'activity' ? (lang === 'ar' ? 'سجل النشاط' : 'Activity') : t('home')}</b>}
            </div>
            <div className="topbar-spacer" />
            <button className="btn btn-ghost hide-mobile" onClick={undo} disabled={!canUndo} title={t('undo')}><Icon name="undo" size={15} /></button>
            <button className="btn btn-ghost hide-mobile" onClick={redo} disabled={!canRedo} title={t('redo')}><Icon name="redo" size={15} /></button>
          </div>

          {entry && (
            <>
              <div className="space-head">
                <span className="space-avatar" style={{ background: entry.space.color }}>{(entry.space.name || 'F').trim().charAt(0)}</span>
                <div className="space-head-text">
                  <h1>{entry.space.name}</h1>
                  <div className="space-head-sub">{entry.folder ? entry.folder.name + ' · ' : ''}{list.name}</div>
                </div>
                <div className="grow" />
                <div className="space-head-actions">
                  <button className="sh-btn" onClick={() => setBackupOpen(true)}><Icon name="repeat" size={14} />{lang === 'ar' ? 'مزامنة ونسخ' : 'Sync & backup'}<Icon name="chevron" size={12} /></button>
                  <button className="sh-btn" onClick={() => setAutoOpen(true)}><Icon name="sparkle" size={14} />{lang === 'ar' ? 'أتمتة' : 'Automate'}</button>
                  <button className="sh-btn" onClick={() => { setAssistantQ(lang === 'ar' ? 'المتأخر' : 'Overdue'); setSel({ type: 'ai', listId: null }); }}><Icon name="search" size={14} />{lang === 'ar' ? 'اسأل بياناتي' : 'Ask my data'}</button>
                  <button className="sh-btn" onClick={() => setShareOpen(true)}><Icon name="link" size={14} />{lang === 'ar' ? 'مشاركة' : 'Share'}</button>
                  <button className="sh-btn" onClick={() => setThemesOpen(true)}>{lang === 'ar' ? 'إدارة' : 'Manage'}</button>
                </div>
              </div>
              <div className="tabs">
                {[['list', t('list_view'), 'list'], ['board', t('board_view'), 'board'], ['table', (lang === 'ar' ? 'جدول' : 'Table'), 'list'], ['dash', (lang === 'ar' ? 'لوحة' : 'Dashboard'), 'chart'], ['calendar', t('calendar_view'), 'calendar'], ['gantt', t('timeline'), 'arrowDown']].map(([id, label, icon]) => (
                  <button key={id} className={cls('tab', view === id && 'is-active')} onClick={() => setView(id)}>
                    <Icon name={icon} />{label}
                  </button>
                ))}
                <div className="topbar-spacer" />
                <button className="icon-btn" title={lang === 'ar' ? 'قوالب القوايم' : 'List templates'} onClick={() => setTplDialog({ spaceId: entry.space.id, folderId: null })}><Icon name="copy" /></button>
                <button className="icon-btn" title={lang === 'ar' ? 'الأتمتة' : 'Automations'} onClick={() => setAutoOpen(true)}><Icon name="sparkle" /></button>
                <button className="icon-btn" title={t('statuses')} onClick={() => setStatusDialog(list.id)}><Icon name="settings" /></button>
              </div>
              <div className="toolbar">
                <button className={cls('tool-btn', fieldsOpen && 'is-on')} onClick={() => setFieldsOpen(v => !v)}><Icon name="columns" />{lang === 'ar' ? 'أعمدة' : 'Columns'}</button>
                <span className="toolbar-sep" />
                <button className={cls('tool-btn', savedViews.length && 'is-on')} onClick={(e) => menu.open(e, [
                  { label: lang === 'ar' ? 'عروض محفوظة' : 'Saved views' },
                  ...savedViews.map(v => ({ label: v.name, icon: 'filter', checked: v.groupBy === groupBy && v.sortBy === sortBy && v.prioFilter === prioFilter && !!v.hideDone === !!hideDone, onClick: () => applyView(v) })),
                  ...(savedViews.length ? ['-'] : []),
                  { label: lang === 'ar' ? 'حفظ العرض الحالي…' : 'Save current view…', icon: 'plus', onClick: () => askName(lang === 'ar' ? 'اسم العرض' : 'View name', '', (v) => { saveView(v); toasts.push(lang === 'ar' ? 'اتحفظ العرض' : 'View saved'); }) },
                  ...savedViews.map(v => ({ label: (lang === 'ar' ? 'امسح: ' : 'Delete: ') + v.name, icon: 'trash', danger: true, onClick: () => update(d => { d.savedViews[list.id] = (d.savedViews[list.id] || []).filter(x => x.id !== v.id); }) })),
                ])}><Icon name="filter" />{lang === 'ar' ? 'العروض' : 'Views'}{savedViews.length ? ' · ' + savedViews.length : ''}</button>
                <button className="tool-btn" onClick={(e) => menu.open(e, [
                  { label: t('group_by') },
                  ...[['status', t('by_status')], ['priority', t('by_priority')], ['due', t('by_due')], ['tag', t('by_tag')], ['none', t('no_group')]].map(([id, label]) => ({
                    label, checked: groupBy === id, onClick: () => setGroupBy(id),
                  })),
                ])}><Icon name="layers" />{t('group')}: {groupBy === 'status' ? t('by_status') : groupBy === 'priority' ? t('by_priority') : groupBy === 'due' ? t('by_due') : groupBy === 'tag' ? t('by_tag') : t('no_group')}</button>
                <button className="tool-btn" onClick={(e) => menu.open(e, [
                  { label: t('sort_by') },
                  ...[['due', t('sort_due')], ['priority', t('sort_priority')], ['name', t('sort_name')], ['created', t('sort_created')]].map(([id, label]) => ({
                    label, checked: sortBy === id, onClick: () => setSortBy(id),
                  })),
                ])}><Icon name="arrowDown" />{t('sort')}</button>
                <button className={cls('tool-btn', prioFilter && 'is-on')} onClick={(e) => menu.open(e, [
                  { label: t('filter') },
                  { label: t('all'), checked: !prioFilter, onClick: () => setPrioFilter(null) },
                  ...PRIORITIES.map(p => ({ label: t(p.id), checked: prioFilter === p.id, onClick: () => setPrioFilter(p.id) })),
                ])}><Icon name="filter" />{t('filter')}{prioFilter ? ': ' + t(prioFilter) : ''}</button>
                <button className={cls('tool-btn', hideDone && 'is-on')} onClick={() => setHideDone(v => !v)}>
                  <Icon name="check" />{hideDone ? t('show_done') : t('hide_done')}
                </button>
                <div className="topbar-spacer" />
                <span className="tiny muted">{list.tasks.length} {t('task_count')}</span>
                <span className="tool-assignee" title={t('me')}>{lang === 'ar' ? 'م' : 'M'}</span>
                <button className="icon-btn tool-search" title={t('search')} onClick={() => setPaletteOpen(true)}><Icon name="search" size={15} /></button>
                <button className="tool-btn" onClick={(e) => menu.open(e, [
                  { label: lang === 'ar' ? 'تخصيص العرض' : 'Customize view' },
                  { label: lang === 'ar' ? 'تجميع حسب' : 'Group by', icon: 'layers', onClick: () => {} },
                  ...[['status', t('by_status')], ['priority', t('by_priority')], ['due', t('by_due')], ['tag', t('by_tag')], ['none', t('no_group')]].map(([id, label]) => ({ label: '· ' + label, checked: groupBy === id, onClick: () => setGroupBy(id) })),
                  '-',
                  { label: lang === 'ar' ? 'ترتيب حسب' : 'Sort by', icon: 'arrowDown' },
                  ...[['due', t('sort_due')], ['priority', t('sort_priority')], ['name', t('sort_name')], ['created', t('sort_created')]].map(([id, label]) => ({ label: '· ' + label, checked: sortBy === id, onClick: () => setSortBy(id) })),
                  '-',
                  { label: t('themes_title'), icon: 'settings', onClick: () => setThemesOpen(true) },
                ])}><Icon name="settings" />{lang === 'ar' ? 'تخصيص' : 'Customize'}</button>
                <button className="btn btn-primary btn-sm toolbar-new" onClick={() => setQuickOpen(true)}>
                  <Icon name="plus" size={15} />{lang === 'ar' ? 'إضافة مهمة' : 'Add Task'}<Icon name="chevron" size={12} />
                </button>
              </div>
              {!bannerHidden && (
                <div className="promo-banner">
                  <Icon name="bell" size={15} />
                  <span className="promo-text">{lang === 'ar' ? 'متسيبش التحديثات المهمة تفوتك. فعّل الإشعارات الفورية.' : "Don't let important updates slip by. Enable real-time notifications."}</span>
                  <div className="promo-actions">
                    <button className="promo-action" onClick={() => { askNotifyPermission(); toasts.push(lang === 'ar' ? 'اتطلب إذن الإشعارات' : 'Notification permission requested'); }}>
                      {lang === 'ar' ? 'فعّل الإشعارات' : 'Get notifications'}
                    </button>
                    <button className="promo-action" onClick={() => { setBannerHidden(true); localStorage.setItem('cu-banner-snooze', String(Date.now() + 86400000)); }}>
                      {lang === 'ar' ? 'تأجيل' : 'Snooze'}
                    </button>
                    <button className="icon-btn promo-x" title={t('close')} onClick={() => { setBannerHidden(true); localStorage.setItem('cu-banner', '1'); }}><Icon name="x" size={13} /></button>
                  </div>
                </div>
              )}
              <div className="view-scroll">
                {view === 'list' && <ListView entry={entry} t={t} lang={lang} groupBy={groupBy} sortBy={sortBy} hideDone={hideDone}
                  prioFilter={prioFilter} dnd={dnd} menu={menu}
                  onArchive={(task) => archiveTask(task, list)}
                  onOpen={(task) => setOpenTaskId(task.id)}
                  onPatch={(task, patch) => patchTask(task.id, patch)}
                  onDelete={(task) => deleteTask(task)}
                  onAdd={(title, groupId) => {
                    const statusId = groupBy === 'status' ? groupId : list.statuses[0].id;
                    const created = addTask(list.id, title, statusId);
                    if (created && groupBy === 'priority' && groupId !== 'none') patchTask(created.id, { priority: groupId });
                  }} />}
                {view === 'board' && <BoardView entry={entry} t={t} lang={lang} dnd={dnd} sortBy={sortBy} hideDone={hideDone} prioFilter={prioFilter}
                  onOpen={(task) => setOpenTaskId(task.id)}
                  onPatch={(task, patch) => patchTask(task.id, patch)}
                  onAdd={(title, statusId) => addTask(list.id, title || (lang === 'ar' ? 'مهمة جديدة' : 'New task'), statusId)} />}
                {view === 'dash' && <DashboardView doc={doc} update={update} lang={lang} t={t}
                  onOpenTask={(task, listId) => { setSel({ type: 'list', listId }); setOpenTaskId(task.id); }}
                  onOpenList={(id) => { setSel({ type: 'list', listId: id }); setView('list'); }} />}
                {view === 'table' && <TableView entry={entry} t={t} lang={lang} sortBy={sortBy}
                  onOpen={(task) => setOpenTaskId(task.id)} onPatch={(task, patch) => patchTask(task.id, patch)} />}
                {view === 'calendar' && <CalendarView entry={entry} t={t} lang={lang}
                  onOpen={(task) => setOpenTaskId(task.id)} onPatch={(task, patch) => patchTask(task.id, patch)} />}
                {view === 'gantt' && <GanttView entry={entry} t={t} lang={lang} doc={doc} update={update} toast={(m) => toasts.push(m)}
                  onOpen={(task) => setOpenTaskId(task.id)} onPatch={(task, patch, delta) => patchTask(task.id, patch, { deltaDays: delta })} />}
              </div>
            </>
          )}

          {!entry && sel.type === 'home' && (
            <div className="view-scroll">
              <div className="home-wrap">
                <div className="home-title">{t('my_work')}</div>
                <div className="home-sub">{t('home')} · {doc.spaces.length} {t('spaces')}</div>
                <div className="stat-grid">
                  <div className="stat"><div className="stat-label"><Icon name="list" />{t('open_tasks')}</div><div className="stat-value">{stats.open}</div></div>
                  <div className="stat is-warn"><div className="stat-label"><Icon name="calendar" />{t('due_today')}</div><div className="stat-value">{stats.dueToday}</div></div>
                  <div className="stat is-danger"><div className="stat-label"><Icon name="alert" />{t('overdue_tasks')}</div><div className="stat-value">{stats.overdue}</div></div>
                  <div className="stat is-ok"><div className="stat-label"><Icon name="check" />{t('completed')}</div><div className="stat-value">{stats.done}</div></div>
                </div>
                {[['overdue', t('overdue_tasks')], ['today', t('today_view')], ['upcoming', t('upcoming')]].map(([key, label]) => (
                  <div key={key}>
                    <div className="sec-title"><Icon name={key === 'overdue' ? 'alert' : 'calendar'} />{label} <span className="muted">({homeSections[key].length})</span></div>
                    {homeSections[key].length === 0 ? (
                      <div className="small muted" style={{ padding: '4px 2px 10px' }}>{t('no_tasks')}</div>
                    ) : (
                      <div className="group">
                        {homeSections[key].map(({ task, list: l, state }) => (
                          <div key={task.id} className="task-row home-row" onClick={() => openFromHome({ task, list: l })}>
                            <Checkbox checked={isClosed(statusOf(l, task.statusId))} onChange={() => patchTask(task.id, { statusId: (l.statuses[l.statuses.length - 1] || {}).id })} />
                            <div className="task-name"><span className="truncate">{task.title}</span></div>
                            <div className="task-cell hide-sm"><span className="status-pill" style={{ background: statusOf(l, task.statusId).color }}><span className="dot" />{statusOf(l, task.statusId).name[lang] || statusOf(l, task.statusId).name.ar}</span></div>
                            <div className={cls('task-cell hide-sm', state === 'overdue' && 'overdue')}>{task.due ? <><Icon name="calendar" size={13} />{fmtDate(task.due, lang)}</> : '—'}</div>
                            <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={(e) => { e.stopPropagation(); openFromHome({ task, list: l }); }}><Icon name="chevron" size={15} /></button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {doc.spaces.length === 0 && <EmptyState icon="layers" title={t('empty_spaces')} sub={t('empty_spaces_sub')}
                  action={<button className="btn btn-primary" onClick={() => askName(t('add_space'), '', (v) => addSpace(v))}><Icon name="plus" size={15} />{t('add_space')}</button>} />}
              </div>
            </div>
          )}
          {sel.type === 'docs' && <div className="view-scroll"><DocsView doc={doc} update={update} lang={lang} t={t} toast={(m) => toasts.push(m)} /></div>}
          {sel.type === 'goals' && <div className="view-scroll"><GoalsView doc={doc} update={update} lang={lang} t={t} /></div>}
          {sel.type === 'forms' && <div className="view-scroll"><FormsView doc={doc} update={update} lang={lang} t={t} toast={(m) => toasts.push(m)} /></div>}
          {sel.type === 'activity' && <div className="view-scroll"><ActivityView doc={doc} lang={lang} t={t} /></div>}
          {sel.type === 'alltasks' && <div className="view-scroll"><AllTasksView doc={doc} update={update} lang={lang} t={t} toast={(m) => toasts.push(m)}
            onOpenTask={(task, listId) => { setSel({ type: 'list', listId }); setOpenTaskId(task.id); }} /></div>}
          {sel.type === 'timeline' && <div className="view-scroll"><TimelineView doc={doc} lang={lang} t={t}
            onOpenTask={(task, listId) => { setSel({ type: 'list', listId }); setOpenTaskId(task.id); }} /></div>}
          {sel.type === 'timesheet' && <div className="view-scroll"><TimesheetView doc={doc} lang={lang} t={t}
            onOpenTask={(task, listId) => { setSel({ type: 'list', listId }); setOpenTaskId(task.id); }} /></div>}
          {sel.type === 'chat' && <div className="view-scroll"><ChatView doc={doc} update={update} lang={lang} /></div>}
          {sel.type === 'channels' && <div className="view-scroll"><ChannelsView doc={doc} update={update} lang={lang} /></div>}
          {sel.type === 'dms' && <div className="view-scroll"><DmView doc={doc} update={update} lang={lang} /></div>}
          {sel.type === 'planner' && <div className="view-scroll"><PlannerView doc={doc} update={update} lang={lang} onOpenTask={(row) => openFromHome(row)} /></div>}
          {sel.type === 'ai' && <div className="view-scroll"><AiView doc={doc} lang={lang} prefill={assistantQ} onConsumePrefill={() => setAssistantQ('')} /></div>}
          {sel.type === 'team' && <div className="view-scroll"><TeamsView doc={doc} update={update} lang={lang} /></div>}
          {sel.type === 'inbox' && <div className="view-scroll"><InboxView doc={doc} update={update} lang={lang} t={t}
            onOpenTask={(row) => { if (row && row.task && row.list) openFromHome(row); }} /></div>}
          {sel.type === 'archive' && <div className="view-scroll"><ArchiveView doc={doc} update={update} lang={lang} t={t} /></div>}
        </main>
        </div>

        {openTask && list && (
          <TaskPanel task={openTask} list={list} space={entry?.space} folder={entry?.folder}
            onDuplicate={(tk, l) => {
              const created = addTask(l.id, (tk.title || '') + (lang === 'ar' ? ' (نسخة)' : ' (copy)'), tk.statusId);
              if (created) {
                patchTask(created.id, {
                  desc: tk.desc || '', due: tk.due || null, priority: tk.priority || null, tags: tk.tags || [],
                  checklist: JSON.parse(JSON.stringify(tk.checklist || [])),
                });
                update(d => {
                  const src = findList(d, l.id);
                  if (!src) return;
                  const kids = (src.list.tasks || []).filter(x => x.parentId === tk.id);
                  kids.forEach(kid => {
                    d.counter = (d.counter || 0) + 1;
                    const copy = { ...JSON.parse(JSON.stringify(kid)), id: 't-' + Math.random().toString(36).slice(2, 9), key: 'CU-' + d.counter, parentId: created.id, createdAt: new Date().toISOString() };
                    src.list.tasks.push(copy);
                  });
                }, { noHistory: true });
                setOpenTaskId(created.id);
              }
            }}
            onArchive={(tk, l) => { archiveTask(tk, l); setOpenTaskId(null); }}
            allLists={allLists(doc)} t={t} lang={lang}
            onClose={() => setOpenTaskId(null)}
            onOpenList={() => setOpenTaskId(null)}
            onOpenTask={(taskId, listId) => { setSel({ type: 'list', listId }); setOpenTaskId(taskId); }}
            onMoveToList={(toListId) => {
              update(d => {
                const from = findList(d, list.id);
                const to = findList(d, toListId);
                const i = from.list.tasks.findIndex(x => x.id === openTask.id);
                if (i < 0) return;
                const [moved] = from.list.tasks.splice(i, 1);
                to.list.tasks.unshift(moved);
                runRules(d, { type: 'moved', taskId: moved.id, listId: toListId }, { lang });
              });
              setSel({ type: 'list', listId: toListId });
            }}
            onPatch={(patch, opts) => patchTask(openTask.id, patch, opts)}
            onPatchTask={(taskId, patch, opts) => patchTask(taskId, patch, opts)}
            onAddSubtask={(title) => {
              let made = null;
              update(d => { made = addSubtask(d, list.id, openTask.id, title); }, { noHistory: true });
              return made;
            }}
            subtasks={(list.tasks || []).filter(x => x.parentId === openTask.id)}
            onAsk={() => { setAssistantQ(lang === 'ar' ? 'المتأخر' : 'Overdue'); setSel({ type: 'ai', listId: null }); setOpenTaskId(null); }}
            onAutomate={() => setAutoOpen(true)}
            onShare={() => setShareOpen(true)}
            onDelete={() => deleteTask(openTask)} />
        )}

        <Modal open={!!nameDialog} onClose={() => setNameDialog(null)} title={nameDialog?.title || ''}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setNameDialog(null)}>{t('cancel')}</button>
            <button className="btn btn-primary" onClick={() => { const v = nameDialog.value.trim(); if (v) { nameDialog.onSubmit(v); setNameDialog(null); } }}>{t('create')}</button>
          </>}>
          <input className="input" autoFocus value={nameDialog?.value || ''} onChange={e => setNameDialog({ ...nameDialog, value: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { const v = nameDialog.value.trim(); if (v) { nameDialog.onSubmit(v); setNameDialog(null); } } }} />
        </Modal>

        <Modal open={!!statusDialog} onClose={() => setStatusDialog(null)} title={t('manage_statuses')} sub={t('manage_statuses_hint')} size="modal-lg">
          {statusDialog && (() => {
            const l = findList(doc, statusDialog)?.list;
            if (!l) return null;
            return (
              <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
                {l.statuses.map(st => (
                  <div key={st.id} className="row" style={{ gap: 8 }}>
                    <span className="status-pill" style={{ background: st.color }}><span className="dot" />{(st.name[lang] || st.name.ar)}</span>
                    <input className="input input-sm" style={{ maxWidth: 180 }} value={st.name[lang] || st.name.ar}
                      onChange={e => update(d => {
                        const ll = findList(d, l.id).list;
                        const s = ll.statuses.find(x => x.id === st.id);
                        s.name = { ...s.name, [lang]: e.target.value };
                      }, { noHistory: true })} />
                    <select className="select input-sm" style={{ maxWidth: 150 }} value={st.group}
                      onChange={e => update(d => { findList(d, l.id).list.statuses.find(x => x.id === st.id).group = e.target.value; })}>
                      {GROUP_ORDER.map(g => <option key={g} value={g}>{t('group_' + g)}</option>)}
                    </select>
                    <div className="row" style={{ gap: 4 }}>
                      {STATUS_COLORS.map(c => (
                        <button key={c} onClick={() => update(d => { findList(d, l.id).list.statuses.find(x => x.id === st.id).color = c; })}
                          style={{ width: 16, height: 16, borderRadius: 4, background: c, border: st.color === c ? '2px solid var(--text)' : '2px solid transparent' }} />
                      ))}
                    </div>
                    <div className="grow" />
                    <button className="icon-btn" onClick={() => update(d => {
                      const ll = findList(d, l.id).list;
                      ll.statuses = ll.statuses.filter(x => x.id !== st.id);
                      const fallback = ll.statuses[0];
                      ll.tasks.forEach(task => { if (task.statusId === st.id) task.statusId = fallback.id; });
                    })}><Icon name="trash" /></button>
                  </div>
                ))}
                <button className="btn" onClick={() => update(d => {
                  const ll = findList(d, l.id).list;
                  ll.statuses.push({ id: 'st-' + Math.random().toString(36).slice(2, 7), name: { ar: 'حالة جديدة', en: 'New status' }, group: 'active', color: STATUS_COLORS[ll.statuses.length % STATUS_COLORS.length] });
                })}><Icon name="plus" size={15} />{t('add_status')}</button>
              </div>
            );
          })()}
        </Modal>

        <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title={t('shortcuts_title')}>
          <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
            {[['Ctrl / ⌘ + K', t('sc_search')], ['N', t('new_task_short')], ['Ctrl + Z', t('sc_undo')], ['Ctrl + Shift + Z', t('sc_redo')], ['Esc', t('sc_close')], ['?', t('sc_help')]].map(([k, v]) => (
              <div key={k} className="row-between"><span className="small">{v}</span><span className="kbd">{k}</span></div>
            ))}
            <div className="divider" />
            <div className="small muted">{t('data_note')}</div>
          </div>
        </Modal>

        <Modal open={themesOpen} onClose={() => setThemesOpen(false)} title={t('themes_title')} sub={t('themes_hint')}>
          <div className="col" style={{ gap: 16, paddingBottom: 16 }}>
            <div>
              <div className="label mb-2">{t('appearance')}</div>
              <div className="segmented">
                {[['light', t('appearance_light'), 'sun'], ['dark', t('appearance_dark'), 'moon'], ['auto', t('appearance_auto'), 'globe']].map(([id, label, icon]) => (
                  <button key={id} className={cls(appearance === id && 'is-active')} onClick={() => setAppearance(id)}>
                    <Icon name={icon} size={14} />{label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="label mb-2">{t('theme_color')}</div>
              <div className="cu-theme-grid">
                {CU_THEMES.map(th => (
                  <button key={th.id} className={cls('cu-theme', themeColor === th.id && 'is-on')} onClick={() => setThemeColor(th.id)}
                    title={themeName(th.id, lang)}>
                    <span className="cu-theme-dot" style={{ background: th.accent }} />
                    <span className="cu-theme-name">{themeName(th.id, lang)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="label mb-2">{lang === 'ar' ? 'البيانات' : 'Data'}</div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-sm" onClick={() => {
                  update(d => { const fresh = seedSpace(); Object.keys(d).forEach(k => { delete d[k]; }); Object.assign(d, fresh); });
                  setThemesOpen(false);
                  toasts.push(lang === 'ar' ? 'رجّعت البيانات التجريبية' : 'Demo data restored');
                }}><Icon name="repeat" size={14} />{lang === 'ar' ? 'رجّع البيانات التجريبية' : 'Reset demo data'}</button>
                <button className="btn btn-sm btn-danger" onClick={() => {
                  update(d => {
                    Object.keys(d).forEach(k => { delete d[k]; });
                    Object.assign(d, {
                      version: 1, counter: 0, spaces: [{ id: 'sp-' + Math.random().toString(36).slice(2, 8), name: lang === 'ar' ? 'مساحتي' : 'My space', color: '#7B68EE', folders: [], lists: [newList(lang === 'ar' ? 'قائمتي' : 'My list')] }],
                      docs: [], goals: [], forms: [], archive: [], notifs: [], updatedAt: new Date().toISOString(),
                    });
                  });
                  setThemesOpen(false); setSel({ type: 'home', listId: null });
                  toasts.push(lang === 'ar' ? 'مسحت كل البيانات' : 'All data cleared');
                }}><Icon name="trash" size={14} />{lang === 'ar' ? 'امسح كل البيانات' : 'Clear all data'}</button>
              </div>
            </div>
            <div>
              <div className="label mb-2">{lang === 'ar' ? 'ساعات العمل' : 'Working hours'}</div>
              <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div>
                  <div className="tiny muted">{lang === 'ar' ? 'من' : 'From'}</div>
                  <input className="input input-sm" type="time" value={(doc.settings && doc.settings.workStart) || '09:00'}
                    onChange={e => update(d => { d.settings = { ...(d.settings || {}), workStart: e.target.value }; })} />
                </div>
                <div>
                  <div className="tiny muted">{lang === 'ar' ? 'لـ' : 'To'}</div>
                  <input className="input input-sm" type="time" value={(doc.settings && doc.settings.workEnd) || '17:00'}
                    onChange={e => update(d => { d.settings = { ...(d.settings || {}), workEnd: e.target.value }; })} />
                </div>
                <div className="tiny muted" style={{ paddingBottom: 6 }}>
                  {lang === 'ar' ? 'بتظهر في تقرير الوقت كهدف يومي.' : 'Shows up in the time report as the daily target.'}
                </div>
              </div>
            </div>
            <div className="small muted">{lang === 'ar'
              ? 'زي ClickUp بالظبط: مفيش خلفيات صور في ClickUp — الخلفية بتتغيّر بلون الثيم (بيغيّر الأزرار واللينكات والتفاصيل) ولون كل مساحة.'
              : 'Same as ClickUp: there are no photo backgrounds. The look comes from the theme colour (buttons, links, highlights) plus each Space\'s own colour.'}</div>
          </div>
        </Modal>

        <Modal open={!!spaceDialog} onClose={() => setSpaceDialog(null)} title={t('space_color_icon')}>
          {(() => {
            const sp = doc.spaces.find(x => x.id === spaceDialog);
            if (!sp) return null;
            const patch = (v) => update(d => { Object.assign(d.spaces.find(x => x.id === sp.id), v); });
            return (
              <div className="col" style={{ gap: 16, paddingBottom: 16 }}>
                <div>
                  <div className="label mb-2">{t('space_color')}</div>
                  <div className="row wrap">
                    {CU_LOCATION_COLORS.map(c => (
                      <button key={c} onClick={() => patch({ color: c })}
                        style={{ width: 30, height: 30, borderRadius: 8, background: c, border: sp.color === c ? '2px solid var(--text)' : '2px solid transparent' }} />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="label mb-2">{t('space_icon')}</div>
                  <div className="row wrap">
                    <button className={cls('chip', !sp.icon && 'chip-accent')} onClick={() => patch({ icon: null })}>{t('none')}</button>
                    {SPACE_ICONS.map(ic => (
                      <button key={ic} className={cls('space-icon-opt', sp.icon === ic && 'is-on')} onClick={() => patch({ icon: ic })}>{ic}</button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </Modal>

        <Modal open={!!newTaskDraft} onClose={() => setNewTaskDraft(null)} title={t('new_task')} size="sm"
          footer={<>
            <button className="btn" onClick={() => setNewTaskDraft(null)}>{t('cancel')}</button>
            <button className="btn btn-primary" onClick={() => {
              const d = newTaskDraft; if (!d || !d.title.trim() || !d.listId) return;
              const e = findList(doc, d.listId); if (!e) return;
              const created = addTask(d.listId, d.title, e.list.statuses[0].id);
              setNewTaskDraft(null);
              if (created) { setSel({ type: 'list', listId: d.listId }); setOpenTaskId(created.id); }
            }}>{t('add')}</button>
          </>}>
          {newTaskDraft && (
            <div className="col" style={{ gap: 10 }}>
              <label className="label">{t('task_title')}</label>
              <input autoFocus className="input" value={newTaskDraft.title} placeholder={lang === 'ar' ? 'اسم المهمة' : 'Task name'}
                onChange={e => setNewTaskDraft({ ...newTaskDraft, title: e.target.value })} />
              <label className="label">{lang === 'ar' ? 'القايمة' : 'List'}</label>
              <select className="select" value={newTaskDraft.listId} onChange={e => setNewTaskDraft({ ...newTaskDraft, listId: e.target.value })}>
                {allLists(doc).map(({ space, folder, list: l }) => (
                  <option key={l.id} value={l.id}>{space.name} › {folder ? folder.name + ' › ' : ''}{l.name}</option>
                ))}
              </select>
            </div>
          )}
        </Modal>

        <AutomationsModal open={autoOpen} onClose={() => setAutoOpen(false)} doc={doc} update={update} list={list} lang={lang} t={t} />
        <BackupModal open={backupOpen} onClose={() => setBackupOpen(false)} doc={doc} update={update} replace={replace} lang={lang} t={t}
          toast={(m) => toasts.push(m)} onRestore={() => setSel({ type: 'home', listId: null })} />
        <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} doc={doc} list={list} lang={lang} t={t} toast={(m) => toasts.push(m)} />
        <IntegrationsModal open={integOpen} onClose={() => setIntegOpen(false)} doc={doc} update={update} lang={lang} t={t}
          toast={(m) => toasts.push(m)} onOpenBackup={() => setBackupOpen(true)} />
        {fieldsOpen && list && (
          <FieldsDrawer open={fieldsOpen} onClose={() => setFieldsOpen(false)} list={list} update={update} lang={lang} t={t} />
        )}
        <QuickCreate open={quickOpen} onClose={() => setQuickOpen(false)} doc={doc} lang={lang} t={t}
          list={list} defaultStatusId={list ? (list.statuses[0] || {}).id : ''}
          onOpenDoc={() => setSel({ type: 'docs', listId: null })}
          onCreate={(draft) => {
            const targetList = draft.listId || (list ? list.id : '');
            const created = addTask(targetList, draft.title, draft.statusId);
            if (created) {
              patchTask(created.id, {
                desc: draft.desc || '', due: draft.due || null, priority: draft.priority || null,
                tags: draft.tags || [], remindAt: draft.remindAt || null,
                whiteboard: draft.whiteboard || null, boardNote: draft.boardNote || '',
              });
              toasts.push(lang === 'ar' ? 'اتضافت المهمة' : 'Task created');
            }
          }} />
        <TemplatePicker open={!!tplDialog} doc={doc} lang={lang} onClose={() => setTplDialog(null)}
          onPick={(tp) => tplDialog && addListFromTemplate(tplDialog.spaceId, tplDialog.folderId, tp)} />
        <NotifPanel open={notifOpen} onClose={() => setNotifOpen(false)} doc={doc} update={update} lang={lang} t={t}
          onOpenTask={(n) => {
            const entry2 = findList(doc, n.listId);
            if (!entry2) return;
            setNotifOpen(false);
            setSel({ type: 'list', listId: n.listId });
            setOpenTaskId(n.taskId);
          }} />

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems}
          placeholder={t('search_all')} emptyText={t('no_results')} />
        {menu.node}
        {toasts.node}
        {confirm.node}
      </div>
    </I18nProvider>
  );

  function listMenu(e, l) {
    menu.open(e, [
      { label: l.name },
      { label: t('open'), icon: 'list', onClick: () => setSel({ type: 'list', listId: l.id }) },
      { label: t('manage_statuses'), icon: 'settings', onClick: () => setStatusDialog(l.id) },
      { label: lang === 'ar' ? 'حقول مخصصة' : 'Custom fields', icon: 'settings', onClick: () => { setSel({ type: 'list', listId: l.id }); setFieldsOpen(true); } },
      { label: lang === 'ar' ? 'حفظ كقالب' : 'Save as template', icon: 'copy', onClick: () => {
        update(d => { d.listTemplates = [...(d.listTemplates || []), { id: 'lt-' + Math.random().toString(36).slice(2, 8), name: l.name, list: JSON.parse(JSON.stringify({ ...l, tasks: (l.tasks || []).slice(0, 0) })) }]; });
        toasts.push(lang === 'ar' ? 'اتحفظت كقالب' : 'Saved as template');
      } },
      { label: t('rename'), icon: 'edit', onClick: () => askName(t('list_name'), l.name, (v) => update(d => { findList(d, l.id).list.name = v; })) },
      { label: lang === 'ar' ? 'أرشفة القايمة' : 'Archive list', icon: 'archive', onClick: () => {
        const sp = (doc.spaces || []).find(x => [...(x.lists || []), ...(x.folders || []).flatMap(f => f.lists || [])].some(y => y.id === l.id));
        if (sp) archiveList(sp, l);
      } },
      '-',
      { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteList(l) },
    ]);
  }
}