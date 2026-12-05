// Plays the real `runDrill`, `sell` of the App Server (which keeps errors high, so the drill runs
// to its limit) and 10-second `step`s, and checks every run against the `played` model of
// verification/drill.spock. A run stops once its drill has finished: a second drill is a new
// attempt, outside the model.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import type { Action } from '../src/action-kit.ts'
import * as Actions from '../src/actions.ts'
import { preseedGame } from '../src/company.ts'
import { nextRandom } from '../src/random.ts'
import { activeIncident, type Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import { setAutopilot } from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const STEP = 10

const accepted = (action: Action): Game | null => (Result.isSuccess(action) ? action.success : null)

const setup = (seed: number): Game => {
  const base = setAutopilot(preseedGame(seed), false)
  return { ...base, cash: 1_000_000, researched: [...base.researched, 'dr-drills'] }
}

const observe = (game: Game): Record<string, unknown> => {
  const drill = game.drill
  switch (drill._tag) {
    case 'Idle':
      return { phase: 'Idle', elapsed: 0, reason: null }
    case 'Running':
      return { phase: 'Running', elapsed: (game.time - drill.startedAt) / STEP, reason: null }
    case 'Recovered':
      return { phase: 'Recovered', elapsed: drill.rto / STEP, reason: null }
    case 'Failed':
      return { phase: 'Failed', reason: drill.reason === 'timeout' ? 'Timeout' : 'DataLoss' }
  }
}

const play = (seed: number, disagreements: Map<string, number>) => {
  let game = setup(seed)
  const lines: Array<TraceLine> = [{ state: observe(game) }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < 60; at++) {
    const phase = game.drill._tag
    // The model's guard for `start`, against the code's answer when no incident blocks it.
    const started = accepted(Actions.runDrill(game))
    if (activeIncident(game) === null && (started !== null) !== (phase === 'Idle')) {
      const key = `start from ${phase}: code ${started === null ? 'refuses' : 'accepts'}`
      disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
    }
    if (phase === 'Recovered' || phase === 'Failed') break
    const pick = roll(8)
    if (pick === 0 && started !== null) {
      game = started
      lines.push({ action: 'start', args: [], state: observe(game) })
    } else if (pick === 1) {
      const server = game.nodes.find((node) => node.type === 'server')
      const sold = server ? accepted(Actions.sell(game, server.id)) : null
      if (sold) game = sold
    } else {
      game = step(game, STEP).game
      lines.push({ state: observe(game) })
    }
  }
  return lines
}

test('a DR drill runs as the drill model says', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 60; seed++) {
    const lines = play(seed, disagreements)
    for (const line of lines) seen.add(String(line.state?.['phase']))
    expect(traceRefusal('drill.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(['Failed', 'Idle', 'Recovered', 'Running'])
  // The code starts a drill again once one has finished; the model follows one attempt.
  for (const key of disagreements.keys())
    expect(key).toMatch(/^start from (Recovered|Failed): code accepts$/)
})
