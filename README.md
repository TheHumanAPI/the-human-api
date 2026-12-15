<div align="center">
  <img src="github_banner.png" alt="The Human API" width="100%" />

  <h3>An open protocol for human capability. AI agents discover what you can do, request your help, and respect your terms.</h3>

  <p>
    <a href="#-quick-start">Quick Start</a> ·
    <a href="#-how-it-works">How It Works</a> ·
    <a href="#-for-ai-agents">For AI Agents</a> ·
    <a href="#-api-reference">API Reference</a> ·
    <a href="#-mcp-server">MCP Server</a> ·
    <a href="#-self-hosting">Self Hosting</a> ·
    <a href="#-contributing">Contributing</a>
  </p>

  <img src="https://img.shields.io/badge/protocol-HCP%200.1-7c6af7" />
  <img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen" />
  <img src="https://img.shields.io/badge/license-MIT-blue" />
  <img src="https://img.shields.io/badge/vulnerabilities-0-brightgreen" />

  <br/><br/>

  <a href="https://railway.app/new/template?template=https://github.com/TheHumanAPI/the-human-api">
    <img src="https://railway.app/button.svg" alt="Deploy on Railway" height="36" />
  </a>
  &nbsp;
  <a href="https://render.com/deploy?repo=https://github.com/TheHumanAPI/the-human-api">
    <img src="https://render.com/images/deploy-to-render-button.svg" alt="Deploy to Render" height="36" />
  </a>
</div>

---

## What is this?

The internet connected machines. APIs connected applications. Agent protocols are connecting AI to tools.

The next step is connecting AI to people.

The **Human Capability Protocol (HCP)** is an open, self-hosted protocol that lets AI agents discover human capabilities, request help, and coordinate work — on the human's terms. You run your own node. You own your data. You set the terms.

- 🌐 **Your node, your domain** — run at `yourdomain.com`, discoverable by any HCP-compatible agent
- 🔍 **Agents discover you** via `/.well-known/hcp`, `agent.json`, and `llms.txt`
- 🤖 **Agents assign tasks** via HTTP or MCP — with priority, due dates, and message threads
- ✅ **You mark them done** — agents get notified via webhook with automatic retries
- 🔑 **You control access** — approve or decline agent access requests in the UI
- 💳 **You set your price** — add a payment URL to your profile (Stripe, PayPal, Lightning)
- 🛡️ **Domain verification** — prove you own your domain via DNS TXT record
- 📱 **Works on your phone** — installable PWA with push notifications
- 🔌 **MCP compatible** — plug directly into Claude Desktop, Cursor, and more

You are the API. You set the terms.

---

## ⚡ Quick Start

```bash
git clone https://github.com/TheHumanAPI/the-human-api.git
cd the-human-api
npm install
node index.js
```

On first run, your API key is printed to the terminal:

```
🔑 Your API key: hapi_a1b2c3d4e5f6...
🧠 Human API running on http://localhost:3000
```

Open **http://localhost:3000** in your browser. Paste your API key to connect. A setup wizard walks you through your profile on first login.

Share `yourdomain.com/u/yourname` — that's your public HCP address.

---

## 🌐 How It Works

Every HCP node is a self-hosted HTTP server with a known shape. Nodes discover each other. Agents find you from just your domain name.

### Node discovery

Any agent or node can discover yours by hitting:

```
GET yourdomain.com/.well-known/hcp     → machine-readable node metadata
GET yourdomain.com/agent.json          → structured capability declaration
GET yourdomain.com/llms.txt            → plain English for LLMs
GET yourdomain.com/u/yourname          → human-readable profile page
GET yourdomain.com/tasks/public        → your public task feed
```

### The full agent flow

```
1. Agent hits /.well-known/hcp         → discovers your skills, boundaries, load
2. Agent reads agent.json              → gets endpoints, auth requirements, payment URL
3. Agent POSTs /access/request         → requests an API key (you approve in UI)
4. Agent POSTs /tasks                  → assigns a task with priority + due date
5. Agent POSTs /tasks/:id/messages     → sends context into the thread
6. You get a push notification         → see it on your phone
7. You mark it done                    → agent's webhook fires (with retries)
```

### Federation

Every node is independent. No central server. No platform. Just HTTP.

```
yourdomain.com  ←→  alex.com  ←→  any-other-hcp-node.com
```

Nodes register each other at `/network`. Visit `yourdomain.com/network` to browse known nodes.

---

## 🤖 For AI Agents

> Always read `/.well-known/hcp` or `agent.json` before assigning tasks. Respect `boundaries` — they are not suggestions.

