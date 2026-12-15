try { require('dotenv').config() } catch {}
require('./src/db') // init DB + print API key on first run

const express = require('express')
const path = require('path')
const app = express()

const hcp = require('./src/routes/hcp')

app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.get('/api', (req, res) => {
  res.json({
    name: 'The Human API',
    protocol: 'hcp',
    version: '1.0.0',
    docs: 'https://github.com/TheHumanAPI/the-human-api',
    endpoints: { profile: '/profile', tasks: '/tasks', discovery: '/.well-known/hcp' },
  })
})

// HCP protocol endpoints
app.get('/.well-known/hcp', (req, res, next) => { req.url = '/'; hcp(req, res, next) })
app.use('/hcp', hcp)
app.use('/profile', require('./src/routes/profile'))
app.use('/tasks', require('./src/routes/tasks'))
app.use('/push', require('./src/routes/push'))
app.use('/keys', require('./src/routes/keys'))
app.use('/trust', require('./src/routes/trust'))
app.use('/access', require('./src/routes/access'))

// ── NETWORK DIRECTORY ────────────────────────────────────────────────────────

app.get('/network', (req, res) => res.sendFile(path.join(__dirname, 'public', 'network.html')))

// Seed well-known public nodes on first run
const SEED_NODES = [
  'https://demo.thehumanapi.com',
]
setImmediate(async () => {
  for (const url of SEED_NODES) {
    const exists = db.prepare('SELECT node_url FROM known_nodes WHERE node_url = ?').get(url)
    if (exists) continue
    try {
      const data = await fetch(`${url}/.well-known/hcp`, { signal: AbortSignal.timeout(4000) }).then(r => r.json())
      if (data.protocol === 'hcp') {
        db.prepare(`INSERT OR IGNORE INTO known_nodes (node_url, name, about, skills, verified, last_seen)
          VALUES (?, ?, ?, ?, ?, datetime('now'))`)
          .run(url, data.name || null, data.about || null, JSON.stringify(data.skills || []), data.verified ? 1 : 0)
      }
    } catch {}
  }
})

app.get('/network/nodes', (req, res) => {
  const nodes = db.prepare('SELECT * FROM known_nodes ORDER BY last_seen DESC').all()
  res.json(nodes.map(n => ({ ...n, skills: JSON.parse(n.skills), verified: !!n.verified })))
})

app.post('/network/discover', async (req, res) => {
  const { node_url } = req.body
  if (!node_url) return res.status(400).json({ error: '`node_url` is required' })
  let url
  try { url = new URL(node_url).origin } catch { return res.status(400).json({ error: 'Invalid URL' }) }
  try {
    const data = await fetch(`${url}/.well-known/hcp`, { signal: AbortSignal.timeout(5000) }).then(r => r.json())
    if (data.protocol !== 'hcp') return res.status(400).json({ error: 'Not an HCP node' })
    db.prepare(`
      INSERT INTO known_nodes (node_url, name, about, skills, verified, last_seen)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(node_url) DO UPDATE SET
        name = excluded.name, about = excluded.about,
        skills = excluded.skills, verified = excluded.verified,
        last_seen = excluded.last_seen
    `).run(url, data.name || null, data.about || null, JSON.stringify(data.skills || []), data.verified ? 1 : 0)
    res.json({ node_url: url, name: data.name, about: data.about, skills: data.skills, verified: !!data.verified })
  } catch {
    res.status(400).json({ error: 'Could not reach node or invalid HCP response' })
  }
})

// ── AGENT DISCOVERY FILES ────────────────────────────────────────────────────
const db = require('./src/db')

function getLiveProfile() {
  const p = db.prepare('SELECT * FROM profile WHERE id = 1').get()
  if (!p) return null
  return { ...p, skills: JSON.parse(p.skills), boundaries: JSON.parse(p.boundaries) }
}

function getTaskLoad() {
  const rows = db.prepare(`SELECT status, COUNT(*) as count FROM tasks WHERE status IN ('pending','in_progress') GROUP BY status`).all()
  const load = { pending: 0, in_progress: 0 }
  rows.forEach(r => { load[r.status] = r.count })
  return load
}

function getTrustStatus() {
  return db.prepare('SELECT verified, verified_at FROM node_trust WHERE id = 1').get()
}

