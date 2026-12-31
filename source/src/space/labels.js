// Label colors: deterministic per name, with a color-blind-friendly palette (Okabe-Ito).
const PALETTE = ['#7c5cff', '#3b82f6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#64748b'];
const CB_PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#F0E442', '#666666'];

export function hashName(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 100000;
  return h;
}

export function labelColor(name, cbMode) {
  const pal = cbMode ? CB_PALETTE : PALETTE;
  return pal[hashName(name) % pal.length];
}

export function labelStyle(name, cbMode) {
  const bg = labelColor(name, cbMode);
  return { background: bg, color: cbMode && bg === '#F0E442' ? '#111' : '#fff' };
}

export function cbModeOn() {
  try { return localStorage.getItem('flowspace.labels.cb') === '1'; } catch { return false; }
}

export function setCbMode(on) {
  try { localStorage.setItem('flowspace.labels.cb', on ? '1' : '0'); } catch {}
}

export const LABEL_SWATCHES = PALETTE;
