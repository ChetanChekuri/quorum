// Drives one Link's call policy and fuse through random moves on the real code and checks each run
// against verification/link_fuse.spock with `spock trace`.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { preseedGame } from '../src/company.ts'
import { solveFlow } from '../src/solve.ts'
import { step } from '../src/step.ts'
import type { Game, GameLink, Retries } from '../src/state.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const RUNS = 20
const MOVES = 80
const RETRIES: Readonly<Record<Retries, string>> = {
  none: 'NoRetry',
  naive: 'Naive',
  backoff: 'Backoff',
}

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

const ok = (action: Actions.Action): Game => {
  if (Result.isFailure(action)) throw new Error(JSON.stringify(action.failure))
  return action.success
}

const linkOf = (game: Game): GameLink => {
  const link = game.links.find((entry) => entry.from === 'users' && entry.to === 'server')
  if (!link) throw new Error('No users → server Link.')
  return link
}

const indexOf = (game: Game): number =>
  game.links.findIndex((entry) => entry.from === 'users' && entry.to === 'server')

// The model's `failure` is tenths, and a fuse trips above 5: round up so 0.52 stays above it.
const tenths = (failure: number): number => Math.max(0, Math.ceil(failure * 10 - 1e-9))

const observed = (game: Game): Record<string, unknown> => {
  const link = linkOf(game)
  return {
    breaker: link.breaker,
    retry: RETRIES[link.retries],
    fuse:
      link.fuse._tag === 'Closed' ? 'Closed' : { Open: Math.round(link.fuse.until - game.time) },
    failure: tenths(link.failure),
  }
}

// Calls per 1000 the target gets this tick. The solver starts its retries from the failure the
// Link stored last tick and blends toward this tick's, so the count is the model's only when both
// are the same 0 or 1, which tenths can express; otherwise it is unobserved.
const sentOf = (game: Game): number | undefined => {
  const index = indexOf(game)
  const carried = solveFlow(game).links[index]
  const base = solveFlow(
    ok(Actions.setLinkPolicy(game, 'users', 'server', { retries: 'none', breaker: false })),
  ).links[index]
  if (!carried || !base || base.rate <= 0) return undefined
  const link = linkOf(game)
  const exact = (carried.failure === 0 || carried.failure === 1) && link.failure === carried.failure
  if (link.fuse._tag === 'Closed' && link.retries !== 'none' && !exact) return undefined
  return Math.round((1000 * carried.rate) / base.rate)
}

const start = (): Game => ({
  ...preseedGame(),
  researched: [...preseedGame().researched, 'timeouts', 'circuit-breakers', 'backoff-jitter'],
  nextIncidentAt: Number.POSITIVE_INFINITY,
})

const run = (seed: number): Readonly<{ lines: TraceLine[]; disagreements: string[] }> => {
  const next = random(seed)
  let game = start()
  const lines: TraceLine[] = [{ state: { ...observed(game), sent: 0, storm: 0, clock: false } }]
  const disagreements: string[] = []
  for (let move = 0; move < MOVES; move += 1) {
    const roll = next()
    if (roll < 0.15) {
      // The target fails for a while: not a step of the model.
      const restarted = Actions.restart(game, 'server')
      if (Result.isSuccess(restarted)) game = restarted.success
    } else if (roll < 0.35) {
      const breaker = next() < 0.6
      const retries = (['none', 'naive', 'backoff'] as const)[Math.floor(next() * 3)] ?? 'none'
      const changed = Actions.setLinkPolicy(game, 'users', 'server', { breaker, retries })
      // The model's `set_policy` has no guard.
      if (Result.isFailure(changed)) disagreements.push(`set_policy refused at move ${move}`)
      else {
        game = changed.success
        lines.push({
          action: 'set_policy',
          args: [breaker, RETRIES[retries]],
          state: observed(game),
        })
      }
    } else {
      const sent = sentOf(game)
      game = step(game, 1).game
      lines.push({
        action: 'tick',
        args: [null],
        state: { ...observed(game), ...(sent === undefined ? {} : { sent }) },
      })
    }
  }
  return { lines, disagreements }
}

describe('a Link fuse against verification/link_fuse.spock', () => {
  test('random runs of the real code are behaviors of the code model', () => {
    const tripped = { open: 0, storms: 0 }
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { lines, disagreements } = run(seed)
      expect(disagreements).toEqual([])
      tripped.open += lines.filter(
        (line) => typeof line.state?.['fuse'] === 'object' && line.action === 'tick',
      ).length
      tripped.storms += lines.filter((line) => line.state?.['sent'] === 4000).length
      expect(traceRefusal('link_fuse.spock', 'code', lines), `seed ${seed}`).toBeNull()
    }
    // The runs reach an open fuse and a full retry storm, so the trace checks those steps.
    expect(tripped.open).toBeGreaterThan(0)
    expect(tripped.storms).toBeGreaterThan(0)
  })
})
