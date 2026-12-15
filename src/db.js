const Database = require('better-sqlite3')
const { randomUUID } = require('crypto')
const path = require('path')
const webpush = require('web-push')

const db = new Database(process.env.DB_PATH || path.join(__dirname, '..', 'human.db'))

db.exec(`
  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT,
    about TEXT,
    skills TEXT DEFAULT '[]',
    boundaries TEXT DEFAULT '[]',
    payment_url TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS access_requests (
    id TEXT PRIMARY KEY,
    from_name TEXT NOT NULL,
    from_node TEXT,
    reason TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
    key_generated TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    key TEXT PRIMARY KEY,
    label TEXT,
    revoked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    result TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done', 'rejected')),
    callback_url TEXT,
    assigned_by TEXT,
    public INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS task_offers (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    from_node TEXT NOT NULL,
    from_name TEXT,
    message TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS known_nodes (
    node_url TEXT PRIMARY KEY,
    name TEXT,
    about TEXT,
    skills TEXT DEFAULT '[]',
    verified INTEGER DEFAULT 0,
    last_seen TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS webhook_retries (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    url TEXT NOT NULL,
    payload TEXT NOT NULL,
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 5,
    next_attempt_at TEXT NOT NULL,
    last_error TEXT,
    delivered INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS node_trust (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    token TEXT NOT NULL,
    verified INTEGER DEFAULT 0,
    verified_at TEXT,
    last_checked TEXT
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

  CREATE TABLE IF NOT EXISTS task_messages (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT DEFAULT 'message' CHECK (type IN ('message', 'event')),
    edited INTEGER DEFAULT 0,
    deleted INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS task_status_history (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    from_status TEXT,
    to_status TEXT NOT NULL,
    result TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`)

// Live migrations for existing databases
const cols = db.prepare('PRAGMA table_info(tasks)').all().map(c => c.name)
if (!cols.includes('result'))    db.exec('ALTER TABLE tasks ADD COLUMN result TEXT')
if (!cols.includes('priority'))  db.exec("ALTER TABLE tasks ADD COLUMN priority TEXT DEFAULT 'normal' CHECK (priority IN ('urgent', 'normal'))")
if (!cols.includes('due_date'))  db.exec('ALTER TABLE tasks ADD COLUMN due_date TEXT')
if (!cols.includes('public'))    db.exec('ALTER TABLE tasks ADD COLUMN public INTEGER DEFAULT 0')

const profCols = db.prepare('PRAGMA table_info(profile)').all().map(c => c.name)
if (!profCols.includes('payment_url')) db.exec('ALTER TABLE profile ADD COLUMN payment_url TEXT')

const keyCols = db.prepare('PRAGMA table_info(api_keys)').all().map(c => c.name)
if (!keyCols.includes('revoked')) db.exec('ALTER TABLE api_keys ADD COLUMN revoked INTEGER DEFAULT 0')
const msgCols = db.prepare('PRAGMA table_info(task_messages)').all().map(c => c.name)
if (!msgCols.includes('type')) db.exec("ALTER TABLE task_messages ADD COLUMN type TEXT DEFAULT 'message'")
if (!msgCols.includes('edited')) db.exec('ALTER TABLE task_messages ADD COLUMN edited INTEGER DEFAULT 0')
if (!msgCols.includes('deleted')) db.exec('ALTER TABLE task_messages ADD COLUMN deleted INTEGER DEFAULT 0')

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

// Seed trust token on first run
if (!db.prepare('SELECT id FROM node_trust WHERE id = 1').get()) {
  const token = 'hcp-verify=' + randomUUID().replace(/-/g, '')
  db.prepare('INSERT INTO node_trust (id, token) VALUES (1, ?)').run(token)
}

module.exports = db
