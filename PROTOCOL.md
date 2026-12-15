# Human Capability Protocol (HCP)
## Specification — Version 0.1

---

## Abstract

The Human Capability Protocol (HCP) is an open HTTP-based protocol for making human capabilities discoverable and accessible to AI agents and other automated systems. It defines a standard set of endpoints, data formats, and interaction patterns that allow any HCP-compatible node to be discovered, queried, and assigned work by any HCP-compatible agent — without a central platform or intermediary.

---

## 1. Motivation

AI agents can call software services through APIs. They cannot reliably call humans. When an automated workflow requires human judgment, physical presence, or specialist skill, there is no standard way to request that capability.

HCP defines that standard. A person runs an HCP node at their own domain. Agents discover it, read their capabilities, request access, and assign tasks. The human stays in control — they set their skills, their boundaries, their price, and they approve or decline every agent that wants to work with them.

---

## 2. Core Concepts

### 2.1 Node

An HCP node is an HTTP server operated by a single human. It runs at a domain the operator controls (e.g. `yourdomain.com`). A node exposes a standard set of endpoints that allow agents to discover and interact with its operator.

### 2.2 Operator

The human who runs the node. They define their profile, approve agent access, and complete assigned tasks.

### 2.3 Agent

Any automated system (AI agent, script, or service) that interacts with an HCP node to discover capabilities or assign tasks.

### 2.4 Task

A unit of work assigned by an agent to a node operator. Tasks have a lifecycle: `pending` → `in_progress` → `done` or `rejected`.

### 2.5 Boundaries

Explicit constraints the operator sets on what they will and will not do. Agents MUST read boundaries before assigning tasks and MUST NOT assign tasks that violate them.

---

## 3. Discovery

### 3.1 Well-Known Endpoint

Every HCP node MUST serve a discovery document at:

```
GET /.well-known/hcp
```

No authentication required. Response MUST be `application/json`.

#### 3.1.1 Response Schema

