import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import type { IncidentId } from '../src/catalog.ts'
import type { Game } from '../src/state.ts'
import { activeIncident } from '../src/state.ts'
import { LONG, ok, idle, lastId, play, type Plan, type React } from './sandbox-kit.ts'

/* Two objectives: 90 s of steady state, then 120 s held. A Design that survives the incident
   counts those 120 s straight through. An incident that waits for an answer restarts the count
   once it fires, 20 s in, so an answered one takes 20 s longer. */
const SURVIVED_SECONDS = 90 + 120
const ANSWERED_SECONDS = 90 + 20 + 120

const passes = (
  run: Readonly<{ objective: number; elapsed: number }>,
  minimum = SURVIVED_SECONDS,
) => {
  expect(run.objective).toBe(2)
  expect(run.elapsed).toBeGreaterThanOrEqual(minimum)
  expect(run.elapsed).toBeLessThanOrEqual(420)
}

const answers =
  (kind: IncidentId, answer: (game: Game) => Game): React =>
  (game) =>
    activeIncident(game)?.kind === kind ? answer(game) : game

const atStart =
  (change: (game: Game) => Game): Plan =>
  (game, passed) =>
    passed === 0 ? change(game) : game

const biggerDatabase = atStart((game) => ok(Actions.resize(game, 'database', 1)))
const biggerServers = atStart((game) =>
  ok(Actions.resize(ok(Actions.resize(game, 'server1', 1)), 'server2', 1)),
)
const cacheInFront = atStart((game) => {
  const placed = ok(Actions.place(game, 'cache', 880, 120))
  const cache = lastId(placed)
  let next = placed
  for (const server of ['server1', 'server2']) {
    next = ok(Actions.connect(Actions.disconnect(next, server, 'database'), server, cache))
  }
  return ok(Actions.connect(next, cache, 'database'))
})

describe('disk-full', () => {
  const expand = answers('disk-full', (game) => ok(Actions.expandVolume(game)))
  test('an unanswered full disk never ends', () => {
    expect(play('disk-full', idle, LONG).objective).toBe(1)
  })
  test('expanding the volume brings writes back', () => {
    passes(play('disk-full', idle, LONG, expand), ANSWERED_SECONDS)
  })
  test('restarting the Database does not free the disk', () => {
    const restart = answers('disk-full', (game) => ok(Actions.restart(game, 'database')))
    expect(play('disk-full', idle, LONG, restart).objective).toBe(1)
  })
  test('more servers do not help', () => {
    expect(play('disk-full', biggerServers, LONG).objective).toBe(1)
  })
})

describe('migration-lock', () => {
  test('an unanswered migration never ends', () => {
    expect(play('migration-lock', idle, LONG).objective).toBe(1)
  })
  test('cancelling the migration brings writes back', () => {
    const cancel = answers('migration-lock', (game) => ok(Actions.cancelMigration(game)))
    passes(play('migration-lock', idle, LONG, cancel), ANSWERED_SECONDS)
  })
  test('a bigger Database waits behind the same lock', () => {
    expect(play('migration-lock', biggerDatabase, LONG).objective).toBe(1)
  })
})

describe('accidental-delete', () => {
  const restore = answers('accidental-delete', (game) => ok(Actions.restoreBackup(game)))
  const backedUp = (backup: 'nightly' | 'pitr') =>
    atStart((game) => ok(Actions.setBackup(game, 'database', backup)))
  test('nothing restores the table by itself', () => {
    expect(play('accidental-delete', idle, LONG).objective).toBe(1)
  })
  test.each(['nightly', 'pitr'] as const)('a %s backup restores it', (backup) => {
    passes(play('accidental-delete', backedUp(backup), LONG, restore), ANSWERED_SECONDS)
  })
  test('restoring without a backup loses customers', () => {
    const run = play('accidental-delete', idle, LONG, restore)
    expect(run.objective).toBe(1)
    expect(run.game.users).toBeLessThan(3_000 * 0.95)
  })
  test('a backup that nobody restores does not help', () => {
    expect(play('accidental-delete', backedUp('nightly'), LONG).objective).toBe(1)
  })
})

describe('table-bloat', () => {
  test('the idle design cannot carry the dead rows', () => {
    expect(play('table-bloat', idle, LONG).objective).toBe(1)
  })
  test('a bigger Database absorbs the extra CPU', () => {
    passes(play('table-bloat', biggerDatabase, LONG))
  })
  test('more servers do not help the Database', () => {
    expect(play('table-bloat', biggerServers, LONG).objective).toBe(1)
  })
  test('a Cache in front does not help writes', () => {
    expect(play('table-bloat', cacheInFront, LONG).objective).toBe(1)
  })
})

describe('stale-read', () => {
  const ttl = (seconds: number) => atStart((game) => ok(Actions.setTtl(game, 'cache', seconds)))
  test('the idle Cache serves old rows', () => {
    expect(play('stale-read', idle, LONG).objective).toBe(1)
  })
  test('a short TTL passes', () => {
    passes(play('stale-read', ttl(10), LONG))
  })
  test('a write-through Cache passes', () => {
    const through = atStart((game) => ok(Actions.setCacheStrategy(game, 'cache', 'write-through')))
    passes(play('stale-read', through, LONG))
  })
  test('a one-hour TTL is stale even before the incident', () => {
    expect(play('stale-read', ttl(3_600), LONG).objective).toBe(0)
  })
  test('a bigger Database does not make reads fresher', () => {
    expect(play('stale-read', biggerDatabase, LONG).objective).toBe(1)
  })
})

describe('hot-shard', () => {
  test('the idle Database queues behind the big tenant', () => {
    expect(play('hot-shard', idle, LONG).objective).toBe(1)
  })
  test('a bigger Database passes', () => {
    passes(play('hot-shard', biggerDatabase, LONG))
  })
  test('a Cache in front of the Database passes', () => {
    passes(play('hot-shard', cacheInFront, LONG))
  })
  test('more servers do not help the Database', () => {
    expect(play('hot-shard', biggerServers, LONG).objective).toBe(1)
  })
})

describe('partition', () => {
  test('an unanswered partition never ends', () => {
    expect(play('partition', idle, LONG).objective).toBe(1)
  })
  test('fencing the old leader passes', () => {
    const fence = answers('partition', (game) => ok(Actions.fenceLeader(game)))
    passes(play('partition', idle, LONG, fence), ANSWERED_SECONDS)
  })
  test('moving the Database next to the servers passes', () => {
    passes(
      play(
        'partition',
        atStart((game) => ok(Actions.setRegion(game, 'database', 'na'))),
        LONG,
      ),
    )
  })
  test('more servers do not help', () => {
    expect(play('partition', biggerServers, LONG).objective).toBe(1)
  })
})

describe('split-brain', () => {
  test('an unanswered split never rejoins', () => {
    expect(play('split-brain', idle, LONG).objective).toBe(1)
  })
  test('restarting the Realtime Hub rejoins the cluster', () => {
    const rejoin = answers('split-brain', (game) => ok(Actions.restart(game, 'hub')))
    passes(play('split-brain', idle, LONG, rejoin), ANSWERED_SECONDS)
  })
  test('restarting an unrelated server does not', () => {
    const wrong = answers('split-brain', (game) => ok(Actions.restart(game, 'server1')))
    expect(play('split-brain', idle, LONG, wrong).objective).toBe(1)
  })
})
