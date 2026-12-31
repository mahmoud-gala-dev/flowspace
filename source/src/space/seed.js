import { uid, todayISO } from '../shared/store';
import { RECUR_FREQS, nextOccurrenceISO, totalTracked, fmtClock, fmtHours } from './recurrence.js';

export { RECUR_FREQS, nextOccurrenceISO, totalTracked, fmtClock, fmtHours };

const isoOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const STATUS_COLORS = ['#87909E', '#1090E0', '#F0A800', '#2E9E5B', '#7B68EE', '#D6362F', '#00B8A9', '#E8830C'];
export const SPACE_COLORS = ['#7B68EE', '#1090E0', '#2E9E5B', '#F0A800', '#D6362F', '#00B8A9', '#E8830C', '#87909E'];

export const PRIORITIES = [
  { id: 'urgent', color: '#D6362F' },
  { id: 'high', color: '#E8830C' },
  { id: 'normal', color: '#1F7AD4' },
  { id: 'low', color: '#8A939E' },
];

export const defaultStatuses = () => [
  { id: 'st-open', name: { ar: 'مفتوح', en: 'Open' }, group: 'notstarted', color: '#87909E' },
  { id: 'st-progress', name: { ar: 'قيد التنفيذ', en: 'In progress' }, group: 'active', color: '#1090E0' },
  { id: 'st-review', name: { ar: 'مراجعة', en: 'Review' }, group: 'active', color: '#F0A800' },
  { id: 'st-done', name: { ar: 'مكتمل', en: 'Complete' }, group: 'closed', color: '#2E9E5B' },
];

export const GROUP_ORDER = ['notstarted', 'active', 'done', 'closed'];
export const isClosed = (status) => status && (status.group === 'closed' || status.group === 'done');

export function newTask(title, statusId, key, extra = {}) {
  return {
    id: uid('t'),
    key,
    title: title || '',
    desc: '',
    statusId: statusId || 'st-open',
    priority: null,
    tags: [],
    start: null,
    due: null,
    subtasks: [],
    estimate: null,
    tracked: null,
    deps: [],
    recurrence: null,          // { freq: daily|weekly|monthly|custom, interval, weekdays:[] }
    timeEntries: [],           // [{ id, start, end, secs }]
    timerStartedAt: null,      // ISO timestamp while a timer runs
    closedAt: null,            // ISO timestamp set when the task moves to a closed status
    attachments: [],
    comments: [],
    fields: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...extra,
  };
}

export function newList(name, keyPrefix = 'L') {
  return {
    id: uid('l'), name: name || '', statuses: defaultStatuses(), tasks: [],
    customFields: [
      { id: 'cf-sprint', name: { ar: 'السبرنت', en: 'Sprint' }, type: 'text' },
      { id: 'cf-points', name: { ar: 'نقاط', en: 'Points' }, type: 'number' },
    ],
  };
}

