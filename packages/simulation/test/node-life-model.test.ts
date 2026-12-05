// Plays the real `restart`, `drain`, `resize` and one-second `step`s on a Document Store and
// checks every run against the `played` model of verification/node_life.spock.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import type { Action } from '../src/action-kit.ts'
import * as Actions from '../src/actions.ts'
import { node, preseedGame } from '../src/company.ts'
import { nextRandom } from '../src/random.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import { setAutopilot } from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

type Observed = { life: string; left: number; service: string }

const accepted = (action: Action): Game | null => (Result.isSuccess(action) ? action.success : null)

const setup = (seed: number): Game => {
  const base = setAutopilot(preseedGame(seed), false)
  return {
    ...base,
    cash: 1_000_000,
    researched: [...base.researched, 'health-checks'],
    nodes: [...base.nodes, node('doc', 'doc', 900, 100)],
  }
}

const docOf = (game: Game) => game.nodes.find((entry) => entry.type === 'doc')!

const observe = (game: Game): Observed => {
  const { life, service } = docOf(game)
  return {
    life: life._tag,
    left: life._tag === 'Restarting' ? Math.max(0, Math.ceil(life.left - 1e-9)) : 0,
    service:
      service._tag === 'Shut' ? 'Shut' : service._tag === 'Draining' ? 'Draining' : 'InService',
  }
}

const same = (a: Observed, b: Observed): boolean =>
  a.life === b.life && a.left === b.left && a.service === b.service

// The model's guards over what the test observes.
const down = (o: Observed): boolean => o.life === 'Restarting' || o.life === 'Stopped'
const guards = {
  player_restart: (o: Observed) => !down(o),
  drain: (o: Observed) => o.service === 'InService' && !down(o),
  resize: (o: Observed) => !down(o),
}
type Move = keyof typeof guards

const call = (move: Move, game: Game, direction: 1 | -1): Action => {
  const id = docOf(game).id
  switch (move) {
    case 'player_restart':
      return Actions.restart(game, id)
    case 'drain':
      return Actions.drain(game, id)
    case 'resize':
      return Actions.resize(game, id, direction)
  }
}

// Whether the move did what the model's step does: a restart or a drain changes what the test
// sees, and a resize starts the warm-up again.
const tookStep = (move: Move, before: Observed, after: Game | null): boolean => {
  if (after === null) return false
  if (move !== 'resize') return !same(observe(after), before)
  const { life } = docOf(after)
  return life._tag === 'Warming' && life.warm === 0
}

const play = (seed: number, moves: number, disagreements: Map<string, number>) => {
  let game = setup(seed)
  let now = observe(game)
  const lines: Array<TraceLine> = [{ state: now }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < moves; at++) {
    const pick = roll(7)
    if (pick >= 3) {
      game = step(game, 1).game
      now = observe(game)
      lines.push({ state: now })
      continue
    }
    const move = (['player_restart', 'drain', 'resize'] as const)[pick]!
    const direction = docOf(game).size > 1 && roll(2) === 0 ? -1 : 1
    const after = accepted(call(move, game, direction))
    // The model has no sizes: a resize takes the step when either direction does.
    const took =
      move === 'resize'
        ? ([1, -1] as const).some((d) => tookStep(move, now, accepted(call(move, game, d))))
        : tookStep(move, now, after)
    if (took !== guards[move](now)) {
      const answer = after === null ? 'refuses' : took ? 'takes the step' : 'accepts, no step'
      const key = `${move} from ${now.life}/${now.service}: code ${answer}`
      disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
    }
    if (after === null) continue
    game = after
    if (same(observe(game), now)) continue
    now = observe(game)
    lines.push({ action: move, args: [], state: now })
  }
  return lines
}

test('a Node restarts, drains and resizes as the node_life model says', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 40; seed++) {
    const lines = play(seed, 80, disagreements)
    for (const line of lines) {
      if (line.action) seen.add(line.action)
      seen.add(String(line.state?.['life']))
      seen.add(String(line.state?.['service']))
    }
    expect(traceRefusal('node_life.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [
      'Draining',
      'InService',
      'Restarting',
      'Running',
      'Warming',
      'drain',
      'player_restart',
      'resize',
    ].sort(),
  )
  expect(Object.fromEntries(disagreements)).toEqual({})
})
