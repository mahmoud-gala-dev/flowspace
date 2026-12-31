/* A real docs/wiki surface: headings, images, tables, embeds, page links and comments.
   Documents stay in the local Flowspace document, like everything else. */
import React, { useMemo, useState } from 'react';
import { Icon, cls, EmptyState } from '../shared/ui';
import { uid } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const nowISO = () => new Date().toISOString();

export const BLOCK_TYPES = [
  { id: 'p', ar: 'فقرة', en: 'Paragraph', icon: 'edit' },
  { id: 'h1', ar: 'عنوان 1', en: 'Heading 1', icon: 'file' },
  { id: 'h2', ar: 'عنوان 2', en: 'Heading 2', icon: 'file' },
  { id: 'h3', ar: 'عنوان 3', en: 'Heading 3', icon: 'file' },
  { id: 'bullet', ar: 'نقطة', en: 'Bullet', icon: 'list' },
  { id: 'check', ar: 'مربع اختيار', en: 'Checklist', icon: 'check' },
  { id: 'quote', ar: 'اقتباس', en: 'Quote', icon: 'comment' },
  { id: 'divider', ar: 'فاصل', en: 'Divider', icon: 'minus' },
  { id: 'image', ar: 'صورة', en: 'Image', icon: 'image' },
  { id: 'table', ar: 'جدول', en: 'Table', icon: 'columns' },
  { id: 'embed', ar: 'تضمين', en: 'Embed', icon: 'globe' },
  { id: 'link', ar: 'صفحة داخلية', en: 'Link a page', icon: 'link' },
];

const newBlock = (type, extra = {}) => ({
  id: uid('blk'), type,
  text: '',
  ...(type === 'table' ? { rows: [['', ''], ['', '']] } : {}),
  ...(type === 'image' ? { src: '' } : {}),
  ...(type === 'embed' ? { url: '' } : {}),
  ...(type === 'check' ? { checked: false } : {}),
  ...extra,
});

/** Old docs stored a plain body string; turn it into paragraphs once. */
export function migrateDocs(doc) {
  let n = 0;
  (doc.docs || []).forEach(dc => {
    if (Array.isArray(dc.blocks)) return;
    const body = String(dc.body || '');
    dc.blocks = body
      ? body.split(/\n{2,}/).map(chunk => newBlock('p', { text: chunk }))
      : [newBlock('p')];
    delete dc.body;
    n++;
  });
  return n;
}

function embedSrc(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/);
  if (yt) return 'https://www.youtube.com/embed/' + yt[1];
  const vimeo = u.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return 'https://player.vimeo.com/video/' + vimeo[1];
  return u;
}

