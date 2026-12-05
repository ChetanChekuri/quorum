// Drives a Queue and its Worker through random moves on the real code and checks each run against
// the `code` model of verification/queue.spock with `spock trace`.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { setAttempts, setDlq, setMaxLength } from '../src/components/queue.rule.ts'
import { setConcurrency } from '../src/components/worker.rule.ts'
import { CONCURRENCY, MAX_ATTEMPTS, QUEUE_LENGTHS } from '../src/catalog.ts'
import { forceIncident } from '../src/director.ts'
import { isDown } from '../src/life.ts'
import { freeSandbox } from '../src/sandbox.ts'
import { solveFlow } from '../src/solve.ts'
import { step } from '../src/step.ts'
import { activeIncident, type Game, type GameNode } from '../src/state.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const RUNS = 10
const MOVES = 80
const TICK = 10
const USERS = [2_000, 20_000, 60_000] as const
// Values the code offers and some it does not, for the refusal check.
const ATTEMPT_TRIES = [...MAX_ATTEMPTS, 2, 5] as const
const CONCURRENCY_TRIES = [...CONCURRENCY, 2, 7] as const
const LENGTH_TRIES = [...QUEUE_LENGTHS, 500] as const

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

// The model's level of a depth: 0 when empty, k when it is above QUEUE_LENGTHS[k - 1] and at most
// QUEUE_LENGTHS[k], and 4 above the largest.
const levelOf = (depth: number): number => {
  if (depth <= 0) return 0
  const at = QUEUE_LENGTHS.findIndex((length, index) => index > 0 && depth <= length)
  return at === -1 ? QUEUE_LENGTHS.length : at
}

const observed = (game: Game, queue: string, worker: string): Record<string, unknown> => {
  const node = nodeOf(game, queue)
  return {
    dlq: node.dlq,
    attempts: node.attempts,
    max_length: (QUEUE_LENGTHS as ReadonlyArray<number>).indexOf(node.maxLength),
    concurrency: nodeOf(game, worker).concurrency,
    depth: levelOf(node.depth),
    input: game.links.some((link) => link.from === 'server' && link.to === queue),
    up: !isDown(nodeOf(game, worker).life),
  }
}

type Setup = Readonly<{ game: Game; queue: string; worker: string }>

const start = (): Setup => {
  const game: Game = { ...freeSandbox(), nextIncidentAt: Number.POSITIVE_INFINITY }
  const placedQueue = ok(Actions.place(game, 'queue', 400, 100))
  const queue = placedQueue.nodes.at(-1)?.id ?? ''
  const placed = ok(
    Actions.place(ok(Actions.connect(placedQueue, 'server', queue)), 'worker', 600, 100),
  )
  const worker = placed.nodes.at(-1)?.id ?? ''
  const wired = ok(Actions.connect(ok(Actions.connect(placed, queue, worker)), worker, 'database'))
  return {
    game: {
      ...wired,
      stage: 4,
      users: 20_000,
      scenario: { mix: { page: 0.4, read: 0.4, job: 0.2 } },
    },
    queue,
    worker,
  }
}

// The model's guards, as TypeScript. A setter the code accepts with the value it already has is
// a step that changes nothing, which the model leaves out; so the code's acceptance is compared
// with the offered values only.
const attemptsAllowed = (a: number): boolean => [1, 3, 10, 25].includes(a)
const concurrencyAllowed = (c: number): boolean => [1, 5, 10, 25, 50, 100, 250].includes(c)
const lengthAllowed = (m: number): boolean => [0, 1_000, 10_000, 100_000].includes(m)
const restartAllowed = (game: Game, worker: string): boolean => !isDown(nodeOf(game, worker).life)

const disagreementsAt = ({ game, queue, worker }: Setup, move: number): string[] => {
  const found: string[] = []
  const agree = (name: string, code: Actions.Action, model: boolean) => {
    if (Result.isSuccess(code) !== model) found.push(`${name} at move ${move}: code ${!model}`)
  }
  for (const a of ATTEMPT_TRIES)
    agree(`set_attempts(${a})`, setAttempts(game, queue, a), attemptsAllowed(a))
  for (const c of CONCURRENCY_TRIES)
    agree(`set_concurrency(${c})`, setConcurrency(game, worker, c), concurrencyAllowed(c))
  for (const m of LENGTH_TRIES)
    agree(`set_max_length(${m})`, setMaxLength(game, queue, m), lengthAllowed(m))
  for (const on of [false, true]) agree(`set_dlq(${on})`, setDlq(game, queue, on), true)
  agree('restart', Actions.restart(game, worker), restartAllowed(game, worker))
  return found
}

