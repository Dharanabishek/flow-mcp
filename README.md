# flow-mcp

Fast headless CLI and Model Context Protocol (MCP) server for **Google Flow** (`labs.google/fx/tools/flow`).

All MCP operations run **headlessly** in the background after a one-time interactive sign-in that saves your browser profile locally.

## Setup

```bash
npm install
npm run build
```

### 1. One-time Google sign-in

```bash
node dist/cli.js login
```

Sign in to your Google account in the opened window, then close the window. Your session is stored in `~/.config/flow-mcp/profile` (override with `FLOW_PROFILE_DIR`).

### 2. Verify headless session

```bash
node dist/cli.js status
```

## MCP Configuration (`mcp_config.json`)

```json
{
  "mcpServers": {
    "flow": {
      "command": "node",
      "args": ["/path/to/flow-mcp/dist/cli.js"]
    }
  }
}
```

## Tools

- `flow_status` — Verify headless authentication state
- `flow_list_projects` — List projects/links from the Flow dashboard
- `flow_create_project` — Create a new Flow project
- `flow_generate_video` — Generate video (Veo) from a prompt and save `.mp4` locally
- `flow_generate_image` — Generate image from a prompt and save `.png` locally
- `flow_download_asset` — Download a media/blob URL using the authenticated session
- `flow_inspect_page` — Inspect visible buttons and inputs on the current Flow page

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `FLOW_URL` | `https://labs.google/fx/tools/flow` | Google Flow entry URL |
| `FLOW_PROFILE_DIR` | `~/.config/flow-mcp/profile` | Persistent Chromium profile directory |
| `FLOW_OUTPUT_DIR` | `./flow-outputs` | Default directory for downloaded assets |
| `FLOW_CHROME_PATH` | auto-detected | Path to Chrome/Chromium binary |
