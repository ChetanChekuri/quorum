// Plays the real quorum settings, Read your writes and Instance failures on the Missed Write
// Sandbox's Wide-column Store and checks every run against the `played` model of
// verification/quorum.spock. The verdicts are the solver's: a read is stale or refused when the
// home region's API reads fail with that cause, and a checkout is stale when its stale share
// exceeds what a strong quorum (R = W = N) leaves, which is the store's transaction share.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { forceIncident } from '../src/director.ts'
import type { Ledger } from '../src/ledger.ts'
import { nextRandom } from '../src/random.ts'
import { GUIDED } from '../src/sandbox.ts'
import { solveFlow } from '../src/solve.ts'
import type { Game } from '../src/state.ts'
import { activeIncident } from '../src/state.ts'
import { step } from '../src/step.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

type Observed = Readonly<{
  n: number
  r: number
  w: number
  lost: boolean
  ryw: boolean
  read_stale: boolean
  read_refused: boolean
  write_refused: boolean
  buy_stale: boolean
}>

const EPSILON = 1e-6
const SERVERS = ['server1', 'server2']

const accepted = (action: Actions.Action): Game | null =>
  Result.isSuccess(action) ? action.success : null

const setup = (): Game => {
  const game = GUIDED['missed-write'].start()
  return { ...game, researched: [...game.researched, 'ryw-routing'] }
}

const home = (ledger: Ledger) => Object.values(ledger.regionKinds)[0]!

// The checkout's stale share under a strong quorum with every replica up.
const strongBuyStale = (game: Game): number => {
  const strong = {
    ...game,
    nodes: game.nodes.map((node) =>
      node.id === 'wide' ? { ...node, r: node.n, w: node.n, lost: 0 } : node,
    ),
  }
  return home(solveFlow(strong)).buy!.fail.stale
}

// A checkout's stale share is the larger of its read's and its transaction's, so the read's
// staleness shows only when, without Read your writes, it is above the transaction's share.
// Otherwise `buy_stale` is left out of the line.
const observe = (game: Game): Partial<Observed> => {
  const wide = game.nodes.find((node) => node.id === 'wide')!
  const kinds = home(solveFlow(game))
  const strong = strongBuyStale(game)
  const plain = {
    ...game,
    nodes: game.nodes.map((node) => (SERVERS.includes(node.id) ? { ...node, ryw: false } : node)),
  }
  const shows = home(solveFlow(plain)).read!.fail.stale > strong + EPSILON
  return {
    n: wide.n,
    r: wide.r,
    w: wide.w,
    lost: wide.lost > 0,
    ryw: game.nodes.find((node) => node.id === SERVERS[0])!.ryw,
    read_stale: kinds.read!.fail.stale > EPSILON,
    read_refused: kinds.read!.fail.refused > EPSILON,
    write_refused: kinds.write!.fail.refused > EPSILON,
    ...(shows ? { buy_stale: kinds.buy!.fail.stale > strong + EPSILON } : {}),
  }
}

const same = (a: Partial<Observed>, b: Partial<Observed>): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

// The model's guard for `set_quorum`: N of 1 to 5, and R and W between 1 and N.
const quorumAllowed = (n: number, r: number, w: number): boolean =>
  n >= 1 && n <= 5 && r >= 1 && w >= 1 && r <= n && w <= n

const play = (seed: number, moves: number, disagreements: Map<string, number>) => {
  let game = setup()
  let now = observe(game)
  const lines: Array<TraceLine> = [{ state: now }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  for (let at = 0; at < moves; at++) {
    const pick = roll(10)
    if (pick < 5) {
      const [n, r, w] = [roll(7), roll(7), roll(7)]
      const after = accepted(Actions.setQuorum(game, 'wide', n, r, w))
      if ((after !== null) !== quorumAllowed(n, r, w)) {
        const key = `setQuorum(${n}, ${r}, ${w}) ${after ? 'accepted' : 'refused'}`
        disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
      }
      if (after === null) continue
      game = after
      const next = observe(game)
      if (!same(next, now)) lines.push({ action: 'set_quorum', args: [n, r, w], state: next })
      now = next
    } else if (pick < 7) {
      const on = roll(2) === 0
      let after: Game | null = game
      for (const server of SERVERS) after = after && accepted(Actions.setRyw(after, server, on))
      if (after === null) {
        disagreements.set('setRyw refused', (disagreements.get('setRyw refused') ?? 0) + 1)
        continue
      }
      game = after
      const next = observe(game)
      if (!same(next, now)) lines.push({ action: 'set_ryw', args: [on], state: next })
      now = next
    } else if (pick < 8) {
      // The director's Instance failure on the store.
      if (activeIncident(game) !== null) continue
      const hit = forceIncident(game, solveFlow(game), 'instance', 'wide')
      if (!hit) continue
      game = hit
      const next = observe(game)
      if (!same(next, now)) lines.push({ action: 'lose', args: [], state: next })
      now = next
    } else {
      game = step(game, [5, 20, 60][roll(3)]!).game
      const next = observe(game)
      if (!same(next, now)) lines.push({ state: next })
      now = next
    }
  }
  return lines
}

test('quorums follow the quorum model', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 12; seed++) {
    const lines = play(seed, 40, disagreements)
    for (const line of lines) {
      if (line.action) seen.add(line.action)
      for (const [field, value] of Object.entries(line.state ?? {}))
        if (value === true) seen.add(field)
    }
    expect(traceRefusal('quorum.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [
      'buy_stale',
      'lose',
      'lost',
      'read_refused',
      'read_stale',
      'ryw',
      'set_quorum',
      'set_ryw',
      'write_refused',
    ].sort(),
  )
  // In every state the runs reached, `setQuorum` accepts exactly the settings the model allows.
  expect(Object.fromEntries(disagreements)).toEqual({})
}, 60_000)

test('Read your writes routing does not make a weak quorum fresh', () => {
  const game = setup()
  const before = home(solveFlow(game)).buy!.fail.stale
  let routed = game
  for (const server of SERVERS) routed = accepted(Actions.setRyw(routed, server, true))!
  const after = home(solveFlow(routed)).buy!.fail.stale
  expect(before).toBeGreaterThan(strongBuyStale(game) + 0.01)
  expect(after).toBeCloseTo(before, 6)
})
