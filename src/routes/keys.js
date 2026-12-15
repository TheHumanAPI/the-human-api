const router = require('express').Router()
const { randomUUID } = require('crypto')
const db = require('../db')
const auth = require('../middleware/auth')

// List all keys (masked)
router.get('/', auth, (req, res) => {
  const keys = db.prepare('SELECT key, label, revoked, created_at FROM api_keys ORDER BY created_at ASC').all()
  res.json(keys.map(k => ({ ...k, key: k.key.slice(0, 10) + '••••••••', revoked: !!k.revoked })))
})

// Create a new key with a label
router.post('/', auth, (req, res) => {
  const { label } = req.body
  if (!label?.trim()) return res.status(400).json({ error: '`label` is required' })
  const key = 'hapi_' + randomUUID().replace(/-/g, '')
  db.prepare('INSERT INTO api_keys (key, label) VALUES (?, ?)').run(key, label.trim())
  res.status(201).json({ key, label: label.trim() })
})

// Update label
router.patch('/:key', auth, (req, res) => {
  const { label } = req.body
  if (!label?.trim()) return res.status(400).json({ error: '`label` is required' })
  const row = db.prepare('SELECT key FROM api_keys WHERE key = ?').get(req.params.key)
  if (!row) return res.status(404).json({ error: 'Key not found' })
  db.prepare('UPDATE api_keys SET label = ? WHERE key = ?').run(label.trim(), req.params.key)
  res.json({ message: 'Label updated.' })
})

// Revoke a key
router.delete('/:key', auth, (req, res) => {
  const row = db.prepare('SELECT key FROM api_keys WHERE key = ?').get(req.params.key)
  if (!row) return res.status(404).json({ error: 'Key not found' })
  if (req.params.key === req.apiKey) return res.status(400).json({ error: 'Cannot revoke the key you are using' })
  db.prepare('UPDATE api_keys SET revoked = 1 WHERE key = ?').run(req.params.key)
  res.json({ message: 'Key revoked.' })
})

module.exports = router
