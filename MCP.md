# Design MCP server

Read-only MCP server so a coding agent can change the design without reading the project.
It serves, from `design-mcp-data.json` (generated from the source):

- **design tokens** — every CSS custom property per app (Flowboard / Flowspace) and per theme (light / dark)
- **component inventory** — name, app, file, props, css class
- **i18n catalogue** — all 228 Arabic/English keys
- **store schema** — IndexedDB keys and the board/list/card and space/list/task shapes

## Tools

| tool | what it returns |
|---|---|
| `get_design_tokens` | tokens for both apps, or one, optionally one theme |
| `list_components` | component list, filterable by app or name |
| `get_component` | one component with props and file location |
| `search_i18n` | key/ar/en matches |
| `get_i18n_key` | one exact key |
| `get_store_schema` | data model |

## Run

```bash
node design-mcp-server.mjs      # stdio, JSON-RPC 2.0, no dependencies
```

## Client config

Claude Desktop / Claude Code (`claude_desktop_config.json` or `.mcp.json`):

```json
{
  "mcpServers": {
    "flow-design": {
      "command": "node",
      "args": ["/absolute/path/to/design-mcp-server.mjs"]
    }
  }
}
```

Cursor (`.cursor/mcp.json`) uses the same shape.

Regenerate the data after changing CSS, components, i18n or the store:

```bash
node design-mcp-gen.mjs   # rewrites design-mcp-data.json from the source tree
```
