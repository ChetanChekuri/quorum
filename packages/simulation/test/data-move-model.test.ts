// Plays the real `queueReshard`, `queueEngineChange`, `cancelItem`, `sell`, `drain` and `step` on
// a Company with two Databases, and checks every run against the `played` model of
// verification/data_move.spock.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import type { Action } from '../src/action-kit.ts'
import * as Actions from '../src/actions.ts'
import { link, node, preseedGame } from '../src/company.ts'
import { nextRandom } from '../src/random.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import * as Work from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const NODES = ['n1', 'n2'] as const
type Name = (typeof NODES)[number]

const accepted = (action: Action): Game | null => (Result.isSuccess(action) ? action.success : null)

const setup = (seed: number): Game => {
  const base = Work.setAutopilot(preseedGame(seed), false)
  const server = base.nodes.find((entry) => entry.type === 'server')!
  return {
    ...base,
    cash: 1e9,
    researched: [...base.researched, 'health-checks'],
    nodes: [...base.nodes, node('database-2', 'database', 760, 440, { size: 1 })],
    links: [...base.links, link(server.id, 'database-2')],
  }
}

// n1 and n2 are the two Databases, in board order.
const idsOf = (game: Game): Record<Name, string> => {
  const [first, second] = game.nodes.filter((entry) => entry.type === 'database')
  return { n1: first!.id, n2: second!.id }
}

const observe = (game: Game, ids: Record<Name, string>): Record<string, unknown> => {
  const state: Record<string, unknown> = {
    rphase: game.reshard.phase._tag,
    ephase: game.engineChange.phase._tag,
    ritems: game.backlog.filter((item) => item.ref === 'reshard').length,
    eitems: game.backlog.filter((item) => item.ref === 'engine').length,
  }
  for (const name of NODES) {
    const found = game.nodes.find((entry) => entry.id === ids[name])
    state[`present[${name}]`] = found !== undefined
    if (found) state[`service[${name}]`] = found.service._tag
  }
  return state
}

type Move = 'queue_reshard' | 'queue_engine' | 'cancel_reshard' | 'cancel_engine' | 'sell' | 'drain'
const MOVES: ReadonlyArray<Move> = [
  'queue_reshard',
  'queue_engine',
  'cancel_reshard',
  'cancel_engine',
  'sell',
  'drain',
]

const call = (move: Move, game: Game, id: string): Action | null => {
  const target = game.nodes.find((entry) => entry.id === id)
  switch (move) {
    case 'queue_reshard':
      return Work.queueReshard(game, id, { key: target?.shardKey === 'hash' ? 'range' : 'hash' })
    case 'queue_engine':
      return Work.queueEngineChange(game, id, target?.dbEngine === 'mysql' ? 'postgres' : 'mysql')
    case 'cancel_reshard':
    case 'cancel_engine': {
      const item = game.backlog.find(
        (entry) => entry.ref === (move === 'cancel_reshard' ? 'reshard' : 'engine'),
      )
      if (!item) return Work.cancelItem(game, -1)
      // A cancel of an item a team holds pauses it, which is outside the model.
      if ([...Work.assignments(game).values()].some((entry) => entry.id === item.id)) return null
      return Work.cancelItem(game, item.id)
    }
    case 'sell':
      return Actions.sell(game, id)
    case 'drain':
      return Actions.drain(game, id)
  }
}

// The model's guards over what the test observes.
const guard = (move: Move, o: Record<string, unknown>, name: Name): boolean => {
  const present = o[`present[${name}]`] === true
  switch (move) {
    case 'queue_reshard':
      return present && o['rphase'] === 'Idle' && o['ritems'] === 0
    case 'queue_engine':
      return present && o['ephase'] === 'Idle' && o['eitems'] === 0
    case 'cancel_reshard':
      return Number(o['ritems']) > 0
    case 'cancel_engine':
      return Number(o['eitems']) > 0
    case 'sell':
      return present
    case 'drain':
      return present && o[`service[${name}]`] === 'InService'
  }
}

const play = (seed: number, disagreements: Map<string, number>) => {
  let game = setup(seed)
  const ids = idsOf(game)
  let now = observe(game, ids)
  const lines: Array<TraceLine> = [{ state: now }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < 100; at++) {
    const pick = roll(14)
    if (pick >= MOVES.length) {
      game = step(game, [2, 20, 60][roll(3)]!).game
      now = observe(game, ids)
      lines.push({ state: now })
      continue
    }
    const move = MOVES[pick]!
    const name = NODES[roll(2)]!
    // Selling is rarer, so the moves on both Databases get played.
    if (move === 'sell' && roll(4) !== 0) continue
    const action = call(move, game, ids[name])
    if (action === null) continue
    const after = accepted(action)
    const changed = after !== null && JSON.stringify(observe(after, ids)) !== JSON.stringify(now)
    // The model has no Node life: a drain of a Database that is down is refused for that.
    const down = ['Restarting', 'Stopped'].includes(
      game.nodes.find((entry) => entry.id === ids[name])?.life._tag ?? '',
    )
    if (changed !== guard(move, now, name) && !(move === 'drain' && down)) {
      const key = `${move}(${name}) from ${JSON.stringify(now)}: code ${after === null ? 'refuses' : changed ? 'changes' : 'accepts, no change'}`
      disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
    }
    if (after === null) continue
    game = after
    if (!changed) continue
    now = observe(game, ids)
    const args = move === 'cancel_reshard' || move === 'cancel_engine' ? [] : [name]
    lines.push({ action: move, args, state: now })
  }
  return lines
}

test('data moves run as the data_move model says', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 40; seed++) {
    const lines = play(seed, disagreements)
    for (const line of lines) {
      if (line.action) seen.add(line.action)
      seen.add(`r ${String(line.state?.['rphase'])}`)
      seen.add(`e ${String(line.state?.['ephase'])}`)
    }
    expect(traceRefusal('data_move.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [...MOVES, 'r Idle', 'r Building', 'r Copying', 'e Idle', 'e Building', 'e Copying'].sort(),
  )
  expect(Object.fromEntries(disagreements)).toEqual({})
})