const run = (seed: number): Readonly<{ lines: TraceLine[]; disagreements: string[] }> => {
  const next = random(seed)
  let setup = start()
  const { queue, worker } = setup
  const lines: TraceLine[] = [{ state: observed(setup.game, queue, worker) }]
  const disagreements: string[] = []
  const log = (game: Game, action: string, args: ReadonlyArray<unknown>) => {
    const before = lines.at(-1)?.state
    const now = observed(game, queue, worker)
    setup = { ...setup, game }
    // An accepted move that changed nothing the model sees is not a step.
    if (action !== 'tick' && JSON.stringify(before) === JSON.stringify(now)) return
    lines.push({ action, args, state: now })
  }
  const tryMove = (action: string, args: ReadonlyArray<unknown>, moved: Actions.Action) => {
    if (Result.isSuccess(moved)) log(moved.success, action, args)
  }
  for (let move = 0; move < MOVES; move += 1) {
    disagreements.push(...disagreementsAt(setup, move))
    const { game } = setup
    const roll = next()
    if (roll < 0.06) {
      // The load changes: not a step of the model.
      setup = { ...setup, game: { ...game, users: pick(next, USERS) } }
    } else if (roll < 0.12) {
      const on = next() < 0.5
      tryMove('set_dlq', [on], setDlq(game, queue, on))
    } else if (roll < 0.18) {
      const a = pick(next, MAX_ATTEMPTS)
      tryMove('set_attempts', [a], setAttempts(game, queue, a))
    } else if (roll < 0.26) {
      const c = pick(next, CONCURRENCY)
      tryMove('set_concurrency', [c], setConcurrency(game, worker, c))
    } else if (roll < 0.36) {
      const m = pick(next, QUEUE_LENGTHS)
      tryMove(
        'set_max_length',
        [(QUEUE_LENGTHS as ReadonlyArray<number>).indexOf(m)],
        setMaxLength(game, queue, m),
      )
    } else if (roll < 0.42) {
      const linked = game.links.some((link) => link.from === 'server' && link.to === queue)
      if (linked) log(Actions.disconnect(game, 'server', queue), 'cut_input', [])
      else tryMove('restore_input', [], Actions.connect(game, 'server', queue))
    } else if (roll < 0.47) {
      tryMove('restart', [], Actions.restart(game, worker))
    } else {
      log(step(game, TICK).game, 'tick', [])
    }
  }
  return { lines, disagreements }
}

describe('a Queue and its Worker against verification/queue.spock', () => {
  test('random runs of the real code are behaviors of the code model', () => {
    let full = 0
    let shrank = 0
    let grew = 0
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { lines, disagreements } = run(seed)
      expect(disagreements).toEqual([])
      for (let at = 1; at < lines.length; at += 1) {
        const was = lines[at - 1]?.state
        const now = lines[at]?.state
        const depth = Number(now?.['depth'])
        if (Number(now?.['max_length']) > 0 && depth === now?.['max_length']) full += 1
        if (depth < Number(was?.['depth'])) shrank += 1
        if (depth > Number(was?.['depth'])) grew += 1
      }
      expect(traceRefusal('queue.spock', 'code', lines), `seed ${seed}`).toBeNull()
    }
    // The runs fill a Queue to its max length, and its depth grows and shrinks.
    expect(full).toBeGreaterThan(0)
    expect(shrank).toBeGreaterThan(0)
    expect(grew).toBeGreaterThan(0)
  })

  // verification/queue.spock `charges_every_slot`: a Worker crash once charged every slot,
  // `concurrency * copies`, to the incident however few tasks the Worker held.
  test('a Worker crash charges the tasks its busy slots held, not every slot', () => {
    const { game: wired, worker } = start()
    let game = ok(setConcurrency(wired, worker, 250))
    game = { ...game, users: 1_000, scenario: { mix: { page: 0.5, read: 0.49, job: 0.01 } } }
    for (let tick = 0; tick < 30; tick += 1) game = step(game, TICK).game
    const busy = solveFlow(game).nodes[worker]?.resources.slots?.used ?? 0
    expect(busy).toBeGreaterThan(30)
    expect(busy).toBeLessThan(100)
    const crashed = forceIncident(game, solveFlow(game), 'instance', 'worker')
    expect(crashed && isDown(nodeOf(crashed, worker).life)).toBe(true)
    const failed = activeIncident(step(crashed as Game, 1).game)?.failed ?? 0
    // The busy slots, plus the requests that failed in that second; far below the 250 slots.
    expect(failed).toBeGreaterThanOrEqual(busy * 0.9)
    expect(failed).toBeLessThan(busy + 40)
  })
})
