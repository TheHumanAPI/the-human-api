const router = require('express').Router()
const db = require('../db')
const auth = require('../middleware/auth')

router.get('/vapid-public-key', auth, (req, res) => {
  const vapid = db.prepare('SELECT public_key FROM vapid_keys WHERE id = 1').get()
  res.json({ publicKey: vapid.public_key })
})

router.post('/subscribe', auth, (req, res) => {
  const { subscription } = req.body
  if (!subscription?.endpoint) return res.status(400).json({ error: 'Invalid subscription object' })

  db.prepare(`
    INSERT INTO push_subscriptions (endpoint, subscription)
    VALUES (?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET subscription = excluded.subscription
  `).run(subscription.endpoint, JSON.stringify(subscription))

  res.json({ message: 'Subscribed to push notifications.' })
})

router.post('/unsubscribe', auth, (req, res) => {
  const { endpoint } = req.body
  if (!endpoint) return res.status(400).json({ error: 'endpoint required' })
  db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint)
  res.json({ message: 'Unsubscribed.' })
})

module.exports = router