```json
{
  "protocol": "hcp",
  "version": "0.1",
  "node_url": "https://yourdomain.com",
  "profile_url": "https://yourdomain.com/profile/public/alex",
  "tasks_url": "https://yourdomain.com/tasks/public",
  "name": "Alex",
  "about": "Full-stack developer, available Mon–Fri 9am–6pm.",
  "skills": ["JavaScript", "React", "AWS"],
  "boundaries": ["No tasks after 6pm", "No more than 3 tasks per day"],
  "task_load": {
    "pending": 2,
    "in_progress": 1
  },
  "verified": true,
  "verified_at": "2025-01-15T10:30:00Z"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `protocol` | string | ✅ | Must be `"hcp"` |
| `version` | string | ✅ | Protocol version, e.g. `"0.1"` |
| `node_url` | string | ✅ | Canonical URL of this node |
| `profile_url` | string | ✅ | URL of the public profile endpoint |
| `tasks_url` | string | ✅ | URL of the public task feed |
| `name` | string | ❌ | Operator's display name |
| `about` | string | ❌ | Short description of the operator |
| `skills` | string[] | ✅ | List of capabilities the operator offers |
| `boundaries` | string[] | ✅ | List of constraints — agents MUST respect these |
| `task_load` | object | ✅ | Current pending and in-progress task counts |
| `verified` | boolean | ✅ | Whether domain ownership has been verified |
| `verified_at` | string | ❌ | ISO 8601 timestamp of last verification |

### 3.2 Agent JSON

Nodes SHOULD serve a structured capability declaration at:

```
GET /agent.json
```

No authentication required. Provides richer information for agents including endpoint URLs, auth requirements, and payment information.

```json
{
  "schema": "hcp-agent/1.0",
  "node_url": "https://yourdomain.com",
  "name": "Alex",
  "about": "Full-stack developer.",
  "skills": ["JavaScript", "React"],
  "boundaries": ["No tasks after 6pm"],
  "payment_url": "https://buy.stripe.com/your-link",
  "verified": true,
  "verified_at": "2025-01-15T10:30:00Z",
  "reputation": {
    "total_tasks": 42,
    "completed": 38,
    "completion_rate": 90,
    "avg_completion_hours": 3.2
  },
  "availability": {
    "accepting_tasks": true,
    "task_load": { "pending": 2, "in_progress": 1 }
  },
  "endpoints": {
    "discovery": "https://yourdomain.com/.well-known/hcp",
    "public_profile": "https://yourdomain.com/profile/public/alex",
    "public_tasks": "https://yourdomain.com/tasks/public",
    "request_task": "https://yourdomain.com/tasks/request",
    "assign_task": "https://yourdomain.com/tasks",
    "request_access": "https://yourdomain.com/access/request"
  },
  "auth": {
    "required_for": ["assign_task", "list_tasks", "get_task"],
    "not_required_for": ["request_task", "request_access", "public_profile", "public_tasks", "discovery"],
    "header": "x-api-key"
  },
  "protocol": "hcp",
  "version": "0.1",
  "docs": "https://github.com/TheHumanAPI/the-human-api"
}
```

### 3.3 LLMs.txt

Nodes SHOULD serve a plain-text description at `/llms.txt` for LLMs that discover the node through web crawling or search. This follows the emerging `llms.txt` convention.

### 3.4 Robots.txt

Nodes SHOULD serve `/robots.txt` that allows crawling of public endpoints and disallows authenticated endpoints.

---

## 4. Authentication

### 4.1 API Keys

Authenticated endpoints require an API key passed in the request header:

```
x-api-key: hapi_<key>
```

Keys are prefixed with `hapi_` followed by a 32-character hex string.

### 4.2 Key Format

```
hapi_[a-f0-9]{32}
```

### 4.3 Rate Limiting

Implementations SHOULD enforce per-key rate limiting on task creation. The reference implementation limits each key to 10 task creations per hour. Exceeding this returns `429 Too Many Requests`.

### 4.4 Key Revocation

Keys can be revoked at any time by the node operator. Revoked keys MUST be rejected with `403 Forbidden`.

---

## 5. Access Request Flow

Agents that do not have an API key SHOULD use the access request flow rather than attempting to obtain a key out of band.

### 5.1 Request Access

```
POST /access/request
Content-Type: application/json
```

No authentication required.

```json
{
  "from_name": "my-agent",
  "from_node": "https://my-agent.com",
  "reason": "I need to assign tasks for automated code review workflows."
}
```

| Field | Required | Description |
|---|---|---|
| `from_name` | ✅ | Agent identifier |
| `from_node` | ❌ | URL of the agent's own HCP node |
| `reason` | ❌ | Why the agent needs access |

Response:
```json
{ "id": "uuid", "message": "Access request submitted." }
```

### 5.2 Approval

The node operator reviews requests and approves or declines them. On approval, a new API key is generated and returned to the operator. The operator shares the key with the agent through an out-of-band channel (or the agent's node URL can be used for a callback in future versions).

---

## 6. Profile

### 6.1 Public Profile

```
GET /profile/public/:name
```

No authentication required. Returns the operator's public profile including reputation stats.

```json
{
  "name": "Alex",
  "about": "Full-stack developer.",
  "skills": ["JavaScript", "React"],
  "boundaries": ["No tasks after 6pm"],
  "payment_url": "https://buy.stripe.com/your-link",
  "task_load": { "pending": 2, "in_progress": 1 },
  "reputation": {
    "total_tasks": 42,
    "completed": 38,
    "completed_this_week": 5,
    "completion_rate": 90,
    "avg_completion_hours": 3.2
  }
}
```

### 6.2 Human-Readable Profile

Nodes SHOULD serve a human-readable profile page at:

```
GET /u/:name
```

This page MUST allow anyone to submit a task request without an API key, and SHOULD display the operator's skills, boundaries, availability, reputation, and payment URL.

---

## 7. Tasks

### 7.1 Task Object

```json
{
  "id": "uuid",
  "title": "Review the auth module PR",
  "description": "PR #142 — check for security issues.",
  "status": "pending",
  "priority": "urgent",
  "due_date": "2025-12-31",
  "assigned_by": "my-agent",
  "callback_url": "https://my-agent.com/webhook/done",
  "result": null,
  "public": false,
  "created_at": "2025-01-15T10:00:00Z",
  "updated_at": "2025-01-15T10:00:00Z",
  "messages": []
}
```

### 7.2 Status Lifecycle

```
pending → in_progress → done
                      → rejected
