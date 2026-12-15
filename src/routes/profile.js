const router = require('express').Router()
const db = require('../db')
const auth = require('../middleware/auth')

router.get('/', auth, (req, res) => {
  const profile = db.prepare('SELECT * FROM profile WHERE id = 1').get()
  if (!profile) return res.json({ message: 'No profile set yet.' })

  const taskLoad = db.prepare(`
    SELECT status, COUNT(*) as count FROM tasks
    WHERE status IN ('pending', 'in_progress')
    GROUP BY status
  `).all()

  const load = { pending: 0, in_progress: 0 }
  taskLoad.forEach(r => { load[r.status] = r.count })

  res.json({
    ...profile,
    skills: JSON.parse(profile.skills),
    boundaries: JSON.parse(profile.boundaries),
    task_load: load,
  })
})

router.put('/', auth, (req, res) => {
  const { name, about, skills, boundaries } = req.body

  db.prepare(`
    INSERT INTO profile (id, name, about, skills, boundaries, updated_at)
    VALUES (1, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      about = excluded.about,
      skills = excluded.skills,
      boundaries = excluded.boundaries,
      updated_at = excluded.updated_at
  `).run(
    name ?? null,
    about ?? null,
    JSON.stringify(skills ?? []),
    JSON.stringify(boundaries ?? [])
  )

  res.json({ message: 'Profile updated.' })
})

// Public profile — no auth, read-only, for agents and discovery
router.get('/public/:name', (req, res) => {
  const profile = db.prepare('SELECT * FROM profile WHERE id = 1').get()
  if (!profile || !profile.name) return res.status(404).json({ error: 'No public profile set' })
  if (profile.name.toLowerCase() !== req.params.name.toLowerCase())
    return res.status(404).json({ error: 'Profile not found' })

  const taskLoad = db.prepare(`
    SELECT status, COUNT(*) as count FROM tasks
    WHERE status IN ('pending', 'in_progress') GROUP BY status
  `).all()
  const load = { pending: 0, in_progress: 0 }
  taskLoad.forEach(r => { load[r.status] = r.count })

  res.json({
    name: profile.name,
    about: profile.about,
    skills: JSON.parse(profile.skills),
    boundaries: JSON.parse(profile.boundaries),
    task_load: load,
  })
})

module.exports = router
