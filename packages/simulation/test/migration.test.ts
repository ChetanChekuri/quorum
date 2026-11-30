import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import type { RuntimeId } from '../src/catalog.ts'
import { preseedGame } from '../src/company.ts'
import { migrationCost } from '../src/migration.ts'
import { setLbVariant } from '../src/components/lb.rule.ts'
import { solveFlow } from '../src/solve.ts'
import { step } from '../src/step.ts'
import { Migration, NEW_ENGINEER, type Game } from '../src/state.ts'
import { serviceOf, serviceOfKind } from '../src/team.ts'
import * as Work from '../src/work.ts'

const ok = <Value, Error>(result: Result.Result<Value, Error>): Value => Result.getOrThrow(result)

const fromIdle = (): Game => {
  const game: Game = {
    ...preseedGame(1),
    researched: [...preseedGame(1).researched, 'lang-go'],
    cash: 1e9,
    autopilot: false,
    cves: [],
    engineers: [{ ...NEW_ENGINEER, id: 'e1', team: 'core', language: 'php', hiredAt: 0 }],
  }
  expect(Migration.guards.Idle(serviceOf(game).migration)).toBe(true)
  return game
}

const drain = (game: Game): Readonly<{ game: Game; seen: ReadonlySet<string> }> => {
  const seen = new Set<string>()
  let next = game
  for (let index = 0; index < 12 && !Migration.guards.Idle(serviceOf(next).migration); index += 1) {
    const migration = serviceOf(next).migration
    seen.add(migration._tag)
    if (Migration.guards.Ready(migration)) next = ok(Work.shiftMigration(next))
    for (const item of next.backlog)
      if ((item.kind === 'migration' || item.ref === 'fix-bugs') && item.block._tag === 'Blocked')
        next = ok(Work.approveBlock(next, item.id))
    const working = next.backlog.find(
      (item) => item.kind === 'migration' || item.ref === 'fix-bugs',
    )
    if (working) next = ok(Work.prioritizeItem(next, working.id))
    next = step(next, 7_200).game
  }
  expect(Migration.guards.Idle(serviceOf(next).migration)).toBe(true)
  return { game: next, seen }
}

const migrate = (
  game: Game,
  nodeId: string,
  runtime: RuntimeId,
): Readonly<{ game: Game; seen: ReadonlySet<string> }> => {
  const started = ok(Work.changeStack(game, nodeId, { runtime }))
  expect(Migration.guards.Building(serviceOf(started).migration)).toBe(true)
  return drain(started)
}

const finish = (game: Game): ReadonlySet<string> => {
  const result = migrate(game, 'server', 'go')
  expect(result.game.nodes.find((node) => node.id === 'server')?.runtime).toBe('go')
  return result.seen
}

describe('a Stack migration', () => {
  test('runs from Idle through its four steps and back to Idle, and cancelling one does the same', () => {
    const game = fromIdle()
    const before = game.nodes.find((node) => node.id === 'server')?.runtime
    const started = ok(Work.changeStack(game, 'server', { runtime: 'go' }))
    const cancelled = ok(Work.cancelMigration(started))
    expect(Migration.guards.Idle(serviceOf(cancelled).migration)).toBe(true)
    expect(cancelled.nodes.find((node) => node.id === 'server')?.runtime).toBe(before)
    expect(Result.isFailure(Work.cancelMigration(cancelled))).toBe(true)

    expect([...finish(fromIdle())]).toEqual(
      expect.arrayContaining(['Building', 'Ready', 'Finishing']),
    )
  })
})

