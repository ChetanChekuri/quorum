import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import type { Game } from '../src/state.ts'
import { activeIncident } from '../src/state.ts'
import { LONG, idle, lastId, ok, passesInTime, play, type Plan } from './sandbox-kit.ts'

const onServers = (game: Game, change: (game: Game, id: string) => Game): Game =>
  game.nodes
    .filter((node) => node.type === 'server')
    .reduce((current, server) => change(current, server.id), game)

const afterIncident =
  (answer: (game: Game) => Game) =>
  (game: Game): Game =>
    activeIncident(game) === null ? game : answer(game)

const freshCluster = (game: Game): Game => {
  if (game.nodes.filter((node) => node.type === 'cluster').length > 1) return game
  const placed = ok(Actions.place(game, 'cluster', 600, 760))
  const id = lastId(placed)
  return onServers(placed, (current, server) =>
    ok(Actions.connect(Actions.disconnect(current, server, 'k8s'), server, id)),
  )
}

const regionServer = (game: Game, region: 'eu' | 'apac'): Game => {
  let next = ok(Actions.place(ok(Actions.openRegion(game, region)), 'server', 600, 300, region))
  const id = lastId(next)
  next = {
    ...next,
    nodes: next.nodes.map((node) => (node.id === id ? { ...node, size: 3, runtime: 'go' } : node)),
  }
  for (const to of ['wide', 'storage', 'psp']) next = ok(Actions.connect(next, id, to))
  return ok(Actions.connect(next, `users-${region}`, id))
}

const secondRegion: Plan = (game, passed) =>
  passed === 0 ? ok(Actions.setSpread(regionServer(game, 'eu'), 'wide', true)) : game

const withoutData: Plan = (game, passed) => (passed === 0 ? regionServer(game, 'eu') : game)

const bigger: Plan = (game, passed) =>
  passed === 0 ? onServers(game, (current, id) => ok(Actions.resize(current, id, 1))) : game

