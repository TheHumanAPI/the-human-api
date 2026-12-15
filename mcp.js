#!/usr/bin/env node
/**
 * The Human API — MCP Server
 *
 * Exposes the Human API as MCP tools so any MCP-compatible AI agent
 * (Claude Desktop, Cursor, Windsurf, etc.) can assign tasks to you directly.
 *
 * Usage:
 *   node mcp.js
 *
 * Add to your MCP client config:
 * {
 *   "mcpServers": {
 *     "human": {
 *       "command": "node",
 *       "args": ["/absolute/path/to/the-human-api/mcp.js"],
 *       "env": {
 *         "HUMAN_API_URL": "http://localhost:3000",
 *         "HUMAN_API_KEY": "hapi_your_key_here"
 *       }
 *     }
 *   }
 * }
 */

const BASE_URL = process.env.HUMAN_API_URL || 'http://localhost:3000'
const API_KEY  = process.env.HUMAN_API_KEY  || ''

const headers = { 'Content-Type': 'application/json', 'x-api-key': API_KEY }

async function api(method, path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  return res.json()
}

// MCP protocol over stdio
const tools = [
  {
    name: 'get_profile',
    description: "Read the human's profile — their name, about, skills, and boundaries. Always call this before assigning tasks.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'assign_task',
    description: 'Assign a task to the human. Respect their boundaries from get_profile before calling this.',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        title:        { type: 'string', description: 'Short task name' },
        description:  { type: 'string', description: 'Full task details' },
        callback_url: { type: 'string', description: 'Webhook URL to notify when done/rejected' },
      },
    },
  },
  {
    name: 'list_tasks',
    description: 'List all tasks assigned to the human, optionally filtered by status.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['pending', 'in_progress', 'done', 'rejected'] },
      },
    },
  },
  {
    name: 'get_task',
    description: 'Get the current status and details of a specific task.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string', description: 'Task ID' } },
    },
  },
]

async function handleTool(name, args) {
  switch (name) {
    case 'get_profile':
      return api('GET', '/profile')
    case 'assign_task':
      return api('POST', '/tasks', { ...args, assigned_by: 'mcp-agent' })
    case 'list_tasks':
      return api('GET', `/tasks${args.status ? `?status=${args.status}` : ''}`)
    case 'get_task':
      return api('GET', `/tasks/${args.id}`)
    default:
      return { error: `Unknown tool: ${name}` }
  }
}

// MCP stdio loop
process.stdin.setEncoding('utf8')
let buffer = ''

process.stdin.on('data', chunk => {
  buffer += chunk
  const lines = buffer.split('\n')
  buffer = lines.pop()
  lines.forEach(line => {
    if (!line.trim()) return
    let msg
    try { msg = JSON.parse(line) } catch { return }
    handleMessage(msg)
  })
})

async function handleMessage(msg) {
  const { id, method, params } = msg

  if (method === 'initialize') {
    send({ id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'human-api', version: '1.0.0' } } })
  } else if (method === 'tools/list') {
    send({ id, result: { tools } })
  } else if (method === 'tools/call') {
    try {
      const result = await handleTool(params.name, params.arguments || {})
      send({ id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } })
    } catch (err) {
      send({ id, error: { code: -32000, message: err.message } })
    }
  } else if (method === 'notifications/initialized') {
    // no-op
  } else {
    send({ id, error: { code: -32601, message: 'Method not found' } })
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
}

process.stderr.write('🧠 Human API MCP server ready\n')
