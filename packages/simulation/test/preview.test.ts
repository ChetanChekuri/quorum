import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import { resize, setRuntime, type Action } from '../src/actions.ts'
import { preseedGame } from '../src/company.ts'
import { previewOf, whatIfsOf, type Preview } from '../src/preview.ts'
import { solveFlow } from '../src/solve.ts'
import type { Game } from '../src/state.ts'
import { step } from '../src/step.ts'

const loaded = (): Game => ({
  ...preseedGame(),
  features: { 'password-login': { _tag: 'Live', rollout: 1, adoption: 1, lift: null } },
  users: 6_000,
  cash: 1e6,
  researched: [...preseedGame().researched, 'lang-node', 'node-cluster'],
  nextIncidentAt: Number.MAX_SAFE_INTEGER,
})

const settled = (game: Game, seconds = 60) => {
  let current = game
  for (let elapsed = 0; elapsed < seconds; elapsed += 1)
    current = { ...step(current, 1).game, users: game.users }
  return solveFlow(current)
}

const success = (action: Action): Game => {
  if (Result.isFailure(action)) throw new Error(JSON.stringify(action.failure))
  return action.success
}

const preview = (game: Game, key: string, apply: (game: Game) => Action): Preview => {
  const result = previewOf(game, key, apply)
  if (Result.isFailure(result)) throw new Error(JSON.stringify(result.failure))
  return result.success
}

const within = (actual: number, expected: number, share: number) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * share)

describe('the Tradeoff preview', () => {
  const cases: ReadonlyArray<readonly [string, (game: Game) => Action]> = [
    ['PHP-FPM to Node.js cluster', (game) => setRuntime(game, 'server', 'node_cluster')],
    ['a resize to medium', (game) => resize(game, 'server', 1)],
  ]

  for (const [name, apply] of cases)
    test(`${name}: the revenue delta is within 15% of the settled delta`, () => {
      const game = loaded()
      const predicted = preview(game, name, apply)
      const base = settled(game)
      const after = settled(success(apply(game)))
      const delta = after.revenue - base.revenue
      expect(Math.abs(delta)).toBeGreaterThan(1)
      within(predicted.after.revenue - predicted.before.revenue, delta, 0.15)
    })

  test('PHP-FPM to Node.js cluster: revenue and p99 within 10% of the settled values', () => {
    const game = loaded()
    const apply = (current: Game) => setRuntime(current, 'server', 'node_cluster')
    const predicted = preview(game, 'cluster', apply)
    const after = settled(success(apply(game)))
    within(predicted.after.revenue, after.revenue, 0.1)
    within(predicted.after.p99, after.p99, 0.1)
    expect(predicted.restart).toBeGreaterThan(0)
  })

  test('never changes the Game it is given', () => {
    const game = loaded()
    const copy = structuredClone(game)
    preview(game, 'resize', (current) => resize(current, 'server', 1))
    expect(game).toEqual(copy)
  })

  test('starts no incident, even when one is due', () => {
    const apply = (current: Game) => resize(current, 'server', 1)
    const due = { ...loaded(), nextIncidentAt: loaded().time }
    expect(preview(due, 'resize', apply)).toEqual(preview(loaded(), 'resize', apply))
  })

  test('answers from its cache for the same Game and option', () => {
    const game = loaded()
    const apply = (current: Game) => resize(current, 'server', 1)
    expect(previewOf(game, 'resize', apply)).toBe(previewOf(game, 'resize', apply))
  })

  test('returns the refusal of an action that cannot happen', () => {
    const locked = { ...loaded(), researched: preseedGame().researched }
    const result = previewOf(locked, 'cluster', (game) =>
      setRuntime(game, 'server', 'node_cluster'),
    )
    expect(Result.isFailure(result)).toBe(true)
  })
})

describe('what-if rows', () => {
  test('an App Server out of workers gains more from a larger Database than from its own size', () => {
    const game = { ...preseedGame(), users: 4_000, cash: 1e6 }
    expect(solveFlow(game).nodes.server?.limit).toBe('workers')
    const rows = whatIfsOf(game, 'server')
    const database = rows.find((row) => row.change === 'larger' && row.target === 'database')!
    const server = rows.find((row) => row.change === 'larger' && row.target === 'server')!
    expect(rows[0]).toBe(database)
    expect(database.after).toBeLessThan(database.before * 0.7)
    expect(server.after).toBeGreaterThan(database.after)
  })

  test('a change the game refuses gives no row', () => {
    const game = { ...preseedGame(), users: 4_000, cash: 0 }
    expect(whatIfsOf(game, 'server')).toEqual([])
  })
})
