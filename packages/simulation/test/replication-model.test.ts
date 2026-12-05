// Plays the real standby, failover, promotion and zone moves on a Database with one Read Replica,
// with Zone outages and Instance failures from the director, and checks every run against the
// `played` model of verification/replication.spock.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { ZONES } from '../src/catalog.ts'
import { forceIncident } from '../src/director.ts'
import { isDown, primaryOf } from '../src/lookups.ts'
import { nextRandom } from '../src/random.ts'
import { freeSandbox } from '../src/sandbox.ts'
import { solveFlow } from '../src/solve.ts'
import type { Game, GameNode } from '../src/state.ts'
import { activeIncident } from '../src/state.ts'
import { step } from '../src/step.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

type Observed = Readonly<{
  up: boolean
  standby: boolean
  sync: boolean
  linked: boolean
  reverse: boolean
  replica_sync: boolean
  replica_up: boolean
  replica_standby: boolean
  replica_standby_sync: boolean
  leaders: number
  losses: number
  replica_writes: boolean
}>

const LOSS = Math.log(0.98)

const must = (action: Actions.Action): Game => {
  if (Result.isFailure(action)) throw new Error(Actions.describeRefusal(action.failure))
  return action.success
}

const accepted = (action: Actions.Action): Game | null =>
  Result.isSuccess(action) ? action.success : null

const database = (game: Game): GameNode => game.nodes.find((node) => node.type === 'database')!
const replica = (game: Game): GameNode => game.nodes.find((node) => node.type === 'replica')!

// Two App Servers behind a Load Balancer in zones b and c, the Database in a, and its Read
// Replica in b, linked from the Database and read by both App Servers.
const setup = (seed: number): Game => {
  let game: Game = { ...freeSandbox(), stage: 3, seed }
  game = {
    ...game,
    researched: [...game.researched, 'multi-az', 'replication', 'sync-replication'],
  }
  const server = game.nodes.find((node) => node.type === 'server')!.id
  const db = database(game).id
  game = must(Actions.place(game, 'server', 440, 120))
  const second = game.nodes.at(-1)!.id
  game = must(Actions.connect(game, second, db))
  game = must(Actions.place(game, 'lb', 200, 280))
  const lb = game.nodes.at(-1)!.id
  game = Actions.disconnect(game, 'users', server)
  game = must(Actions.connect(game, 'users', lb))
  game = must(Actions.connect(game, lb, server))
  game = must(Actions.connect(game, lb, second))
  game = must(Actions.place(game, 'replica', 700, 300))
  const rep = game.nodes.at(-1)!.id
  game = must(Actions.connect(game, db, rep))
  game = must(Actions.connect(game, server, rep))
  game = must(Actions.connect(game, second, rep))
  game = must(Actions.setZone(game, server, 'b'))
  game = must(Actions.setZone(game, second, 'c'))
  game = must(Actions.setZone(game, db, 'a'))
  game = must(Actions.setZone(game, rep, 'b'))
  game = step(game, 60).game
  return { ...game, data: 100 }
}

const observe = (game: Game, losses: number): Observed => {
  const db = database(game)
  const rep = replica(game)
  const ledger = solveFlow(game)
  return {
    up: !isDown(db),
    standby: db.standby,
    sync: db.standbySync,
    linked: primaryOf(game, rep) !== undefined,
    reverse: game.links.some((link) => link.from === rep.id && link.to === db.id),
    replica_sync: rep.sync,
    replica_up: !isDown(rep),
    replica_standby: rep.standby,
    replica_standby_sync: rep.standbySync,
    leaders: game.nodes.filter((node) => node.type === 'database').length,
    losses,
    replica_writes: (ledger.nodes[rep.id]?.traffic['q-write'] ?? 0) > 0,
  }
}

const same = (a: Observed, b: Observed): boolean => JSON.stringify(a) === JSON.stringify(b)

