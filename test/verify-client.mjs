// Smoke-render the registered title-bar entry with a minimal React stub.
// Catches the bug classes that hurt in the browser: a component that throws on
// first render, a missing translator, an unstyled/portaled-elsewhere panel, and
// copy that falls back to English.
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const bundlePath = path.join(REPO_ROOT, 'client.js')

let captured
const holder = {}

let scripted = []
let hookCalls = 0

const React = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children }
  },
  Fragment: Symbol('Fragment'),
  useState(initial) {
    hookCalls += 1
    if (scripted.length > 0) return [scripted.shift(), () => {}]
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  },
  useEffect() {},
  useRef(value) { return { current: value } },
  useCallback(fn) { return fn },
}

const ReactDOM = { createPortal(node) { return node } }

globalThis.window = { __ModuleLoader__: { load(module) { holder.module = module } } }
globalThis.document = {
  documentElement: { lang: 'zh-CN' },
  addEventListener() {},
  removeEventListener() {},
  body: { tag: 'body' },
}
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true })
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ ok: true, value: { levels: ['off', 'read', 'ask'], sessions: [], enabledCount: 0 } }),
})

await import(pathToFileURL(bundlePath).href)

const module = holder.module
if (module === undefined) throw new Error('client bundle did not register a module')
if (module.id !== 'dsh-cross-workspace-collab') throw new Error(`unexpected module id ${module.id}`)

const plugin = module.factory((id) => {
  if (id === 'react') return React
  if (id === 'react-dom') return ReactDOM
  throw new Error(`unexpected require(${id})`)
})

const ctx = {
  effect(fn) { return fn() ?? (() => {}) },
  locale: {
    register() { return () => {} },
    bind() { return key => key },
    getLocale() { return { active: 'zh' } },
    subscribe() { return () => {} },
  },
  slots: {
    inject(key, callback) {
      if (key !== 'conversation.session.header.utilities') throw new Error(`unexpected slot ${key}`)
      return callback()
    },
    register(options, component) {
      captured = { options, component }
      return () => {}
    },
  },
}

plugin.apply(ctx)

function assert(condition, message) {
  if (!condition) { console.error('FAIL: ' + message); process.exitCode = 1 }
  else console.log('ok: ' + message)
}

/** Flatten the stub tree through function components into host nodes. */
function render(node, out = []) {
  if (node === null || node === undefined || node === false) return out
  if (typeof node === 'string' || typeof node === 'number') { out.push({ type: '#text', text: String(node), props: {}, children: [] }); return out }
  if (Array.isArray(node)) { for (const child of node) render(child, out); return out }
  if (typeof node.type === 'function') return render(node.type(node.props), out)
  if (node.type === React.Fragment) return render(node.children, out)
  out.push(node)
  if (Array.isArray(node.children)) render(node.children, out)
  return out
}

/** All text visible in a rendered tree. */
function textOf(nodes) {
  return nodes.map(node => node.type === '#text' ? node.text : '').join(' ')
}

assert(captured !== undefined, 'a title-bar entry was registered')
assert(captured.options.id === 'cross-workspace-collab', 'entry id is stable')
assert(typeof captured.options.label === 'function' && captured.options.label() === '跨工作区访问',
  'nav label is Chinese when the application locale is zh')

// Collapsed trigger, with real session data available from the host.
scripted = []
let triggerTree
try {
  triggerTree = render(captured.component({ sessionId: 's-self' }))
  assert(true, 'the trigger renders on its first pass without throwing')
} catch (error) {
  assert(false, `trigger render threw: ${error instanceof Error ? error.message : String(error)}`)
}
const button = triggerTree?.find(node => node.type === 'button')
assert(button !== undefined, 'the trigger renders a button')
if (button !== undefined) {
  assert(button.props['aria-label'] === '跨工作区访问', 'trigger label is Chinese')
  assert(button.props.style?.width === 28, 'trigger is a compact 28px control')
  assert(button.props.style?.background === 'transparent', 'trigger is quiet until used')
  assert(triggerTree.some(node => node.type === 'svg'), 'trigger renders its icon')
}

// Open, still loading.
const readyState = {
  status: 'ready',
  levels: ['off', 'read', 'ask'],
  enabledCount: 2,
  sessions: [
    { sessionId: 's-self', title: '本会话标题', cwd: 'P:/idk', level: 'ask', updatedAt: 1, running: true },
    { sessionId: 's-a', title: '目标会话 A', cwd: 'P:/idk', level: 'read', updatedAt: 2, running: false },
    { sessionId: 's-b', title: '目标会话 B', cwd: 'P:/other', level: 'off', updatedAt: 3, running: false },
  ],
}
scripted = [true]
let loadingTree
try {
  loadingTree = render(captured.component({ sessionId: 's-self' }))
  assert(true, 'the open panel renders while loading without throwing')
} catch (error) {
  assert(false, `open panel render threw: ${error instanceof Error ? error.message : String(error)}`)
}
const backdrop = loadingTree?.find(node => node.props?.style?.position === 'fixed')
assert(backdrop !== undefined, 'the panel opens as a fixed overlay (not inline page content)')
assert(backdrop?.props?.style?.zIndex === 2147483000, 'the overlay sits above the app')
const dialog = loadingTree?.find(node => node.props?.role === 'dialog')
assert(dialog !== undefined, 'the panel renders a dialog')
assert(dialog?.props?.['aria-modal'] === 'true', 'dialog is modal')
assert(dialog?.props?.['aria-label'] === '跨工作区协作', 'dialog title is Chinese')
assert(textOf(loadingTree).includes('正在加载对话'), 'the loading state is Chinese')
assert(!loadingTree.some(node => node.type === 'style'), 'no <style> tag is relied on for styling')
assert(!loadingTree.some(node => node.type === 'div' && node.props?.className === 'cwc-backdrop'),
  'positioning does not depend on a stylesheet class')

// Open with data: HeaderAction's two hooks (open, hover) come first.
scripted = [true, false, readyState]
let readyTree
try {
  readyTree = render(captured.component({ sessionId: 's-self' }))
  assert(true, 'the populated panel renders without throwing')
} catch (error) {
  assert(false, `populated panel render threw: ${error instanceof Error ? error.message : String(error)}`)
}
const readyText = textOf(readyTree)
assert(readyText.includes('本会话'), 'the panel states which conversation this is')
assert(readyText.includes('其他对话'), 'the panel separates the other conversations')
assert(readyText.includes('默认无任何外部权限'), 'the default-deny rule is stated')
assert(readyText.includes('最低权限'), 'least-privilege inheritance is stated')
assert(readyText.includes('本会话标题'), 'the current conversation appears in its own section')
assert(readyText.includes('目标会话 A') && readyText.includes('目标会话 B'), 'every other conversation is listed')
assert(readyText.includes('关闭') && readyText.includes('只读') && readyText.includes('可提问'),
  'the three levels are localized')
assert(readyText.includes('2 已启用'), 'the enabled counter reflects the host state')

const levelButtons = readyTree.filter(node => node.type === 'button' && node.props['aria-pressed'] === true)
assert(levelButtons.length === 3, 'each conversation shows its current level as pressed')
assert(levelButtons.some(node => node.children.some(child => String(child) === '可提问')), 'the self level is Ask')
assert(levelButtons.every(node => node.props.style.background !== undefined), 'level buttons are styled inline')
