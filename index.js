require('./src/db') // init DB + print API key on first run

const express = require('express')
const path = require('path')
const app = express()

const hcp = require('./src/routes/hcp')

app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.get('/api', (req, res) => {
  res.json({
    name: 'The Human API',
    protocol: 'hcp',
    version: '1.0.0',
    docs: 'https://github.com/TheHumanAPI/the-human-api',
    endpoints: { profile: '/profile', tasks: '/tasks', discovery: '/.well-known/hcp' },
  })
})

// HCP protocol endpoints
app.get('/.well-known/hcp', (req, res, next) => { req.url = '/'; hcp(req, res, next) })
app.use('/hcp', hcp)
app.use('/profile', require('./src/routes/profile'))
app.use('/tasks', require('./src/routes/tasks'))
app.use('/push', require('./src/routes/push'))
app.use('/keys', require('./src/routes/keys'))

// Public profile page
app.get('/u/:name', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'u.html'))
})

// Catch-all: serve the UI for any non-API route
app.get('*path', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => console.log(`🧠 Human API running on http://localhost:${PORT}`))
