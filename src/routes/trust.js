const router = require('express').Router()
const dns = require('dns').promises
const db = require('../db')
const auth = require('../middleware/auth')

function getTrust() {
  return db.prepare('SELECT * FROM node_trust WHERE id = 1').get()
}

function getHost(req) {
  const nodeUrl = process.env.NODE_URL || `${req.protocol}://${req.get('host')}`
  try { return new URL(nodeUrl).hostname } catch { return req.get('host').split(':')[0] }
}

// GET /trust/status — public, so other nodes can check
router.get('/status', (req, res) => {
  const trust = getTrust()
  res.json({
    verified: !!trust?.verified,
    verified_at: trust?.verified_at || null,
    last_checked: trust?.last_checked || null,
  })
})

// GET /trust/token — authenticated, returns the DNS TXT record value to add
router.get('/token', auth, (req, res) => {
  const trust = getTrust()
  const host = getHost(req)
  res.json({
    token: trust.token,
    record_name: `_hcp.${host}`,
    record_type: 'TXT',
    record_value: trust.token,
    instructions: `Add a DNS TXT record:\n  Name:  _hcp.${host}\n  Value: ${trust.token}\n\nThen click Verify. DNS changes can take a few minutes to propagate.`,
  })
})

// POST /trust/verify — authenticated, triggers DNS lookup
router.post('/verify', auth, async (req, res) => {
  const trust = getTrust()
  const host = getHost(req)
  const recordName = `_hcp.${host}`

  db.prepare(`UPDATE node_trust SET last_checked = datetime('now') WHERE id = 1`).run()

  let records
  try {
    records = await dns.resolveTxt(recordName)
  } catch {
    return res.status(400).json({
      verified: false,
      error: `DNS lookup failed for ${recordName}. Make sure the TXT record exists and has propagated.`,
    })
  }

  // resolveTxt returns array of arrays
  const flat = records.flat()
  const match = flat.find(r => r === trust.token)

  if (!match) {
    return res.status(400).json({
      verified: false,
      error: `TXT record found but token doesn't match. Expected: ${trust.token}`,
    })
  }

  db.prepare(`UPDATE node_trust SET verified = 1, verified_at = datetime('now') WHERE id = 1`).run()
  res.json({ verified: true, verified_at: new Date().toISOString() })
})

// POST /trust/revoke — authenticated, clears verification (e.g. domain changed)
router.post('/revoke', auth, (req, res) => {
  db.prepare(`UPDATE node_trust SET verified = 0, verified_at = NULL WHERE id = 1`).run()
  res.json({ message: 'Verification revoked.' })
})

module.exports = router