// The model's guards over what the test observes, for the player's moves.
const guards: Record<string, (o: Observed, args: ReadonlyArray<boolean>) => boolean> = {
  set_standby: (o, [on, sync]) => (o.standby !== on || o.sync !== sync) && o.up,
  set_sync: (o, [on]) => (!on || o.linked) && o.replica_sync !== on && (!o.linked || o.up),
  link: (o) => !o.linked && o.up,
  unlink: (o) => o.linked,
  move_zone: (o) => o.up,
  fail_over: (o) => o.standby && !o.up,
  promote: (o) => o.leaders === 1 && o.linked && o.replica_up,
}

// A Zone outage or an Instance failure from the director. The director picks the zone among the
// fragile ones, so the test tries seeds until an outage takes something down.
const strike = (game: Game, instance: boolean): Game | null => {
  if (activeIncident(game) !== null) return null
  const ledger = solveFlow(game)
  if (instance) return forceIncident(game, ledger, 'instance', 'database')
  for (let seed = 1; seed < 20; seed++) {
    const hit = forceIncident({ ...game, seed: game.seed + seed }, ledger, 'zone')
    if (hit) return hit
  }
  return null
}

const play = (seed: number, moves: number, disagreements: Map<string, number>) => {
  let game = setup(seed)
  let losses = 0
  let now = observe(game, losses)
  const lines: Array<TraceLine> = [{ state: now }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  const counted = (before: Game, after: Game): number =>
    Math.round(Math.log(after.data / before.data) / LOSS)
  for (let at = 0; at < moves; at++) {
    const pick = roll(12)
    if (pick >= 9) {
      game = step(game, [5, 30, 200][roll(3)]!).game
      const next = observe(game, losses)
      if (!same(next, now)) lines.push({ state: next })
      now = next
      continue
    }
    if (pick === 8) {
      // The director: an Instance failure only where the standby brings the Node back.
      const hit = strike(game, now.standby && now.up && roll(2) === 0)
      if (!hit) continue
      losses += counted(game, hit)
      const next = observe(hit, losses)
      game = hit
      if (now.up && !next.up)
        lines.push({
          action: 'crash',
          args: [],
          state: { ...next, ...(now.replica_up && !next.replica_up ? { replica_up: true } : {}) },
        })
      if (now.replica_up && !next.replica_up)
        lines.push({ action: 'crash_replica', args: [], state: next })
      now = next
      continue
    }
    const db = database(game).id
    const rep = replica(game).id
    const flag = (): boolean => roll(2) === 0
    const table = {
      set_standby: () => {
        const args = [flag(), flag()]
        return { args, after: accepted(Actions.setStandby(game, db, args[0]!, args[1]!)) }
      },
      set_sync: () => {
        const args = [flag()]
        return { args, after: accepted(Actions.setSync(game, rep, args[0]!)) }
      },
      link: () => ({ args: [], after: accepted(Actions.connect(game, db, rep)) }),
      unlink: () => {
        const after = Actions.disconnect(game, db, rep)
        return { args: [], after: after.links.length === game.links.length ? null : after }
      },
      move_zone: () => {
        const zone = ZONES.filter((entry) => entry !== database(game).zone)[roll(2)]!
        return { args: [], after: accepted(Actions.setZone(game, db, zone)) }
      },
      fail_over: () => ({
        args: [],
        after: accepted(flag() ? Actions.failOver(game, db) : Actions.failOverZone(game)),
      }),
      promote: () => ({ args: [], after: accepted(Actions.promoteReplica(game, rep)) }),
      move_replica: () => {
        const zone = ZONES.filter((entry) => entry !== replica(game).zone)[roll(2)]!
        return { args: [], after: accepted(Actions.setZone(game, rep, zone)) }
      },
    }
    const move = (Object.keys(table) as Array<keyof typeof table>)[pick]!
    const { args, after } = table[move]()
    if (after === null) {
      // failOverZone refuses when no zone is down; only failOver speaks for the guard.
      if (move !== 'fail_over' && move !== 'move_replica' && guards[move]!(now, args)) {
        const key = `${move}(${args.join(', ')}) refused from ${JSON.stringify(now)}`
        disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
      }
      continue
    }
    losses += counted(game, after)
    const next = observe(after, losses)
    game = after
    if (same(next, now)) {
      if (move !== 'move_replica' && guards[move]!(now, args)) {
        const key = `${move}(${args.join(', ')}) changed nothing from ${JSON.stringify(now)}`
        disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
      }
      continue
    }
    if (move !== 'move_replica' && !guards[move]!(now, args)) {
      const key = `${move}(${args.join(', ')}) accepted against the model's guard`
      disagreements.set(key, (disagreements.get(key) ?? 0) + 1)
    }
    lines.push({
      action: move === 'move_replica' ? 'crash_replica' : move,
      args,
      state: next,
    })
    now = next
  }
  return lines
}

test('replication follows the replication model', () => {
  const disagreements = new Map<string, number>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 30; seed++) {
    const lines = play(seed, 60, disagreements)
    for (const line of lines) if (line.action) seen.add(line.action)
    expect(traceRefusal('replication.spock', 'played', lines)).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [
      'crash',
      'crash_replica',
      'fail_over',
      'link',
      'move_zone',
      'promote',
      'set_standby',
      'set_sync',
      'unlink',
    ].sort(),
  )
  // In every state the runs reached, the code accepts a move and changes what the model sees
  // exactly when the model's guard allows it.
  expect(Object.fromEntries(disagreements)).toEqual({})
}, 60_000)

