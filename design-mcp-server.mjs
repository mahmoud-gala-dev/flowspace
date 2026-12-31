#!/usr/bin/env node
/**
 * Flow design MCP server (read-only).
 * Serves design tokens, component inventory, i18n catalogue and the store schema
 * for Flowboard + Flowspace, so a coding agent can apply design changes without
 * reading the whole project.
 *
 * Run: node design-mcp-server.mjs      (stdio, JSON-RPC 2.0, newline-delimited)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = JSON.parse(fs.readFileSync(path.join(here, 'design-mcp-data.json'), 'utf8'));

const tools = [
  {
    name: 'get_design_tokens',
    description: 'CSS custom properties (colors, spacing, typography, radii) per app and per theme.',
    inputSchema: { type: 'object', properties: { app: { type: 'string', enum: ['flowboard', 'flowspace'], description: 'Omit for both apps.' }, theme: { type: 'string', enum: ['light', 'dark'] } } },
  },
  {
    name: 'list_components',
    description: 'Component inventory: name, app, file, props, css class.',
    inputSchema: { type: 'object', properties: { app: { type: 'string', enum: ['flowboard', 'flowspace', 'shared'] }, query: { type: 'string' } } },
  },
  {
    name: 'get_component',
    description: 'One component by exact name, with its props and file location.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'search_i18n',
    description: 'Search the Arabic/English UI key catalogue by key or text.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'number' } } },
  },
  {
    name: 'get_i18n_key',
    description: 'Exact i18n entry for a key.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] },
  },
  {
    name: 'get_store_schema',
    description: 'Data model of the local store (IndexedDB keys, board/list/card and space/list/task shapes).',
    inputSchema: { type: 'object', properties: { app: { type: 'string', enum: ['flowboard', 'flowspace'] } } },
  },
];

function callTool(name, args = {}) {
  if (name === 'get_design_tokens') {
    const out = {};
    for (const [id, app] of Object.entries(DATA.apps)) {
      if (args.app && args.app !== id) continue;
      out[id] = { identity: app.identity, css: app.css, tokens: args.theme ? { [args.theme]: app.tokens[args.theme] } : app.tokens };
    }
    return out;
  }
  if (name === 'list_components') {
    let list = DATA.components;
    if (args.app) list = list.filter(c => c.app === args.app);
    if (args.query) { const q = args.query.toLowerCase(); list = list.filter(c => c.name.toLowerCase().includes(q) || c.props.join(',').toLowerCase().includes(q)); }
    return { count: list.length, components: list };
  }
  if (name === 'get_component') {
    const c = DATA.components.find(x => x.name === args.name);
    if (!c) throw new Error('unknown component: ' + args.name + '. Use list_components.');
    return c;
  }
  if (name === 'search_i18n') {
    const q = (args.query || '').toLowerCase();
    const limit = args.limit || 40;
    const hits = Object.entries(DATA.i18n.keys)
      .filter(([k, v]) => !q || k.toLowerCase().includes(q) || v.ar.includes(args.query || '') || v.en.toLowerCase().includes(q))
      .slice(0, limit)
      .map(([k, v]) => ({ key: k, ...v }));
    return { total: Object.keys(DATA.i18n.keys).length, returned: hits.length, hits, languages: DATA.i18n.languages, direction: DATA.i18n.direction };
  }
  if (name === 'get_i18n_key') {
    const v = DATA.i18n.keys[args.key];
    if (!v) throw new Error('unknown i18n key: ' + args.key + '. Use search_i18n.');
    return { key: args.key, ...v };
  }
  if (name === 'get_store_schema') {
    const s = DATA.schema;
    if (args.app === 'flowboard') return { database: s.database, key: s.keys.flowboard, flowboard: s.flowboard };
    if (args.app === 'flowspace') return { database: s.database, key: s.keys.flowspace, flowspace: s.flowspace };
    return s;
  }
  throw new Error('unknown tool: ' + name);
}

function send(msg) { try { process.stdout.write(JSON.stringify(msg) + '\n'); } catch (e) { /* client closed the pipe */ } }
process.stdout.on('error', () => {});

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let req;
    try { req = JSON.parse(line); } catch { continue; }
    const { id, method, params } = req;
    if (method === 'initialize') {
      send({ jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'flow-design', version: '1.0.0' } } });
    } else if (method === 'notifications/initialized' || method === 'initialized') {
      // notification: no response
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools } });
    } else if (method === 'tools/call') {
      try {
        const result = callTool(params?.name, params?.arguments || {});
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 1) }] } });
      } catch (e) {
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true } });
      }
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found: ' + method } });
    }
  }
});