describe('platform and third-party Sandboxes', { timeout: 120_000 }, () => {
  test('Payment Outage: switching provider passes; idle and a bigger Payment Provider do not', () => {
    const switchNow = (game: Game) => ok(Actions.setProvider(game, 'second'))
    passesInTime(play('psp-outage', idle, LONG, afterIncident(switchNow)), 2)
    const before: Plan = (game, passed) => (passed === 0 ? switchNow(game) : game)
    passesInTime(play('psp-outage', before, LONG), 2)
    expect(play('psp-outage', idle, LONG).objective).toBe(1)
    const resized: Plan = (game, passed) =>
      passed === 0 ? ok(Actions.resize(game, 'psp', 1)) : game
    expect(play('psp-outage', resized, LONG).objective).toBe(1)
  })

  test('Double Charge: no retries or a 30 s timeout pass; a 5 s timeout, backoff and bigger servers do not', () => {
    const policy = (change: Parameters<typeof Actions.setLinkPolicy>[3]) => (game: Game) =>
      onServers(game, (current, id) => ok(Actions.setLinkPolicy(current, id, 'psp', change)))
    const patient: Plan = (game, passed) => (passed === 0 ? policy({ timeout: 30 })(game) : game)
    passesInTime(play('double-charge', patient, LONG), 2)
    const short: Plan = (game, passed) => (passed === 0 ? policy({ timeout: 5 })(game) : game)
    expect(play('double-charge', short, LONG).objective).toBe(1)
    passesInTime(play('double-charge', idle, LONG, afterIncident(policy({ retries: 'none' }))), 2)
    expect(play('double-charge', idle, LONG).objective).toBe(1)
    const backoff: Plan = (game, passed) =>
      passed === 0 ? policy({ retries: 'backoff' })(game) : game
    expect(play('double-charge', backoff, LONG).objective).toBe(1)
    expect(play('double-charge', bigger, LONG).objective).toBe(1)
  })

  test('GPU Shortage: an LLM API fallback or a second GPU Node pass; a bigger GPU Node does not', () => {
    const fallback: Plan = (game, passed) => {
      if (passed !== 0) return game
      const placed = ok(Actions.place(game, 'llm', 1_200, 400))
      const id = lastId(placed)
      return onServers(placed, (current, server) => ok(Actions.connect(current, server, id)))
    }
    passesInTime(play('gpu-shortage', fallback, LONG), 2)
    const spare: Plan = (game, passed) => {
      if (passed !== 0) return game
      const placed = ok(Actions.place(game, 'gpu', 1_200, 300))
      const id = lastId(placed)
      let sized = placed
      for (let step = 0; step < 3; step += 1) sized = ok(Actions.resize(sized, id, 1))
      sized = {
        ...sized,
        nodes: sized.nodes.map((node) => (node.id === id ? { ...node, gpu: 'a100' } : node)),
      }
      return onServers(sized, (current, server) => ok(Actions.connect(current, server, id)))
    }
    passesInTime(play('gpu-shortage', spare, LONG), 2)
    expect(play('gpu-shortage', idle, LONG).objective).toBe(1)
    const larger: Plan = (game, passed) =>
      passed === 0 ? ok(Actions.resize(game, 'gpu1', 1)) : game
    expect(play('gpu-shortage', larger, LONG).objective).toBe(1)
  })

  test('Forced Upgrade: a fresh Cluster or leaving the Cluster pass; idle and bigger servers do not', () => {
    passesInTime(play('cluster-upgrade', idle, LONG, afterIncident(freshCluster)), 2)
    const leave = (game: Game) =>
      onServers(game, (current, id) => Actions.disconnect(current, id, 'k8s'))
    passesInTime(play('cluster-upgrade', idle, LONG, afterIncident(leave)), 2)
    expect(play('cluster-upgrade', idle, LONG).objective).toBe(1)
    expect(play('cluster-upgrade', bigger, LONG).objective).toBe(1)
  })

  test('Region Outage: a second region with spread data passes; no spread and bigger servers do not', () => {
    passesInTime(play('region', secondRegion, LONG), 2)
    expect(play('region', idle, LONG).objective).toBe(1)
    expect(play('region', withoutData, LONG).objective).toBe(1)
    expect(play('region', bigger, LONG).objective).toBe(1)
  })

  test('Gone From the Internet: rolling back the routes passes; idle and bigger servers do not', () => {
    const rollBack = (game: Game) => ok(Actions.rollBackRoutes(game))
    passesInTime(play('bgp', idle, LONG, afterIncident(rollBack)), 2)
    expect(play('bgp', idle, LONG).objective).toBe(1)
    expect(play('bgp', bigger, LONG).objective).toBe(1)
  })

  test('DR Drill: a second region with spread data passes the drill; one region fails it', () => {
    const drill = (game: Game): Game =>
      game.time >= 125 && game.drill._tag === 'Idle' && activeIncident(game) === null
        ? ok(Actions.runDrill(game))
        : game
    passesInTime(play('dr-drill', secondRegion, LONG, drill), 2)
    expect(play('dr-drill', idle, LONG).objective).toBe(1)
    expect(play('dr-drill', idle, LONG, drill).objective).toBe(1)
    expect(play('dr-drill', withoutData, LONG, drill).objective).toBe(1)
  })

  test('Leap Second: restarting the clocks passes; idle and bigger servers do not', () => {
    const restart = (game: Game) => ok(Actions.restartClocks(game))
    passesInTime(play('leap-second', idle, LONG, afterIncident(restart)), 2)
    expect(play('leap-second', idle, LONG).objective).toBe(1)
    expect(play('leap-second', bigger, LONG).objective).toBe(1)
  })

  test('Operator Typo: rebuilding the Database passes; idle and bigger servers do not', () => {
    const rebuild = (game: Game): Game => {
      if (game.nodes.filter((node) => node.type === 'database').length > 1) return game
      let placed = ok(Actions.place(game, 'database', 880, 100))
      const id = lastId(placed)
      for (let size = 0; size < 3; size += 1) placed = ok(Actions.resize(placed, id, 1))
      return onServers(placed, (current, server) =>
        ok(Actions.connect(Actions.disconnect(current, server, 'database'), server, id)),
      )
    }
    passesInTime(play('operator-typo', idle, LONG, afterIncident(rebuild)), 2)
    expect(play('operator-typo', idle, LONG).objective).toBe(1)
    expect(play('operator-typo', bigger, LONG).objective).toBe(1)
  })
})
