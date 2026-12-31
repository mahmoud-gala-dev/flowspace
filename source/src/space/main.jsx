import React from 'react';
import { createRoot } from 'react-dom/client';
import './clickup.css';
import SpaceApp from './SpaceApp';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SpaceApp />
  </React.StrictMode>
);

/* the splash lives in index.html so it paints before the bundle; drop it once the app is on screen */
function hideSplash() {
  const el = document.getElementById('splash');
  if (!el) return;
  el.classList.add('is-done');
  window.setTimeout(() => el.remove(), 500);
}
requestAnimationFrame(() => {
  /* let the first paint of the app land, then fade the splash out */
  window.setTimeout(hideSplash, 220);
});
