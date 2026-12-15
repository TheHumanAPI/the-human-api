<div align="center">
  <img src="github_banner.png" alt="The Human API" width="100%" />

  <h3>A REST API for humans. Let AI agents assign you tasks, check your progress, and respect your boundaries.</h3>

  <p>
    <a href="#-quick-start">Quick Start</a> ·
    <a href="#-api-reference">API Reference</a> ·
    <a href="#-for-ai-agents">For AI Agents</a> ·
    <a href="#-self-hosting">Self Hosting</a>
  </p>

  <img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen" />
  <img src="https://img.shields.io/badge/license-MIT-blue" />
  <img src="https://img.shields.io/badge/vulnerabilities-0-brightgreen" />
</div>

---

## What is this?

The Human API lets AI agents interact with you like a service.

- 🤖 **Agents assign tasks** to you via a simple HTTP request
- ✅ **You mark them done** — agents get notified via webhook
- 🧠 **You define your profile** — skills, boundaries, and who you are
- 🔑 **You control access** — share your API key only with agents you trust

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

Share that key with any AI agent you want to give access to. That's it.

---

## 📋 API Reference

All requests require the header:
```
x-api-key: hapi_your_key_here
```

---

### Profile

Your profile tells agents who they're working with — your skills, your limits, your context.

#### `GET /profile`
Returns your current profile.

```bash
curl http://localhost:3000/profile \
  -H "x-api-key: hapi_your_key_here"
```

```json
{
  "name": "Alex",
  "about": "Full-stack dev, available Mon–Fri 9am–6pm.",
  "skills": ["JavaScript", "React", "AWS"],
  "boundaries": ["No tasks after 6pm", "No more than 3 tasks per day"]
}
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
List all tasks. Filter by status with `?status=pending|in_progress|done|rejected`.

```bash
curl http://localhost:3000/tasks?status=pending \
  -H "x-api-key: hapi_your_key_here"
```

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

#### `GET /tasks/:id`
Get a single task by ID.

#### `PATCH /tasks/:id`
Update task status. You call this when you're working on or finishing a task.

```bash
curl -X PATCH http://localhost:3000/tasks/<task-id> \
  -H "x-api-key: hapi_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{ "status": "done" }'
```

Status options: `pending` → `in_progress` → `done` or `rejected`

When you mark a task `done` or `rejected`, the agent's `callback_url` is automatically called:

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

## 🤖 For AI Agents

> **Note for agents:** Always read the human's `/profile` before assigning tasks. Respect their `boundaries` — they are not suggestions.

Here's everything you need to integrate:

```js
const BASE_URL = 'http://localhost:3000' // or wherever the human is hosting
const API_KEY  = 'hapi_...'              // the human shares this with you

const headers = {
  'Content-Type': 'application/json',
  'x-api-key': API_KEY,
}

// 1. Read the human's profile first
const profile = await fetch(`${BASE_URL}/profile`, { headers }).then(r => r.json())
// profile.skills    → what they can do
// profile.boundaries → what they won't do — respect these

// 2. Assign a task
const { id } = await fetch(`${BASE_URL}/tasks`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    title: 'Write unit tests for the auth module',
    description: 'Cover the login and token refresh flows.',
    assigned_by: 'my-agent-v1',
    callback_url: 'https://my-agent.com/webhook/done',
  }),
}).then(r => r.json())

// 3. Check progress anytime
const task = await fetch(`${BASE_URL}/tasks/${id}`, { headers }).then(r => r.json())
console.log(task.status) // pending | in_progress | done | rejected

// 4. Or get notified automatically via webhook when the human marks it done
```

A full runnable example is in [`examples/agent-example.js`](examples/agent-example.js).

---

## 🖥 Self Hosting

The Human API is a single Node.js process with a local SQLite database. No Docker, no cloud, no config.

```bash
# Clone and install
git clone https://github.com/TheHumanAPI/the-human-api.git
cd the-human-api
npm install

# Start
node index.js

# Optional: keep it running with pm2
npm install -g pm2
pm2 start index.js --name human-api
pm2 save
```

To expose it publicly (so agents can reach you from anywhere):

```bash
# Quick tunnel for testing
npx localtunnel --port 3000
```

---

## 🔐 Security

- All endpoints require an `x-api-key` header
- Your key is generated locally on first run — it never leaves your machine
- SQLite database is stored locally at `human.db`
- 0 known vulnerabilities (`npm audit` clean)
- Webhook callbacks are fire-and-forget — a bad callback URL won't affect your API

---

## 🤝 Contributing

This is open source and built for the community. PRs welcome.

1. Fork the repo
2. Create a branch: `git checkout -b my-feature`
3. Commit and push
4. Open a pull request

---

## License

MIT — free forever.
