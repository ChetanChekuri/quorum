import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { activeIncident } from '../src/state.ts'
import type { Game } from '../src/state.ts'
import { LONG, idle, lastId, ok, passesInTime, play, type Plan, type React } from './sandbox-kit.ts'

const first =
  (apply: (game: Game) => Game): Plan =>
  (game, passed) =>
    passed > 0 ? game : apply(game)

const bigger = (game: Game, id: string): Game =>
  ok(Actions.resize(ok(Actions.resize(game, id, 1)), id, 1))
const biggerServers = first((game) => ['server1', 'server2'].reduce(bigger, game))

const autoscale =
  (servers: ReadonlyArray<string>, day: number, night = day): Plan =>
  (game, passed) => {
    if (passed === 2 && night !== day) {
      return game.nodes
        .filter((entry) => entry.type === 'autoscaler')
        .reduce(
          (next, entry) => ok(Actions.setAutoscaler(next, entry.id, { minCopies: night })),
          game,
        )
    }
    if (passed > 0) return game
    return servers.reduce((next, server) => {
      const placed = ok(Actions.place(next, 'autoscaler', 600, 80))
      const id = lastId(placed)
      return ok(
        Actions.setAutoscaler(ok(Actions.connect(placed, server, id)), id, { minCopies: day }),
      )
    }, game)
  }

