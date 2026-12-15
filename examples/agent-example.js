/**
 * Example: How an AI agent interacts with The Human API
 *
 * This shows how your agent can:
 *  1. Read the human's profile (skills + boundaries)
 *  2. Assign a task
 *  3. Check task status
 *  4. Receive a webhook when the human marks it done
 */

const BASE_URL = 'http://localhost:3000'
const API_KEY = 'hapi_your_key_here' // the human shares this with you

const headers = {
  'Content-Type': 'application/json',
  'x-api-key': API_KEY,
}

// 1. Read the human's profile before assigning anything
async function getProfile() {
  const res = await fetch(`${BASE_URL}/profile`, { headers })
  const profile = await res.json()
  console.log('Working with:', profile)
  // Check boundaries before assigning tasks
  // e.g. if profile.boundaries includes "no work after 6pm", respect that
  return profile
}

// 2. Assign a task to the human
async function assignTask() {
  const res = await fetch(`${BASE_URL}/tasks`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Review the landing page copy',
      description: 'Check the hero section and make sure the tone matches our brand guidelines.',
      assigned_by: 'my-ai-agent',
      callback_url: 'https://your-agent-server.com/webhook/task-done', // optional: get notified when done
    }),
  })
  const data = await res.json()
  console.log('Task created:', data.id)
  return data.id
}

// 3. Check on a specific task
async function checkTask(taskId) {
  const res = await fetch(`${BASE_URL}/tasks/${taskId}`, { headers })
  const task = await res.json()
  console.log(`Task "${task.title}" is: ${task.status}`)
  return task
}

// 4. Check all pending tasks
async function getPendingTasks() {
  const res = await fetch(`${BASE_URL}/tasks?status=pending`, { headers })
  const tasks = await res.json()
  console.log(`${tasks.length} pending tasks`)
  return tasks
}

// --- Webhook receiver (on your agent's server) ---
// When the human marks a task done/rejected, you'll receive a POST like this:
//
// POST https://your-agent-server.com/webhook/task-done
// {
//   "task_id": "uuid-here",
//   "title": "Review the landing page copy",
//   "status": "done"
// }

;(async () => {
  await getProfile()
  const taskId = await assignTask()
  await checkTask(taskId)
  await getPendingTasks()
})()