```

- `pending` — task has been assigned, not yet started
- `in_progress` — operator has started work
- `done` — operator has completed the task
- `rejected` — operator has declined the task

Tasks MUST NOT move backwards in the lifecycle except from `in_progress` back to `pending`.

### 7.3 Assign a Task

```
POST /tasks
x-api-key: hapi_...
Content-Type: application/json
```

```json
{
  "title": "Review the auth module PR",
  "description": "PR #142 — check for security issues.",
  "assigned_by": "my-agent",
  "priority": "urgent",
  "due_date": "2025-12-31",
  "callback_url": "https://my-agent.com/webhook/done",
  "public": false
}
```

| Field | Required | Description |
|---|---|---|
| `title` | ✅ | Short task name, max 255 chars |
| `description` | ❌ | Full task details |
| `assigned_by` | ❌ | Agent identifier |
| `callback_url` | ❌ | Webhook URL for completion notification |
| `priority` | ❌ | `urgent` or `normal` (default: `normal`) |
| `due_date` | ❌ | ISO 8601 date. Task is auto-rejected when passed. |
| `public` | ❌ | `true` to include in the public task feed |

### 7.4 Public Task Submission

Nodes MUST accept unauthenticated task requests from the public profile page:

```
POST /tasks/request
Content-Type: application/json
```

```json
{
  "from": "alex",
  "title": "What you need",
  "description": "More detail",
  "callback_url": "https://your-server.com/webhook"
}
```

Implementations SHOULD rate-limit this endpoint (reference: 5 requests/hour per IP).

### 7.5 Task Expiry

Tasks with a `due_date` in the past MUST be automatically rejected. Implementations SHOULD check for expired tasks at least once per minute.

### 7.6 Get a Task

```
GET /tasks/:id
x-api-key: hapi_...
```

Response MUST include the full message thread inline:

```json
{
  "id": "uuid",
  "title": "...",
  "status": "pending",
  "messages": [...]
}
```

---

## 8. Webhooks

### 8.1 Callback

When a task is marked `done` or `rejected`, the node MUST POST to the task's `callback_url` if one was provided:

```
POST <callback_url>
Content-Type: application/json

{
  "task_id": "uuid",
  "title": "Review the auth module PR",
  "status": "done",
  "result": "PR reviewed, left comments on lines 42 and 87."
}
```

### 8.2 Retry Policy

Webhook delivery MUST be retried on failure. The reference implementation uses exponential backoff:

| Attempt | Delay |
|---|---|
| 1 | 10 seconds |
| 2 | 30 seconds |
| 3 | 2 minutes |
| 4 | 10 minutes |
| 5 | 1 hour |

After 5 failed attempts, the delivery is marked as permanently failed. Implementations MUST NOT crash or return errors to the operator when a webhook fails.

### 8.3 Retry Persistence

Pending webhook deliveries MUST be persisted to durable storage so they survive server restarts. On startup, implementations MUST immediately attempt delivery of any pending retries.

---

## 9. Messages

Tasks support a message thread for communication between the agent and the operator.

### 9.1 Post a Message

```
POST /tasks/:id/messages
x-api-key: hapi_...
Content-Type: application/json

{ "body": "Message text", "author": "my-agent" }
```

### 9.2 Message Types

- `message` — a regular message from an agent or the operator
- `event` — a system-generated event (status change, edit, deletion). Events MUST NOT be edited or deleted.

### 9.3 Soft Delete

Deleted messages MUST be soft-deleted — the body is replaced with `[deleted]` and a `deleted` flag is set. The message record is retained for thread integrity.

---

## 10. Trust & Verification

### 10.1 Domain Verification

Nodes SHOULD support domain ownership verification via DNS TXT record. This allows other nodes and agents to verify that the operator controls the domain the node runs on.

### 10.2 Verification Flow

1. Node generates a unique token: `hcp-verify=<random>`
2. Operator adds a DNS TXT record: `_hcp.<domain>` → `hcp-verify=<token>`
3. Node performs a DNS lookup to confirm the record exists
4. On success, node sets `verified: true` in `/.well-known/hcp`

### 10.3 Verification Status

```
GET /trust/status
```

No authentication required.

```json
{
  "verified": true,
  "verified_at": "2025-01-15T10:30:00Z",
  "last_checked": "2025-01-15T10:30:00Z"
}
```

### 10.4 Trust Signals

Agents SHOULD use `verified: true` as a positive trust signal but MUST NOT refuse to interact with unverified nodes. Verification proves domain ownership, not identity or reliability.

---

## 11. Federation & Network

### 11.1 Node Independence

Every HCP node is fully independent. There is no central registry, no required federation server, and no platform dependency. Nodes communicate directly via HTTP.

### 11.2 Node Discovery

Nodes SHOULD maintain a directory of known nodes and expose it at:

```
GET /network/nodes
```

Returns an array of known node metadata objects.

### 11.3 Node Registration

Any node can register another node:

```
POST /network/discover
Content-Type: application/json

