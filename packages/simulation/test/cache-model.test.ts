// Drives a Cache through random moves on the real code and checks each run against the `code`
// model of verification/cache.spock with `spock trace`.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { setCacheEngine, setCacheGuard, setCacheStrategy } from '../src/components/cache.rule.ts'
import { forceIncident } from '../src/director.ts'
import { isDown, warmOf } from '../src/life.ts'
import { freeSandbox } from '../src/sandbox.ts'
import { solveFlow } from '../src/solve.ts'
import { step } from '../src/step.ts'
import type { CacheEngine, CacheStrategy, Game, GameNode } from '../src/state.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const RUNS = 10
const MOVES = 80
const TICK = 10
const ENGINES = ['redis', 'memcached'] as const satisfies ReadonlyArray<CacheEngine>
const STRATEGIES = [
  'aside',
  'read-through',
  'write-through',
  'write-behind',
] as const satisfies ReadonlyArray<CacheStrategy>
const TTLS = [10, 60, 3_600] as const
const GUARDS = ['coalesce', 'swr', 'earlyExpiry', 'warming'] as const
const MODEL_GUARD = { coalesce: 'coalesce', swr: 'swr', earlyExpiry: 'early', warming: 'warming' }

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

const pick = <T>(next: () => number, items: ReadonlyArray<T>): T =>
  items[Math.floor(next() * items.length)] as T

const ok = (action: Actions.Action): Game => {
  if (Result.isFailure(action)) throw new Error(JSON.stringify(action.failure))
  return action.success
}

const nodeOf = (game: Game, id: string): GameNode => {
  const node = game.nodes.find((entry) => entry.id === id)
  if (!node) throw new Error(`No Node ${id}.`)
  return node
}

const capitalized = (word: string): string =>
  word
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')

const observed = (game: Game, cache: string): Record<string, unknown> => {
  const node = nodeOf(game, cache)
  return {
    engine: capitalized(node.engine),
    strategy: capitalized(node.cacheStrategy),
    ttl: (TTLS as ReadonlyArray<number>).indexOf(node.ttl),
    coalesce: node.coalesce,
    swr: node.swr,
    early: node.earlyExpiry,
    warming: node.warming,
    life: node.life._tag === 'Stopped' ? 'Stopped' : isDown(node.life) ? 'Restarting' : 'Up',
    warm: Math.floor(warmOf(node.life) * 10 + 1e-9),
  }
}

const start = (): Readonly<{ game: Game; cache: string }> => {
  const game: Game = { ...freeSandbox(), nextIncidentAt: Number.POSITIVE_INFINITY }
  const placed = ok(Actions.place(game, 'cache', 600, 100))
  const cache = placed.nodes.at(-1)?.id ?? ''
  const wired = ok(Actions.connect(ok(Actions.connect(placed, 'server', cache)), cache, 'database'))
  return { game: { ...wired, stage: 4, users: 20_000 }, cache }
}

// The model's guards, as TypeScript (a value the Cache already has is accepted as a no-op).
const engineAllowed = (node: GameNode, engine: CacheEngine): boolean =>
  !(engine === 'memcached' && node.cacheStrategy === 'write-behind')
const strategyAllowed = (node: GameNode, strategy: CacheStrategy): boolean =>
  !(strategy === 'write-behind' && node.engine === 'memcached')
const restartAllowed = (node: GameNode): boolean => !isDown(node.life)

const disagreementsAt = (game: Game, cache: string, move: number): string[] => {
  const found: string[] = []
  const node = nodeOf(game, cache)
  const agree = (name: string, code: Actions.Action, model: boolean) => {
    if (Result.isSuccess(code) !== model) found.push(`${name} at move ${move}: code ${!model}`)
  }
  for (const engine of ENGINES)
    agree(`set_engine(${engine})`, setCacheEngine(game, cache, engine), engineAllowed(node, engine))
  for (const strategy of STRATEGIES)
    agree(
      `set_strategy(${strategy})`,
      setCacheStrategy(game, cache, strategy),
      strategyAllowed(node, strategy),
    )
  for (const ttl of [...TTLS, 300])
    agree(`set_ttl(${ttl})`, Actions.setTtl(game, cache, ttl), ttl !== 300)
  for (const guard of GUARDS)
    for (const on of [false, true])
      agree(`set_${guard}(${on})`, setCacheGuard(game, cache, { [guard]: on }), true)
  agree('restart', Actions.restart(game, cache), restartAllowed(node))
  return found
}

const run = (seed: number): Readonly<{ lines: TraceLine[]; disagreements: string[] }> => {
  const next = random(seed)
  let { game, cache } = start()
  const lines: TraceLine[] = [{ state: observed(game, cache) }]
  const disagreements: string[] = []
  const log = (after: Game, action: string, args: ReadonlyArray<unknown>) => {
    const before = lines.at(-1)?.state
    const now = observed(after, cache)
    game = after
    // An accepted move that changed nothing the model sees is not a step.
    if (action !== 'tick' && JSON.stringify(before) === JSON.stringify(now)) return
    lines.push({ action, args, state: now })
  }
  const tryMove = (action: string, args: ReadonlyArray<unknown>, moved: Actions.Action) => {
    if (Result.isSuccess(moved)) log(moved.success, action, args)
  }
  for (let move = 0; move < MOVES; move += 1) {
    disagreements.push(...disagreementsAt(game, cache, move))
    const roll = next()
    if (roll < 0.08) {
      const engine = pick(next, ENGINES)
      tryMove('set_engine', [capitalized(engine)], setCacheEngine(game, cache, engine))
    } else if (roll < 0.16) {
      const strategy = pick(next, STRATEGIES)
      tryMove('set_strategy', [capitalized(strategy)], setCacheStrategy(game, cache, strategy))
    } else if (roll < 0.22) {
      const ttl = pick(next, TTLS)
      tryMove(
        'set_ttl',
        [(TTLS as ReadonlyArray<number>).indexOf(ttl)],
        Actions.setTtl(game, cache, ttl),
      )
    } else if (roll < 0.34) {
      const guard = pick(next, GUARDS)
      const on = next() < 0.5
      tryMove(`set_${MODEL_GUARD[guard]}`, [on], setCacheGuard(game, cache, { [guard]: on }))
    } else if (roll < 0.4) {
      tryMove('restart', [], Actions.restart(game, cache))
    } else if (roll < 0.45) {
      const crashed = forceIncident(game, solveFlow(game), 'instance', 'cache')
      if (crashed) log(crashed, 'crash', [])
    } else if (roll < 0.5) {
      const stampede = forceIncident(game, solveFlow(game), 'stampede')
      if (stampede) log(stampede, 'stampede', [])
    } else {
      log(step(game, TICK).game, 'tick', [])
    }
  }
  return { lines, disagreements }
}

describe('a Cache against verification/cache.spock', () => {
  test('random runs of the real code are behaviors of the code model', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { lines, disagreements } = run(seed)
      expect(disagreements).toEqual([])
      for (const line of lines) if (line.action) seen.add(line.action)
      for (let at = 1; at < lines.length; at += 1) {
        const was = lines[at - 1]?.state
        const now = lines[at]?.state
        if (was?.['life'] !== 'Up' && now?.['life'] === 'Up')
          seen.add(`back:${String(now?.['engine'])}`)
      }
      expect(traceRefusal('cache.spock', 'code', lines), `seed ${seed}`).toBeNull()
    }
    // The runs crash, restart and stampede the Cache, and bring both engines back.
    for (const covered of ['crash', 'restart', 'stampede', 'back:Redis', 'back:Memcached'])
      expect(seen, covered).toContain(covered)
  })
})
