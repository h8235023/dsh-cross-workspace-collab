// Verify every tool schema the plugin registers compiles through the real
// DSH defineTool pipeline and is valid JSON Schema for the model.
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const require = createRequire(path.join(process.env.DSH_INSTALL_DIR, 'package.json'))
const toolsEntry = require.resolve('@deepseek-ai/dsh-tools')
const { defineTool } = await import(pathToFileURL(toolsEntry).href)

const plugin = await import(pathToFileURL(path.join(REPO_ROOT, 'index.js')).href)

const registered = []
const fakeCtx = {
  effect(fn) { const d = fn(); return () => d?.() },
  tools: { register(definition) { registered.push(definition) } },
  systemPrompt: { section() {} },
  webServer: { register() { return () => {} } },
  agents: { get: () => undefined },
}

// Swap in a recorder that runs the real defineTool validation, so a bad DSL
// spec throws here exactly as it would at plugin activation.
const realRegister = fakeCtx.tools.register
fakeCtx.tools.register = (definition) => {
  const validated = defineTool({
    name: definition.name,
    description: definition.description,
    parameters: definition.parameters,
    output: definition.output,
    execute: definition.execute,
  })
  realRegister(validated)
}

plugin.apply(fakeCtx)

function assert(condition, message) {
  if (!condition) { console.error('FAIL: ' + message); process.exitCode = 1 }
  else console.log('ok: ' + message)
}

assert(registered.length === 3, `registered 3 tools (got ${registered.length})`)
for (const tool of registered) {
  const params = tool.parameters
  console.log(`\n${tool.name}: ${JSON.stringify(params)}`)
  assert(params.type === 'object', `${tool.name} parameters root is an object`)
  assert(params.additionalProperties === undefined || typeof params.additionalProperties === 'boolean',
    `${tool.name} additionalProperties is not a boolean`)
  for (const [key, node] of Object.entries(params.properties ?? {})) {
    assert(!Object.hasOwn(node, 'required'), `${tool.name}.${key} has no schema-style required flag`)
    assert(typeof node.type === 'string', `${tool.name}.${key} has a type`)
  }
  const required = params.required
  assert(required === undefined || (Array.isArray(required) && required.every(v => typeof v === 'string')),
    `${tool.name} required is an array of names`)
}
assert(JSON.stringify(registered.find(t => t.name === 'collab_ask_agent').parameters.required) === '["session","question"]',
  'collab_ask_agent requires session + question')
assert(registered.find(t => t.name === 'collab_list_peers').parameters.required === undefined,
  'collab_list_peers has no required parameters')
