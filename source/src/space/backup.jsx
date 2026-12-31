/* Backups and sync.
   - Automatic snapshots into a second IndexedDB database (last 20 kept), one-click restore.
   - Periodic JSON export (download) on a schedule you choose.
   - Optional cross-device sync through a private GitHub Gist, with a token from Settings,
     a "test connection" button and a simple conflict rule: newest wins, and a local copy is
     saved before any merge. */
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import { downloadJSON } from '../shared/store';

const BDB = 'flowspace-backups';
const STORE = 'snapshots';
const MAX_SNAPSHOTS = 20;
const TOKEN_KEY = 'flowspace.gist.token';

export function openBackupDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const req = indexedDB.open(BDB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: 'id' });
        os.createIndex('at', 'at');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const tx = (db, mode) => db.transaction(STORE, mode).objectStore(STORE);

export async function listSnapshots() {
  try {
    const db = await openBackupDB();
    return await new Promise((resolve, reject) => {
      const out = [];
      const req = tx(db, 'readonly').openCursor(null, 'prev');
      req.onsuccess = () => {
        const cur = req.result;
        if (cur) { out.push({ id: cur.value.id, at: cur.value.at, kind: cur.value.kind, tasks: cur.value.tasks, bytes: cur.value.bytes }); cur.continue(); }
        else resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) { return []; }
}

export async function saveSnapshot(doc, kind = 'auto') {
  try {
    const db = await openBackupDB();
    const id = 'snap-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const payload = JSON.stringify(doc);
    const tasks = (doc.spaces || []).reduce((n, sp) => n + [...(sp.lists || []), ...(sp.folders || []).flatMap(f => f.lists || [])].reduce((m, l) => m + (l.tasks || []).length, 0), 0);
    await new Promise((resolve, reject) => {
      const r = tx(db, 'readwrite').put({ id, at: new Date().toISOString(), kind, tasks, bytes: payload.length, doc });
      r.onsuccess = () => resolve();
      r.onerror = () => reject(r.error);
    });
    /* keep only the newest MAX_SNAPSHOTS */
    const all = await listSnapshots();
    const extra = all.slice(MAX_SNAPSHOTS);
    if (extra.length) {
      await Promise.all(extra.map(s => new Promise((resolve) => {
        const r = tx(db, 'readwrite').delete(s.id);
        r.onsuccess = () => resolve();
        r.onerror = () => resolve();
      })));
    }
    return id;
  } catch (e) { return null; }
}

export async function getSnapshot(id) {
  try {
    const db = await openBackupDB();
    return await new Promise((resolve, reject) => {
      const r = tx(db, 'readonly').get(id);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    });
  } catch (e) { return null; }
}

/* ------------------------------------------------------------------ GitHub Gist */
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } };
export const setToken = (v) => { try { localStorage.setItem(TOKEN_KEY, v || ''); } catch (e) { /* ignore */ } };

const gh = (token, path, opts = {}) => fetch('https://api.github.com' + path, {
  ...opts,
  headers: {
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
    ...(opts.headers || {}),
  },
});

export async function gistTest(token) {
  const r = await gh(token, '/user');
  if (!r.ok) throw new Error('auth ' + r.status);
  const u = await r.json();
  return { login: u.login };
}

export async function gistPush(token, gistId, doc, extraFiles = {}) {
  const files = { 'flowspace.json': { content: JSON.stringify({ savedAt: new Date().toISOString(), doc }, null, 1) }, ...extraFiles };
  if (!gistId) {
    const r = await gh(token, '/gists', { method: 'POST', body: JSON.stringify({ description: 'Flowspace backup', public: false, files }) });
    if (!r.ok) throw new Error('push ' + r.status);
    const g = await r.json();
    return { gistId: g.id, url: g.html_url };
  }
  const r = await gh(token, '/gists/' + gistId, { method: 'PATCH', body: JSON.stringify({ files }) });
  if (!r.ok) throw new Error('push ' + r.status);
  const g = await r.json();
  return { gistId: g.id, url: g.html_url };
}

export async function gistPull(token, gistId) {
  const r = await gh(token, '/gists/' + gistId);
  if (!r.ok) throw new Error('pull ' + r.status);
  const g = await r.json();
  const file = g.files && g.files['flowspace.json'];
  if (!file) throw new Error('no-file');
  let content = file.content;
  if ((file.truncated || !content) && file.raw_url) {
    const rr = await fetch(file.raw_url);
    content = await rr.text();
  }
  const parsed = JSON.parse(content);
  return { doc: parsed.doc || parsed, savedAt: parsed.savedAt || g.updated_at, url: g.html_url, files: g.files || {} };
}

/** Publish the calendar feed into the same gist and return a URL a calendar app can subscribe to. */
export async function publishIcs(token, gistId, ics) {
  const out = await gistPush(token, gistId, null, { 'flowspace.ics': { content: ics } }).catch(async (e) => {
    /* a push with a null doc would overwrite the backup file; send only the ics instead */
    const files = { 'flowspace.ics': { content: ics } };
    const r = await gh(token, gistId ? '/gists/' + gistId : '/gists', {
      method: gistId ? 'PATCH' : 'POST',
      body: JSON.stringify(gistId ? { files } : { description: 'Flowspace calendar', public: false, files }),
    });
    if (!r.ok) throw e;
    const g = await r.json();
    return { gistId: g.id, url: g.html_url };
  });
  const r = await gh(token, '/gists/' + out.gistId);
  const g = await r.json();
  const f = g.files && g.files['flowspace.ics'];
  return { gistId: out.gistId, rawUrl: f ? (f.raw_url || '') : '', htmlUrl: g.html_url };
}

/* ------------------------------------------------------------------ ICS */
const pad = (n) => String(n).padStart(2, '0');
const icsDate = (iso) => String(iso || '').replace(/-/g, '');

export function buildICS(doc, opts = {}) {
  const lang = opts.lang || 'ar';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'PRODID:-//Flowspace//Tasks//' + (lang === 'ar' ? 'AR' : 'EN'),
    'X-WR-CALNAME:Flowspace',
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  (doc.spaces || []).forEach(sp => {
    [...(sp.lists || []), ...((sp.folders || []).flatMap(f => f.lists || []))].forEach(l => {
      (l.tasks || []).forEach(tk => {
        if (!tk.due) return;
        const d = icsDate(tk.due);
        const summary = String(tk.title || '').replace(/[\n\r,;]/g, ' ');
        const desc = String((tk.desc || '') + '\n' + sp.name + ' / ' + l.name).replace(/[\n\r,;]/g, ' ');
        lines.push('BEGIN:VEVENT', `UID:${tk.id}@flowspace`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${summary}`, `DESCRIPTION:${desc}`, 'END:VEVENT');
      });
    });
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

const unescapeIcs = (s) => String(s || '').replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\:/g, ':');

export function parseICS(text) {
  const raw = String(text || '').replace(/\r\n/g, '\n');
  const unfolded = raw.replace(/\n[ \t]/g, '');
  const out = [];
  unfolded.split('BEGIN:VEVENT').slice(1).forEach(block => {
    const body = block.split('END:VEVENT')[0];
    const get = (k) => {
      const m = body.match(new RegExp('^' + k + '[^:\\n]*:(.*)$', 'im'));
      return m ? m[1].trim() : '';
    };
    const dt = get('DTSTART');
    let due = '';
    if (dt) {
      const clean = dt.replace(/[^0-9TZ]/g, '');
      if (clean.length >= 8) due = clean.slice(0, 4) + '-' + clean.slice(4, 6) + '-' + clean.slice(6, 8);
    }
    const title = unescapeIcs(get('SUMMARY'));
    if (!title && !due) return;
    out.push({ title: title || '(بدون عنوان)', due: due || null, desc: unescapeIcs(get('DESCRIPTION')), uid: get('UID') });
  });
  return out;
}

/* ------------------------------------------------------------------ modal */
export function BackupModal({ open, onClose, doc, update, replace, lang, t, toast, onRestore }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const [snaps, setSnaps] = useState([]);
  const [busy, setBusy] = useState('');
  const [token, setTok] = useState(() => getToken());
  const [gistId, setGistId] = useState(() => (doc.settings && doc.settings.gistId) || '');
  const [who, setWho] = useState('');
  const [msg, setMsg] = useState('');
  const [lastSync, setLastSync] = useState(() => (doc.settings && doc.settings.lastSyncAt) || '');
  const settings = doc.settings || {};
  const auto = settings.autoBackup || { enabled: true, minutes: 15 };

  const refresh = async () => setSnaps(await listSnapshots());
  useEffect(() => { if (open) refresh(); }, [open]);

  const patchSettings = (patch) => update(d => { d.settings = { ...(d.settings || {}), ...patch }; });

  const snapshotNow = async (kind = 'manual') => {
    setBusy('snap');
    const id = await saveSnapshot(doc, kind);
    await refresh();
    setBusy('');
    toast?.(id ? L('اتعملت نسخة احتياطية', 'Backup taken') : L('مش قادر أعمل نسخة', 'Could not take a backup'));
  };

  const restore = async (snap) => {
    const full = await getSnapshot(snap.id);
    if (!full || !full.doc) { setMsg(L('النسخة دي مش موجودة', 'That snapshot is missing')); return; }
    await saveSnapshot(doc, 'before-restore');
    replace(full.doc);
    await refresh();
    toast?.(L('رجّعت النسخة', 'Snapshot restored'));
    onRestore && onRestore();
  };

  const testConn = async () => {
    if (!token.trim()) { setMsg(L('حط التوكن الأول', 'Add a token first')); return; }
    setBusy('test'); setMsg('');
    try {
      const u = await gistTest(token.trim());
      setToken(token.trim());
      setWho(u.login);
      setMsg(L('الاتصال شغال — ', 'Connected as ') + u.login);
    } catch (e) {
      setMsg(L('التوكن مش مقبول (', 'Token rejected (') + e.message + ')');
    }
    setBusy('');
  };

  const push = async () => {
    if (!token.trim()) { setMsg(L('محتاج توكن GitHub بصلاحية gist', 'Needs a GitHub token with gist scope')); return; }
    setBusy('push'); setMsg('');
    try {
      await saveSnapshot(doc, 'before-push');
      const r = await gistPush(token.trim(), gistId, doc);
      setGistId(r.gistId);
      setLastSync(new Date().toISOString());
      patchSettings({ gistId: r.gistId, lastSyncAt: new Date().toISOString() });
      setMsg(L('اترفعت نسخة على الـGist', 'Pushed to the Gist'));
      await refresh();
    } catch (e) { setMsg(L('فشل الرفع: ', 'Push failed: ') + e.message); }
    setBusy('');
  };

  const pull = async () => {
    if (!token.trim() || !gistId) { setMsg(L('محتاج توكن وGist ID', 'Needs a token and a Gist ID')); return; }
    setBusy('pull'); setMsg('');
    try {
      const remote = await gistPull(token.trim(), gistId);
      const localAt = new Date(doc.updatedAt || 0).getTime();
      const remoteAt = new Date(remote.savedAt || 0).getTime();
      await saveSnapshot(doc, 'before-merge');
      if (remoteAt > localAt) {
        replace(remote.doc);
        setMsg(L('النسخة البعيدة أحدث — استرجعتها وحفظت نسخة من المحلية قبل الدمج.', 'The remote copy was newer — restored it and kept a local copy from before the merge.'));
      } else {
        setMsg(L('نسختك المحلية أحدث — محتاج ترفعها بدل ما تسحب.', 'Your local copy is newer — push instead of pulling.'));
      }
      setLastSync(new Date().toISOString());
      patchSettings({ lastSyncAt: new Date().toISOString() });
      await refresh();
    } catch (e) { setMsg(L('فشل السحب: ', 'Pull failed: ') + e.message); }
    setBusy('');
  };

  const autoSync = async () => {
    if (!token.trim() || !gistId) return;
    try {
      const remote = await gistPull(token.trim(), gistId);
      const localAt = new Date(doc.updatedAt || 0).getTime();
      const remoteAt = new Date(remote.savedAt || 0).getTime();
      if (remoteAt > localAt + 2000) {
        await saveSnapshot(doc, 'before-auto-merge');
        replace(remote.doc);
        setMsg(L('اتزامنت من الـGist (البعيد كان أحدث)', 'Synced from the Gist (remote was newer)'));
      } else if (localAt > remoteAt + 2000) {
        await saveSnapshot(doc, 'before-auto-push');
        await gistPush(token.trim(), gistId, doc);
        setMsg(L('اتزامنت للـGist (المحلي كان أحدث)', 'Synced to the Gist (local was newer)'));
      }
      setLastSync(new Date().toISOString());
      patchSettings({ lastSyncAt: new Date().toISOString() });
      await refresh();
    } catch (e) { setMsg(L('فشل المزامنة: ', 'Sync failed: ') + e.message); }
  };

  const when = (iso) => new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  const kb = (n) => (n > 1024 ? Math.round(n / 1024) + ' KB' : n + ' B');

  return (
    <Modal open={open} onClose={onClose} title={L('النسخ الاحتياطي والمزامنة', 'Backup & sync')} size="modal-lg"
      sub={L('نسخ تلقائية على الجهاز، تصدير JSON، ومزامنة اختيارية بين الأجهزة عبر Gist خاص.', 'Automatic on-device snapshots, JSON export, and optional cross-device sync through a private Gist.')}
      footer={<button className="btn btn-primary" onClick={onClose}>{t('close')}</button>}>
      <div className="col" style={{ gap: 14 }}>
        <section className="bk-block">
          <div className="bk-head">
            <Icon name="archive" size={15} />
            <b>{L('النسخ على الجهاز', 'On-device snapshots')}</b>
            <span className="tiny muted">{snaps.length}/20</span>
            <div className="grow" />
            <button className="btn btn-sm btn-primary" onClick={() => snapshotNow('manual')} disabled={busy === 'snap'}>
              <Icon name="plus" size={13} />{L('نسخة الآن', 'Snapshot now')}
            </button>
          </div>
          <div className="bk-row">
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={auto.enabled !== false} onChange={e => patchSettings({ autoBackup: { ...auto, enabled: e.target.checked } })} />
              <span className="small">{L('نسخة تلقائية كل', 'Automatic snapshot every')}</span>
            </label>
            <input className="input input-sm" style={{ width: 70 }} type="number" min="1" max="240" value={auto.minutes || 15}
              onChange={e => patchSettings({ autoBackup: { ...auto, minutes: Math.max(1, Number(e.target.value) || 15) } })} />
            <span className="small muted">{L('دقيقة (آخر 20 نسخة بتتحفظ)', 'minutes (last 20 kept)')}</span>
            <div className="grow" />
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={!!settings.autoExport} onChange={e => patchSettings({ autoExport: e.target.checked })} />
              <span className="small">{L('تصدير JSON دوري', 'Periodic JSON export')}</span>
            </label>
          </div>
          <div className="bk-list">
            {!snaps.length && <div className="small muted">{L('لسه مفيش نسخ — أول نسخة بتتعمل تلقائيًا بعد أول تعديل.', 'No snapshots yet — the first one lands after your first change.')}</div>}
            {snaps.map(sn => (
              <div key={sn.id} className="bk-item">
                <Icon name="clock" size={13} />
                <span className="small grow">{when(sn.at)}</span>
                <span className="tiny muted">{sn.tasks} {L('مهمة', 'tasks')} · {kb(sn.bytes || 0)}</span>
                <span className="bk-kind">{sn.kind === 'manual' ? L('يدوي', 'manual') : sn.kind === 'before-merge' ? L('قبل الدمج', 'pre-merge') : sn.kind === 'before-restore' ? L('قبل الاسترجاع', 'pre-restore') : L('تلقائي', 'auto')}</span>
                <button className="btn btn-xs" onClick={() => restore(sn)}><Icon name="undo" size={12} />{L('استرجاع', 'Restore')}</button>
              </div>
            ))}
          </div>
        </section>

        <section className="bk-block">
          <div className="bk-head">
            <Icon name="repeat" size={15} />
            <b>{L('مزامنة بين الأجهزة (GitHub Gist خاص)', 'Cross-device sync (private GitHub Gist)')}</b>
          </div>
          <div className="small muted">{L('التوكن بيتحفظ على الجهاز ده بس. الصلاحية المطلوبة: gist.', 'The token is stored on this device only. Required scope: gist.')}</div>
          <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
            <input className="input grow" type="password" placeholder={L('GitHub token (gist)', 'GitHub token (gist)')} value={token} onChange={e => setTok(e.target.value)} />
            <button className="btn btn-sm" onClick={testConn} disabled={busy === 'test'}><Icon name="link" size={13} />{L('جرّب الاتصال', 'Test connection')}</button>
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
            <input className="input grow" placeholder={L('Gist ID (بيتملى لوحده بعد أول رفع)', 'Gist ID (filled after the first push)')} value={gistId} onChange={e => setGistId(e.target.value)} />
            <button className="btn btn-sm" onClick={push} disabled={busy === 'push'}><Icon name="upload" size={13} />{L('ارفع', 'Push')}</button>
            <button className="btn btn-sm" onClick={pull} disabled={busy === 'pull'}><Icon name="download" size={13} />{L('اسحب', 'Pull')}</button>
            <button className="btn btn-sm" onClick={autoSync}>{L('زامن دلوقتي', 'Sync now')}</button>
          </div>
          <div className="row wrap" style={{ gap: 10, marginTop: 8 }}>
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={!!settings.gistAuto} onChange={e => patchSettings({ gistAuto: e.target.checked })} />
              <span className="small">{L('مزامنة تلقائية كل 5 دقايق', 'Auto-sync every 5 minutes')}</span>
            </label>
            <span className="tiny muted">{L('آخر مزامنة: ', 'Last sync: ')}{lastSync ? when(lastSync) : '—'}</span>
            <span className="tiny muted">{L('قاعدة التعارض: الأحدث يكسب، ونسخة محلية بتتحفظ قبل الدمج.', 'Conflict rule: newest wins, and a local copy is saved before merging.')}</span>
          </div>
          {msg ? <div className="small bk-msg">{msg}</div> : null}
        </section>

        <section className="bk-block">
          <div className="bk-head"><Icon name="download" size={15} /><b>{L('ملف JSON', 'JSON file')}</b></div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-sm" onClick={() => { downloadJSON(doc, 'flowspace-backup.json'); toast?.(t('export_done')); }}>
              <Icon name="download" size={13} />{t('export_json')}
            </button>
            <button className="btn btn-sm" onClick={() => snapshotNow('manual')}><Icon name="archive" size={13} />{L('احفظ نسخة محلية', 'Save a local snapshot')}</button>
          </div>
        </section>
      </div>
    </Modal>
  );
}
