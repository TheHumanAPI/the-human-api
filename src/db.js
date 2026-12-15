const Database = require('better-sqlite3')
const { randomUUID } = require('crypto')
const path = require('path')
const webpush = require('web-push')

const db = new Database(path.join(__dirname, '..', 'human.db'))

db.exec(`
  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT,
    about TEXT,
    skills TEXT DEFAULT '[]',
    boundaries TEXT DEFAULT '[]',
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    key TEXT PRIMARY KEY,
    label TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done', 'rejected')),
    callback_url TEXT,
    assigned_by TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    subscription TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS vapid_keys (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    public_key TEXT NOT NULL,
    private_key TEXT NOT NULL
  );
`)

// Seed VAPID keys on first run
if (!db.prepare('SELECT id FROM vapid_keys WHERE id = 1').get()) {
  const keys = webpush.generateVAPIDKeys()
  db.prepare('INSERT INTO vapid_keys (id, public_key, private_key) VALUES (1, ?, ?)').run(keys.publicKey, keys.privateKey)
}
const vapid = db.prepare('SELECT * FROM vapid_keys WHERE id = 1').get()
webpush.setVapidDetails('mailto:human@localhost', vapid.public_key, vapid.private_key)

// Seed a default API key on first run
const existing = db.prepare('SELECT key FROM api_keys LIMIT 1').get()
if (!existing) {
  const key = 'hapi_' + randomUUID().replace(/-/g, '')
  db.prepare('INSERT INTO api_keys (key, label) VALUES (?, ?)').run(key, 'default')
  console.log(`\n🔑 Your API key: ${key}\n   Add this to your .env as API_KEY=${key}\n`)
}

module.exports = db
