/* ==========================================================================
   ClickUp's appearance model.

   ClickUp has no photo wallpapers. What it actually ships (Help: "Customize
   your ClickUp experience", "Change your Workspace appearance and theme") is:
     - Appearance: Light / Dark / Auto
     - Workspace theme colour: Black (default), Purple, Blue, Pink, Violet,
       Indigo, Orange, Teal, Bronze, Mint
     - Colour & Icon on every Space, Folder and List
   The theme colour drives buttons, links, highlights, Goals, Mind Maps and
   Forms. This module turns those ten names into the CSS variables the app
   already uses, so a theme swap recolours the whole workspace in both modes.
   ========================================================================== */

export const CU_THEMES = [
  { id: 'black', name: { ar: 'أسود (الافتراضي)', en: 'Black (default)' }, accent: '#2B2F36' },
  { id: 'purple', name: { ar: 'موف', en: 'Purple' }, accent: '#7B68EE' },
  { id: 'blue', name: { ar: 'أزرق', en: 'Blue' }, accent: '#2F80ED' },
  { id: 'pink', name: { ar: 'وردي', en: 'Pink' }, accent: '#FF5C8A' },
  { id: 'violet', name: { ar: 'بنفسجي', en: 'Violet' }, accent: '#A855F7' },
  { id: 'indigo', name: { ar: 'نيلي', en: 'Indigo' }, accent: '#4F46E5' },
  { id: 'orange', name: { ar: 'برتقالي', en: 'Orange' }, accent: '#F59E0B' },
  { id: 'teal', name: { ar: 'تركواز', en: 'Teal' }, accent: '#14B8A6' },
  { id: 'bronze', name: { ar: 'برونزي', en: 'Bronze' }, accent: '#B08968' },
  { id: 'mint', name: { ar: 'نعناعي', en: 'Mint' }, accent: '#34D399' },
];

export const DEFAULT_THEME = 'purple';

/* ClickUp's Space / Folder / List colour swatches. */
export const CU_LOCATION_COLORS = [
  '#7B68EE', '#2F80ED', '#14B8A6', '#34D399', '#F59E0B', '#FF5C8A',
  '#A855F7', '#4F46E5', '#B08968', '#87909E', '#D6362F', '#1090E0',
];

export const SPACE_ICONS = ['📁', '🚀', '💼', '🏠', '🎯', '📊', '🛠️', '🎨', '📚', '💡', '🧪', '🌍'];

function clamp(n) { return Math.max(0, Math.min(255, Math.round(n))); }

function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Mix two colours; t = 0 returns `a`, t = 1 returns `b`. */
export function mix(a, b, t) {
  const A = hexToRgb(a); const B = hexToRgb(b);
  return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

/** Relative luminance, used to pick readable text on a theme colour. */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours. */
export function contrast(a, b) {
  const la = luminance(a); const lb = luminance(b);
  const hi = Math.max(la, lb); const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** Pick the readable text colour for a filled accent (button, pill, avatar). */
export function onAccent(hex) {
  return contrast(hex, '#FFFFFF') >= contrast(hex, '#1F2329') ? '#FFFFFF' : '#1F2329';
}

export function themeById(id) {
  return CU_THEMES.find(t => t.id === id) || CU_THEMES.find(t => t.id === DEFAULT_THEME);
}

export function themeName(id, lang = 'ar') {
  const th = themeById(id);
  return th.name[lang] || th.name.ar;
}

/** The CSS variables one theme produces in one mode. */
export function themeVars(id, mode = 'light') {
  const th = themeById(id);
  const dark = mode === 'dark';
  const accent = th.accent;
  const hover = dark ? mix(accent, '#FFFFFF', 0.14) : mix(accent, '#000000', 0.12);
  const soft = dark ? mix(accent, '#17191D', 0.82) : mix(accent, '#FFFFFF', 0.9);
  const text = dark ? mix(accent, '#FFFFFF', 0.58) : mix(accent, '#000000', 0.22);
  const onAccentText = onAccent(accent);
  const railActive = dark ? mix(accent, '#121518', 0.6) : mix(accent, '#1B1F23', 0.55);
  return {
    '--accent': accent,
    '--accent-hover': hover,
    '--accent-soft': soft,
    '--accent-text': text,
    '--on-accent': onAccentText,
    '--ring': `0 0 0 2px ${accent}66`,
    '--rail-active': railActive,
  };
}

/** Apply a theme to a root element (document.documentElement in the app). */
export function applyTheme(id, mode = 'light', root) {
  const vars = themeVars(id, mode);
  const el = root || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!el) return vars;
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  el.setAttribute('data-cu-theme', themeById(id).id);
  return vars;
}

/** Resolve ClickUp's Light / Dark / Auto setting to a concrete mode. */
export function resolveAppearance(appearance, prefersDark = false) {
  if (appearance === 'auto') return prefersDark ? 'dark' : 'light';
  return appearance === 'dark' ? 'dark' : 'light';
}
