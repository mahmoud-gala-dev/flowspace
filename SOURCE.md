# Source

`*-source.b64` is the base64 of a tar.gz of the buildable source
(`package.json`, vite config, entry html, `src/**`).

```bash
node unpack-source.mjs flowboard-source.b64 ./src-tree   # or flowspace-source.b64
cd src-tree && npm install
npx vite build --config vite.board.min.config.js         # space: vite.space.min.config.js
```

Then publish `dist/*/assets/*.js` as `app.js`, `assets/*.css` as `app.css`, and a small
`index.html` that loads `./app.js` and `./app.css` (that is what the live site serves).

Layout: `src/shared` (store, i18n, UI kit, drag & drop) + `src/board` or `src/space`.