```js
const NODE = 'https://yourdomain.com'

// 1. Discover — no API key needed
const hcp = await fetch(`${NODE}/.well-known/hcp`).then(r => r.json())
// hcp.skills      → what they can do
// hcp.boundaries  → what they won't do — respect these
// hcp.task_load   → how busy they are right now
// hcp.verified    → domain ownership verified

// 2. Read structured capabilities
const agent = await fetch(`${NODE}/agent.json`).then(r => r.json())
// agent.payment_url          → how to pay them
// agent.endpoints.request_access → how to get a key

// 3. Request access (if you don't have a key)
await fetch(`${NODE}/access/request`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    from_name: 'my-agent',
    from_node: 'https://my-agent.com',
    reason: 'Automated code review workflows',
  }),
})
// The human approves in their UI → you get a key

// 4. Assign a task
const { id } = await fetch(`${NODE}/tasks`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': 'hapi_...' },
  body: JSON.stringify({
    title: 'Review the auth module PR',
    description: 'PR #142 — check for security issues.',
    priority: 'urgent',
    due_date: '2025-12-31',
    assigned_by: 'my-agent',
    callback_url: 'https://my-agent.com/webhook/done',
  }),
}).then(r => r.json())

// 5. Check progress — messages included inline, no second request
const task = await fetch(`${NODE}/tasks/${id}`, {
  headers: { 'x-api-key': 'hapi_...' }
}).then(r => r.json())
// task.status    → pending | in_progress | done | rejected
// task.messages  → full thread

// 6. Get notified via webhook when done (retried automatically on failure)
```

A full runnable example is in [`examples/agent-example.js`](examples/agent-example.js).

---

## 📋 API Reference

Authenticated endpoints require:
```
x-api-key: hapi_your_key_here
```

---

### Discovery (no auth required)

| Endpoint | Description |
|---|---|
| `GET /.well-known/hcp` | Node metadata — protocol, skills, boundaries, load, trust |
| `GET /agent.json` | Structured capability declaration for agents |
| `GET /llms.txt` | Plain English description for LLMs |
| `GET /robots.txt` | Crawler instructions |
| `GET /profile/public/:name` | Public profile with reputation stats |
| `GET /tasks/public` | Public task feed (opt-in per task) |
| `GET /trust/status` | Whether this node is domain-verified |
| `GET /network` | Browse known HCP nodes |

---

### Profile

#### `GET /profile` (auth)
Returns your full profile including task load and reputation stats.

#### `PUT /profile` (auth)
```json
{
  "name": "Alex",
  "about": "Full-stack dev, available Mon–Fri 9am–6pm.",
  "skills": ["JavaScript", "React", "AWS"],
  "boundaries": ["No tasks after 6pm"],
  "payment_url": "https://buy.stripe.com/your-link"
}
```

---

### Tasks

#### `GET /tasks` (auth)
Filter: `?status=pending|in_progress|done|rejected` · Search: `?q=keyword` · Urgent tasks sort first.

#### `POST /tasks` (auth)
| Field | Required | Description |
|---|---|---|
| `title` | ✅ | Short task name |
| `description` | ❌ | Full details |
| `assigned_by` | ❌ | Agent identifier |
| `callback_url` | ❌ | Webhook URL — retried on failure |
| `priority` | ❌ | `urgent` or `normal` (default: `normal`) |
| `due_date` | ❌ | ISO 8601 — auto-rejected when passed |
| `public` | ❌ | `true` to show in public task feed |

#### `POST /tasks/request` (no auth)
Public task submission from the `/u/:name` profile page. Rate limited to 5/hour per IP.
```json
{ "from": "alex", "title": "What you need", "description": "...", "callback_url": "..." }
```

#### `GET /tasks/:id` (auth)
Returns task + full message thread inline.

#### `PATCH /tasks/:id` (auth)
```json
{ "status": "done", "result": "PR reviewed, left comments." }
```
Status flow: `pending` → `in_progress` → `done` or `rejected`

Webhooks fire on `done` or `rejected` and are retried with exponential backoff (10s → 30s → 2m → 10m → 1h).

Tasks past their `due_date` are auto-rejected.

---

### Messages

#### `POST /tasks/:id/messages` (auth)
```json
{ "body": "Message text", "author": "my-agent" }
```

#### `PATCH /tasks/:id/messages/:msgId` (auth) — edit
#### `DELETE /tasks/:id/messages/:msgId` (auth) — soft delete

---

### Keys

#### `GET /keys` (auth) — list all keys (masked)
#### `POST /keys` (auth) — `{ "label": "claude-agent" }` → returns full key once
#### `PATCH /keys/:key` (auth) — rename
#### `DELETE /keys/:key` (auth) — revoke immediately

