/* Pointer-based drag & drop: works with mouse and touch, gives a free-floating ghost,
   and reports a drop hint { zone, zoneId, index } the UI renders as a placeholder. */
import { useCallback, useRef, useState } from 'react';

export function useDnd() {
  const [hint, setHint] = useState(null);
  const [dragging, setDragging] = useState(false);
  const st = useRef(null);

  const cleanup = useCallback(() => {
    const s = st.current;
    if (!s) return;
    window.removeEventListener('pointermove', s.onMove, true);
    window.removeEventListener('pointerup', s.onUp, true);
    window.removeEventListener('pointercancel', s.onUp, true);
    window.removeEventListener('keydown', s.onKey, true);
    clearTimeout(s.timer);
    s.ghost?.remove();
    s.el?.classList.remove('is-source');
    if (s.el) { s.el.style.opacity = ''; }
    document.body.classList.remove('is-dragging');
    document.body.style.touchAction = '';
    st.current = null;
    setHint(null);
    setDragging(false);
  }, []);

  const begin = useCallback((e, opts) => {
    if (e.button !== undefined && e.button !== 0) return;
    const el = opts.el || e.currentTarget;
    if (!el) return;
    const startX = e.clientX, startY = e.clientY;
    const axis = opts.axis || 'y';
    const s = { el, opts, startX, startY, started: false, ghost: null, hint: null };
    st.current = s;

    const buildGhost = () => {
      const rect = el.getBoundingClientRect();
      const g = el.cloneNode(true);
      g.classList.add('drag-ghost');
      g.style.width = rect.width + 'px';
      g.style.height = rect.height + 'px';
      g.style.left = '0px';
      g.style.top = '0px';
      document.body.appendChild(g);
      s.ghost = g;
      s.offsetX = startX - rect.left;
      s.offsetY = startY - rect.top;
      el.classList.add('is-source');
      el.style.opacity = '0.35';
      document.body.classList.add('is-dragging');
      document.body.style.touchAction = 'none';
      setDragging(true);
    };

    const moveGhost = (x, y) => {
      if (!s.ghost) return;
      s.ghost.style.transform = `translate(${x - s.offsetX}px, ${y - s.offsetY}px)`;
    };

    const computeHint = (x, y) => {
      const under = document.elementFromPoint(x, y);
      const zoneEl = under?.closest?.('[data-zone]');
      if (!zoneEl) return null;
      const zone = zoneEl.dataset.zone;
      const zoneId = zoneEl.dataset.zoneId || '';
      if (s.opts.accepts && !s.opts.accepts(zone, zoneId)) return null;
      const items = Array.from(zoneEl.querySelectorAll('[data-item]')).filter(n => !n.classList.contains('is-source'));
      let index = items.length;
      for (let i = 0; i < items.length; i++) {
        const r = items[i].getBoundingClientRect();
        const mid = axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2;
        const pos = axis === 'x' ? x : y;
        if (pos < mid) { index = i; break; }
      }
      return { zone, zoneId, index };
    };

    const autoScroll = (x, y) => {
      const scroller = document.elementFromPoint(x, y)?.closest?.('[data-scroller]');
      if (!scroller) return;
      const r = scroller.getBoundingClientRect();
      const edge = 64;
      if (x < r.left + edge) scroller.scrollLeft -= 16;
      else if (x > r.right - edge) scroller.scrollLeft += 16;
      if (y < r.top + edge) scroller.scrollTop -= 12;
      else if (y > r.bottom - edge) scroller.scrollTop += 12;
    };

    const onMove = (ev) => {
      const x = ev.clientX, y = ev.clientY;
      if (!s.started) {
        const dist = Math.hypot(x - startX, y - startY);
        if (dist < 6) return;
        s.started = true;
        buildGhost();
      }
      ev.preventDefault?.();
      moveGhost(x, y);
      autoScroll(x, y);
      const h = computeHint(x, y);
      s.hint = h;
      setHint(h);
    };

    const onUp = () => {
      const finished = s.started;
      const h = s.hint;
      cleanup();
      if (finished && h) s.opts.onDrop?.(h);
      else if (finished) s.opts.onCancel?.();
    };

    const onKey = (ev) => { if (ev.key === 'Escape') cleanup(); };

    if (e.pointerType === 'touch') {
      s.timer = setTimeout(() => {
        if (!s.started) { s.started = true; buildGhost(); moveGhost(startX, startY); }
      }, 280);
      s.onTouchMoveCancel = () => { clearTimeout(s.timer); };
    }

    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    window.addEventListener('keydown', onKey, true);
    s.onMove = onMove; s.onUp = onUp; s.onKey = onKey;
  }, [cleanup]);

  const hintFor = useCallback((zone, zoneId) => (
    hint && hint.zone === zone && hint.zoneId === zoneId ? hint.index : null
  ), [hint]);

  return { begin, hint, hintFor, dragging, cancel: cleanup };
}
