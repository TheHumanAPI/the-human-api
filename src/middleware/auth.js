const db = require('../db')

// Per-key rate limit: max 10 task creations per hour
const taskCounts = new Map() // key -> { count, resetAt }

function checkRateLimit(key) {
  const now = Date.now()
  const entry = taskCounts.get(key)
  if (!entry || now > entry.resetAt) {
    taskCounts.set(key, { count: 1, resetAt: now + 60 * 60 * 1000 })
    return true
  }
  if (entry.count >= 10) return false
  entry.count++
  return true
}

module.exports = function auth(req, res, next) {
  const key = req.headers['x-api-key'] || req.query.key
  if (!key) return res.status(401).json({ error: 'Missing x-api-key header' })

  const row = db.prepare('SELECT key, revoked FROM api_keys WHERE key = ?').get(key)
  if (!row) return res.status(403).json({ error: 'Invalid API key' })
  if (row.revoked) return res.status(403).json({ error: 'API key has been revoked' })

  // Rate limit only applies to task creation
  if (req.method === 'POST' && req.path === '/') {
    if (!checkRateLimit(key)) {
      return res.status(429).json({ error: 'Rate limit exceeded: max 10 tasks per hour per key' })
    }
  }

  req.apiKey = key
  next()
}
