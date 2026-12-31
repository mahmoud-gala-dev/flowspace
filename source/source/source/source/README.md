# Source (build from here instead of hand-publishing)

The live site is built from this folder and published to the repo root
(`index.html` loader + `app.js` + `app.css`).

```bash
npm install
npx vite build --config vite.space.min.config.js     # -> dist/space-min
```
Then publish `dist/space-min/assets/*.js` as `app.js`, `assets/*.css` as `app.css`,
and a small `index.html` that loads `./app.js` and `./app.css`.

Layout: `src/shared` (store, i18n, UI kit, drag&drop), `src/space` (app, view, seed, styles).
