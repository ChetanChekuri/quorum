// Plays the IPO's first quarter (`firstQuarter`, as `advanceEra` calls it), the real
// `setGuidance` and 12-minute `step`s, and checks every run against the `played` model of
// verification/quarter.spock.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import { setGuidance } from '../src/actions.ts'
import { preseedGame } from '../src/company.ts'
import { firstQuarter, GUIDANCE_WINDOW } from '../src/quarters.ts'
import { nextRandom } from '../src/random.ts'
import { solveFlow } from '../src/solve.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import { setAutopilot } from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const observe = (game: Game): Record<string, unknown> =>
  game.quarter._tag === 'NotStarted'
    ? { phase: 'NotStarted', index: 0 }
    : { phase: game.quarter.phase._tag, index: game.quarter.index }

const play = (seed: number, disagreements: Map<string, number>) => {
  let game: Game = { ...setAutopilot(preseedGame(seed), false), cash: 1e9 }
  const lines: Array<TraceLine> = [{ state: observe(game) }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < 70; at++) {
    const pick = roll(6)
    if (pick === 0 && game.quarter._tag === 'NotStarted') {
      game = { ...game, quarter: firstQuarter(game, solveFlow(game).revenue) }
      lines.push({ action: 'start', args: [], state: observe(game) })
    } else if (pick === 1) {
      const set = setGuidance(game, roll(3), roll(3))
      const quarter = game.quarter
      const awaiting = quarter._tag === 'Active' && quarter.phase._tag === 'AwaitingGuidance'
      if (Result.isSuccess(set) !== awaiting) {
        const late = quarter._tag === 'Active' && game.time - quarter.startedAt >= GUIDANCE_WINDOW
        const key = `set_guidance ${awaiting ? 'awaiting' : 'not awaiting'}${late ? ', after the first day' : ''}: code ${Result.isSuccess(set) ? 'accepts' : 'refuses'}`
        disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
      }
      if (Result.isFailure(set)) continue
      game = set.success
      lines.push({ action: 'set_guidance', args: [], state: observe(game) })
    } else {
      game = step(game, 720).game
      lines.push({ state: observe(game) })
    }
  }
  return lines
}

test('quarters open guidance as the quarter model says', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 25; seed++) {
    const lines = play(seed, disagreements)
    for (const line of lines) seen.add(String(line.state?.['phase']))
    expect(lines.at(-1)?.state?.['index']).toBeGreaterThan(1)
    expect(traceRefusal('quarter.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(['AwaitingGuidance', 'NotStarted', 'Running'])
  // The model has no first-day window: the code refuses guidance once the first day is over.
  expect(Object.fromEntries(disagreements)).toEqual({
    'set_guidance awaiting, after the first day: code refuses': expect.any(Number),
  })
})
