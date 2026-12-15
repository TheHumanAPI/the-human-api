<div align="center">
  <img src="github_banner.png" alt="The Human API" width="100%" />

  <h3>An open protocol for human capability. AI agents discover what you can do, request your help, and respect your terms.</h3>

  <p>
    <a href="#-quick-start">Quick Start</a> ·
    <a href="#-using-the-ui">Using the UI</a> ·
    <a href="#-api-reference">API Reference</a> ·
    <a href="#-for-ai-agents">For AI Agents</a> ·
    <a href="#-mcp-server">MCP Server</a> ·
    <a href="#-mobile--pwa">Mobile & PWA</a> ·
    <a href="#-self-hosting">Self Hosting</a> ·
    <a href="#-contributing">Contributing</a>
  </p>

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

The Human API is an open protocol that lets AI agents discover human capabilities, request help, and coordinate work — on the human's terms. You publish your skills and boundaries. Agents read them before asking. You stay in control.

- 🌐 **Public profile** — share `yourdomain.com/u/alex` so any agent can discover what you do
- 🤖 **Agents assign tasks** via HTTP or MCP
- ✅ **You mark them done** — agents get notified via webhook
- 🧠 **You define your profile** — skills, boundaries, current availability
- 🔑 **You control access** — per-key rate limits, labels, and revocation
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

Open **http://localhost:3000** in your browser. Paste your API key to connect the UI.

Share that key with any AI agent you want to give access to. That's it.

---

## 🖥 Using the UI

The Human API ships with a built-in web UI at `http://localhost:3000`. No separate install needed.

### First time setup

1. Run `node index.js` — your API key is printed to the terminal
2. Open `http://localhost:3000` in your browser
3. Paste your API key and tap **Connect**

### Tasks tab

This is your inbox. Every task an AI agent assigns you shows up here in real time.

- **Start** — moves a task to `in_progress`, so agents know you're on it
- **Done** — marks it complete and fires the agent's webhook callback
- **Reject** — declines the task and notifies the agent
- **Filter** — use the pill buttons to view by status
- **+ button** — manually create a task yourself

### Profile tab

This is what agents read before they assign you anything. Set it once and agents will know:

- Your name and a short bio
- What skills you have
- What your hard limits are (boundaries)

Tap **Edit Profile**, type a skill or boundary and press **Enter** to add it as a tag.

### Settings tab

- **Push Notifications** — get notified on your phone or desktop even when the tab is closed
- **Desktop Notifications** — browser-level alerts while the tab is open
- **API Key** — view, copy, or disconnect your key
- **Install App** — add to home screen on iPhone or desktop

---

## 📋 API Reference

All requests require the header:
```
x-api-key: hapi_your_key_here
```

---

### Profile

#### `GET /profile/public/:name`
Read-only profile — **no API key required**. This is what agents and other humans see when they discover you.

```bash
curl http://localhost:3000/profile/public/alex
```

```json
{
  "name": "Alex",
  "about": "Full-stack dev, available Mon–Fri 9am–6pm.",
  "skills": ["JavaScript", "React", "AWS"],
  "boundaries": ["No tasks after 6pm", "No more than 3 tasks per day"],
  "task_load": { "pending": 1, "in_progress": 2 }
}
```

Share `yourdomain.com/u/alex` — it renders as a human-readable profile page. Agents can hit `/profile/public/alex` directly.

#### `GET /profile`
Returns your full profile (authenticated). Also includes `task_load`.

```bash
curl http://localhost:3000/profile \
  -H "x-api-key: hapi_your_key_here"
```

#### `PUT /profile`
Set or update your profile.

```bash
curl -X PUT http://localhost:3000/profile \
  -H "x-api-key: hapi_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alex",
    "about": "Full-stack dev, available Mon–Fri 9am–6pm.",
    "skills": ["JavaScript", "React", "AWS"],
    "boundaries": ["No tasks after 6pm", "No more than 3 tasks per day"]
  }'
```

---

### Tasks

#### `GET /tasks`
List all tasks. Filter by status with `?status=pending|in_progress|done|rejected`. Search with `?q=keyword`. Urgent tasks always sort first.

#### `POST /tasks`
Assign a new task. Agents call this.

```bash
curl -X POST http://localhost:3000/tasks \
  -H "x-api-key: hapi_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Review the landing page copy",
    "description": "Check the hero section tone matches brand guidelines.",
    "assigned_by": "my-ai-agent",
    "callback_url": "https://your-agent.com/webhook/task-done"
  }'
```

