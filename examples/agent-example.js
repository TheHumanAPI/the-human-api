/**
 * HCP Agent Example
 *
 * Shows the full Human Capability Protocol flow:
 *
 *  1. Discover a node via /.well-known/hcp
 *  2. Read agent.json for structured capability info
 *  3. Request API access (if you don't have a key)
 *  4. Assign a task with priority + due date
 *  5. Send a message into the task thread
 *  6. Poll for status
 *  7. Receive a webhook when the human marks it done
 *
 * Run:
 *   node examples/agent-example.js
 *   NODE_URL=https://yourdomain.com API_KEY=hapi_... node examples/agent-example.js
 */

const NODE_URL = process.env.NODE_URL || 'http://localhost:3000'
const API_KEY  = process.env.API_KEY  || ''

// ── 1. DISCOVER ──────────────────────────────────────────────────────────────

async function discoverNode() {
  console.log(`\n🔍 Discovering node at ${NODE_URL}...`)
  const hcp = await fetch(`${NODE_URL}/.well-known/hcp`).then(r => r.json())
  console.log(`   Name:     ${hcp.name}`)
  console.log(`   Skills:   ${(hcp.skills || []).join(', ') || 'none listed'}`)
  console.log(`   Verified: ${hcp.verified ? '✓ yes' : 'no'}`)
  console.log(`   Load:     ${hcp.task_load.pending} pending, ${hcp.task_load.in_progress} in progress`)
  return hcp
}

// ── 2. READ AGENT.JSON ───────────────────────────────────────────────────────

async function readAgentJson() {
  console.log(`\n📋 Reading agent.json...`)
  const agent = await fetch(`${NODE_URL}/agent.json`).then(r => r.json())
  console.log(`   Accepting tasks: ${agent.availability.accepting_tasks}`)
  console.log(`   Payment URL:     ${agent.payment_url || 'not set'}`)
  if (agent.boundaries.length) {
    console.log(`   Boundaries:`)
    agent.boundaries.forEach(b => console.log(`     — ${b}`))
  }
  return agent
}

// ── 3. REQUEST ACCESS ────────────────────────────────────────────────────────

async function requestAccess() {
  console.log(`\n🔑 No API key — requesting access...`)
  const res = await fetch(`${NODE_URL}/access/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from_name: 'my-hcp-agent',
      from_node: 'https://my-agent.example.com',
      reason: 'I need to assign tasks for automated code review workflows.',
    }),
  }).then(r => r.json())
  console.log(`   Request submitted. ID: ${res.id}`)
  console.log(`   The node owner will approve it in their UI.`)
  console.log(`   Once approved, re-run with: API_KEY=<key> node examples/agent-example.js\n`)
}

// ── 4. ASSIGN A TASK ─────────────────────────────────────────────────────────

async function assignTask(headers) {
  console.log(`\n📝 Assigning task...`)
  const due = new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0]
  const res = await fetch(`${NODE_URL}/tasks`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Review the auth module PR',
      description: 'PR #142 — covers login, token refresh, and session expiry. Check for security issues.',
      assigned_by: 'my-hcp-agent',
      priority: 'urgent',
      due_date: due,
      callback_url: 'https://my-agent.example.com/webhook/task-done',
    }),
  }).then(r => r.json())
  console.log(`   Task ID: ${res.id}`)
  return res.id
}

// ── 5. SEND A MESSAGE ────────────────────────────────────────────────────────

async function sendMessage(taskId, headers) {
  console.log(`\n💬 Sending a message into the task thread...`)
  await fetch(`${NODE_URL}/tasks/${taskId}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      body: 'Focus on the token refresh logic in auth/refresh.js — there was a race condition in the last version.',
      author: 'my-hcp-agent',
    }),
  })
  console.log(`   Message sent.`)
}

// ── 6. POLL FOR STATUS ───────────────────────────────────────────────────────

async function pollTask(taskId, headers) {
  console.log(`\n🔄 Polling task status...`)
  const task = await fetch(`${NODE_URL}/tasks/${taskId}`, { headers }).then(r => r.json())
  console.log(`   Status:   ${task.status}`)
  console.log(`   Messages: ${task.messages.length}`)
  if (task.result) console.log(`   Result:   ${task.result}`)
  return task
}

// ── 7. WEBHOOK RECEIVER ──────────────────────────────────────────────────────
//
// On your server, handle the callback like this:
//
//   app.post('/webhook/task-done', (req, res) => {
//     const { task_id, title, status, result } = req.body
//     console.log(`Task "${title}" → ${status}`)
//     if (result) console.log(`Result: ${result}`)
//     res.sendStatus(200)
//   })
//
// Webhooks are retried with exponential backoff if your server is down:
//   10s → 30s → 2m → 10m → 1h

// ── MAIN ─────────────────────────────────────────────────────────────────────

;(async () => {
  try {
    const hcp = await discoverNode()
    await readAgentJson()

    if (hcp.task_load.pending > 10) {
      console.log(`\n⚠️  Node has ${hcp.task_load.pending} pending tasks — too busy right now.`)
      return
    }

    if (!API_KEY) {
      await requestAccess()
      return
    }

    const headers = { 'Content-Type': 'application/json', 'x-api-key': API_KEY }
    const taskId = await assignTask(headers)
    await sendMessage(taskId, headers)
    await pollTask(taskId, headers)

    console.log(`\n✅ Done. The human will be notified via push notification.`)
    console.log(`   Track: ${NODE_URL}/tasks/${taskId}\n`)

  } catch (err) {
    console.error(`\n❌ ${err.message}\n`)
    process.exit(1)
  }
})()