describe('the capacity Sandboxes', () => {
  test('Deadline Day: an Autoscaler takes the surge and gives it back; fixed size or spare copies fail', () => {
    passesInTime(play('deadline-day', autoscale(['server1'], 1), LONG), 3)
    passesInTime(play('deadline-day', autoscale(['server1'], 2, 1), LONG), 3)
    expect(play('deadline-day', idle, LONG).objective).toBe(1)
    expect(
      play(
        'deadline-day',
        first((game) => bigger(game, 'server1')),
        LONG,
      ).objective,
    ).toBe(2)
    expect(play('deadline-day', autoscale(['server1'], 2), LONG).objective).toBe(2)
  }, 120_000)

  test('Premiere Spike: a CDN answers the video; bigger servers pass the surge but break the Burn cap', () => {
    const cdn: Plan = first((game) => {
      const placed = ok(Actions.place(game, 'cdn', 200, 280))
      const id = lastId(placed)
      const routed = ok(Actions.connect(Actions.disconnect(placed, 'users', 'lb'), 'users', id))
      return ok(Actions.connect(routed, id, 'lb'))
    })
    passesInTime(play('premiere-spike', cdn, LONG), 2)
    expect(play('premiere-spike', idle, LONG).objective).toBe(1)
    expect(play('premiere-spike', biggerServers, LONG).objective).toBe(1)
  }, 120_000)

  test('Launch Day: a faster Hub runtime or a clustered, larger Hub; size alone does not help', () => {
    passesInTime(
      play(
        'launch-day',
        first((game) => ok(Actions.setRuntime(game, 'hub', 'go'))),
        LONG,
      ),
      2,
    )
    const clustered = first((game) =>
      bigger(ok(Actions.setHubOptions(game, 'hub', { clustering: true })), 'hub'),
    )
    passesInTime(play('launch-day', clustered, LONG), 2)
    expect(play('launch-day', idle, LONG).objective).toBe(1)
    expect(
      play(
        'launch-day',
        first((game) => bigger(game, 'hub')),
        LONG,
      ).objective,
    ).toBe(1)
  }, 120_000)

  test('Flash Sale: Autoscalers cover the checkouts and shrink after; fixed capacity fails', () => {
    const servers = ['server1', 'server2']
    passesInTime(play('flash-sale', autoscale(servers, 1), LONG), 3)
    passesInTime(play('flash-sale', autoscale(servers, 3, 1), LONG), 3)
    expect(play('flash-sale', idle, LONG).objective).toBe(1)
    expect(play('flash-sale', autoscale(servers, 3), LONG).objective).toBe(2)
    expect(play('flash-sale', biggerServers, LONG).objective).toBe(2)
  }, 120_000)

  test('Runaway Bill: a lower Autoscaler ceiling, or no Autoscaler, holds the Burn', () => {
    const ceiling = (max: number): Plan =>
      first((game) => ok(Actions.setAutoscaler(game, 'scaler', { maxCopies: max })))
    passesInTime(play('runaway-bill', ceiling(4), LONG), 2)
    passesInTime(
      play(
        'runaway-bill',
        first((game) => Actions.disconnect(game, 'server1', 'scaler')),
        LONG,
      ),
      2,
    )
    expect(play('runaway-bill', idle, LONG).objective).toBe(1)
    expect(play('runaway-bill', ceiling(8), LONG).objective).toBe(1)
  }, 120_000)

  test('Reconnect Storm: jitter or throttled connects spread the wave; a bigger or clustered Hub does not', () => {
    const throttle: React = (game) => {
      const incident = activeIncident(game)
      return incident?.kind === 'reconnect' && incident.throttled !== true
        ? ok(Actions.throttleConnects(game, 'hub'))
        : game
    }
    passesInTime(
      play(
        'reconnect',
        first((game) => ok(Actions.setHubOptions(game, 'hub', { backoff: true }))),
        LONG,
      ),
      2,
    )
    passesInTime(play('reconnect', idle, LONG, throttle), 2)
    expect(play('reconnect', idle, LONG).objective).toBe(1)
    const clustered = first((game) => ok(Actions.setHubOptions(game, 'hub', { clustering: true })))
    expect(play('reconnect', clustered, LONG).objective).toBe(1)
  }, 120_000)

  test('Memory Leak: recycling the leaking process saves it; a restart, a spare server or size does not', () => {
    const target = (game: Game) =>
      game.nodes.find((entry) => entry.id === activeIncident(game)?.nodeId)
    const recycle: React = (game) => {
      const node = target(game)
      return activeIncident(game)?.kind === 'leak' && node && !node.recycle
        ? ok(Actions.setRecycle(game, node.id, true))
        : game
    }
    const restart: React = (game) => {
      const node = target(game)
      return activeIncident(game)?.kind === 'leak' &&
        node &&
        node.leak > 0 &&
        node.life._tag === 'Running'
        ? ok(Actions.restart(game, node.id))
        : game
    }
    passesInTime(play('leak', idle, LONG, recycle), 2)
    expect(play('leak', idle, LONG).objective).toBe(1)
    expect(play('leak', idle, LONG, restart).objective).toBe(1)
    const spare = first((game) => {
      let next = ok(Actions.place(game, 'server', 600, 520))
      const id = lastId(next)
      next = ok(Actions.connect(ok(Actions.setRuntime(next, id, 'node')), 'lb', id))
      for (const data of ['database', 'storage', 'psp']) next = ok(Actions.connect(next, id, data))
      return bigger(next, id)
    })
    expect(play('leak', spare, LONG).objective).toBe(1)
    expect(play('leak', biggerServers, LONG).objective).toBe(1)
  }, 120_000)

  test('Spot Reclaim: an on-demand server beside the Spot one covers the reclaim; a bigger Spot server does not', () => {
    const mixed = first((game) => {
      let next = ok(Actions.place(game, 'server', 600, 520))
      const id = lastId(next)
      next = ok(Actions.connect(next, 'lb', id))
      for (const data of ['database', 'storage', 'psp']) next = ok(Actions.connect(next, id, data))
      return bigger(next, id)
    })
    passesInTime(play('spot-reclaim', mixed, LONG), 2)
    expect(play('spot-reclaim', idle, LONG).objective).toBe(1)
    expect(
      play(
        'spot-reclaim',
        first((game) => bigger(game, 'server1')),
        LONG,
      ).objective,
    ).toBe(1)
  }, 120_000)

  test('MTU Mismatch: clamping the packet size ends the loss; capacity and idling do not', () => {
    const clamp: React = (game) =>
      activeIncident(game)?.kind === 'mtu' ? ok(Actions.clampPacketSize(game)) : game
    passesInTime(play('mtu', idle, LONG, clamp), 2)
    expect(play('mtu', idle, LONG).objective).toBe(1)
    expect(play('mtu', biggerServers, LONG).objective).toBe(1)
    const retried = first((game) =>
      ['server1', 'server2'].reduce(
        (next, id) =>
          ok(
            Actions.setLinkPolicy(next, id, 'storage', {
              timeout: 5,
              retries: 'naive',
              breaker: false,
            }),
          ),
        game,
      ),
    )
    expect(play('mtu', retried, LONG).objective).toBe(1)
  }, 120_000)
})
