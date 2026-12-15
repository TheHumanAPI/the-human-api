const router = require('express').Router()
const { randomUUID } = require('crypto')
const webpush = require('web-push')
const db = require('../db')
const auth = require('../middleware/auth')

// SSE clients for real-time UI updates
const sseClients = new Set()

router.get('/events', auth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()
  sseClients.add(res)
  req.on('close', () => sseClients.delete(res))
})

function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  sseClients.forEach(client => client.write(msg))
}

async function pushNotify(title, body) {
  const subs = db.prepare('SELECT subscription FROM push_subscriptions').all()
  await Promise.allSettled(
    subs.map(row =>
      webpush.sendNotification(JSON.parse(row.subscription), JSON.stringify({ title, body }))
        .catch(err => {
          // Remove expired/invalid subscriptions
          if (err.statusCode === 410) {
            const sub = JSON.parse(row.subscription)
            db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(sub.endpoint)
          }
        })
    )
  )
}

router.get('/', auth, (req, res) => {
  const { status } = req.query
  const tasks = status
    ? db.prepare('SELECT * FROM tasks WHERE status = ? ORDER BY created_at DESC').all(status)
    : db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all()
  res.json(tasks)
})

router.post('/', auth, (req, res) => {
  const { title, description, callback_url, assigned_by } = req.body
  if (!title) return res.status(400).json({ error: '`title` is required' })

  const id = randomUUID()
  db.prepare(`
    INSERT INTO tasks (id, title, description, callback_url, assigned_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, title, description ?? null, callback_url ?? null, assigned_by ?? null)

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
  broadcast('task:new', task)
  pushNotify('New task assigned', `${assigned_by ? assigned_by + ': ' : ''}${title}`).catch(() => {})

  res.status(201).json({ id, message: 'Task created.' })
})

router.get('/:id', auth, (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  res.json(task)
})

router.patch('/:id', auth, (req, res) => {
  const { status } = req.body
  const allowed = ['pending', 'in_progress', 'done', 'rejected']
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${allowed.join(', ')}` })
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })

  db.prepare(`UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, req.params.id)

  const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  broadcast('task:updated', updated)

  if (task.callback_url && (status === 'done' || status === 'rejected')) {
    fetch(task.callback_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task_id: task.id, title: task.title, status }),
    }).catch(() => {})
  }

  res.json({ message: `Task marked as ${status}.` })
})

router.delete('/:id', auth, (req, res) => {
  const task = db.prepare('SELECT id FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id)
  broadcast('task:deleted', { id: req.params.id })
  res.json({ message: 'Task deleted.' })
})

module.exports = router