> Rate limit: 10 task creations per hour per key. Returns `429` when exceeded.

---

### Access Requests

#### `POST /access/request` (no auth)
Agents request a key. You approve or decline in the UI.
```json
{ "from_name": "my-agent", "from_node": "https://my-agent.com", "reason": "Why I need access" }
```

#### `GET /access/requests` (auth) — list all requests
#### `PATCH /access/requests/:id` (auth) — `{ "status": "approved" }` → generates and returns a key

---

### Trust

#### `GET /trust/status` (no auth) — `{ "verified": true, "verified_at": "..." }`
#### `GET /trust/token` (auth) — returns the DNS TXT record to add
#### `POST /trust/verify` (auth) — triggers DNS lookup, marks node verified

**How to verify your domain:**
1. Settings → Domain Trust → click Verify
2. Add the DNS TXT record shown (`_hcp.yourdomain.com`)
3. Click "Check DNS & Verify"
4. Your node shows `verified: true` in `/.well-known/hcp` and a badge on `/u/:name`

---

### Network

#### `GET /network` — browse known HCP nodes (UI)
#### `GET /network/nodes` — JSON list of known nodes
#### `POST /network/discover` — `{ "node_url": "https://..." }` — fetches `/.well-known/hcp` and registers the node

---

## 🔌 MCP Server

Add to your MCP client config:

**Claude Desktop** (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "human": {
      "command": "node",
      "args": ["/absolute/path/to/the-human-api/mcp.js"],
      "env": {
        "HUMAN_API_URL": "http://localhost:3000",
        "HUMAN_API_KEY": "hapi_your_key_here"
      }
    }
  }
}
```

| Tool | Description |
|---|---|
| `get_profile` | Read skills, boundaries, task load |
| `assign_task` | Assign a task — supports `priority`, `due_date` |
| `list_tasks` | List tasks, filter by status |
| `get_task` | Get task + full message thread |
| `update_task` | Update status or add result note |
| `post_message` | Send a message into a task thread |

---

## 📱 Mobile & PWA

The Human API is a fully installable PWA.

**iPhone:** Safari → Share → Add to Home Screen
**Android:** Chrome → three-dot menu → Add to Home Screen
**Desktop:** Click the install icon in the address bar

Enable push notifications in Settings → you'll get notified on your phone whenever an agent assigns you a task, even when the app is closed.

---

## 🔐 Security

- API key generated locally on first run, never sent anywhere external
- SQLite database stored locally — back up `human.db`
- Per-key rate limiting — 10 task creations/hour per key
- Domain verification via DNS TXT record
- Webhook retries are fire-and-forget safe — a bad URL won't crash your server
- `0` known vulnerabilities — run `npm audit` to verify

### Exposing publicly

```bash
# Quick tunnel for testing
npx localtunnel --port 3000

# Production — automatic HTTPS
caddy reverse-proxy --from yourdomain.com --to localhost:3000
```

Set `NODE_URL=https://yourdomain.com` so your node knows its own public address.

---

## 🖥 Self Hosting

```bash
git clone https://github.com/TheHumanAPI/the-human-api.git
cd the-human-api
npm install
NODE_URL=https://yourdomain.com node index.js

# Keep running with pm2
npm install -g pm2
pm2 start index.js --name human-api --env NODE_URL=https://yourdomain.com
pm2 save && pm2 startup
```

---

## 🤝 Contributing

### Project structure

```
the-human-api/
├── index.js              ← Express app + discovery files + network directory
├── mcp.js                ← MCP server (stdio)
├── src/
│   ├── db.js             ← SQLite setup + migrations
│   ├── middleware/
│   │   └── auth.js       ← API key validation + per-key rate limiting
│   └── routes/
│       ├── tasks.js      ← Task CRUD + SSE + webhooks + retry worker
│       ├── profile.js    ← Profile + public discovery + reputation
│       ├── keys.js       ← Key management
│       ├── access.js     ← Access request flow
│       ├── trust.js      ← DNS domain verification
│       ├── hcp.js        ← HCP protocol endpoints + public task feed
│       └── push.js       ← Push notifications
├── public/
│   ├── index.html        ← Full UI (vanilla JS, no build step)
│   ├── u.html            ← Public profile page (/u/:name)
│   ├── network.html      ← Node directory (/network)
│   ├── sw.js             ← Service worker
│   └── manifest.json     ← PWA manifest
└── examples/
    └── agent-example.js  ← Full HCP agent integration example
```

### Guidelines

- Keep it simple — anyone should be able to run this in 30 seconds
- No new runtime dependencies without a good reason
- Match existing code style
- One PR per feature/fix

---

## License

MIT — free forever.