// robots.txt — tell crawlers what's public
app.get('/robots.txt', (req, res) => {
  const nodeUrl = process.env.NODE_URL || `${req.protocol}://${req.get('host')}`
  res.type('text/plain').send(
`User-agent: *
Allow: /u/
Allow: /.well-known/hcp
Allow: /tasks/public
Allow: /agent.json
Allow: /llms.txt
Disallow: /tasks
Disallow: /profile
Disallow: /keys
Disallow: /push
Disallow: /trust/token

Sitemap: ${nodeUrl}/sitemap.xml`
  )
})

// llms.txt — plain language description for LLMs discovering this node
app.get('/llms.txt', (req, res) => {
  const p = getLiveProfile()
  const trust = getTrustStatus()
  const load = getTaskLoad()
  const nodeUrl = process.env.NODE_URL || `${req.protocol}://${req.get('host')}`
  const name = p?.name || 'Unknown'
  const about = p?.about || ''
  const skills = (p?.skills || []).join(', ') || 'Not specified'
  const boundaries = (p?.boundaries || []).join('; ') || 'None specified'
  const verified = trust?.verified ? 'Yes (domain ownership verified via DNS)' : 'No'
  const payment = p?.payment_url ? `Yes: ${p.payment_url}` : 'Not specified'

  res.type('text/plain').send(
`# ${name} — Human Capability Protocol Node

## Who is this?
${name}${about ? ': ' + about : ''}

## What can they do?
${skills}

## What won't they do?
${boundaries}

## Current availability
Pending tasks: ${load.pending}
In progress: ${load.in_progress}

## Is this node verified?
${verified}

## Payment
${payment}

## How to send a task request (no API key needed)
POST ${nodeUrl}/tasks/request
Content-Type: application/json
{ "from": "your-agent-name", "title": "What you need done", "description": "More detail", "callback_url": "https://your-server.com/webhook" }

## How to request API access
POST ${nodeUrl}/access/request
Content-Type: application/json
{ "from_name": "your-agent-name", "from_node": "https://your-node.com", "reason": "Why you need access" }

## Machine-readable discovery
${nodeUrl}/.well-known/hcp
${nodeUrl}/agent.json

## Full protocol spec
https://github.com/TheHumanAPI/the-human-api`
  )
})

// agent.json — structured machine-readable capability declaration
app.get('/agent.json', (req, res) => {
  const p = getLiveProfile()
  const trust = getTrustStatus()
  const load = getTaskLoad()
  const nodeUrl = process.env.NODE_URL || `${req.protocol}://${req.get('host')}`
  const rep = p ? (() => {
    const total = db.prepare(`SELECT COUNT(*) as n FROM tasks`).get().n
    const done  = db.prepare(`SELECT COUNT(*) as n FROM tasks WHERE status = 'done'`).get().n
    return { total_tasks: total, completed: done, completion_rate: total > 0 ? Math.round((done/total)*100) : null }
  })() : null

  res.json({
    schema: 'hcp-agent/1.0',
    node_url: nodeUrl,
    name: p?.name || null,
    about: p?.about || null,
    skills: p?.skills || [],
    boundaries: p?.boundaries || [],
    payment_url: p?.payment_url || null,
    verified: !!trust?.verified,
    verified_at: trust?.verified_at || null,
    reputation: rep,
    availability: { accepting_tasks: true, task_load: load },
    endpoints: {
      discovery:       `${nodeUrl}/.well-known/hcp`,
      public_profile:  `${nodeUrl}/profile/public/${encodeURIComponent(p?.name || '')}`,
      public_tasks:    `${nodeUrl}/tasks/public`,
      request_task:    `${nodeUrl}/tasks/request`,
      assign_task:     `${nodeUrl}/tasks`,
      request_access:  `${nodeUrl}/access/request`,
    },
    auth: {
      required_for: ['assign_task', 'list_tasks', 'get_task'],
      not_required_for: ['request_task', 'request_access', 'public_profile', 'public_tasks', 'discovery'],
      header: 'x-api-key',
    },
    protocol: 'hcp',
    version: '0.1',
    docs: 'https://github.com/TheHumanAPI/the-human-api',
  })
})

// Public profile page
app.get('/u/:name', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'u.html'))
})

// Catch-all: serve the UI for any non-API route
app.get('*path', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`🧠 Human API running on http://localhost:${PORT}`)

  const tasks = require('./src/routes/tasks')

  // Run immediately on startup to catch anything missed while server was down
  tasks.runWebhookWorker()
  tasks.runExpiryCheck()

  // Webhook retry worker — every 30 seconds
  setInterval(tasks.runWebhookWorker, 30000)

  // Expiry check — every minute
  setInterval(tasks.runExpiryCheck, 60000)
})