export function seedSpace() {
  const d = (offset) => {
    const dt = new Date(todayISO() + 'T00:00:00');
    dt.setDate(dt.getDate() + offset);
    return dt.toISOString().slice(0, 10);
  };
  const listA = newList('مهام الأسبوع');
  listA.tasks = [
    newTask('مراجعة عقد العميل قبل التوقيع', 'st-progress', 'CU-1', {
      priority: 'urgent', due: d(0), tags: ['عقود'], desc: 'أراجع البنود 4 و7 وأبعت ملاحظاتي.',
      subtasks: [{ id: uid('s'), title: 'قراءة البنود المالية', done: true }, { id: uid('s'), title: 'ملاحظات للعميل', done: false }],
    }),
    newTask('تجهيز عرض المشروع الجديد', 'st-progress', 'CU-2', { priority: 'high', due: d(2), tags: ['عرض'] }),
    newTask('تحديث خطة الشهر', 'st-open', 'CU-3', { priority: 'normal', due: d(4) }),
    newTask('الرد على إيميلات الموردين', 'st-open', 'CU-4', { due: d(-1), tags: ['إيميلات'] }),
    newTask('مراجعة كود صفحة التقارير', 'st-review', 'CU-5', { priority: 'high', due: d(1) }),
    newTask('تسليم التقرير اليومي', 'st-done', 'CU-6', { priority: 'low', due: d(-2), tags: ['تقارير'] }),
  ];
  const listB = newList('شخصي');
  listB.tasks = [
    newTask('حجز موعد طبيب الأسنان', 'st-open', 'CU-7', { priority: 'normal', due: d(3), tags: ['صحة'] }),
    newTask('تجديد الاشتراك الرياضي', 'st-open', 'CU-8', { due: d(6) }),
    newTask('مكالمة مع البنك بخصوص الحساب', 'st-open', 'CU-11', { priority: 'high', due: d(-3), tags: ['بنك'] }),
    newTask('شراء هدية العيد', 'st-open', 'CU-12', { due: d(8) }),
    newTask('صيانة العربية', 'st-done', 'CU-13', { due: d(-6) }),
  ];
  const folder = { id: uid('f'), name: 'مشروع الموقع', lists: [listA] };
  const work = { id: uid('sp'), name: 'عملي', color: '#7B68EE', folders: [folder], lists: [listB] };

  const listC = newList('خطة القراءة');
  listC.tasks = [
    newTask('خلص 30 صفحة من كتاب Atomic Habits', 'st-progress', 'CU-9', { due: d(1), tags: ['كتاب'] }),
    newTask('اكتب ملخص الفصل الثالث', 'st-open', 'CU-10', { due: d(5) }),
    newTask('اسمع حلقة بودكاست عن الإنتاجية', 'st-open', 'CU-14', { due: d(2) }),
    newTask('راجع كورس الإنجليزية — الوحدة 4', 'st-done', 'CU-15', { due: d(-4) }),
  ];

  /* قايمة تسويق فيها تفاصيل أكتر: تعليقات، وقت متسجل، مهام فرعية واعتماديات */
  const listD = newList('تسويق');
  const tpl = [
    ['خطة المحتوى لشهر يناير', 'st-progress', 'high', d(2), ['محتوى'], 3],
    ['تصميم بانر الحملة', 'st-progress', 'urgent', d(0), ['تصميم'], 2],
    ['كتابة 4 بوستات لينكد إن', 'st-open', 'normal', d(4), ['محتوى'], 1],
    ['مراجعة أرقام الحملة السابقة', 'st-review', 'high', d(-1), ['تحليل'], 4],
    ['تجهيز نشرة الإيميل الشهرية', 'st-open', 'normal', d(7), ['إيميل'], 0],
    ['تحديث صفحة الأسعار', 'st-done', 'low', d(-5), ['موقع'], 2],
  ];
  listD.tasks = tpl.map(([title, statusId, priority, due, tags, hours], i) => newTask(title, statusId, 'CU-' + (16 + i), {
    priority, due, tags,
    desc: 'المطلوب: نسخة نهائية + مراجعة سريعة قبل النشر.',
    estimate: hours || null,
    timeEntries: hours ? [{ id: uid('te'), start: new Date(Date.now() - 86400000).toISOString(), end: new Date(Date.now() - 86400000 + hours * 3600000).toISOString(), secs: hours * 3600 }] : [],
    comments: i === 0 ? [
      { id: uid('cm'), text: 'خلّي بالك من عدد البوستات — 4 في الشهر كفاية.', at: new Date(Date.now() - 7200000).toISOString() },
      { id: uid('cm'), text: 'تمام، هبدأ بالخطة وأبعتلك المسودة بكرة.', at: new Date(Date.now() - 3600000).toISOString() },
    ] : [],
    subtasks: i === 0 ? [
      { id: uid('s'), title: 'تجميع أفكار الشهر', done: true },
      { id: uid('s'), title: 'توزيع الأفكار على الأسابيع', done: false },
    ] : [],
  }));
  listD.tasks[2].deps = [listD.tasks[0].id];
  work.folders.push({ id: uid('f'), name: 'التسويق', lists: [listD] });

  const learn = { id: uid('sp'), name: 'تعلّم', color: '#1090E0', folders: [], lists: [listC] };

  const docs = [{
    id: uid('doc'), spaceId: work.id, title: 'دليل إطلاق المشروع', body: 'خطوات الإطلاق:\n\n1. مراجعة المحتوى\n2. تجربة على الموبايل\n3. نشر على main\n4. متابعة أول 48 ساعة', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  }, {
    id: uid('doc'), spaceId: work.id, title: 'ملاحظات الاجتماع الأسبوعي',
    body: 'الاجتماع كل يوم أحد الساعة 10.\n\n- مراجعة مهام الأسبوع اللي فات\n- اللي متأخر وسببه\n- أول 3 حاجات للأسبوع الجاي',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  }];
  const goals = [
    { id: uid('goal'), name: 'أخلّص 10 مهام كل أسبوع', type: 'tasks', period: 'week', spaceId: null, target: 10, value: 0, createdAt: new Date().toISOString() },
    { id: uid('goal'), name: '5 ساعات شغل مسجّل كل أسبوع', type: 'time', period: 'week', spaceId: null, target: 5, value: 0, createdAt: new Date().toISOString() },
  ];
  const forms = [{
    id: uid('form'), name: 'طلب جديد', listId: listB.id,
    fields: [
      { id: uid('fld'), label: 'اسم الطلب', type: 'text', required: true, options: [] },
      { id: uid('fld'), label: 'التفاصيل', type: 'long', required: false, options: [] },
      { id: uid('fld'), label: 'مطلوب امتى', type: 'date', required: false, options: [] },
      { id: uid('fld'), label: 'الأولوية', type: 'priority', required: false, options: [] },
    ],
    submissions: [], createdAt: new Date().toISOString(),
  }];

  const chat = [
    { id: uid('msg'), at: new Date(Date.now() - 5400000).toISOString(), mine: true, author: 'أنا', text: 'افتكرت: العرض الجديد محتاج سكرينات من الموبايل.' },
    { id: uid('msg'), at: new Date(Date.now() - 5000000).toISOString(), mine: true, author: 'أنا', text: 'أعمله بكرة الصبح قبل الاجتماع.' },
  ];
  const channels = [
    { id: uid('ch'), name: 'عام', messages: [
      { id: uid('msg'), at: new Date(Date.now() - 7200000).toISOString(), mine: true, author: 'أنا', text: 'الاجتماع الأسبوعي اتنقل لـ 11.' },
      { id: uid('msg'), at: new Date(Date.now() - 7000000).toISOString(), mine: false, author: 'سارة', text: 'تمام، هحضر.' },
    ] },
    { id: uid('ch'), name: 'التسويق', messages: [
      { id: uid('msg'), at: new Date(Date.now() - 3600000).toISOString(), mine: false, author: 'كريم', text: 'خطة المحتوى جاهزة للمراجعة.' },
    ] },
  ];
  const dms = [
    { id: uid('dm'), name: 'سارة', messages: [
      { id: uid('msg'), at: new Date(Date.now() - 4000000).toISOString(), mine: false, author: 'سارة', text: 'بعتلك ملف الأرقام على الإيميل.' },
    ] },
    { id: uid('dm'), name: 'كريم', messages: [] },
  ];
  const team = [
    { id: uid('tm'), name: 'محمود جلال', role: 'owner', joinedAt: new Date().toISOString() },
    { id: uid('tm'), name: 'سارة', role: 'member', joinedAt: new Date().toISOString() },
    { id: uid('tm'), name: 'كريم', role: 'member', joinedAt: new Date().toISOString() },
  ];

  return { version: 1, counter: 22, spaces: [work, learn], docs, goals, forms, chat, channels, dms, team, updatedAt: new Date().toISOString() };
}

