// Plays the real work-item actions and `step` on one queued Feature and checks every run against
// the `played` model of verification/work_block.spock. The Service already has a query shape with
// no index (a deployed Pagination), so `blockReason` answers 'index' and the team blocks the item
// before it pays any work: the Blocked and Approved paths are part of the runs.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import type { Action } from '../src/action-kit.ts'
import { FEATURE_IDS } from '../src/catalog.ts'
import { preseedGame } from '../src/company.ts'
import { nextRandom } from '../src/random.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import * as Work from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

type Observed = { block: string; spent: 0 | 1; done: 0 | 1 }

const accepted = (action: Action): Game | null => (Result.isSuccess(action) ? action.success : null)

const must = (action: Action): Game => {
  const game = accepted(action)
  if (game === null) throw new Error('setup refused')
  return game
}

// A Company with one engineer and a Service whose deployed Pagination left a shape unindexed.
const setup = (seed: number): Game => {
  let game = must(Work.hire(Work.setAutopilot(preseedGame(seed), false)))
  game = must(Work.queueFeature(game, 'pagination'))
  for (let t = 0; t < 2_000 && !(game.services[0]!.shapes > 0 && game.engineers.length > 0); t++)
    game = step(game, 1).game
  if (game.backlog.length > 0) throw new Error('setup left work on the backlog')
  return must(Work.queueFeature(game, FEATURE_IDS[0]))
}

const observe = (game: Game, id: number): Observed => {
  const item = game.backlog.find((entry) => entry.id === id)
  if (!item) return { block: 'Held', spent: 1, done: 1 }
  return { block: item.block._tag, spent: item.spent >= item.cost ? 1 : 0, done: 0 }
}

const sameObserved = (a: Observed, b: Observed): boolean =>
  a.done === b.done && (a.done === 1 || (a.block === b.block && a.spent === b.spent))

// The model's guards, over what the test observes. `assigned` is read from `assignments()`.
const takeable = (block: string): boolean => block === 'Free' || block === 'Approved'
const guards = {
  rush: (o: Observed) => takeable(o.block) && o.spent === 0,
  hold: (o: Observed, assigned: boolean) => assigned && o.block !== 'Held',
  resume: (o: Observed) => o.block === 'Held',
  approve: (o: Observed) => o.block === 'Blocked',
}

type Move = keyof typeof guards

const play = (seed: number, moves: number, disagreements: Map<string, number>) => {
  let game = setup(seed)
  const id = game.backlog.at(-1)!.id
  const lines: Array<TraceLine> = []
  let now = observe(game, id)
  lines.push({ state: done(now) })
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < moves && now.done === 0; at++) {
    const pick = roll(9)
    if (pick >= 4) {
      game = step(game, [0.5, 1, 3, 8, 20][roll(5)]!).game
      now = observe(game, id)
      lines.push({ state: done(now) })
      continue
    }
    const move = (['rush', 'hold', 'resume', 'approve'] as const)[pick]!
    const assigned = [...Work.assignments(game).values()].some((item) => item.id === id)
    // An unassigned cancel deletes the item, which is outside the model.
    if (move === 'hold' && !assigned) continue
    const after = accepted(call(move, game, id))
    const changed = after !== null && !sameObserved(observe(after, id), now)
    // The model has no Dev Hours: compare the rush guard with a pool that covers the item.
    const probe = move === 'rush' ? accepted(call(move, { ...game, devHours: 1e6 }, id)) : after
    const probed = probe !== null && !sameObserved(observe(probe, id), now)
    if (probed !== guards[move](now, assigned)) {
      const answer = probe === null ? 'refuses' : probed ? 'changes' : 'accepts, no change'
      const key = `${move} from ${now.block}, spent ${now.spent}: code ${answer}`
      disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
    }
    if (after === null) continue
    game = after
    if (!changed) continue
    now = observe(game, id)
    lines.push({ action: move, args: [], state: done(now) })
  }
  return lines
}

// A done item has left the backlog: only `done` is observed.
const done = (o: Observed): Record<string, unknown> => (o.done === 1 ? { done: 1 } : o)

const call = (move: Move, game: Game, id: number): Action => {
  switch (move) {
    case 'rush':
      return Work.rushItem(game, id)
    case 'hold':
      return Work.cancelItem(game, id)
    case 'resume':
      return Work.resumeItem(game, id)
    case 'approve':
      return Work.approveBlock(game, id)
  }
}

test('the work block follows the work_block model', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 40; seed++) {
    const lines = play(seed, 80, disagreements)
    for (const line of lines) if (line.action) seen.add(line.action)
    for (const line of lines) {
      const block = line.state?.['block']
      if (typeof block === 'string') seen.add(block)
    }
    expect(traceRefusal('work_block.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    ['Approved', 'Blocked', 'Free', 'Held', 'approve', 'hold', 'resume', 'rush'].sort(),
  )
  // In every state the run reached, the code accepts a move and changes what the model sees
  // exactly when the model's guard allows the move.
  expect(Object.fromEntries(disagreements)).toEqual({})
})
