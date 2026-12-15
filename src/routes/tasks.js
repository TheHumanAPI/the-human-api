// Backoff delays in ms: 10s, 30s, 2m, 10m, 1h
const BACKOFF = [10000, 30000, 120000, 600000, 3600000]

function scheduleWebhook(url, payload) {
  const nextAt = new Date(Date.now() + BACKOFF[0]).toISOString()
  db.prepare(`INSERT INTO webhook_retries (id, task_id, url, payload, next_attempt_at)
    VALUES (?, ?, ?, ?, ?)`)
    .run(randomUUID(), payload.task_id, url, JSON.stringify(payload), nextAt)
}

async function deliverWebhook(retry) {
  try {
    const res = await fetch(retry.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: retry.payload,
      signal: AbortSignal.timeout(10000),
    })
    if (res.ok) {
      db.prepare('UPDATE webhook_retries SET delivered = 1 WHERE id = ?').run(retry.id)
      return
    }
    throw new Error(`HTTP ${res.status}`)
  } catch (err) {
    const attempts = retry.attempts + 1
    if (attempts >= retry.max_attempts) {
      db.prepare('UPDATE webhook_retries SET attempts = ?, last_error = ?, delivered = -1 WHERE id = ?')
        .run(attempts, err.message, retry.id)
      return
    }
    const delay = BACKOFF[attempts] || BACKOFF[BACKOFF.length - 1]
    const nextAt = new Date(Date.now() + delay).toISOString()
    db.prepare('UPDATE webhook_retries SET attempts = ?, last_error = ?, next_attempt_at = ? WHERE id = ?')
      .run(attempts, err.message, nextAt, retry.id)
  }
}

function runWebhookWorker() {
  const due = db.prepare(`SELECT * FROM webhook_retries
    WHERE delivered = 0 AND next_attempt_at <= datetime('now')`).all()
  due.forEach(deliverWebhook)
}

function runExpiryCheck() {
  const expired = db.prepare(`SELECT * FROM tasks
    WHERE due_date IS NOT NULL
    AND due_date < date('now')
    AND status IN ('pending', 'in_progress')`).all()

  expired.forEach(task => {
    db.prepare(`UPDATE tasks SET status = 'rejected', updated_at = datetime('now') WHERE id = ?`)
      .run(task.id)
    db.prepare('INSERT INTO task_status_history (id, task_id, from_status, to_status, result) VALUES (?, ?, ?, ?, ?)')
      .run(randomUUID(), task.id, task.status, 'rejected', 'Auto-rejected: past due date')
    postEvent(task.id, 'Auto-rejected: past due date')

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id)
    const messages = db.prepare('SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC').all(task.id)
    broadcast('task:updated', { ...updated, messages })

    if (task.callback_url) scheduleWebhook(task.callback_url, {
      task_id: task.id, title: task.title, status: 'rejected', result: 'Auto-rejected: past due date'
    })
  })
}

const router = require('express').Router()
const { randomUUID } = require('crypto')
const webpush = require('web-push')
const db = require('../db')
const auth = require('../middleware/auth')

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

async function pushNotify(title, body, taskId) {
  const subs = db.prepare('SELECT subscription FROM push_subscriptions').all()
  await Promise.allSettled(
    subs.map(row =>
      webpush.sendNotification(JSON.parse(row.subscription), JSON.stringify({ title, body, taskId }))
        .catch(err => {
          if (err.statusCode === 410) {
            const sub = JSON.parse(row.subscription)
            db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(sub.endpoint)
          }
        })
    )
  )
}

function getHumanName() {
  const profile = db.prepare('SELECT name FROM profile WHERE id = 1').get()
  return profile?.name || 'human'
}

