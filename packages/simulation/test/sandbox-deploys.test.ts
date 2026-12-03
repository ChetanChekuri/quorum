import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { activeIncident } from '../src/state.ts'
import type { Game } from '../src/state.ts'
import { rollback } from '../src/work.ts'
import { idle, LONG, ok, passesInTime, play, type React } from './sandbox-kit.ts'

const answer =
  (kind: string, act: (game: Game, nodeId: string | null) => Actions.Action): React =>
  (game) => {
    const incident = activeIncident(game)
    if (incident?.kind !== kind || incident.remaining <= 0) return game
    const done = act(game, incident.nodeId)
    return Result.isSuccess(done) ? done.success : game
  }

const restartTarget = (kind: string): React =>
  answer(kind, (game, id) => Actions.restart(game, id ?? ''))
const restartOther = (kind: string): React =>
  answer(kind, (game, id) =>
    Actions.restart(game, game.nodes.find((n) => n.type === 'server' && n.id !== id)?.id ?? ''),
  )

const servers = (game: Game) => game.nodes.filter((n) => n.type === 'server')

describe('deploys, code and runtimes', () => {
  test('Bad Deploy: roll back or deploy in small steps', () => {
    const rolled = answer('bad-deploy', (game) => rollback(game))
    passesInTime(play('bad-deploy', idle, LONG, rolled), 2)
    const strategy =
      (name: 'canary' | 'blue-green' | 'rolling'): ((g: Game) => Game) =>
      (game) =>
        ok(Actions.setDeployStrategy(game, 'ci', name))
    passesInTime(
      play('bad-deploy', (game) => strategy('canary')(game), LONG),
      2,
    )
    expect(play('bad-deploy', idle, LONG).objective).toBe(1)
    expect(play('bad-deploy', strategy('rolling'), LONG).objective).toBe(1)
    const bigger: typeof idle = (game) => ok(Actions.resize(game, 'server1', 1))
    expect(play('bad-deploy', bigger, LONG).objective).toBe(1)
  }, 120_000)

  test('Latency Regression: a faster runtime leaves room for 150 ms', () => {
    const go: typeof idle = (game) =>
      servers(game).reduce((next, s) => ok(Actions.setRuntime(next, s.id, 'go')), game)
    passesInTime(play('latency-regression', go, LONG), 2)
    expect(play('latency-regression', idle, LONG).objective).toBe(1)
    const bigger: typeof idle = (game) =>
      servers(game).reduce((next, s) => ok(Actions.resize(next, s.id, 1)), game)
    expect(play('latency-regression', bigger, LONG).objective).toBe(1)
  }, 120_000)

  for (const id of ['stale-opcache', 'bun-compat', 'gevent-compat'] as const)
    test(`${id}: restart the server that runs the bad code`, () => {
      passesInTime(play(id, idle, LONG, restartTarget(id)), 2)
      expect(play(id, idle, LONG).objective).toBe(1)
      expect(play(id, idle, LONG, restartOther(id)).objective).toBe(1)
    }, 120_000)

  test('Stale OPcache: restarting the only server is an outage', () => {
    const single: typeof idle = (game) => Actions.disconnect(game, 'lb', 'server2')
    const run = play('stale-opcache', single, LONG, restartTarget('stale-opcache'))
    expect(run.objective).toBe(1)
  }, 120_000)

  test('Bad Config Push: roll the config back', () => {
    const back = answer('config', (game) => Actions.rollBackConfig(game))
    passesInTime(play('config', idle, LONG, back), 2)
    expect(play('config', idle, LONG).objective).toBe(1)
    const bigger: typeof idle = (game) => ok(Actions.resize(game, 'server1', 1))
    expect(play('config', bigger, LONG).objective).toBe(1)
  }, 120_000)

  test('Supply Chain: pin the package and redeploy', () => {
    const pin = answer('supply-chain', (game) => Actions.pinAndRedeploy(game))
    passesInTime(play('supply-chain', idle, LONG, pin), 2)
    expect(play('supply-chain', idle, LONG).objective).toBe(1)
    const bigger: typeof idle = (game) => ok(Actions.resize(game, 'server1', 1))
    expect(play('supply-chain', bigger, LONG).objective).toBe(1)
  }, 120_000)

  test('JVM Warmup: slow start lets a cold copy take traffic gradually', () => {
    const slow: typeof idle = (game) => ok(Actions.setSlowStart(game, 'lb', true))
    passesInTime(play('jvm-warmup', slow, LONG), 2)
    expect(play('jvm-warmup', idle, LONG).objective).toBe(1)
  }, 120_000)
})
