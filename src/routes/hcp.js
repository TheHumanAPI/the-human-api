const router = require('express').Router()
const { randomUUID } = require('crypto')
const db = require('../db')
const auth = require('../middleware/auth')

function getNodeUrl(req) {
  return process.env.NODE_URL || `${req.protocol}://${req.get('host')}`
}

function getProfile() {
  return db.prepare('SELECT * FROM profile WHERE id = 1').get()
}

// ── DISCOVERY ────────────────────────────────────────────────────────────────

// GET /.well-known/hcp
// Machine-readable node metadata — no auth required
router.get('/', (req, res) => {
  const profile = getProfile()
  const nodeUrl = getNodeUrl(req)

  const taskLoad = db.prepare(`
    SELECT status, COUNT(*) as count FROM tasks
    WHERE status IN ('pending','in_progress') GROUP BY status
  `).all()
  const load = { pending: 0, in_progress: 0 }
  taskLoad.forEach(r => { load[r.status] = r.count })

  const trust = db.prepare('SELECT verified, verified_at FROM node_trust WHERE id = 1').get()

  res.json({
    protocol: 'hcp',
    version: '0.1',
    node_url: nodeUrl,
    profile_url: `${nodeUrl}/profile/public/${encodeURIComponent(profile?.name || '')}`,
    tasks_url: `${nodeUrl}/tasks/public`,
    name: profile?.name || null,
    about: profile?.about || null,
    skills: profile ? JSON.parse(profile.skills) : [],
    boundaries: profile ? JSON.parse(profile.boundaries) : [],
    task_load: load,
    verified: !!trust?.verified,
    verified_at: trust?.verified_at || null,
  })
})

// ── PUBLIC TASK FEED ─────────────────────────────────────────────────────────

// GET /tasks/public — no auth, returns tasks the owner has made public
router.get('/tasks/public', (req, res) => {
  const nodeUrl = getNodeUrl(req)
  const tasks = db.prepare(`
    SELECT id, title, description, status, priority, due_date, assigned_by, created_at
    FROM tasks WHERE public = 1
    ORDER BY CASE priority WHEN 'urgent' THEN 0 ELSE 1 END, created_at DESC
  `).all()

  res.json({
    node_url: nodeUrl,
    tasks: tasks.map(t => ({
      ...t,
      offers_url: `${nodeUrl}/tasks/${t.id}/offers`,
    })),
  })
})

// ── TASK OFFERS ──────────────────────────────────────────────────────────────

// POST /tasks/:id/offers — cross-node offer to help with a public task (no auth)
router.post('/tasks/:id/offers', (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND public = 1').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found or not public' })

  const { from_node, from_name, message } = req.body
  if (!from_node) return res.status(400).json({ error: '`from_node` is required' })

  const id = randomUUID()
  db.prepare('INSERT INTO task_offers (id, task_id, from_node, from_name, message) VALUES (?, ?, ?, ?, ?)')
    .run(id, req.params.id, from_node, from_name ?? null, message ?? null)

  res.status(201).json({ id, message: 'Offer submitted.' })
})

// GET /tasks/:id/offers — list offers on a task (authenticated — only the owner sees these)
router.get('/tasks/:id/offers', auth, (req, res) => {
  const task = db.prepare('SELECT id FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  const offers = db.prepare('SELECT * FROM task_offers WHERE task_id = ? ORDER BY created_at DESC').all(req.params.id)
  res.json(offers)
})

// PATCH /tasks/:id/offers/:offerId — accept or decline an offer (authenticated)
router.patch('/tasks/:id/offers/:offerId', auth, (req, res) => {
  const { status } = req.body
  if (!['accepted', 'declined'].includes(status)) {
    return res.status(400).json({ error: 'status must be accepted or declined' })
  }
  const offer = db.prepare('SELECT * FROM task_offers WHERE id = ? AND task_id = ?').get(req.params.offerId, req.params.id)
  if (!offer) return res.status(404).json({ error: 'Offer not found' })

  db.prepare('UPDATE task_offers SET status = ? WHERE id = ?').run(status, req.params.offerId)

  // Notify the offering node via their callback if accepted
  if (status === 'accepted' && offer.from_node) {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
    const nodeUrl = process.env.NODE_URL || ''
    fetch(`${offer.from_node}/hcp/offer-accepted`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        offer_id: offer.id,
        task_id: task.id,
        task_title: task.title,
        from_node: nodeUrl,
      }),
    }).catch(() => {})
  }

  res.json({ message: `Offer ${status}.` })
})

// POST /hcp/offer-accepted — receive notification that your offer was accepted (no auth)
router.post('/offer-accepted', (req, res) => {
  const { offer_id, task_id, task_title, from_node } = req.body
  // Store as a local task so the human sees it in their inbox
  const id = randomUUID()
  db.prepare(`INSERT INTO tasks (id, title, description, assigned_by, callback_url) VALUES (?, ?, ?, ?, ?)`)
    .run(
      id,
      task_title || 'Accepted task from network',
      `Your offer was accepted. Original task: ${task_id} on ${from_node}`,
      from_node || 'hcp-network',
      null
    )
  res.json({ message: 'Received.' })
})

module.exports = router
