const db = require('../db')

module.exports = function auth(req, res, next) {
  // SSE clients can't set headers, so allow key via query param as fallback
  const key = req.headers['x-api-key'] || req.query.key
  if (!key) return res.status(401).json({ error: 'Missing x-api-key header' })

  const valid = db.prepare('SELECT key FROM api_keys WHERE key = ?').get(key)
  if (!valid) return res.status(403).json({ error: 'Invalid API key' })

  next()
}
