// Generates design-mcp-data.json from the source tree.
import fs from 'fs';
const read = p => fs.readFileSync(p, 'utf8');

// --- tokens ---
function tokensFrom(css) {
  const out = { light: {}, dark: {} };
  const grab = (block, bucket) => {
    for (const m of block.matchAll(/--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) out[bucket][m[1]] = m[2].trim();
  };
  const darkIdx = css.search(/\[data-theme=["']?dark/);
  if (darkIdx > -1) {
    const before = css.slice(0, darkIdx);
    const after = css.slice(darkIdx);
    const darkBlockEnd = after.indexOf('}');
    grab(before, 'light');
    grab(after.slice(0, darkBlockEnd + 400), 'dark');
  } else grab(css, 'light');
  return out;
}
const fbCss = read('src/board/trello.css');
const fsCss = read('src/space/clickup.css');

// --- i18n ---
const i18nSrc = read('src/shared/i18n.js');
const dict = {};
for (const m of i18nSrc.matchAll(/^\s{2}([a-zA-Z_][a-zA-Z0-9_]*):\s*\[\s*'([^']*)'\s*,\s*'([^']*)'\s*\]/gm)) dict[m[1]] = { ar: m[2], en: m[3] };
for (const m of i18nSrc.matchAll(/^\s{2}([a-zA-Z_][a-zA-Z0-9_]*):\s*\[\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\]/gm)) dict[m[1]] = { ar: m[2], en: m[3] };

// --- components ---
function componentsFrom(file, app) {
  const src = read(file);
  const out = [];
  const re = /export function ([A-Z][A-Za-z0-9_]*)\s*\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(src))) {
    const props = m[2].split(',').map(s => s.trim().split(/[=:]/)[0].trim()).filter(Boolean).filter(s => /^[a-zA-Z_]/.test(s));
    const body = src.slice(m.index, m.index + 1400);
    const cls = (body.match(/className=(?:"([^"]{0,60})"|\{cls\('([^']{0,40})')/) || [])[1] || (body.match(/cls\('([^']{0,40})'/) || [])[1] || '';
    out.push({ name: m[1], app, file, props, cssClass: cls, notes: /Modal|sheet/.test(body) ? 'dialog/sheet surface' : '' });
  }
  return out;
}
const components = [
  ...componentsFrom('src/shared/ui.jsx', 'shared'),
  ...componentsFrom('src/board/BoardView.jsx', 'flowboard'),
  ...componentsFrom('src/board/BoardApp.jsx', 'flowboard'),
  ...componentsFrom('src/space/SpaceApp.jsx', 'flowspace'),
  ...componentsFrom('src/space/Views.jsx', 'flowspace'),
  ...componentsFrom('src/space/TaskPanel.jsx', 'flowspace'),
  ...componentsFrom('src/space/extras.jsx', 'flowspace'),
];

// --- store schema ---
const schema = {
  database: { name: 'flow-suite', store: 'docs', version: 1 },
  keys: { flowboard: 'flowboard-v1', flowspace: 'flowspace-v1' },
  persistence: 'IndexedDB (localStorage fallback), debounced 250ms; export/import JSON',
  flowboard: {
    version: 'number', updatedAt: 'ISO string',
    boards: [{
      id: 'string', title: 'string', desc: 'string', color: 'board gradient id', starred: 'boolean',
      labels: [{ id: 'string', name: 'string', color: 'hex' }],
      rules: { autoDue: 'boolean', autoMoveDone: 'boolean' },
      archive: { cards: ['card'], lists: ['list'] },
      templates: [{ id: 'string', name: 'string', card: 'card' }],
      lists: [{ id: 'string', name: 'string', color: 'hex', collapsed: 'boolean', cards: ['card'] }],
    }],
    card: {
      id: 'string', title: 'string', desc: 'string', labelIds: ['string'], checklist: [{ id: 'string', text: 'string', done: 'boolean' }],
      due: 'YYYY-MM-DD | null', dueTime: 'HH:mm | null', reminder: 'minutes | null', done: 'boolean', cover: 'hex | null',
      stickers: ['emoji'], customFields: 'object', comments: [{ id: 'string', text: 'string', at: 'ISO' }],
      attachments: [{ id: 'string', name: 'string', url: 'string' }], type: 'story|bug|task|null', mirrorOf: 'card id | null',
    },
  },
  flowspace: {
    spaces: [{ id: 'string', name: 'string', color: 'hex', folders: [{ id: 'string', name: 'string', lists: ['list'] }], lists: ['list'], statuses: [{ id: 'string', name: { ar: 'string', en: 'string' }, color: 'hex', closed: 'boolean' }] }],
    list: { id: 'string', name: 'string', statuses: ['status'], fields: [{ id: 'string', name: 'string', type: 'dropdown|date|checkbox|number|text', options: ['string'] }], tasks: ['task'] },
    task: { id: 'string', key: 'string', title: 'string', desc: 'string', statusId: 'string', priority: 'urgent|high|normal|low|null', due: 'YYYY-MM-DD | null', start: 'YYYY-MM-DD | null', tags: ['string'], estimate: 'number|null', spent: 'number|null', subtasks: [{ id: 'string', title: 'string', done: 'boolean' }], checklist: [{ id: 'string', text: 'string', done: 'boolean', due: 'date|null' }], custom: 'object', comments: [{ id: 'string', text: 'string', at: 'ISO' }], activity: [{ id: 'string', at: 'ISO', text: 'string' }] },
    automations: [{ id: 'string', when: { status: 'statusId' }, then: { kind: 'priority|due|tag|move|notify', value: 'string' } }],
    notifs: [{ id: 'string', text: 'string', at: 'ISO', read: 'boolean' }],
  },
};

const data = {
  generatedAt: new Date().toISOString(),
  apps: {
    flowboard: { name: 'Flowboard', url: 'https://mahmoud-gala-dev.github.io/flowboard/', identity: 'Trello-like: blue board header, #EBECF0 lists, white cards', css: 'source/src/board/trello.css', tokens: tokensFrom(fbCss) },
    flowspace: { name: 'Flowspace', url: 'https://mahmoud-gala-dev.github.io/flowspace/', identity: 'ClickUp-like: dark rail, purple accent, dense rows', css: 'source/src/space/clickup.css', tokens: tokensFrom(fsCss) },
  },
  components,
  i18n: { languages: ['ar', 'en'], direction: { ar: 'rtl', en: 'ltr' }, keys: dict },
  schema,
};
fs.writeFileSync('/tmp/mcp/design-mcp-data.json', JSON.stringify(data, null, 1));
console.log('components', components.length, 'i18n keys', Object.keys(dict).length, 'tokens fb', Object.keys(data.apps.flowboard.tokens.light).length, 'fs', Object.keys(data.apps.flowspace.tokens.light).length);