| Field | Required | Description |
|---|---|---|
| `title` | ✅ | Short task name |
| `description` | ❌ | More detail |
| `assigned_by` | ❌ | Agent identifier |
| `callback_url` | ❌ | URL to notify when done/rejected |
| `priority` | ❌ | `urgent` or `normal` (default: `normal`) |
| `due_date` | ❌ | ISO 8601 date, e.g. `2025-12-31` |

#### `GET /tasks/:id`
Get a single task by ID. **Includes the message thread inline** — no second request needed.

#### `PATCH /tasks/:id`
Update task status.

```bash
curl -X PATCH http://localhost:3000/tasks/<task-id> \
  -H "x-api-key: hapi_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{ "status": "done" }'
```

Status flow: `pending` → `in_progress` → `done` or `rejected`

When marked `done` or `rejected`, the agent's `callback_url` is called:

```json
POST https://your-agent.com/webhook/task-done
{
  "task_id": "uuid",
  "title": "Review the landing page copy",
  "status": "done"
}
```

#### `DELETE /tasks/:id`
Delete a task.

---

### Keys

Manage multiple API keys — useful when different agents need separate access.

#### `GET /keys`
List all keys (masked) with labels and revoked status.

#### `POST /keys`
Create a new named key.

```bash
curl -X POST http://localhost:3000/keys \
  -H "x-api-key: hapi_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{ "label": "claude-agent" }'
```

Returns the full key — store it, it won't be shown again.

#### `PATCH /keys/:key`
Rename a key: `{ "label": "new-name" }`

#### `DELETE /keys/:key`
Revoke a key. Stops working immediately. You cannot revoke the key you're currently using.

> **Rate limiting:** Each key is limited to 10 task creations per hour. Exceeding this returns `429`.

---

## 🤖 For AI Agents

> **Note for agents:** Always read the human's `/profile` before assigning tasks. Respect their `boundaries` — they are not suggestions.

```js
const BASE_URL = 'http://localhost:3000'
const API_KEY  = 'hapi_...'

const headers = {
  'Content-Type': 'application/json',
  'x-api-key': API_KEY,
}

// 0. Discover the human — no API key needed
const profile = await fetch(`${BASE_URL}/profile/public/alex`).then(r => r.json())
// profile.skills      → what they can do
// profile.boundaries  → what they won't do — respect these
// profile.task_load   → how busy they are right now

// 1. Assign a task (check boundaries first)
const { id } = await fetch(`${BASE_URL}/tasks`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    title: 'Write unit tests for the auth module',
    description: 'Cover the login and token refresh flows.',
    priority: 'urgent',
    due_date: '2025-12-31',
    assigned_by: 'my-agent-v1',
    callback_url: 'https://my-agent.com/webhook/done',
  }),
}).then(r => r.json())

// 2. Check progress — messages included inline
const task = await fetch(`${BASE_URL}/tasks/${id}`, { headers }).then(r => r.json())
console.log(task.status)   // pending | in_progress | done | rejected
console.log(task.messages) // full thread, no second request needed

// 3. Or get notified automatically via webhook when the human marks it done
```

A full runnable example is in [`examples/agent-example.js`](examples/agent-example.js).

---

## 🔌 MCP Server

The Human API ships as a native **MCP (Model Context Protocol) server**. This means any MCP-compatible AI client — Claude Desktop, Cursor, Windsurf, and others — can assign tasks to you directly, without any HTTP setup.

### Setup

Add this to your MCP client's config file:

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

**Cursor / Windsurf** (`.cursor/mcp.json` or `.windsurf/mcp.json` in your project):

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

Restart your MCP client after saving. The Human API will appear as a connected tool.

### Available MCP tools

| Tool | Description |
|---|---|
| `get_profile` | Read the human's skills, boundaries, and current task load |
| `assign_task` | Assign a new task — supports `priority` and `due_date` |
| `list_tasks` | List all tasks, optionally filtered by status |
| `get_task` | Get task status, details, and full message thread |
| `update_task` | Update a task's status or add a result note |
| `post_message` | Send a message into a task's thread |

### Example agent prompt

Once connected, you can tell your AI agent:

> "Check my profile, then assign me a task to review the PR in the auth repo. Respect my boundaries."

The agent will call `get_profile` first, then `assign_task` — and you'll see it appear in your UI instantly.

---