export function DocsView({ doc, update, lang, t, toast }) {
  const spaces = doc.spaces || [];
  const [spaceId, setSpaceId] = useState(spaces[0]?.id || '');
  const [activeId, setActiveId] = useState(null);
  const [railOpen, setRailOpen] = useState(true);
  const [comment, setComment] = useState('');
  const allDocs = doc.docs || [];
  const docs = useMemo(() => allDocs.filter(d => !spaceId || d.spaceId === spaceId), [allDocs, spaceId]);
  const active = docs.find(d => d.id === activeId) || docs[0] || null;

  const addDoc = () => {
    const id = uid('doc');
    update(d => {
      d.docs = [{
        id, spaceId: spaceId || (d.spaces[0] || {}).id || null,
        title: L(lang, 'صفحة جديدة', 'New page'),
        blocks: [newBlock('p')], comments: [], createdAt: nowISO(), updatedAt: nowISO(),
      }, ...(d.docs || [])];
    });
    setActiveId(id);
  };
  const patchDoc = (id, patch) => update(d => {
    const x = (d.docs || []).find(y => y.id === id);
    if (x) Object.assign(x, patch, { updatedAt: nowISO() });
  }, { noHistory: true });
  const delDoc = (id) => { update(d => { d.docs = (d.docs || []).filter(y => y.id !== id); }); setActiveId(null); };
  const spaceName = (id) => (spaces.find(s => s.id === id) || {}).name || L(lang, 'بدون مساحة', 'No space');

  const blocks = (active && active.blocks) || [];
  const setBlocks = (next) => active && patchDoc(active.id, { blocks: next });
  const patchBlock = (id, patch) => setBlocks(blocks.map(b => (b.id === id ? { ...b, ...patch } : b)));
  const moveBlock = (id, dir) => {
    const i = blocks.findIndex(b => b.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    const next = blocks.slice();
    const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
    setBlocks(next);
  };
  const removeBlock = (id) => setBlocks(blocks.filter(b => b.id !== id));
  const addBlock = (type) => setBlocks([...blocks, newBlock(type)]);

  const backlinks = useMemo(() => {
    if (!active) return [];
    return allDocs.filter(d => d.id !== active.id && (d.blocks || []).some(b => b.type === 'link' && b.docId === active.id));
  }, [allDocs, active]);

  const onImageFile = async (blockId, file) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) { toast?.(L(lang, 'الصورة أكبر من 1.5 ميجا', 'Image is over 1.5 MB')); return; }
    const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
    patchBlock(blockId, { src: data });
  };

  const renderBlock = (b) => {
    const ctl = (
      <div className="wk-block-ctl">
        <select className="select input-sm wk-type" value={b.type} onChange={e => {
          const type = e.target.value;
          patchBlock(b.id, { type, ...(type === 'table' && !b.rows ? { rows: [['', ''], ['', '']] } : {}), ...(type === 'image' && !b.src ? { src: '' } : {}), ...(type === 'embed' && !b.url ? { url: '' } : {}) });
        }}>
          {BLOCK_TYPES.map(x => <option key={x.id} value={x.id}>{lang === 'ar' ? x.ar : x.en}</option>)}
        </select>
        <button className="icon-btn wk-mini" title={L(lang, 'لأعلى', 'Up')} onClick={() => moveBlock(b.id, -1)}><Icon name="chevron" size={12} style={{ transform: 'rotate(-90deg)' }} /></button>
        <button className="icon-btn wk-mini" title={L(lang, 'لأسفل', 'Down')} onClick={() => moveBlock(b.id, 1)}><Icon name="chevron" size={12} style={{ transform: 'rotate(90deg)' }} /></button>
        <button className="icon-btn wk-mini" title={t('delete')} onClick={() => removeBlock(b.id)}><Icon name="trash" size={12} /></button>
      </div>
    );

    if (b.type === 'divider') return <div key={b.id} className="wk-block wk-divider">{ctl}<hr /></div>;
    if (b.type === 'image') return (
      <div key={b.id} className="wk-block">
        {ctl}
        {b.src ? <img className="wk-img" src={b.src} alt={b.text || 'image'} /> : null}
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input className="input input-sm grow" placeholder={L(lang, 'رابط صورة', 'Image URL')} value={b.src && b.src.startsWith('data:') ? '' : b.src}
            onChange={e => patchBlock(b.id, { src: e.target.value })} />
          <label className="btn btn-sm wk-file">{L(lang, 'ارفع صورة', 'Upload image')}
            <input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; onImageFile(b.id, f); }} />
          </label>
          <input className="input input-sm" style={{ width: 160 }} placeholder={L(lang, 'وصف الصورة', 'Caption')} value={b.text || ''} onChange={e => patchBlock(b.id, { text: e.target.value })} />
        </div>
      </div>
    );
    if (b.type === 'table') {
      const rows = b.rows || [['', '']];
      const cols = rows[0] ? rows[0].length : 2;
      const setCell = (ri, ci, v) => {
        const next = rows.map(r => r.slice());
        next[ri][ci] = v;
        patchBlock(b.id, { rows: next });
      };
      return (
        <div key={b.id} className="wk-block">
          {ctl}
          <table className="wk-table">
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {Array.from({ length: cols }, (_, ci) => (
                    <td key={ci}>
                      <input className="wk-cell" value={r[ci] || ''} onChange={e => setCell(ri, ci, e.target.value)}
                        placeholder={ri === 0 ? L(lang, 'عنوان', 'Header') : ''} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn btn-xs" onClick={() => patchBlock(b.id, { rows: [...rows, Array.from({ length: cols }, () => '')] })}><Icon name="plus" size={11} />{L(lang, 'صف', 'Row')}</button>
            <button className="btn btn-xs" onClick={() => patchBlock(b.id, { rows: rows.map(r => [...r, '']) })}><Icon name="plus" size={11} />{L(lang, 'عمود', 'Column')}</button>
          </div>
        </div>
      );
    }
    if (b.type === 'embed') return (
      <div key={b.id} className="wk-block">
        {ctl}
        <input className="input input-sm" placeholder={L(lang, 'رابط للتضمين (يوتيوب، فيميو، أي صفحة)', 'URL to embed (YouTube, Vimeo, any page)')} value={b.url || ''}
          onChange={e => patchBlock(b.id, { url: e.target.value })} />
        {b.url ? <div className="wk-embed"><iframe src={embedSrc(b.url)} title="embed" loading="lazy" /></div> : null}
      </div>
    );
    if (b.type === 'link') return (
      <div key={b.id} className="wk-block">
        {ctl}
        <div className="row" style={{ gap: 6 }}>
          <select className="select input-sm grow" value={b.docId || ''} onChange={e => patchBlock(b.id, { docId: e.target.value })}>
            <option value="">{L(lang, 'اختار صفحة…', 'Pick a page…')}</option>
            {allDocs.filter(x => x.id !== active.id).map(x => <option key={x.id} value={x.id}>{x.title || '—'}</option>)}
          </select>
          {b.docId ? (
            <button className="btn btn-sm" onClick={() => { setSpaceId(''); setActiveId(b.docId); }}>
              <Icon name="link" size={13} />{L(lang, 'افتح', 'Open')}
            </button>
          ) : null}
        </div>
        {b.docId ? <div className="wk-pagelink"><Icon name="file" size={13} />{(allDocs.find(x => x.id === b.docId) || {}).title}</div> : null}
      </div>
    );
    if (b.type === 'check') return (
      <div key={b.id} className="wk-block wk-check">
        {ctl}
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={!!b.checked} onChange={e => patchBlock(b.id, { checked: e.target.checked })} />
          <input className={cls('wk-inline', b.checked && 'is-done')} value={b.text || ''} placeholder={L(lang, 'بند…', 'Item…')} onChange={e => patchBlock(b.id, { text: e.target.value })} />
        </label>
      </div>
    );
    const tag = b.type === 'h1' ? 'h1' : b.type === 'h2' ? 'h2' : b.type === 'h3' ? 'h3' : b.type === 'quote' ? 'blockquote' : 'div';
    return (
      <div key={b.id} className={cls('wk-block', 'wk-' + b.type)}>
        {ctl}
        <textarea
          className={cls('wk-input', 'is-' + b.type)}
          rows={b.type === 'p' ? 2 : 1}
          value={b.text || ''}
          placeholder={b.type.startsWith('h') ? L(lang, 'عنوان…', 'Heading…') : L(lang, 'اكتب هنا…', 'Type here…')}
          onChange={e => patchBlock(b.id, { text: e.target.value })} />
      </div>
    );
  };

  return (
    <div className={cls('docs-wrap wk-docs', !railOpen && 'is-rail-closed')}>
      <aside className="docs-side">
        <div className="docs-side-head">
          <select className="select input-sm" value={spaceId} onChange={e => { setSpaceId(e.target.value); setActiveId(null); }}>
            <option value="">{L(lang, 'كل المساحات', 'All spaces')}</option>
            {spaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button className="btn btn-primary btn-sm" onClick={addDoc}><Icon name="plus" size={14} />{t('new_doc')}</button>
        </div>
        <div className="docs-list">
          {docs.length === 0 && <div className="small muted" style={{ padding: '10px 6px' }}>{t('no_docs')}</div>}
          {docs.map(d => (
            <button key={d.id} className={cls('docs-item', active && active.id === d.id && 'is-active')} onClick={() => setActiveId(d.id)}>
              <Icon name="file" size={15} />
              <span className="grow truncate">{d.title || '—'}</span>
              {(d.comments || []).length ? <span className="count">{(d.comments || []).length}</span> : null}
            </button>
          ))}
        </div>
      </aside>

      <section className="doc-editor wk-editor">
        {!active ? (
          <EmptyState icon="file" title={t('no_docs')} sub={t('no_docs_sub')}
            action={<button className="btn btn-primary" onClick={addDoc}><Icon name="plus" size={15} />{t('new_doc')}</button>} />
        ) : (
          <>
            <div className="doc-toolbar">
              <input className="doc-title-input" value={active.title} placeholder={t('doc_title')} onChange={e => patchDoc(active.id, { title: e.target.value })} />
              <span className="tiny muted hide-sm">{spaceName(active.spaceId)}</span>
              <button className={cls('icon-btn', railOpen && 'is-on')} title={L(lang, 'تعليقات وروابط', 'Comments and links')} onClick={() => setRailOpen(v => !v)}><Icon name="comment" size={16} /></button>
              <button className="icon-btn" title={t('delete')} onClick={() => delDoc(active.id)}><Icon name="trash" size={16} /></button>
            </div>
            <div className="tiny muted doc-meta">
              {L(lang, 'آخر تعديل', 'Updated')} · {new Date(active.updatedAt || Date.now()).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
            </div>

            <div className="wk-add">
              {BLOCK_TYPES.map(x => (
                <button key={x.id} className="chip" onClick={() => addBlock(x.id)} title={lang === 'ar' ? x.ar : x.en}>
                  <Icon name={x.icon} size={12} />{lang === 'ar' ? x.ar : x.en}
                </button>
              ))}
            </div>

            <div className="wk-blocks">
              {blocks.map(renderBlock)}
              {!blocks.length ? <button className="btn btn-sm" onClick={() => addBlock('p')}><Icon name="plus" size={13} />{L(lang, 'ابدأ الكتابة', 'Start writing')}</button> : null}
            </div>
          </>
        )}
      </section>

      {active && railOpen ? (
        <aside className="wk-rail">
          <div className="wk-rail-head"><Icon name="comment" size={14} /><b>{L(lang, 'تعليقات', 'Comments')}</b><span className="count">{(active.comments || []).length}</span></div>
          <div className="row" style={{ gap: 6 }}>
            <input className="input input-sm grow" placeholder={L(lang, 'اكتب تعليق…', 'Write a comment…')} value={comment} onChange={e => setComment(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter') return;
                const v = comment.trim();
                if (!v) return;
                patchDoc(active.id, { comments: [{ id: uid('cm'), text: v, at: nowISO() }, ...(active.comments || [])] });
                setComment('');
              }} />
            <button className="btn btn-sm" onClick={() => {
              const v = comment.trim(); if (!v) return;
              patchDoc(active.id, { comments: [{ id: uid('cm'), text: v, at: nowISO() }, ...(active.comments || [])] });
              setComment('');
            }}><Icon name="plus" size={13} /></button>
          </div>
          <div className="wk-comments">
            {!(active.comments || []).length ? <div className="small muted">{L(lang, 'مفيش تعليقات.', 'No comments.')}</div> : null}
            {(active.comments || []).map(c => (
              <div key={c.id} className="wk-comment">
                <span className="avatar avatar-xs">{L(lang, 'م', 'M')}</span>
                <div className="grow">
                  <div className="small">{c.text}</div>
                  <div className="tiny muted">{new Date(c.at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div>
                </div>
                <button className="pf-row-x" onClick={() => patchDoc(active.id, { comments: (active.comments || []).filter(x => x.id !== c.id) })}><Icon name="x" size={11} /></button>
              </div>
            ))}
          </div>
          <div className="wk-rail-head" style={{ marginTop: 10 }}><Icon name="link" size={14} /><b>{L(lang, 'صفحات بتشير هنا', 'Pages linking here')}</b></div>
          {!backlinks.length ? <div className="small muted">{L(lang, 'مفيش صفحات.', 'None yet.')}</div> : backlinks.map(b => (
            <button key={b.id} className="wk-backlink" onClick={() => { setSpaceId(''); setActiveId(b.id); }}>
              <Icon name="file" size={12} />{b.title || '—'}
            </button>
          ))}
        </aside>
      ) : null}
    </div>
  );
}