/** Walks the tree and returns { space, folder, list, spaceId, folderId } for a list id. */
export function findList(doc, listId) {
  for (const space of doc.spaces || []) {
    for (const list of space.lists || []) {
      if (list.id === listId) return { space, folder: null, list };
    }
    for (const folder of space.folders || []) {
      for (const list of folder.lists || []) {
        if (list.id === listId) return { space, folder, list };
      }
    }
  }
  return null;
}

export function allLists(doc) {
  const out = [];
  (doc.spaces || []).forEach(space => {
    (space.lists || []).forEach(list => out.push({ space, folder: null, list }));
    (space.folders || []).forEach(folder => (folder.lists || []).forEach(list => out.push({ space, folder, list })));
  });
  return out;
}

export function statusOf(list, statusId) {
  return (list.statuses || []).find(s => s.id === statusId) || (list.statuses || [])[0];
}

export function taskDueState(task, list) {
  const st = statusOf(list, task.statusId);
  if (isClosed(st)) return 'done';
  if (!task.due) return '';
  const today = todayISO();
  if (task.due < today) return 'overdue';
  if (task.due === today) return 'today';
  const diff = (new Date(task.due + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000;
  return diff <= 2 ? 'soon' : '';
}

/* When a repeating task is completed, put its next occurrence in the same list. */
export function spawnNextOccurrence(d, listId, task) {
  const e = findList(d, listId);
  if (!e || !task.recurrence) return null;
  const openStatus = (e.list.statuses || []).find(s => s.group === 'notstarted') || (e.list.statuses || [])[0];
  const nextDue = nextOccurrenceISO(task);
  let nextStart = null;
  if (task.start && task.due && nextDue) {
    const gap = Math.round((new Date(task.due + 'T00:00:00') - new Date(task.start + 'T00:00:00')) / 86400000);
    const s = new Date(nextDue + 'T00:00:00'); s.setDate(s.getDate() - gap);
    nextStart = isoOf(s);
  }
  d.counter = (d.counter || 0) + 1;
  const next = newTask(task.title, openStatus.id, 'CU-' + d.counter, {
    desc: task.desc || '',
    priority: task.priority || null,
    tags: [...(task.tags || [])],
    start: nextStart,
    due: nextDue,
    estimate: task.estimate ?? null,
    fields: { ...(task.fields || {}) },
    subtasks: (task.subtasks || []).map(s => ({ ...s, id: uid('s'), done: false })),
    checklist: (task.checklist || []).map(c => ({ ...c, id: uid('ck'), done: false })),
    recurrence: { ...task.recurrence },
  });
  next.repeatOf = task.id;
  e.list.tasks.unshift(next);
  return next;
}