// The six findings of the replication model, replayed with real calls.
const crash = (game: Game, id: string): Game => {
  for (let seed = 1; seed < 200; seed++) {
    const hit = forceIncident({ ...game, seed }, solveFlow(game), 'zone')
    const node = hit?.nodes.find((entry) => entry.id === id)
    if (hit && node && isDown(node)) return hit
  }
  throw new Error(`no Zone outage took ${id} down`)
}

const refused = (action: Actions.Action): boolean => Result.isFailure(action)

test('an asynchronous standby is charged its lag once', () => {
  let game = setup(1)
  game = must(Actions.setStandby(game, database(game).id, true, false))
  const hit = forceIncident(game, solveFlow(game), 'instance', 'database')!
  expect(isDown(database(hit))).toBe(true)
  expect(hit.data).toBeCloseTo(98, 6)
  expect(must(Actions.failOver(hit, database(hit).id)).data).toBeCloseTo(98, 6)
  expect(must(Actions.promoteReplica(hit, replica(hit).id)).data).toBeCloseTo(98, 6)
})

test('a standby turned on after the primary died has nothing to promote', () => {
  const game = crash(setup(1), 'database')
  const db = database(game).id
  expect(refused(Actions.setStandby(game, db, true, true))).toBe(true)
  expect(refused(Actions.failOver(game, db))).toBe(true)
})

test('what a copy held is fixed when the primary goes down', () => {
  const down = crash(setup(1), 'database')
  expect(refused(Actions.setSync(down, replica(down).id, true))).toBe(true)
  expect(must(Actions.promoteReplica(down, replica(down).id)).data).toBeCloseTo(98, 6)

  let game = setup(1)
  game = must(Actions.setStandby(game, database(game).id, true, true))
  const hit = forceIncident(game, solveFlow(game), 'instance', 'database')!
  expect(refused(Actions.setStandby(hit, database(hit).id, true, false))).toBe(true)
  expect(must(Actions.failOver(hit, database(hit).id)).data).toBeCloseTo(100, 6)
})

test('a Read Replica nothing links into cannot be promoted', () => {
  const game = setup(1)
  const unlinked = Actions.disconnect(game, database(game).id, replica(game).id)
  expect(refused(Actions.promoteReplica(unlinked, replica(unlinked).id))).toBe(true)
})

test('a Read Replica that is down cannot be promoted', () => {
  const game = crash(setup(1), replica(setup(1)).id)
  expect(refused(Actions.promoteReplica(game, replica(game).id))).toBe(true)
})

test('a Read Replica cannot be linked to a Database that is down', () => {
  const game = setup(1)
  const unlinked = Actions.disconnect(game, database(game).id, replica(game).id)
  const down = crash(unlinked, database(unlinked).id)
  expect(refused(Actions.connect(down, database(down).id, replica(down).id))).toBe(true)
  expect(refused(Actions.promoteReplica(down, replica(down).id))).toBe(true)
})
