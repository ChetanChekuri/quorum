// Plays the real `raise`, `decline` and `step` from Era 1 up to the Era before the IPO, and checks
// every run against the `played` model of verification/era_round.spock. The test moves the user
// count above or below the Era's `raiseAt` itself, standing in for growth and churn; the Milestone
// offer, the guards and the move to the next Era are the code's.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import { canRaise, decline, raise } from '../src/actions.ts'
import { preseedGame } from '../src/company.ts'
import { PRE_IPO_STAGE } from '../src/ipo.ts'
import { eraOf } from '../src/lookups.ts'
import { nextRandom } from '../src/random.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import { setAutopilot } from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const FIRST_STAGE = 1

const observe = (game: Game): Record<string, unknown> => ({
  stage: game.stage - FIRST_STAGE,
  round: game.round._tag,
})

const play = (seed: number, disagreements: Map<string, number>) => {
  let game: Game = { ...setAutopilot(preseedGame(seed), false), cash: 1e12 }
  const lines: Array<TraceLine> = [{ state: observe(game) }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < 80 && game.stage < PRE_IPO_STAGE; at++) {
    const pick = roll(6)
    if (pick === 0) {
      const raiseAt = eraOf(game).raiseAt
      game = { ...game, users: roll(2) === 0 ? raiseAt * 4 : raiseAt / 2 }
    } else if (pick <= 2) {
      const raised = pick === 1
      const answered = (raised ? raise : decline)(game)
      const guard = canRaise(game) && game.round._tag === 'Offered'
      if (Result.isSuccess(answered) !== guard) {
        const key = `answer(${raised ? 'Raised' : 'Declined'}) from ${game.round._tag}: code ${Result.isSuccess(answered) ? 'accepts' : 'refuses'}`
        disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
      }
      if (Result.isFailure(answered)) continue
      game = answered.success
      lines.push({
        action: 'answer',
        args: [raised ? 'Raised' : 'Declined'],
        state: observe(game),
      })
    } else {
      game = step(game, 60).game
      lines.push({ state: observe(game) })
    }
  }
  return lines
}

test('funding rounds are offered and answered as the era_round model says', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  let furthest = 0
  for (let seed = 1; seed <= 30; seed++) {
    const lines = play(seed, disagreements)
    furthest = Math.max(furthest, Number(lines.at(-1)?.state?.['stage']))
    for (const line of lines) {
      seen.add(String(line.state?.['round']))
      if (line.action) seen.add(String(line.args?.[0]))
    }
    expect(traceRefusal('era_round.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(['Declined', 'Offered', 'Raised', 'Waiting'])
  expect(furthest).toBe(PRE_IPO_STAGE - FIRST_STAGE)
  expect(Object.fromEntries(disagreements)).toEqual({})
})
