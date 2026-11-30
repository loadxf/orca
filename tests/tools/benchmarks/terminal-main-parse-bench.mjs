#!/usr/bin/env node
// Terminal output parse cost: bare @xterm/headless (the floor) against the HeadlessEmulator the main
// process keeps per terminal, fed the pipeline bench's fixtures in PTY-sized chunks. Main's emulator
// is the second of three parses every byte goes through (daemon, main, renderer); this measures it.
// Usage: node tests/tools/benchmarks/terminal-main-parse-bench.mjs [--size-mb 8] [--cols 114]
//   [--rows 40] [--scrollback 5000] [--rounds 3] [--json <file>]
import { writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import xterm from '@xterm/headless'
import { createJiti } from 'jiti'
import { buildFixture } from './terminal-pipeline-bench.mjs'

// Node type stripping cannot resolve the emulator's extensionless relative imports.
const jiti = createJiti(import.meta.url)
const { HeadlessEmulator } = await jiti.import(
  '../../../src/main/daemon/emulation/headless-emulator.ts'
)

const FIXTURES = ['ascii-log', 'cjk-emoji', 'agent-tui', 'styles-stress']
// A daemon stream frame's typical size; main writes each chunk as it arrives.
const CHUNK = 16 * 1024

function arg(name, fallback) {
  const index = process.argv.indexOf(name)
  return index === -1 ? fallback : process.argv[index + 1]
}

const sizeMb = Number(arg('--size-mb', 8))
const cols = Number(arg('--cols', 114))
const rows = Number(arg('--rows', 40))
const scrollback = Number(arg('--scrollback', 5000))
const rounds = Number(arg('--rounds', 3))
const jsonPath = arg('--json', null)
const targetBytes = Math.floor(sizeMb * 1024 * 1024)

function chunks(data) {
  const out = []
  for (let offset = 0; offset < data.length; offset += CHUNK) {
    out.push(data.slice(offset, offset + CHUNK))
  }
  return out
}

async function timeBareXterm(parts) {
  const terminal = new xterm.Terminal({ cols, rows, scrollback, allowProposedApi: true })
  const start = performance.now()
  // Queued in one go, fenced by the last chunk's callback: a callback per chunk would time timer ticks.
  await new Promise((resolve) => {
    parts.forEach((part, index) =>
      terminal.write(part, index === parts.length - 1 ? resolve : undefined)
    )
  })
  const ms = performance.now() - start
  terminal.dispose()
  return ms
}

async function timeMainEmulator(parts) {
  const emulator = new HeadlessEmulator({ cols, rows, scrollback, pathFlavor: 'posix' })
  const start = performance.now()
  for (const part of parts) {
    await emulator.write(part)
  }
  const ms = performance.now() - start
  emulator.dispose()
  return ms
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

const mbps = (bytes, ms) => bytes / (1024 * 1024) / (ms / 1000)

const results = []
console.log(
  `terminal parse ${cols}x${rows} scrollback=${scrollback}, ${sizeMb}MB per fixture, ${rounds} rounds, median`
)
console.log('fixture          bare xterm    main emulator   main overhead')
for (const name of FIXTURES) {
  const data = buildFixture(name, targetBytes, cols, rows)
  const parts = chunks(data)
  const bare = []
  const main = []
  for (let round = 0; round < rounds; round++) {
    bare.push(await timeBareXterm(parts))
    main.push(await timeMainEmulator(parts))
  }
  const bareMs = median(bare)
  const mainMs = median(main)
  results.push({ fixture: name, bytes: data.length, bareMs, mainMs })
  console.log(
    `${name.padEnd(16)} ${mbps(data.length, bareMs).toFixed(1).padStart(6)} MB/s   ${mbps(
      data.length,
      mainMs
    )
      .toFixed(1)
      .padStart(6)} MB/s   ${(((mainMs - bareMs) / bareMs) * 100).toFixed(0).padStart(5)}%`
  )
}
if (jsonPath) {
  writeFileSync(
    jsonPath,
    `${JSON.stringify({ cols, rows, scrollback, sizeMb, rounds, results }, null, 2)}\n`
  )
  console.log(`wrote ${jsonPath}`)
}
