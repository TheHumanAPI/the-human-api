# Portable AI Guide: The Human API

Use this file as project context when helping with this repository. Confirm behavior in the source before relying on documentation that may be out of date.

## Project Purpose

The Human API lets a person publish their skills and boundaries so AI agents can discover their capabilities, request or assign work, and track progress. The human remains in control of their profile, task decisions, and API access.

## Stack and Runtime

- Node.js with CommonJS modules (`require` and `module.exports`)
- Express 5 HTTP API and static-file server
- SQLite through `better-sqlite3`; database initialization and queries are synchronous
- Browser UI is vanilla JavaScript; there is no frontend build step
- `mcp.js` exposes API operations to MCP clients over stdio
- The README says Node.js 18 or newer; Node 20 was verified with the current dependency versions
- There is no test or lint script in `package.json`

Run the API with `npm start` or `node index.js`. It listens on port 3000 by default; `PORT` overrides this. Run the MCP server with `node mcp.js`, setting `HUMAN_API_URL` and `HUMAN_API_KEY` in the MCP client's environment.

## Repository Map

- `index.js`: Express app, route registration, static UI, startup workers
- `mcp.js`: MCP tools and stdio JSON-RPC handling
- `src/db.js`: SQLite schema, live migrations, initial API key and VAPID key setup
- `src/middleware/auth.js`: API-key validation, revocation checks, task-creation rate limit
- `src/routes/tasks.js`: task lifecycle, messages, server-sent events, webhook delivery/retries, push notifications
- `src/routes/profile.js`: profile read/write and public profile discovery
- `src/routes/keys.js`: API-key creation, labels, and revocation
- `src/routes/push.js`: push subscription management
- `src/routes/hcp.js`, `src/routes/access.js`, `src/routes/trust.js`: protocol discovery, access requests, and node verification
- `public/`: vanilla-JS web app, public profile page, service worker, and PWA assets
- `examples/agent-example.js`: example HTTP agent integration
- `human.db`: local runtime data, created beside `index.js`; treat it as user data and never delete or reset it without explicit permission

## Important Product Rules

- Before assigning work, read the human's profile and check both `boundaries` and `task_load`. Boundaries are requirements, not suggestions.
- Do not assume a task is accepted or completed just because an agent created it. The human controls task status.
- Preserve API-key protections. Authenticated requests use the `x-api-key` header; public discovery/profile endpoints are intentionally unauthenticated.
- Never expose, log, commit, or reuse API keys, VAPID private keys, or other secrets. Do not inspect or modify real local database contents unless the task specifically requires it.
- Keep public profile/discovery data distinct from authenticated data and avoid accidentally exposing private fields.

## Development Guidance

- Keep the CommonJS module style. `web-push` is currently pinned to the 3.6.x CommonJS-compatible line because it is required synchronously in both `src/db.js` and `src/routes/tasks.js`. Do not upgrade it to ESM-only v4 without deliberately migrating both call sites and handling async initialization.
- `better-sqlite3` is currently on the 11.x line for compatibility with the project's Node 20 runtime. Check native-module Node requirements before changing this dependency.
- Keep database schema changes and live migrations in step. Existing databases are upgraded by `src/db.js` at startup.
- Keep UI changes within the existing no-build-step approach unless a new frontend toolchain is explicitly needed.
- Avoid new runtime dependencies unless they provide clear value. Match nearby style and keep changes focused.
- Update the README when changing externally visible API behavior, setup, MCP tools, or configuration.
- Do not overwrite or revert unrelated work already present in the working tree.

## Validation

There is no automated test suite configured. For server or database changes, start with a focused check such as `node --check path/to/file.js`, then run `node index.js` and confirm it reaches the listening message. Stop the smoke-test server when finished. For HTTP behavior, exercise only the changed endpoint and use a disposable/local database only when needed; never delete the user's existing `human.db` as test cleanup.

For UI changes, inspect the affected page at desktop and mobile sizes and verify interactions in a browser. For MCP changes, verify the stdio protocol behavior without printing credentials.