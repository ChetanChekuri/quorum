// Plays the real `startMigration`, `shiftMigration`, `cancelMigration` and `step` on the one
// Service of a new Company (one App Server, PHP-FPM and mod_php as its two Stacks), and checks
// every run against the `played` model of verification/migration.spock.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import type { Action } from '../src/action-kit.ts'
import { preseedGame } from '../src/company.ts'
import { cancelMigration, shiftMigration, startMigration } from '../src/migration.ts'
import { nextRandom } from '../src/random.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import { setAutopilot } from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const A = 'php_fpm'
const B = 'mod_php'

const accepted = (action: Action): Game | null => (Result.isSuccess(action) ? action.success : null)

const serverOf = (game: Game) => game.nodes.find((node) => node.type === 'server')!

const observe = (game: Game, stack: 'A' | 'B'): Record<string, unknown> => {
  const service = game.services[0]!
  const migration = service.migration
  const mine = (ref: (r: string) => boolean) =>
    game.backlog.some((item) => item.service === service.id && ref(item.ref))
  const state: Record<string, unknown> = {
    'mig[p]': migration._tag,
    'stack[p]': stack,
    'nodes_b[p]': serverOf(game).runtime === B ? 1 : 0,
    'step_item[p]': mine((ref) => ref.startsWith('step-')),
    'fix_item[p]': mine((ref) => ref === 'fix-bugs'),
  }
  if (migration._tag === 'Building' || migration._tag === 'Ready') state['step[p]'] = migration.step
  if (migration._tag === 'Finishing') state['step[p]'] = 4
  return state
}

const play = (seed: number, disagreements: Map<string, number>) => {
  let game: Game = { ...setAutopilot(preseedGame(seed), false), cash: 1e9 }
  // The Service's Stack: A until a migration's last step lands on B, and back.
  let stack: 'A' | 'B' = 'A'
  const lines: Array<TraceLine> = [{ state: observe(game, stack) }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < 120; at++) {
    const pick = roll(8)
    const mig = game.services[0]!.migration._tag
    if (pick >= 3) {
      game = step(game, 2).game
      lines.push({ state: observe(game, stack) })
      continue
    }
    const move = (['start', 'shift', 'cancel'] as const)[pick]!
    const after = accepted(
      move === 'start'
        ? startMigration(game, {
            runtime: stack === 'A' ? B : A,
            framework: serverOf(game).framework,
          })
        : move === 'shift'
          ? shiftMigration(game)
          : cancelMigration(game),
    )
    const guard =
      move === 'start'
        ? mig === 'Idle'
        : move === 'shift'
          ? mig === 'Ready'
          : mig === 'Building' || mig === 'Ready'
    if ((after !== null) !== guard) {
      const key = `${move} from ${mig}: code ${after === null ? 'refuses' : 'accepts'}`
      disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
    }
    if (after === null) continue
    const landed = move === 'shift' && after.services[0]!.migration._tag !== 'Building'
    game = after
    if (landed) stack = stack === 'A' ? 'B' : 'A'
    lines.push({ action: move, args: ['p'], state: observe(game, stack) })
  }
  return lines
}

test('a Stack migration runs as the migration model says', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 30; seed++) {
    const lines = play(seed, disagreements)
    for (const line of lines) {
      if (line.action) seen.add(line.action)
      seen.add(String(line.state?.['mig[p]']))
      seen.add(`stack ${String(line.state?.['stack[p]'])}`)
    }
    expect(traceRefusal('migration.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [
      'Building',
      'Finishing',
      'Idle',
      'Ready',
      'cancel',
      'shift',
      'stack A',
      'stack B',
      'start',
    ].sort(),
  )
  expect(Object.fromEntries(disagreements)).toEqual({})
})