function postEvent(taskId, body) {
  db.prepare('INSERT INTO task_messages (id, task_id, author, body, type) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), taskId, 'system', body, 'event')
}

// Public task submission — no API key needed, IP rate limited (5/hour)
const publicSubmitCounts = new Map()
router.post('/request', (req, res) => {
  const ip = req.ip
  const now = Date.now()
  const entry = publicSubmitCounts.get(ip)
  if (entry && now < entry.resetAt && entry.count >= 5)
    return res.status(429).json({ error: 'Too many requests. Try again later.' })
  if (!entry || now > entry.resetAt) publicSubmitCounts.set(ip, { count: 1, resetAt: now + 3600000 })
  else entry.count++

  const { title, description, from, callback_url } = req.body
  if (!title?.trim()) return res.status(400).json({ error: '`title` is required' })
  if (!from?.trim())  return res.status(400).json({ error: '`from` is required' })

  const id = randomUUID()
  db.prepare(`INSERT INTO tasks (id, title, description, callback_url, assigned_by) VALUES (?, ?, ?, ?, ?)`)
    .run(id, title.trim(), description?.trim() ?? null, callback_url ?? null, from.trim())
  db.prepare('INSERT INTO task_status_history (id, task_id, from_status, to_status) VALUES (?, ?, ?, ?)')
    .run(randomUUID(), id, null, 'pending')

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
  broadcast('task:new', task)
  pushNotify(`New request from ${from}`, title, id).catch(() => {})

  res.status(201).json({ id, message: 'Request sent.' })
})

router.get('/', auth, (req, res) => {
  const { status, q } = req.query
  let query = 'SELECT * FROM tasks'
  const params = []
  const conditions = []

  if (status) { conditions.push('status = ?'); params.push(status) }
  if (q)      { conditions.push('(title LIKE ? OR description LIKE ?)'); params.push(`%${q}%`, `%${q}%`) }

  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ')
  query += " ORDER BY CASE priority WHEN 'urgent' THEN 0 ELSE 1 END, created_at DESC"

  res.json(db.prepare(query).all(...params))
})

router.post('/', auth, (req, res) => {
  const { title, description, callback_url, assigned_by, message, priority, due_date, public: isPublic } = req.body
  if (!title) return res.status(400).json({ error: '`title` is required' })

  const id = randomUUID()
  db.prepare(`INSERT INTO tasks (id, title, description, callback_url, assigned_by, priority, due_date, public) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, title, description ?? null, callback_url ?? null, assigned_by ?? null, priority ?? 'normal', due_date ?? null, isPublic ? 1 : 0)

  // Record initial status in history
  db.prepare('INSERT INTO task_status_history (id, task_id, from_status, to_status) VALUES (?, ?, ?, ?)')
    .run(randomUUID(), id, null, 'pending')

  // Post agent's opening message if provided (one message only)
  if (message) {
    db.prepare('INSERT INTO task_messages (id, task_id, author, body, type) VALUES (?, ?, ?, ?, ?)')
      .run(randomUUID(), id, assigned_by || 'agent', message, 'message')
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
  broadcast('task:new', task)
  pushNotify('New task assigned', `${assigned_by ? assigned_by + ': ' : ''}${title}`, id).catch(() => {})

  res.status(201).json({ id, message: 'Task created.' })
})

router.get('/:id', auth, (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  const messages = db.prepare('SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC').all(req.params.id)
  res.json({ ...task, messages })
})

router.patch('/:id', auth, (req, res) => {
  const { status, result, public: isPublic } = req.body
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })

  // Allow toggling public without changing status
  if (isPublic !== undefined && status === undefined) {
    db.prepare(`UPDATE tasks SET public = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(isPublic ? 1 : 0, req.params.id)
    return res.json({ message: 'Task updated.' })
  }

  const allowed = ['pending', 'in_progress', 'done', 'rejected']
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${allowed.join(', ')}` })
  }

  const task2 = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task2) return res.status(404).json({ error: 'Task not found' })

  db.prepare(`UPDATE tasks SET status = ?, result = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(status, result ?? task2.result ?? null, req.params.id)

  db.prepare('INSERT INTO task_status_history (id, task_id, from_status, to_status, result) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), req.params.id, task2.status, status, result ?? null)

  const eventLabels = { in_progress: 'Started', done: 'Marked done', rejected: 'Rejected', pending: 'Moved back to pending' }
  const eventBody = result ? `${eventLabels[status]}: ${result}` : eventLabels[status]
  postEvent(req.params.id, eventBody)

  const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  const messages = db.prepare('SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC').all(req.params.id)
  broadcast('task:updated', { ...updated, messages })

  if (task2.callback_url && (status === 'done' || status === 'rejected')) {
    scheduleWebhook(task2.callback_url, {
      task_id: task2.id, title: task2.title, status, result: result ?? null
    })
    runWebhookWorker()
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

// ── MESSAGES ────────────────────────────────────────────────────────────────

router.get('/:id/messages', auth, (req, res) => {
  const task = db.prepare('SELECT id FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  const messages = db.prepare('SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC').all(req.params.id)
  res.json(messages)
})

router.post('/:id/messages', auth, (req, res) => {
  const { body, author } = req.body
  if (!body?.trim()) return res.status(400).json({ error: '`body` is required' })

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })

  const msgAuthor = author || getHumanName()
  const id = randomUUID()
  db.prepare('INSERT INTO task_messages (id, task_id, author, body, type) VALUES (?, ?, ?, ?, ?)')
    .run(id, req.params.id, msgAuthor, body.trim(), 'message')

  const msg = db.prepare('SELECT * FROM task_messages WHERE id = ?').get(id)
  broadcast('task:message', { task_id: req.params.id, message: msg })

  res.status(201).json(msg)
})

router.patch('/:id/messages/:msgId', auth, (req, res) => {
  const { body } = req.body
  if (!body?.trim()) return res.status(400).json({ error: '`body` is required' })

  const msg = db.prepare('SELECT * FROM task_messages WHERE id = ? AND task_id = ?').get(req.params.msgId, req.params.id)
  if (!msg) return res.status(404).json({ error: 'Message not found' })
  if (msg.type === 'event') return res.status(400).json({ error: 'Cannot edit system events' })

  db.prepare("UPDATE task_messages SET body = ?, edited = 1 WHERE id = ?").run(body.trim(), req.params.msgId)

  // Record edit as a system event
  postEvent(req.params.id, `${msg.author} edited a message`)

  const messages = db.prepare('SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC').all(req.params.id)
  broadcast('task:messages', { task_id: req.params.id, messages })
  res.json(db.prepare('SELECT * FROM task_messages WHERE id = ?').get(req.params.msgId))
})

router.delete('/:id/messages/:msgId', auth, (req, res) => {
  const msg = db.prepare('SELECT * FROM task_messages WHERE id = ? AND task_id = ?').get(req.params.msgId, req.params.id)
  if (!msg) return res.status(404).json({ error: 'Message not found' })
  if (msg.type === 'event') return res.status(400).json({ error: 'Cannot delete system events' })

  // Soft delete — replace body, mark deleted
  db.prepare("UPDATE task_messages SET body = '[deleted]', deleted = 1 WHERE id = ?").run(req.params.msgId)

  // Record deletion as a system event
  postEvent(req.params.id, `${msg.author} deleted a message`)

  const messages = db.prepare('SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC').all(req.params.id)
  broadcast('task:messages', { task_id: req.params.id, messages })
  res.json({ message: 'Message deleted.' })
})

// ── HISTORY ─────────────────────────────────────────────────────────────────

router.get('/:id/history', auth, (req, res) => {
  const task = db.prepare('SELECT id FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  const history = db.prepare('SELECT * FROM task_status_history WHERE task_id = ? ORDER BY created_at ASC').all(req.params.id)
  res.json(history)
})

module.exports = router
module.exports.broadcast        = broadcast
module.exports.runWebhookWorker = runWebhookWorker
module.exports.runExpiryCheck  = runExpiryCheck