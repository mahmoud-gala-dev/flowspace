// Custom field types, option colors and value helpers.
export const FIELD_TYPES = [
  { id: 'text', ar: 'نص', en: 'Text', icon: 'edit' },
  { id: 'longtext', ar: 'نص طويل', en: 'Long text', icon: 'edit' },
  { id: 'number', ar: 'رقم', en: 'Number', icon: 'columns' },
  { id: 'date', ar: 'تاريخ', en: 'Date', icon: 'calendar' },
  { id: 'dropdown', ar: 'قائمة اختيار', en: 'Dropdown', icon: 'layers' },
  { id: 'labels', ar: 'اختيار متعدد', en: 'Labels', icon: 'tag' },
  { id: 'checkbox', ar: 'مربع اختيار', en: 'Checkbox', icon: 'check' },
  { id: 'rating', ar: 'تقييم', en: 'Rating', icon: 'star' },
  { id: 'email', ar: 'إيميل', en: 'Email', icon: 'inbox' },
  { id: 'url', ar: 'رابط', en: 'URL', icon: 'link' },
  { id: 'phone', ar: 'هاتف', en: 'Phone', icon: 'bell' },
  { id: 'money', ar: 'أموال', en: 'Money', icon: 'chart' },
];

export const OPTION_COLORS = ['#7c5cff', '#3b82f6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#64748b'];

export function typeLabel(type, lang) {
  const f = FIELD_TYPES.find(x => x.id === type) || FIELD_TYPES[0];
  return lang === 'ar' ? f.ar : f.en;
}

export function typeIcon(type) {
  const f = FIELD_TYPES.find(x => x.id === type);
  return f ? f.icon : 'edit';
}

// options may be plain strings (older data) or {id,label,color}
export function normOptions(field) {
  return (field.options || []).map((o, i) => (typeof o === 'string'
    ? { id: 'op' + i, label: { ar: o, en: o }, color: OPTION_COLORS[i % OPTION_COLORS.length] }
    : { id: o.id || 'op' + i, label: typeof o.label === 'string' ? { ar: o.label, en: o.label } : (o.label || { ar: '', en: '' }), color: o.color || OPTION_COLORS[i % OPTION_COLORS.length] }));
}

export function emptyField(name, type) {
  return { id: 'cf' + Math.random().toString(36).slice(2, 9), name: { ar: name, en: name }, type, required: false, options: (type === 'dropdown' || type === 'labels') ? [] : undefined };
}

export function isMulti(type) { return type === 'labels'; }

export function blankValue(type) {
  if (type === 'checkbox') return false;
  if (type === 'rating') return 0;
  if (type === 'labels') return [];
  return '';
}
