/* IndexedDB-backed document store with undo/redo, JSON export/import. */
import { useCallback, useEffect, useRef, useState } from 'react';

const DB_NAME = 'flow-suite';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('docs', 'readonly');
    const req = tx.objectStore('docs').get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('docs', 'readwrite');
    tx.objectStore('docs').put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export function uid(prefix = 'id') {
  return prefix + '-' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function daysFromToday(iso) {
  if (!iso) return null;
  const a = new Date(iso + 'T00:00:00');
  const b = new Date(todayISO() + 'T00:00:00');
  return Math.round((a - b) / 86400000);
}

export function fmtDate(iso, lang) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return '';
  try {
    return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' });
  } catch (e) {
    return iso;
  }
}

/** Loads a doc from IndexedDB (localStorage fallback), seeds it when empty. */
export function useFlowDoc(storageKey, makeSeed) {
  const [doc, setDoc] = useState(null);
  const [ready, setReady] = useState(false);
  const history = useRef({ past: [], future: [] });
  const docRef = useRef(null);
  const [hist, setHist] = useState({ canUndo: false, canRedo: false });
  const saveTimer = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      let loaded = null;
      try {
        loaded = await idbGet(storageKey);
      } catch (e) {
        try {
          const raw = localStorage.getItem(storageKey);
          loaded = raw ? JSON.parse(raw) : null;
        } catch (e2) { loaded = null; }
      }
      if (!alive) return;
      const initial = loaded || makeSeed();
      docRef.current = initial;
      setDoc(initial);
      setReady(true);
    })();
    return () => { alive = false; };
  }, [storageKey]);

  const persist = useCallback((next) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      idbSet(storageKey, next).catch(() => {
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch (e) {}
      });
    }, 250);
  }, [storageKey]);

  const syncHist = () => setHist({
    canUndo: history.current.past.length > 0,
    canRedo: history.current.future.length > 0,
  });

  const update = useCallback((fn, opts = {}) => {
    const prev = docRef.current;
    if (!prev) return;
    const draft = typeof structuredClone === 'function' ? structuredClone(prev) : JSON.parse(JSON.stringify(prev));
    const next = fn(draft) || draft;
    if (opts.noHistory !== true) {
      history.current.past.push(prev);
      if (history.current.past.length > 80) history.current.past.shift();
      history.current.future = [];
    }
    next.updatedAt = new Date().toISOString();
    docRef.current = next;
    persist(next);
    setDoc(next);
    syncHist();
  }, [persist]);

  const undo = useCallback(() => {
    const h = history.current;
    if (!h.past.length) return;
    const prev = h.past.pop();
    if (docRef.current) h.future.push(docRef.current);
    docRef.current = prev;
    persist(prev);
    setDoc(prev);
    syncHist();
  }, [persist]);

  const redo = useCallback(() => {
    const h = history.current;
    if (!h.future.length) return;
    const next = h.future.pop();
    if (docRef.current) h.past.push(docRef.current);
    docRef.current = next;
    persist(next);
    setDoc(next);
    syncHist();
  }, [persist]);

  const replace = useCallback((next, keepHistory = false) => {
    if (!keepHistory) { history.current = { past: [], future: [] }; }
    docRef.current = next;
    persist(next);
    setDoc(next);
    syncHist();
  }, [persist]);

  return { doc, ready, update, replace, undo, redo, canUndo: hist.canUndo, canRedo: hist.canRedo };
}

export function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function readJSONFile(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      try { resolve(JSON.parse(String(fr.result))); } catch (e) { reject(e); }
    };
    fr.onerror = () => reject(fr.error);
    fr.readAsText(file);
  });
}
