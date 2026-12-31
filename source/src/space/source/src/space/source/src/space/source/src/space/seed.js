import { uid, todayISO } from '../shared/store';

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
  ];
  const folder = { id: uid('f'), name: 'مشروع الموقع', lists: [listA] };
  const work = { id: uid('sp'), name: 'عملي', color: '#7B68EE', folders: [folder], lists: [listB] };

  const listC = newList('خطة القراءة');
  listC.tasks = [
    newTask('خلص 30 صفحة من كتاب Atomic Habits', 'st-progress', 'CU-9', { due: d(1), tags: ['كتاب'] }),
    newTask('اكتب ملخص الفصل الثالث', 'st-open', 'CU-10', { due: d(5) }),
  ];
  const learn = { id: uid('sp'), name: 'تعلّم', color: '#1090E0', folders: [], lists: [listC] };

  return { version: 1, counter: 10, spaces: [work, learn], updatedAt: new Date().toISOString() };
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
