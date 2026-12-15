const router = require('express').Router()
const db = require('../db')
const auth = require('../middleware/auth')

function getReputation() {
  const total = db.prepare(`SELECT COUNT(*) as n FROM tasks`).get().n
  const done  = db.prepare(`SELECT COUNT(*) as n FROM tasks WHERE status = 'done'`).get().n
  const week  = db.prepare(`SELECT COUNT(*) as n FROM tasks WHERE status = 'done' AND updated_at >= datetime('now', '-7 days')`).get().n
  const avgMs = db.prepare(`
    SELECT AVG((julianday(updated_at) - julianday(created_at)) * 86400000) as avg
    FROM tasks WHERE status = 'done'
  `).get().avg
  return {
    total_tasks: total,
    completed: done,
    completed_this_week: week,
    completion_rate: total > 0 ? Math.round((done / total) * 100) : null,
    avg_completion_hours: avgMs ? Math.round(avgMs / 3600000 * 10) / 10 : null,
  }
}

function getTaskLoad() {
  const rows = db.prepare(`SELECT status, COUNT(*) as count FROM tasks WHERE status IN ('pending','in_progress') GROUP BY status`).all()
  const load = { pending: 0, in_progress: 0 }
  rows.forEach(r => { load[r.status] = r.count })
  return load
}

router.get('/', auth, (req, res) => {
  const profile = db.prepare('SELECT * FROM profile WHERE id = 1').get()
  if (!profile) return res.json({ message: 'No profile set yet.' })
  res.json({
    ...profile,
    skills: JSON.parse(profile.skills),
    boundaries: JSON.parse(profile.boundaries),
    task_load: getTaskLoad(),
    reputation: getReputation(),
  })
})

router.put('/', auth, (req, res) => {
  const { name, about, skills, boundaries, payment_url } = req.body
  db.prepare(`
    INSERT INTO profile (id, name, about, skills, boundaries, payment_url, updated_at)
    VALUES (1, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, about = excluded.about,
      skills = excluded.skills, boundaries = excluded.boundaries,
      payment_url = excluded.payment_url, updated_at = excluded.updated_at
  `).run(name ?? null, about ?? null, JSON.stringify(skills ?? []), JSON.stringify(boundaries ?? []), payment_url ?? null)
  res.json({ message: 'Profile updated.' })
})

router.get('/public/:name', (req, res) => {
  const profile = db.prepare('SELECT * FROM profile WHERE id = 1').get()
  if (!profile?.name) return res.status(404).json({ error: 'No public profile set' })
  if (profile.name.toLowerCase() !== req.params.name.toLowerCase())
    return res.status(404).json({ error: 'Profile not found' })
  res.json({
    name: profile.name,
    about: profile.about,
    skills: JSON.parse(profile.skills),
    boundaries: JSON.parse(profile.boundaries),
    payment_url: profile.payment_url || null,
    task_load: getTaskLoad(),
    reputation: getReputation(),
  })
})

module.exports = router