describe('Services with their own Stack', () => {
  const carved = () => {
    let game: Game = {
      ...fromIdle(),
      researched: [
        ...preseedGame(1).researched,
        'load-balancing',
        'service-carve-out',
        'lang-go',
        'lang-node',
        'l4-lb',
        'queues',
        'background-jobs',
        'fasthttp',
      ],
    }
    game = ok(Actions.place(game, 'lb', 0, 0))
    const lb = game.nodes.at(-1)!.id
    game = ok(Actions.place(game, 'server', 0, 200))
    const reads = game.nodes.at(-1)!.id
    game = Actions.disconnect(game, 'users', 'server')
    for (const [from, to] of [
      ['users', lb],
      [lb, 'server'],
      [lb, reads],
      [reads, 'database'],
    ] as const)
      game = ok(Actions.connect(game, from, to))
    const empty = game
    const setUp = (name: string) => {
      const created = ok(Work.createService(empty, { name, runtime: 'go', framework: 'none' }))
      const setup = created.backlog.find((entry) => entry.ref === 'setup')!
      const next = step(ok(Work.rushItem({ ...created, devHours: 1e6 }, setup.id)), 1).game
      const service = next.services.find((entry) => entry.name === name)!
      return { game: ok(Work.assignService(next, reads, service.id)), service: service.id }
    }
    const reading = setUp('Reads')
    game = ok(Work.splitService(reading.game, { kinds: ['read'], service: reading.service }))
    const item = game.backlog.find((entry) => entry.kind === 'split')!
    game = step(ok(Work.rushItem({ ...game, devHours: 1e6 }, item.id)), 1).game
    return { game, lb, reads, empty, setUp }
  }

  test('each Service that finishes its last step queues its own fix-bugs item', () => {
    const { game } = carved()
    const primary = serviceOf(game)
    const reads = serviceOfKind(game, 'read')
    expect(reads.id).not.toBe(primary.id)
    const lastStep = (from: RuntimeId, to: RuntimeId): Migration =>
      Migration.cases.Ready.make({
        runtime: to,
        framework: 'none',
        fromRuntime: from,
        fromFramework: 'none',
        total: 10,
        step: 3,
        bugs: false,
        scope: 'design',
      })
    const both = {
      ...game,
      services: game.services.map((service) =>
        service.id === primary.id
          ? { ...service, codebase: 10, migration: lastStep('php_fpm', 'go') }
          : service.id === reads.id
            ? { ...service, codebase: 10, migration: lastStep('go', 'php_fpm') }
            : service,
      ),
    }
    const shifted = ok(Work.shiftMigration(ok(Work.shiftMigration(both, primary.id)), reads.id))
    for (const id of [primary.id, reads.id]) {
      const service = shifted.services.find((entry) => entry.id === id)!
      expect(Migration.guards.Finishing(service.migration)).toBe(true)
      expect(shifted.backlog.some((item) => item.ref === 'fix-bugs' && item.service === id)).toBe(
        true,
      )
    }
  })

  test('a new Service starts empty on its own Stack and runs only after its setup', () => {
    const { empty, reads } = carved()
    const created = ok(
      Work.createService(empty, { name: 'Search', runtime: 'go', framework: 'none' }),
    )
    const service = created.services.at(-1)!
    expect(service.codebase).toBe(0)
    expect(service.features).toEqual([])
    const setup = created.backlog.find((entry) => entry.ref === 'setup')!
    expect(setup.service).toBe(service.id)
    expect(Result.isFailure(Work.assignService(created, reads, service.id))).toBe(true)
    const ready = step(ok(Work.rushItem({ ...created, devHours: 1e6 }, setup.id)), 1).game
    expect(empty.nodes.find((node) => node.id === reads)?.runtime).not.toBe('go')
    const running = ok(Work.assignService(ready, reads, service.id))
    expect(running.nodes.find((node) => node.id === reads)?.runtime).toBe('go')
    expect(serviceOfKind(running, 'read').id).toBe(serviceOf(running).id)
  })

  test('another runtime for the same code restarts one App Server and costs no Dev Hours', () => {
    const { game } = carved()
    const server = game.nodes.find((node) => node.id === 'server')!
    expect(server.runtime).toBe('php_fpm')
    const switched = ok(Work.changeStack(game, 'server', { runtime: 'mod_php' }))
    expect(switched.nodes.find((node) => node.id === 'server')?.runtime).toBe('mod_php')
    expect(Migration.guards.Idle(serviceOf(switched).migration)).toBe(true)
    expect(switched.backlog).toEqual(game.backlog)
    expect(switched.devHours).toBe(game.devHours)
  })

  test("a Worker takes its Service's language and framework and picks only a runtime variant", () => {
    const { game } = carved()
    const reads = serviceOfKind(game, 'read')
    const placed = ok(Actions.place(game, 'worker', 600, 100))
    const worker = placed.nodes.at(-1)!.id
    const assigned = ok(Work.assignService(placed, worker, reads.id))
    expect(assigned.nodes.find((node) => node.id === worker)?.runtime).toBe('go')
    expect(Migration.guards.Idle(serviceOf(assigned).migration)).toBe(true)

    // Another runtime in the same language applies at once, with no migration.
    const variant = ok(Work.changeStack(assigned, worker, { runtime: 'fasthttp' }))
    expect(variant.nodes.find((node) => node.id === worker)?.runtime).toBe('fasthttp')
    expect(Migration.guards.Idle(reads.migration)).toBe(true)
    expect(variant.backlog).toEqual(assigned.backlog)

    // Another language or framework is the Service's to change, not the Worker's.
    expect(Result.isFailure(Work.changeStack(assigned, worker, { runtime: 'node' }))).toBe(true)
    expect(Result.isFailure(Work.changeStack(assigned, worker, { framework: 'laravel' }))).toBe(
      true,
    )
  })

  test("a Service migration moves its Workers and leaves other Services' Workers alone", () => {
    const { game } = carved()
    const reads = serviceOfKind(game, 'read')
    const placed = ok(
      Actions.place(ok(Actions.place(game, 'worker', 600, 100)), 'worker', 600, 200),
    )
    const [mine, theirs] = placed.nodes.filter((node) => node.type === 'worker')
    const assigned = ok(Work.assignService(placed, mine!.id, reads.id))
    const empty = {
      ...assigned,
      services: assigned.services.map((service) =>
        service.id === reads.id ? { ...service, codebase: 0 } : service,
      ),
    }
    const moved = ok(
      Work.changeServiceStack(empty, reads.id, { runtime: 'node', framework: 'none' }),
    )
    expect(moved.nodes.find((node) => node.id === mine!.id)?.runtime).toBe('node')
    expect(moved.nodes.find((node) => node.id === theirs!.id)?.runtime).toBe(
      empty.nodes.find((node) => node.id === theirs!.id)?.runtime,
    )
  })

  test('a new App Server serves nothing until it runs a Service', () => {
    const { empty, lb, reads } = carved()
    expect(empty.nodes.find((node) => node.id === reads)?.serviceId).toBeNull()
    const flow = solveFlow(ok(setLbVariant(empty, lb, 'l4')))
    expect(flow.nodes[reads]?.inbound ?? 0).toBe(0)
    expect(flow.errors.misrouted).toBe(0)
  })

  test('an L7 balancer routes each kind to its Service, and an L4 one misroutes', () => {
    const { game, lb, reads } = carved()
    expect(serviceOfKind(game, 'read').name).toBe('Reads')
    const l7 = solveFlow(game)
    expect(l7.errors.misrouted).toBe(0)
    expect(l7.nodes[reads]?.inbound).toBeCloseTo(l7.kinds.read?.rate ?? -1, 6)
    const l4 = solveFlow(ok(setLbVariant(game, lb, 'l4')))
    expect(l4.errors.misrouted).toBeGreaterThan(0)
    expect(l4.kinds.read?.success ?? 1).toBeLessThan(0.95)
  })

  test('one carve-out moves every chosen kind into the new Service', () => {
    const { setUp } = carved()
    const data = setUp('Data')
    const request = { kinds: ['read', 'write'] as const, service: data.service }
    const empty = data.game
    let game = ok(Work.splitService(empty, request))
    const items = game.backlog.filter((entry) => entry.kind === 'split')
    expect(new Set(items.map((item) => item.target))).toEqual(new Set(['read', 'write']))
    expect(items).toHaveLength(2)
    expect(items.reduce((sum, item) => sum + item.cost, 0)).toBeCloseTo(
      Work.splitCost(empty, request),
      6,
    )
    game = { ...game, devHours: 1e6 }
    for (const item of items) game = ok(Work.rushItem(game, item.id))
    game = step(game, 1).game
    expect(serviceOfKind(game, 'read').name).toBe('Data')
    expect(serviceOfKind(game, 'write').name).toBe('Data')
  })

  test('a Stack change migrates one Service and costs only its codebase', () => {
    const { game, reads } = carved()
    const reading = serviceOfKind(game, 'read')
    const started = ok(Work.changeStack(game, reads, { runtime: 'node' }))
    const migration = started.services.find((entry) => entry.id === reading.id)!.migration
    if (Migration.guards.Idle(migration)) throw new Error('No migration.')
    expect(Migration.guards.Idle(serviceOf(started).migration)).toBe(true)
    expect(migration.total).toBeLessThan(
      migrationCost(
        game,
        { runtime: 'node', framework: 'none' },
        undefined,
        'design',
        serviceOf(game),
      ),
    )
    let next = started
    for (let index = 0; index < 12; index += 1) {
      const service = next.services.find((entry) => entry.id === reading.id)!
      if (Migration.guards.Idle(service.migration)) break
      if (Migration.guards.Ready(service.migration))
        next = ok(Work.shiftMigration(next, reading.id))
      next = { ...next, devHours: 1e6 }
      for (const item of next.backlog) next = ok(Work.rushItem(next, item.id))
      next = step(next, 60).game
    }
    expect(next.nodes.find((node) => node.id === reads)?.runtime).toBe('node')
    expect(next.nodes.find((node) => node.id === 'server')?.runtime).toBe('php_fpm')
    expect(next.services.find((entry) => entry.id === reading.id)?.stack?.runtime).toBe('node')
  })
})
