// Checks a recorded run of the real code against a spock model with `spock trace`. The Room models
// live with the other app models in `apps/web/verification`; this reads them by path and imports
// nothing from that app. A line is one step: the model's action name and arguments, and what the
// code can see of the state after it. The first line is the initial state. Lines without an
// action are any step or none.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export type TraceLine = Readonly<{
  action?: string
  args?: ReadonlyArray<unknown>
  state?: Readonly<Record<string, unknown>>
}>

// The native binary, not the Node wrapper in bin/spock: a test runs spock once per seed, and the
// wrapper's Node start tripled the time of each run.
const spock = join(
  dirname(createRequire(import.meta.url).resolve('spock-cli/package.json')),
  'vendor',
  `${process.platform}-${process.arch}`,
  process.platform === 'win32' ? 'spock.exe' : 'spock',
)
const verification = fileURLToPath(new URL('../../web/verification/', import.meta.url))

/** Null when the run is a behavior of `model` in `apps/web/verification/<file>`, else spock's report. */
export const traceRefusal = (
  file: string,
  model: string,
  lines: ReadonlyArray<TraceLine>,
): string | null => {
  try {
    execFileSync(spock, ['trace', join(verification, file), '-', '--model', model], {
      input: lines.map((line) => JSON.stringify(line)).join('\n') + '\n',
      stdio: 'pipe',
    })
    return null
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: Buffer; stderr?: Buffer }
    return (stdout?.toString() ?? '') + (stderr?.toString() ?? '') || String(error)
  }
}

/** A seeded random source in [0, 1), so a failing run can be replayed. */
export const seeded = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
