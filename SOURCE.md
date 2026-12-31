# Source

`flowspace-source.b64` is the base64 of a tar.gz of the buildable source, and `source/` is the
same tree unpacked (they are identical).

```bash
node unpack-source.mjs flowspace-source.b64 ./src-tree
cd src-tree && npm install
npx vite build --config vite.space.min.config.js
```

Publishing: copy `dist/space-min/assets/*.js` to `app.js` and `dist/space-min/assets/*.css` to
`app.css` at the repo root. `index.html` loads `./app.js` + `./app.css`.

Tests (no dependencies, Node 18+):

```bash
cd source && node --test tests/*.test.mjs     # 15 tests
```

Layout: `src/shared` (store, i18n, UI kit, drag & drop) + `src/space` (space app, views, task
panel, themes, seed).

Themes: `src/space/themes.js` mirrors ClickUp's appearance model — Appearance (Light / Dark /
Auto) and the ten Workspace theme colours (Black default, Purple, Blue, Pink, Violet, Indigo,
Orange, Teal, Bronze, Mint), plus the Space colour & icon picker. The theme is applied as CSS
variables on `<html>`, so every button, link, pill and highlight follows it in both modes.
