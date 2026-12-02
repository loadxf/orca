#!/usr/bin/env node
/**
 * Startup-time budget check (plan 12.4, P3): runs the startup bench and fails when a phase's median
 * is over its limit in startup-budget.json, or when a budgeted phase was not measured at all (its
 * milestone stopped being logged) unless the budget marks it optional.
 *
 * Usage:
 *   node tests/tools/benchmarks/startup-budget-check.mjs [bench args…]
 *   node tests/tools/benchmarks/startup-budget-check.mjs --results <startup-*.json>
 *
 * Bench args are passed to startup-time-bench.mjs after this script's defaults
 * (--label budget --iterations 3 --wait-for-event renderer-startup-hydration-done), so a later
 * flag wins. Prereq, as for the bench: `pnpm build:electron-vite`.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const scriptDir = import.meta.dirname
const budgetPath = join(scriptDir, 'startup-budget.json')
const BENCH_DEFAULTS = [
  '--label',
  'budget',
  '--iterations',
  '3',
  '--wait-for-event',
  'renderer-startup-hydration-done'
]

/** Runs the bench, echoing its output, and answers the results file it wrote. */
function runBench(extraArgs) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      [join(scriptDir, 'startup-time-bench.mjs'), ...BENCH_DEFAULTS, ...extraArgs],
      { stdio: ['ignore', 'pipe', 'inherit'] }
    )
    let output = ''
    child.stdout.setEncoding('utf-8')
    child.stdout.on('data', (chunk) => {
      output += chunk
      process.stdout.write(chunk)
    })
    child.on('error', reject)
    child.on('exit', (code) => {
      const written = /\[bench\] results written to (.+)$/m.exec(output)
      if (code !== 0 || !written) {
        reject(new Error(`startup bench failed (exit ${code}); no budget was checked`))
        return
      }
      resolvePromise(written[1].trim())
    })
  })
}

function formatMs(value) {
  return value === null ? 'not measured' : `${Math.round(value)}ms`
}

function checkBudget(results, budget) {
  const failures = []
  const rows = []
  for (const [phase, { maxMs, optional = false }] of Object.entries(budget.phases)) {
    const measured = results.summaryMedianMs?.[phase] ?? null
    const over = measured === null ? !optional : measured > maxMs
    const status = !over ? 'ok' : measured === null ? 'MISSING' : 'OVER'
    rows.push(`| ${phase} | ${formatMs(measured)} | ${maxMs}ms | ${status} |`)
    if (over) {
      failures.push(
        measured === null
          ? `${phase}: not measured (its startup milestone was not logged), budget ${maxMs}ms`
          : `${phase}: ${Math.round(measured)}ms is over its budget of ${maxMs}ms`
      )
    }
  }
  return { rows, failures }
}

async function main() {
  const argv = process.argv.slice(2)
  const resultsFlag = argv.indexOf('--results')
  const resultsPath = resultsFlag === -1 ? await runBench(argv) : argv[resultsFlag + 1]
  if (!resultsPath) {
    throw new Error('--results needs a path to a startup bench results file')
  }
  const results = JSON.parse(readFileSync(resultsPath, 'utf-8'))
  const budget = JSON.parse(readFileSync(budgetPath, 'utf-8'))
  const failedRuns = (results.iterations ?? []).filter((run) => run.outcome !== 'ok').length
  const { rows, failures } = checkBudget(results, budget)
  console.log(`\n[budget] ${resultsPath}`)
  console.log(
    `[budget] medians over ${results.iterations?.length ?? 0} runs on ${results.platform}`
  )
  console.log('| phase | median | budget | |')
  console.log('|---|---|---|---|')
  for (const row of rows) {
    console.log(row)
  }
  if (failedRuns > 0) {
    failures.push(`${failedRuns} run(s) did not reach ${results.waitForEvent} (timeout or exit)`)
  }
  if (failures.length > 0) {
    console.error(`\n[budget] FAILED: ${failures.length} problem(s):`)
    for (const failure of failures) {
      console.error(`  - ${failure}`)
    }
    process.exit(1)
  }
  console.log('\n[budget] every phase is within its budget')
}

main().catch((error) => {
  console.error(`[budget] ${error.message}`)
  process.exit(1)
})
