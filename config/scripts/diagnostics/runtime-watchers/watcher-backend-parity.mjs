// Runs the same file operations under the Node watcher child and the Rust orca-sidecar, both speaking
// Orca's watcher protocol, and prints every step where they report different events (plan R1d).
// Fails when the Rust watcher has no event for a path the Node watcher reports; differences in event
// kind, and events only Rust reports, are listed but pass.
// Needs the sidecar binary: `node config/scripts/native-build/build-orca-sidecar.mjs`, or ORCA_SIDECAR_BIN.
import { fork, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'

const WATCHER_DIR = resolve('src/main/ipc/filesystem/watcher-process')
const IGNORE_MODULE = resolve('src/main/ipc/filesystem/watchers/filesystem-watcher-ignore.ts')
const BIN = process.platform === 'win32' ? 'orca-sidecar.exe' : 'orca-sidecar'
const SIDECAR_CANDIDATES = [
  process.env.ORCA_SIDECAR_BIN,
  resolve('native/orca-sidecar/.build', process.arch, BIN),
  resolve('native/orca-sidecar/target/release', BIN)
].filter(Boolean)
// Longer than either backend's coalescing window, so a step's events land before the next step.
const SETTLE_MS = 700
const WAIT_MS = 10_000
const require = createRequire(import.meta.url)

const STEPS = [
  ['create a file', (p) => writeFile(join(p.work, 'a.txt'), 'v1')],
  ['change it', (p) => writeFile(join(p.work, 'a.txt'), 'v2')],
  ['delete it', (p) => rm(join(p.work, 'a.txt'))],
  [
    'create a folder with a file',
    async (p) => {
      await mkdir(join(p.work, 'sub'))
      await writeFile(join(p.work, 'sub', 'b.txt'), 'b')
    }
  ],
  [
    'save through a temp file',
    async (p) => {
      await writeFile(join(p.work, 'c.json.tmp'), '{}')
      await rename(join(p.work, 'c.json.tmp'), join(p.work, 'c.json'))
    }
  ],
  [
    'write in ignored folders',
    async (p) => {
      await mkdir(join(p.work, 'node_modules', 'pkg'), { recursive: true })
      await writeFile(join(p.work, 'node_modules', 'pkg', 'i.js'), 'x')
      await mkdir(join(p.work, 'sub', 'build'))
      await writeFile(join(p.work, 'sub', 'build', 'o.js'), 'x')
    }
  ],
  [
    'move a folder in',
    async (p) => {
      await mkdir(join(p.root, 'outside', 'nested'), { recursive: true })
      await writeFile(join(p.root, 'outside', 'nested', 'pre.ts'), 'x')
      await rename(join(p.root, 'outside'), join(p.work, 'moved'))
    }
  ],
  ['write in the moved folder', (p) => writeFile(join(p.work, 'moved', 'nested', 'after.ts'), 'y')],
  ['delete a folder', (p) => rm(join(p.work, 'sub'), { recursive: true })],
  [
    'git: swap HEAD, write an object',
    async (p) => {
      await writeFile(join(p.git, 'HEAD.lock'), 'ref: refs/heads/feat\n')
      await rename(join(p.git, 'HEAD.lock'), join(p.git, 'HEAD'))
      await writeFile(join(p.git, 'objects', 'noise'), 'x')
    }
  ],
  [
    'git: create logs/HEAD',
    async (p) => {
      await mkdir(join(p.git, 'logs'))
      await delay(200)
      await writeFile(join(p.git, 'logs', 'HEAD'), '0 init\n')
    }
  ]
]

async function bundle(outDir) {
  const entry = join(outDir, 'watcher-entry.cjs')
  const options = join(outDir, 'ignore-options.cjs')
  const common = { bundle: true, platform: 'node', format: 'cjs', logLevel: 'silent' }
  await build({
    ...common,
    entryPoints: [join(WATCHER_DIR, 'parcel-watcher-process-entry.ts')],
    outfile: entry,
    external: ['@parcel/watcher', 'electron']
  })
  await build({ ...common, entryPoints: [IGNORE_MODULE], outfile: options })
  return { entry, ignoreOptions: require(options).buildParcelWatcherIgnoreOptions }
}

function nodeBackend(entry) {
  const child = fork(entry, [], {
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    windowsHide: true
  })
  return {
    name: 'node',
    send: (message) => child.send(message),
    onMessage: (listener) => child.on('message', listener),
    stop: () => child.kill()
  }
}

function rustBackend(bin) {
  const child = spawn(bin, ['watch'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  const listeners = []
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = line.startsWith('{') ? JSON.parse(line) : { op: 'stdout-noise', line }
    for (const listener of listeners) {
      listener(message)
    }
  })
  return {
    name: 'rust',
    send: (message) => child.stdin.write(`${JSON.stringify(message)}\n`),
    onMessage: (listener) => listeners.push(listener),
    stop: () => {
      child.stdin.end()
      child.kill()
    }
  }
}

function recorder(backend) {
  const messages = []
  const checks = new Set()
  backend.onMessage((message) => {
    messages.push(message)
    for (const check of checks) {
      check()
    }
  })
  const waitFor = (predicate, label) =>
    new Promise((resolveWait, rejectWait) => {
      const timer = setTimeout(() => {
        checks.delete(check)
        rejectWait(new Error(`${backend.name}: timed out waiting for ${label}`))
      }, WAIT_MS)
      const check = () => {
        const hit = messages.find(predicate)
        if (hit) {
          checks.delete(check)
          clearTimeout(timer)
          resolveWait(hit)
        }
      }
      checks.add(check)
      check()
    })
  return { messages, waitFor }
}

function describeMessages(messages, root) {
  const lines = new Set()
  for (const message of messages) {
    if (message.op === 'events') {
      for (const event of message.events) {
        const rel = relative(root, event.path).replaceAll('\\', '/')
        const path = process.platform === 'win32' ? rel.toLowerCase() : rel
        lines.add(`#${message.id} ${event.type}${event.isDirectory ? ' (dir)' : ''} ${path}`)
      }
    } else if (
      ['overflow', 'watch-error', 'subscribe-failed', 'stdout-noise'].includes(message.op)
    ) {
      lines.add(
        `#${message.id ?? '-'} ${message.op}${message.message ? `: ${message.message}` : ''}`
      )
    }
  }
  return [...lines].sort()
}

/** One event's path and subscription, whatever its kind: a path both report differs only in kind. */
function eventKey(line) {
  const event = /^(#\S+) (?:create|update|delete)(?: \(dir\))? (.+)$/.exec(line)
  return event ? `${event[1]} ${event[2]}` : line
}

async function subscribe(backend, rec, id, dir, opts, delivery) {
  backend.send({ op: 'subscribe', id, dir, opts, delivery })
  const answer = await rec.waitFor(
    (m) => m.id === id && (m.op === 'subscribed' || m.op === 'subscribe-failed'),
    `subscribe #${id}`
  )
  return answer.op === 'subscribed' ? null : `#${id} subscribe-failed: ${answer.message}`
}

async function runBackend(backend, ignoreOptions) {
  const root = await realpath(await mkdtemp(join(tmpdir(), `orca-watcher-parity-${backend.name}-`)))
  const paths = { root, work: join(root, 'work'), git: join(root, 'git') }
  await mkdir(paths.work)
  await mkdir(join(paths.git, 'objects'), { recursive: true })
  await writeFile(join(paths.git, 'HEAD'), 'ref: refs/heads/main\n')
  const rec = recorder(backend)
  const results = new Map()
  try {
    const setup = [
      await subscribe(backend, rec, 1, paths.work, ignoreOptions(['node_modules', 'build']), {
        includeDirectoryMetadata: true,
        maxEventsPerBatch: 2048
      }),
      await subscribe(
        backend,
        rec,
        2,
        paths.git,
        { mode: 'shallow', include: ['HEAD', 'index', 'logs/HEAD'] },
        { includeDirectoryMetadata: false, maxEventsPerBatch: 512 }
      )
    ].filter(Boolean)
    results.set('subscribe', setup)
    await delay(SETTLE_MS)
    for (const [name, act] of STEPS) {
      const mark = rec.messages.length
      await act(paths)
      await delay(SETTLE_MS)
      results.set(name, describeMessages(rec.messages.slice(mark), root))
    }
    for (const id of [1, 2]) {
      backend.send({ op: 'unsubscribe', id })
      await rec.waitFor((m) => m.id === id && m.op.startsWith('unsubscribe'), `unsubscribe #${id}`)
    }
  } finally {
    backend.stop()
    await rm(root, { recursive: true, force: true })
  }
  return results
}

async function main() {
  const bin = SIDECAR_CANDIDATES.find((candidate) => existsSync(candidate))
  if (!bin) {
    throw new Error(`No orca-sidecar binary at ${SIDECAR_CANDIDATES.join(', ')}; build it first`)
  }
  // Inside the repo, so the bundle's import of @parcel/watcher resolves from node_modules.
  await mkdir(resolve('out'), { recursive: true })
  const bundleDir = await mkdtemp(resolve('out', 'watcher-parity-'))
  try {
    const { entry, ignoreOptions } = await bundle(bundleDir)
    const node = await runBackend(nodeBackend(entry), ignoreOptions)
    const rust = await runBackend(rustBackend(bin), ignoreOptions)
    let missingSteps = 0
    let kindSteps = 0
    for (const [step, nodeLines] of node) {
      const rustLines = rust.get(step) ?? []
      const onlyNode = nodeLines.filter((line) => !rustLines.includes(line))
      const onlyRust = rustLines.filter((line) => !nodeLines.includes(line))
      const rustKeys = new Set(rustLines.map(eventKey))
      const missing = onlyNode.filter((line) => !rustKeys.has(eventKey(line)))
      const verdict =
        missing.length > 0 ? 'MISSING' : onlyNode.length + onlyRust.length ? 'kinds' : 'same'
      missingSteps += missing.length > 0 ? 1 : 0
      kindSteps += verdict === 'kinds' ? 1 : 0
      console.log(`${verdict.padEnd(7)}  ${step}`)
      for (const line of verdict === 'same' ? nodeLines : []) {
        console.log(`         ${line}`)
      }
      for (const line of onlyNode) {
        console.log(
          `  node   ${line}${missing.includes(line) ? '   <- rust has no event for this path' : ''}`
        )
      }
      for (const line of onlyRust) {
        console.log(`  rust   ${line}`)
      }
    }
    console.log(
      `
${missingSteps} step(s) where rust misses a path node reports; ${kindSteps} with other differences (event kinds, extra rust events). ${process.platform}, sidecar ${bin}`
    )
    process.exitCode = missingSteps === 0 ? 0 : 1
  } finally {
    await rm(bundleDir, { recursive: true, force: true })
  }
}

await main()
