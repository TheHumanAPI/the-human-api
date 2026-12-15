const router = require('express').Router()
const { randomUUID } = require('crypto')
const db = require('../db')
const auth = require('../middleware/auth')

// Broadcast via tasks SSE
function broadcast(event, data) {
  try { require('./tasks').broadcast(event, data) } catch {}
}

// POST /access/request — public, no auth needed
router.post('/request', (req, res) => {
  const { from_name, from_node, reason } = req.body
  if (!from_name?.trim()) return res.status(400).json({ error: '`from_name` is required' })

  const id = randomUUID()
  db.prepare('INSERT INTO access_requests (id, from_name, from_node, reason) VALUES (?, ?, ?, ?)')
    .run(id, from_name.trim(), from_node ?? null, reason ?? null)

  // Notify the UI in real time
  const pending = db.prepare("SELECT COUNT(*) as n FROM access_requests WHERE status = 'pending'").get().n
  broadcast('access:request', { id, from_name: from_name.trim(), pending })

  res.status(201).json({ id, message: 'Access request submitted. The node owner will review it.' })
})

// GET /access/requests — list all requests (authenticated)
router.get('/requests', auth, (req, res) => {
  const requests = db.prepare('SELECT * FROM access_requests ORDER BY created_at DESC').all()
  res.json(requests)
})

// PATCH /access/requests/:id — approve or decline (authenticated)
router.patch('/requests/:id', auth, (req, res) => {
  const { status, label } = req.body
  if (!['approved', 'declined'].includes(status))
    return res.status(400).json({ error: 'status must be approved or declined' })

  const request = db.prepare('SELECT * FROM access_requests WHERE id = ?').get(req.params.id)
  if (!request) return res.status(404).json({ error: 'Request not found' })
  if (request.status !== 'pending') return res.status(400).json({ error: 'Request already resolved' })

  if (status === 'declined') {
    db.prepare('UPDATE access_requests SET status = ? WHERE id = ?').run('declined', req.params.id)
    return res.json({ message: 'Request declined.' })
  }

  // Approved — generate a key
  const key = 'hapi_' + randomUUID().replace(/-/g, '')
  const keyLabel = label?.trim() || request.from_name
  db.prepare('INSERT INTO api_keys (key, label) VALUES (?, ?)').run(key, keyLabel)
  db.prepare('UPDATE access_requests SET status = ?, key_generated = ? WHERE id = ?')
    .run('approved', key, req.params.id)

  res.json({ message: 'Request approved.', key, label: keyLabel })
})

module.exports = router
