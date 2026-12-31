/* Integrations: two-way calendar (publish a subscription feed, import .ics), email to task,
   public GitHub repos, JSON export/import. All of it runs in the browser. */
import React, { useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import { allLists, findList, newTask } from './seed';
import { downloadJSON, todayISO } from '../shared/store';
import { buildICS, parseICS, publishIcs, getToken } from './backup';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

function createTaskIn(d, listId, { title, desc, due, tags }, lang) {
  const e = findList(d, listId);
  if (!e) return null;
  d.counter = (d.counter || 0) + 1;
  const task = newTask(title || L(lang, 'مهمة من برّه', 'Incoming task'), e.list.statuses[0].id, 'CU-' + d.counter, {
    desc: desc || '', due: due || null, tags: tags || [],
  });
  task.statusLog = [{ statusId: task.statusId, at: task.createdAt }];
  e.list.tasks.unshift(task);
  return task;
}

export function IntegrationsModal({ open, onClose, doc, update, lang, t, toast, onOpenBackup }) {
  const L2 = (ar, en) => (lang === 'ar' ? ar : en);
  const lists = allLists(doc);
  const [targetList, setTargetList] = useState(lists[0]?.list.id || '');
  const [ghUser, setGhUser] = useState('');
  const [ghRepos, setGhRepos] = useState([]);
  const [ghState, setGhState] = useState('');
  const [icsBusy, setIcsBusy] = useState('');
  const [icsUrl, setIcsUrl] = useState('');
  const [icsMsg, setIcsMsg] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [mail, setMail] = useState({ from: '', subject: '', body: '' });
  const [mailMsg, setMailMsg] = useState('');
  const [fileRef, setFileRef] = useState(null);

  const settings = doc.settings || {};

  const publish = async () => {
    const token = getToken();
    if (!token) { setIcsMsg(L2('محتاج توكن GitHub من قسم النسخ الاحتياطي الأول.', 'Add a GitHub token in Backup & sync first.')); return; }
    setIcsBusy('publish'); setIcsMsg('');
    try {
      const ics = buildICS(doc, { lang });
      const r = await publishIcs(token, settings.gistId || '', ics);
      if (r.gistId && r.gistId !== settings.gistId) update(d => { d.settings = { ...(d.settings || {}), gistId: r.gistId }; });
      setIcsUrl(r.rawUrl);
      update(d => { d.settings = { ...(d.settings || {}), icsPublishedAt: new Date().toISOString(), icsUrl: r.rawUrl }; }, { noHistory: true });
      setIcsMsg(L2('اتنشر رابط الاشتراك — استخدمه في Google Calendar (From URL) أو Apple Calendar.', 'Subscription link published — use it in Google Calendar (From URL) or Apple Calendar.'));
    } catch (e) {
      setIcsMsg(L2('النشر فشل: ', 'Publish failed: ') + e.message);
    }
    setIcsBusy('');
  };

  const importICS = async (file) => {
    if (!file) return;
    const text = await file.text();
    const events = parseICS(text);
    if (!events.length) { setImportMsg(L2('مفيش أحداث في الملف.', 'No events in that file.')); return; }
    let added = 0;
    update(d => {
      events.forEach(ev => {
        const created = createTaskIn(d, targetList, { title: ev.title, desc: ev.desc, due: ev.due, tags: ['تقويم'] }, lang);
        if (created) added++;
      });
    });
    setImportMsg(L2('اتضاف ', 'Imported ') + added + L2(' مهمة من التقويم.', ' tasks from the calendar.'));
    toast?.(L2('اتضاف ', 'Imported ') + added);
  };

  const fromEmail = () => {
    if (!mail.subject.trim() && !mail.body.trim()) { setMailMsg(L2('حط موضوع أو نص الإيميل.', 'Add a subject or a body.')); return; }
    update(d => {
      createTaskIn(d, targetList, {
        title: mail.subject.trim() || L2('إيميل من ', 'Email from ') + (mail.from || ''),
        desc: [mail.from ? L2('من: ', 'From: ') + mail.from : '', mail.body].filter(Boolean).join('\n\n'),
        tags: ['إيميل'],
      }, lang);
    });
    setMail({ from: '', subject: '', body: '' });
    setMailMsg(L2('اتعملت مهمة من الإيميل.', 'Task created from the email.'));
  };

  const fromEml = async (file) => {
    if (!file) return;
    const text = await file.text();
    const [head, ...rest] = text.split(/\n\s*\n/);
    const body = rest.join('\n\n').slice(0, 4000);
    const get = (k) => {
      const m = head.match(new RegExp('^' + k + ':\\s*(.*)$', 'im'));
      return m ? m[1].trim() : '';
    };
    update(d => {
      createTaskIn(d, targetList, {
        title: get('Subject') || file.name,
        desc: [get('From') ? L2('من: ', 'From: ') + get('From') : '', body].filter(Boolean).join('\n\n'),
        tags: ['إيميل'],
      }, lang);
    });
    setMailMsg(L2('اتعملت مهمة من الملف: ', 'Task created from: ') + file.name);
  };

  const loadGh = async () => {
    const u = (ghUser || '').trim();
    if (!u) { setGhState(L2('اكتب اسم مستخدم الأول', 'Type a username first')); return; }
    setGhState('loading'); setGhRepos([]);
    try {
      const r = await fetch('https://api.github.com/users/' + encodeURIComponent(u) + '/repos?per_page=8&sort=updated');
      if (!r.ok) { setGhState(L2('مش لاقي المستخدم ده', 'User not found')); return; }
      const arr = await r.json();
      setGhRepos(arr.map(x => ({ name: x.full_name, stars: x.stargazers_count, issues: x.open_issues_count, url: x.html_url })));
      setGhState(arr.length ? '' : L2('مفيش ريبوهات عامة', 'No public repos'));
    } catch (e) { setGhState(L2('مش عارف أوصل لـGitHub', 'Could not reach GitHub')); }
  };

  return (
    <Modal open={open} onClose={onClose} title={L2('التكاملات والمزامنة', 'Integrations and sync')} size="modal-lg"
      footer={<button className="btn btn-primary" onClick={onClose}>{t('close')}</button>}>
      <div className="col" style={{ gap: 14 }}>
        <section className="bk-block">
          <div className="bk-head"><Icon name="archive" size={15} /><b>{L2('النسخ الاحتياطي', 'Backup')}</b><div className="grow" />
            <button className="btn btn-sm btn-primary" onClick={() => { onClose(); onOpenBackup && onOpenBackup(); }}>
              <Icon name="archive" size={13} />{L2('افتح النسخ والمزامنة', 'Open backup & sync')}
            </button>
          </div>
          <div className="small muted">{L2('نسخ تلقائية على الجهاز (آخر 20)، تصدير JSON، ومزامنة بين الأجهزة عبر Gist خاص.', 'Automatic on-device snapshots (last 20), JSON export, and cross-device sync through a private Gist.')}</div>
        </section>

        <section className="bk-block">
          <div className="bk-head"><Icon name="calendar" size={15} /><b>{L2('تقويم في الاتجاهين', 'Two-way calendar')}</b></div>
          <div className="small muted">{L2('انشر جدولك كرابط اشتراك .ics يقرأه Google/Apple Calendar، أو استورد أحداث من تقويم تاني. أي تعديل هنا يظهر بعد ما تعيد النشر.', 'Publish your schedule as an .ics subscription link for Google/Apple Calendar, or import events from another calendar. Re-publish after changes to refresh the feed.')}</div>
          <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn btn-sm btn-primary" onClick={publish} disabled={icsBusy === 'publish'}>
              <Icon name="upload" size={13} />{L2('انشر رابط الاشتراك', 'Publish subscription link')}
            </button>
            <button className="btn btn-sm" onClick={() => {
              const blob = new Blob([buildICS(doc, { lang })], { type: 'text/calendar;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a'); a.href = url; a.download = 'flowspace-tasks.ics'; a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1500);
            }}><Icon name="download" size={13} />{L2('نزّل .ics', 'Download .ics')}</button>
            <label className="btn btn-sm wk-file"><Icon name="upload" size={13} />{L2('استورد .ics / تصدير Google', 'Import .ics / Google export')}
              <input type="file" accept=".ics,text/calendar" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; importICS(f); }} />
            </label>
            <select className="select input-sm" value={targetList} onChange={e => setTargetList(e.target.value)}>
              {lists.map(({ space, list: l }) => <option key={l.id} value={l.id}>{space.name} › {l.name}</option>)}
            </select>
          </div>
          {icsUrl ? (
            <div className="bk-row" style={{ marginTop: 8 }}>
              <input className="input input-sm grow" readOnly value={icsUrl} dir="ltr" />
              <button className="btn btn-sm" onClick={() => { navigator.clipboard && navigator.clipboard.writeText(icsUrl); toast?.(L2('اتنسخ', 'Copied')); }}><Icon name="copy" size={13} />{t('copy')}</button>
            </div>
          ) : null}
          {icsMsg ? <div className="small bk-msg">{icsMsg}</div> : null}
          {importMsg ? <div className="small bk-msg">{importMsg}</div> : null}
        </section>

        <section className="bk-block">
          <div className="bk-head"><Icon name="inbox" size={15} /><b>{L2('إيميل لمهمة', 'Email to task')}</b></div>
          <div className="small muted">{L2('من غير سيرفر: الصق إيميل أو ارفع ملف .eml ويتحول لمهمة على الجهاز. عنوان بريد حقيقي محتاج نقطة استقبال صغيرة (Worker مجاني + Email Routing) — التفاصيل تحت.', 'No server needed: paste an email or upload a .eml and it becomes a task on this device. A real mailbox address needs a tiny receiving endpoint (free Worker + Email Routing) — details below.')}</div>
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
            <input className="input input-sm" style={{ width: 190 }} placeholder={L2('من (اختياري)', 'From (optional)')} value={mail.from} onChange={e => setMail({ ...mail, from: e.target.value })} />
            <input className="input input-sm grow" placeholder={L2('الموضوع', 'Subject')} value={mail.subject} onChange={e => setMail({ ...mail, subject: e.target.value })} />
          </div>
          <textarea className="textarea" rows={3} style={{ marginTop: 6 }} placeholder={L2('نص الإيميل…', 'Email body…')} value={mail.body} onChange={e => setMail({ ...mail, body: e.target.value })} />
          <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
            <button className="btn btn-sm btn-primary" onClick={fromEmail}><Icon name="plus" size={13} />{L2('اعمل مهمة', 'Create task')}</button>
            <label className="btn btn-sm wk-file"><Icon name="upload" size={13} />{L2('ارفع .eml', 'Upload .eml')}
              <input type="file" accept=".eml,message/rfc822,text/plain" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; fromEml(f); }} />
            </label>
            <select className="select input-sm" value={targetList} onChange={e => setTargetList(e.target.value)}>
              {lists.map(({ space, list: l }) => <option key={l.id} value={l.id}>{space.name} › {l.name}</option>)}
            </select>
          </div>
          {mailMsg ? <div className="small bk-msg">{mailMsg}</div> : null}
          <details className="bk-details">
            <summary>{L2('إزاي تعمل عنوان بريد حقيقي؟', 'How to get a real mailbox address')}</summary>
            <div className="small muted">
              {L2('التطبيق ده بيشتغل كله على الجهاز، فمفيش سيرفر يستقبل بريد. لو عايز عنوان زي task@yourdomain يوصلك مهمة أوتوماتيك: اعمل Cloudflare Email Routing (مجاني) على دومينك ووجّهه لـWorker صغير يضيف المهمة للـGist، والتطبيق يسحبها من الـGist بمزامنة دورية. ده محتاج حساب Cloudflare ودومين — قوللي وأنا أجهزه لك.', 'This app runs entirely on the device, so nothing can receive mail. For an address like task@yourdomain that becomes a task automatically: use free Cloudflare Email Routing on your domain, point it at a small Worker that appends to the same Gist, and the app pulls it with periodic sync. That needs a Cloudflare account and a domain — say the word and I set it up.')}
            </div>
          </details>
        </section>

        <section className="bk-block">
          <div className="bk-head"><Icon name="link" size={15} /><b>{L2('GitHub عام (من غير تسجيل دخول)', 'Public GitHub (no sign-in)')}</b></div>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" style={{ flex: 1 }} value={ghUser} placeholder="octocat" onChange={e => setGhUser(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') loadGh(); }} />
            <button className="btn" onClick={loadGh}>{L2('اعرض', 'Load')}</button>
          </div>
          {ghState ? <div className="small muted">{ghState === 'loading' ? L2('بيحمّل…', 'Loading…') : ghState}</div> : null}
          {ghRepos.length ? (
            <div className="integ-repos">
              {ghRepos.map(rp => (
                <div key={rp.name} className="integ-repo">
                  <a href={rp.url} target="_blank" rel="noreferrer" className="integ-repo-name">{rp.name}</a>
                  <span className="tiny muted">★ {rp.stars} · {L2('مشاكل', 'issues')} {rp.issues}</span>
                  <button className="btn btn-sm" onClick={() => {
                    update(d => { createTaskIn(d, targetList, { title: L2('متابعة ريبو ', 'Follow up repo ') + rp.name, desc: rp.url }, lang); });
                    toast?.(L2('اتضافت مهمة المتابعة', 'Follow-up task added'));
                  }}>{L2('ضيف مهمة', 'Add task')}</button>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <section className="bk-block">
          <div className="bk-head"><Icon name="download" size={15} /><b>{L2('ملف JSON', 'JSON file')}</b></div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-sm" onClick={() => { downloadJSON(doc, 'flowspace-backup.json'); toast?.(t('export_done')); }}><Icon name="download" size={13} />{t('export_json')}</button>
            <label className="btn btn-sm wk-file"><Icon name="upload" size={13} />{t('import_json')}
              <input type="file" accept="application/json,.json" hidden onChange={async e => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                try {
                  const data = JSON.parse(await f.text());
                  if (!data || !Array.isArray(data.spaces)) throw new Error('bad');
                  update(d => { Object.keys(d).forEach(k => delete d[k]); Object.assign(d, data); });
                  toast?.(t('import_done'));
                } catch (err) { toast?.(t('import_failed')); }
              }} />
            </label>
          </div>
        </section>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ share */
export function ShareModal({ open, onClose, doc, list, lang, t, toast }) {
  const L2 = (ar, en) => (lang === 'ar' ? ar : en);
  const link = location.origin + location.pathname;
  const listLink = link + '#list-' + (list ? list.id : '');
  const asMarkdown = () => {
    if (!list) return '';
    const lines = ['# ' + list.name, ''];
    (list.tasks || []).forEach(tk => {
      const st = (list.statuses || []).find(s => s.id === tk.statusId);
      lines.push('- [ ] ' + (tk.title || '') + (tk.due ? ' · ' + tk.due : '') + (st ? ' · ' + (st.name[lang] || st.name.ar) : ''));
    });
    return lines.join('\n');
  };
  const copy = (text) => { navigator.clipboard && navigator.clipboard.writeText(text); toast?.(L2('اتنسخ', 'Copied')); };

  return (
    <Modal open={open} onClose={onClose} title={L2('مشاركة', 'Share')} size="sm"
      footer={<button className="btn btn-primary" onClick={onClose}>{t('close')}</button>}>
      <div className="col" style={{ gap: 10 }}>
        <div className="small muted">{L2('التطبيق شغال من لينك عام، والبيانات على جهازك. اللي تحت وظايف حقيقية بتنسخ أو تنزّل فعلاً.', 'The app lives at a public link and the data stays on your device. Everything below actually copies or downloads.')}</div>
        <div className="bk-row">
          <input className="input input-sm grow" readOnly value={link} dir="ltr" />
          <button className="btn btn-sm" onClick={() => copy(link)}><Icon name="copy" size={13} />{t('copy')}</button>
        </div>
        {list ? (
          <>
            <div className="bk-row">
              <input className="input input-sm grow" readOnly value={listLink} dir="ltr" />
              <button className="btn btn-sm" onClick={() => copy(listLink)}><Icon name="link" size={13} />{L2('لينك القايمة', 'List link')}</button>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn btn-sm" onClick={() => copy(asMarkdown())}><Icon name="file" size={13} />{L2('انسخ كـ Markdown', 'Copy as Markdown')}</button>
              <button className="btn btn-sm" onClick={() => {
                const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = url; a.download = (list.name || 'list') + '.json'; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
              }}><Icon name="download" size={13} />{L2('نزّل القايمة JSON', 'Download list JSON')}</button>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
