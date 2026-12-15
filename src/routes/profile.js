const router = require('express').Router()
const db = require('../db')
const auth = require('../middleware/auth')

router.get('/', auth, (req, res) => {
  const profile = db.prepare('SELECT * FROM profile WHERE id = 1').get()
  if (!profile) return res.json({ message: 'No profile set yet.' })

  res.json({
    ...profile,
    skills: JSON.parse(profile.skills),
    boundaries: JSON.parse(profile.boundaries),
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

module.exports = router
