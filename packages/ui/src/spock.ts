// Checks a recorded run of the board against a spock model in packages/simulation/verification
// with `spock trace`, as packages/simulation/test/spock.ts does for the Simulation. A line is one
// step: the model's action name and arguments, and what the code can see of the state after it.
// The first line is the initial state. Tests only: it runs the spock binary.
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
const verification = fileURLToPath(new URL('../../simulation/verification/', import.meta.url))

/** Null when the run is a behavior of `model` in `verification/<file>`, else spock's report. */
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