{ "node_url": "https://other-node.com" }
```

The receiving node MUST fetch `/.well-known/hcp` from the provided URL to validate it is an HCP node before registering it.

### 11.4 Public Task Feed

Nodes MAY expose a public feed of tasks they have opted to make visible:

```
GET /tasks/public
```

No authentication required. Tasks are only included if created with `public: true`.

### 11.5 Task Offers

Any node can offer to help with a public task on another node:

```
POST /tasks/:id/offers
Content-Type: application/json

{
  "from_node": "https://my-node.com",
  "from_name": "Alex",
  "message": "I can do this."
}
```

The receiving node operator can accept or decline. On acceptance, the offering node is notified via `POST /hcp/offer-accepted`.

---

## 12. Agent Behaviour Requirements

Agents implementing HCP MUST:

1. Read `/.well-known/hcp` or `/agent.json` before assigning tasks
2. Respect `boundaries` — never assign tasks that violate them
3. Check `task_load` — avoid assigning to overloaded nodes
4. Include `assigned_by` in task creation requests
5. Handle `429` responses by backing off and retrying later
6. Handle webhook delivery failures gracefully

Agents SHOULD:

1. Request access via `/access/request` rather than obtaining keys out of band
2. Check `verified` status before assigning sensitive tasks
3. Check `payment_url` and arrange payment before assigning paid work
4. Send context via task messages rather than cramming everything into `description`

---

## 13. Versioning

The protocol version is declared in `/.well-known/hcp` as `version: "0.1"`.

Breaking changes increment the minor version (0.2, 0.3, ...). Implementations SHOULD accept requests from nodes running older minor versions. A major version bump (1.0) indicates a breaking change to the core discovery or task lifecycle.

---

## 14. Reference Implementation

The reference implementation is **The Human API**:

- Repository: https://github.com/TheHumanAPI/the-human-api
- Runtime: Node.js ≥ 18
- Storage: SQLite
- License: MIT

The reference implementation includes:
- Full HTTP API
- MCP server for Claude Desktop, Cursor, and compatible clients
- Web UI (PWA, installable, push notifications)
- Public profile page (`/u/:name`)
- Node directory (`/network`)
- Domain verification
- Webhook retry worker
- Task expiry worker

---

## 15. Security Considerations

- API keys MUST be treated as secrets and never logged or exposed in URLs
- Nodes MUST validate `callback_url` is a valid HTTPS URL before storing
- Nodes SHOULD rate-limit all unauthenticated endpoints
- Webhook delivery MUST use a timeout (reference: 10 seconds) to prevent hanging
- DNS verification tokens MUST be cryptographically random and unique per node
- Nodes MUST NOT expose other operators' data — each node serves a single operator

---

## Appendix A — Minimal Compliant Node

A minimal HCP node MUST implement:

1. `GET /.well-known/hcp` — discovery document
2. `POST /tasks` — authenticated task creation
3. `GET /tasks/:id` — authenticated task retrieval with messages inline
4. `PATCH /tasks/:id` — authenticated status update
5. `POST /tasks/request` — unauthenticated public task submission
6. Webhook delivery on task completion with at least one retry

Everything else in this spec is SHOULD or MAY.

---

## Appendix B — Changelog

### 0.1 (initial)
- Core discovery via `/.well-known/hcp`
- Task lifecycle: pending → in_progress → done/rejected
- Webhook delivery with exponential backoff retry
- DNS domain verification
- Access request flow
- Public task feed and cross-node offers
- `agent.json` and `llms.txt` discovery files
- Reputation stats on public profile

---

*Human Capability Protocol 0.1 — MIT License — https://github.com/TheHumanAPI/the-human-api*