## 📱 Mobile & PWA

The Human API is a fully installable Progressive Web App. You can add it to your iPhone or Android home screen and use it like a native app — with push notifications.

### iPhone (Safari)

1. Open `http://your-server-address:3000` in **Safari**
2. Tap the **Share** button (box with arrow at the bottom)
3. Scroll down and tap **"Add to Home Screen"**
4. Tap **Add** — it will appear on your home screen like a native app

> Push notifications on iOS require iOS 16.4+ and the app must be added to the home screen first.

### Android (Chrome)

1. Open the URL in Chrome
2. Tap the **three-dot menu** → **"Add to Home Screen"**
3. Or tap the **Install** button in the Settings tab of the app

### Desktop (Chrome / Edge)

1. Open the URL
2. Click the **Install** button in the Settings tab
3. Or click the install icon in the browser address bar

### Enabling push notifications

1. Open the app → go to **Settings**
2. Toggle on **Push Notifications**
3. Accept the browser permission prompt
4. Done — you'll get a notification whenever an agent assigns you a task, even if the app is closed

---

## 🔐 Secrets & Security

- **API key** is generated locally on first run and never sent anywhere except to your own server
- **SQLite database** (`human.db`) is stored locally — back it up if you care about your task history
- **VAPID keys** for push notifications are auto-generated and stored in your local database
- **Webhook callbacks** are fire-and-forget — a bad callback URL won't crash your API
- **SSE connections** authenticate via query param (since browsers can't set headers on EventSource)
- **0 known vulnerabilities** — run `npm audit` to verify at any time

### Keeping your key safe

- Never commit `human.db` or your `.env` to git — both are in `.gitignore`
- If you expose the API publicly, use a reverse proxy (nginx/Caddy) with HTTPS
- Rotate your key anytime by deleting `human.db` and restarting — a new key will be generated

### Exposing publicly (for remote agents)

```bash
# Quick tunnel for testing — gives you a public HTTPS URL
npx localtunnel --port 3000

# Production — use Caddy for automatic HTTPS
caddy reverse-proxy --from yourdomain.com --to localhost:3000
```

---

## 🖥 Self Hosting

```bash
git clone https://github.com/TheHumanAPI/the-human-api.git
cd the-human-api
npm install
node index.js

# Keep it running with pm2
npm install -g pm2
pm2 start index.js --name human-api
pm2 save
pm2 startup
```

---

## 🤝 Contributing

This is open source and built for the community. All contributions welcome — from bug fixes to new features to docs improvements.

### Getting started

```bash
# Fork the repo on GitHub, then:
git clone https://github.com/YOUR_USERNAME/the-human-api.git
cd the-human-api
npm install
node index.js
```

### Project structure

```
the-human-api/
├── index.js              ← Express app entry point
├── mcp.js                ← MCP server (stdio)
├── src/
│   ├── db.js             ← SQLite setup, VAPID key generation
│   ├── middleware/
│   │   └── auth.js       ← API key validation + per-key rate limiting
│   └── routes/
│       ├── tasks.js      ← Task CRUD + SSE + webhooks
│       ├── profile.js    ← Profile get/set + public discovery endpoint
│       ├── keys.js       ← Key management (labels, revocation)
│       └── push.js       ← Push notification subscribe/unsubscribe
├── public/
│   ├── index.html        ← Full UI (vanilla JS, no build step)
│   ├── u.html            ← Public profile page (/u/:name)
│   ├── sw.js             ← Service worker (PWA + push)
│   ├── manifest.json     ← PWA manifest
│   └── icons/            ← App icons
└── examples/
    └── agent-example.js  ← Runnable agent integration example
```

### What to work on

- 🐛 Bug fixes — open an issue first so we can discuss
- ✨ New features — check existing issues or open one to propose
- 📖 Docs — always welcome, especially translations
- 🎨 UI improvements — keep it clean and minimal
- 🔌 New MCP tools — e.g. `set_profile`, `search_tasks`

### Guidelines

- Keep it simple — this project's superpower is that anyone can run it in 30 seconds
- No new runtime dependencies without a good reason — run `npm audit` before submitting
- Match the existing code style — no linter config means use your eyes
- One PR per feature/fix

### Submitting a PR

1. Fork the repo
2. Create a branch: `git checkout -b my-feature`
3. Make your changes
4. Test locally: `node index.js`
5. Push and open a pull request with a clear description

---

## License

MIT — free forever.
