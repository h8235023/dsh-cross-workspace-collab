// End-to-end authorization check for the grant model, driven through the
// plugin's real management route and executor: no DSH session is resumed.
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFileSync, rmSync, existsSync } from 'node:fs'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const require = createRequire(path.join(process.env.DSH_INSTALL_DIR, 'package.json'))
const toolsEntry = require.resolve('@deepseek-ai/dsh-tools')
const { defineTool } = await import(pathToFileURL(toolsEntry).href)

const modulePath = path.join(REPO_ROOT, 'index.js')
const plugin = await import(pathToFileURL(modulePath).href)

const SELF = 'sess-A-self'
const OTHER = 'sess-B-other'
// Point the store at a scratch directory the sandbox may write, so the check
// neither needs nor touches the user's real grants.
const scratch = path.join(REPO_ROOT, '.verify-store')
rmSync(scratch, { recursive: true, force: true })
process.env.DSH_HOME = scratch
const storeFile = path.join(scratch, 'cross-workspace-collab', 'grants.json')
const hadStore = existsSync(storeFile)
const savedStore = hadStore ? readFileSync(storeFile) : null

let routeHandler
const tools = new Map()
const ctx = {
  effect(fn) { return fn() ?? (() => {}) },
  tools: {
    register(definition) {
      const compiled = defineTool({
        name: definition.name, description: definition.description,
        parameters: definition.parameters, output: definition.output, execute: definition.execute,
      })
      tools.set(compiled.name, compiled)
      return () => tools.delete(compiled.name)
    },
  },
  systemPrompt: { section() {} },
  webServer: { register(route) { routeHandler = route.handler; return () => {} } },
  // The caller's own session is the only live agent, as sessionController
  // refuses a session whose agent is running.
  agents: { get: id => (id === SELF ? { id } : undefined) },
  sessionController: {
    async list() {
      listCalls += 1
      // Mirrors the real summary shape: `projections.values.title` is the
      // cached title the listing already carries. Only SELF has a cached one,
      // so the lazy fold for OTHER is exercised.
      return {
        items: [
          {
            sessionId: SELF, updatedAt: 2, running: true, blank: false, cwd: 'P:/idk',
            projections: { kind: 'cached', asOfSeq: 5, values: { title: 'Lead work' } },
          },
          { sessionId: OTHER, updatedAt: 1, running: false, blank: false, cwd: 'P:/other' },
        ],
      }
    },
    async state() { throw new Error('test must not resume a session') },
    async prompt() { throw new Error('test must not resume a session') },
    async wait() { throw new Error('test must not resume a session') },
    async events() {
      return {
        hasMore: true,
        records: [
          { type: 'event', event: { type: 'user/message', seq: 3, time: 1, data: { source: { kind: 'user' }, message: { role: 'user', content: [{ type: 'text', text: '你好，这里是目标会话' }] } } } },
          { type: 'event', event: { type: 'tool/call', seq: 4, time: 2, data: { turn: 1, step: 1, callId: 'c1', name: 'read', arguments: '{}' } } },
          { type: 'event', event: { type: 'assistant/message', seq: 5, time: 3, data: { message: { role: 'assistant', content: [{ type: 'text', text: '收到，我来回答你的问题' }] } } } },
        ],
      }
    },
  },
  sessionQuery: {
    async readTitleSnapshots(ids) {
      titleFolds.push([...ids])
      return ids.map(sessionId => ({
        sessionId, status: 'fulfilled',
        value: { title: { title: sessionId === SELF ? 'Lead work' : 'Target work' } },
      }))
    },
  },
}

let listCalls = 0
const titleFolds = []

plugin.apply(ctx)

function assert(condition, message) {
  if (!condition) { console.error('FAIL: ' + message); process.exitCode = 1 }
  else console.log('ok: ' + message)
}

/** Call the route exactly as the browser half does. */
async function api(method, payload) {
  const body = JSON.stringify({ method, ...(payload ?? {}) })
  const req = { method: 'POST', headers: { host: '127.0.0.1:4694' } }
  const listeners = {}
  req.on = (event, fn) => { (listeners[event] ??= []).push(fn) }
  const emit = (event, ...values) => { for (const fn of listeners[event] ?? []) fn(...values) }
  let response = { status: 0, body: null }
  const res = {
    writeHead(status) { response.status = status },
    end(text) { response.body = JSON.parse(text) },
  }
  const pending = routeHandler(req, res)
  emit('data', Buffer.from(body))
  emit('end')
  await pending
  return response
}

/** Run one tool call as the self conversation. */
async function runTool(name, args) {
  const tool = tools.get(name)
  try {
    const value = await tool.execute(args, { agent: { id: SELF }, signal: new AbortController().signal })
    return { ok: true, value }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

try {
  assert(tools.size === 3, `3 tools registered (got ${tools.size})`)

  let state = await api('state')
  assert(state.status === 200 && state.body.ok === true, 'state route answers')
  assert(state.body.value.sessions.length === 2, 'catalog lists both conversations')
  assert(state.body.value.sessions.every(row => row.level === 'off'), 'everything starts closed')
  assert(titleFolds.length === 0, 'state serves titles from the list cache, folding no logs')
  assert(state.body.value.sessions.find(row => row.sessionId === SELF).title === 'Lead work',
    'cached title reaches the panel')
  assert(state.body.value.sessions.find(row => row.sessionId === OTHER).title === undefined,
    'a conversation without a cached title is still listed')

  if (state.body.value.catalogError !== undefined) console.log('catalogError:', state.body.value.catalogError)

  const listClosed = await runTool('collab_list_peers', {})
  console.log('\n-- closed state:', listClosed.value.split('\n')[0])
  assert(listClosed.ok && listClosed.value.includes('No other conversation is enabled'), 'peer list empty while all are closed')

  const deniedRead = await runTool('collab_read_conversation', { session: OTHER })
  assert(!deniedRead.ok && deniedRead.error.includes('not enabled'), 'reading a closed conversation is refused')

  // Self = ask, target = read -> effective read: reading allowed, asking refused.
  await api('set-level', { sessionId: SELF, level: 'ask' })
  await api('set-level', { sessionId: OTHER, level: 'read' })
  const listRead = await runTool('collab_list_peers', {})
  console.log('-- self ask / other read:', listRead.value.split('\n').find(l => l.startsWith('- ')))
  assert(listRead.ok && listRead.value.includes('usable by this conversation: "read"'), 'effective level is the minimum (read)')
  assert(listRead.value.includes('Target work'), 'an enabled peer without a cached title is folded on demand')
  assert(titleFolds.every(ids => !ids.includes(SELF)), 'title folding never touches the caller or unrelated conversations')

  const askAtRead = await runTool('collab_ask_agent', { session: OTHER, question: 'hi' })
  assert(!askAtRead.ok && askAtRead.error.includes('effective permission is "read"'),
    'asking is refused while the effective level is read')

  // Self = read, target = ask -> still read: no privilege from the other side.
  await api('set-level', { sessionId: SELF, level: 'read' })
  await api('set-level', { sessionId: OTHER, level: 'ask' })
  const listSwapped = await runTool('collab_list_peers', {})
  console.log('-- self read / other ask:', listSwapped.value.split('\n').find(l => l.startsWith('- ')))
  assert(listSwapped.value.includes('usable by this conversation: "read"'), 'raising only the target does not raise the minimum')

  const askStillRead = await runTool('collab_ask_agent', { session: OTHER, question: 'hi' })
  assert(!askStillRead.ok, 'asking still refused while the caller is read-only')

  // Both ask -> ask: authorization passes, then delivery is attempted.
  await api('set-level', { sessionId: SELF, level: 'ask' })
  const askAtAsk = await runTool('collab_ask_agent', { session: OTHER, question: 'hi' })
  console.log('-- both ask:', askAtAsk.ok ? 'delivered' : askAtAsk.error)
  assert(!askAtAsk.ok && !askAtAsk.error.includes('effective permission'), 'permission gate opens at both-ask')

  // Authorized read: the transcript projection must render messages, fold tool
  // events into one note, and offer the before_seq paging hint.
  await api('set-level', { sessionId: SELF, level: 'ask' })
  await api('set-level', { sessionId: OTHER, level: 'read' })
  const readAllowed = await runTool('collab_read_conversation', { session: OTHER, max_messages: 10 })
  if (!readAllowed.ok) console.log('read error:', readAllowed.error)
  assert(readAllowed.ok, 'reading an enabled conversation succeeds')
  assert(readAllowed.value.includes('[user] 你好，这里是目标会话'), 'user message renders with its role')
  assert(readAllowed.value.includes('[assistant] 收到，我来回答你的问题'), 'assistant message renders with its role')
  assert(readAllowed.value.includes('1 tool call/result event omitted'), 'tool events are folded into one note')
  assert(readAllowed.value.includes('before_seq: 3'), 'paging hint points at the first sequence read')
  assert(readAllowed.value.includes('Target work'), 'transcript header names the peer')

  const unknown = await runTool('collab_read_conversation', { session: 'no-such-conversation' })
  assert(!unknown.ok && unknown.error.includes('collab_list_peers'), 'unknown peer explains how to recover')

  const byTitle = await api('set-level', { sessionId: OTHER, level: 'off' })
  assert(byTitle.status === 200 && byTitle.body.value.enabledCount === 1, 'closing a conversation persists')
  const afterClose = await runTool('collab_read_conversation', { session: 'Target work' })
  assert(!afterClose.ok && afterClose.error.includes('not enabled'), 'closed target is refused even by title')

  const bad = await api('set-level', { sessionId: '', level: 'ask' })
  assert(bad.status === 400, 'empty sessionId is rejected')

  console.log('\nfinal grant file:\n' + readFileSync(storeFile, 'utf8'))
} finally {
  // Remove the scratch store; the user's real grant file was never touched.
  rmSync(scratch, { recursive: true, force: true })
}
