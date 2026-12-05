// Drives a Server's autoscaling through random moves on the real code and checks each run against
// verification/autoscaler.spock with `spock trace`.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { preseedGame } from '../src/company.ts'
import { isDown } from '../src/life.ts'
import { bootingOf } from '../src/lookups.ts'
import { solveFlow } from '../src/solve.ts'
import { step } from '../src/step.ts'
import type { Game, GameNode } from '../src/state.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const RUNS = 12
const MOVES = 90
const TICK = 10
const MINS = [1, 2, 4, 8, 16] as const
// The model stops `want` at 16, so the runs keep a max: none (0) is only checked as a refusal.
const MAXES = [4, 8, 16] as const
const USERS = [300, 1_050, 4_000, 12_000, 40_000] as const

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

const withServer = (game: Game, change: Partial<GameNode>): Game => ({
  ...game,
  nodes: game.nodes.map((node) => (node.id === 'server' ? { ...node, ...change } : node)),
})

// The copies the solver serves with: compare the Server's capacity with the same Server Steady at
// its ready copies and at all of them. Unobserved when the two give the same capacity.
const servingOf = (game: Game, server: GameNode): number | undefined => {
  const pending = bootingOf(server)
  if (pending === 0) return server.replicas
  const capacity = (state: Game): number => solveFlow(state).nodes['server']?.capacity ?? 0
  const now = capacity(game)
  const ready = capacity(withServer(game, { scaler: { _tag: 'Steady' } }))
  const all = capacity(
    withServer(game, { scaler: { _tag: 'Steady' }, replicas: server.replicas + pending }),
  )
  if (Math.abs(ready - all) < 1e-9) return undefined
  if (Math.abs(now - ready) < 1e-9) return server.replicas
  if (Math.abs(now - all) < 1e-9) return server.replicas + pending
  return -1
}

const observed = (game: Game, scaler: string): Record<string, unknown> => {
  const server = nodeOf(game, 'server')
  const autoscaler = nodeOf(game, scaler)
  const serving = servingOf(game, server)
  return {
    scaler: server.scaler._tag,
    replicas: server.replicas,
    pending: bootingOf(server),
    ready_in: server.scaler._tag === 'Scaling' ? Math.ceil(server.scaler.readyIn / TICK) : 0,
    cool: Math.max(0, Math.ceil((30 - (game.time - server.scaledAt)) / TICK)),
    down: isDown(server.life),
    stopped: server.life._tag === 'Stopped',
    min_copies: autoscaler.minCopies,
    max_copies: autoscaler.maxCopies,
    ...(serving === undefined ? {} : { serving }),
  }
}

const start = (): Readonly<{ game: Game; scaler: string }> => {
  const seeded = preseedGame()
  const placed = ok(
    Actions.place(
      {
        ...seeded,
        researched: [...seeded.researched, 'autoscaling'],
        cash: 10_000_000,
        nextIncidentAt: Number.POSITIVE_INFINITY,
      },
      'autoscaler',
      600,
      80,
    ),
  )
  const scaler = placed.nodes.at(-1)?.id ?? ''
  // The 'load' signal reads above the target under heavy load, so runs reach the max.
  const linked = ok(Actions.connect(placed, 'server', scaler))
  return { game: ok(Actions.setAutoscaler(linked, scaler, { signal: 'load' })), scaler }
}

// The model's guards, as TypeScript.
const setScalerAllowed = (lo: number, hi: number): boolean =>
  lo >= 1 && lo <= 16 && [0, 4, 8, 16].includes(hi) && (hi === 0 || lo <= hi)
const restartAllowed = (game: Game): boolean => !isDown(nodeOf(game, 'server').life)

const disagreementsAt = (game: Game, scaler: string, move: number): string[] => {
  const found: string[] = []
  for (const lo of MINS)
    for (const hi of [0, ...MAXES]) {
      const code = Result.isSuccess(
        Actions.setAutoscaler(game, scaler, { minCopies: lo, maxCopies: hi }),
      )
      if (code !== setScalerAllowed(lo, hi))
        found.push(`set_scaler(${lo}, ${hi}) at move ${move}: code ${code}`)
    }
  const code = Result.isSuccess(Actions.restart(game, 'server'))
  if (code !== restartAllowed(game)) found.push(`restart at move ${move}: code ${code}`)
  return found
}

const run = (seed: number): Readonly<{ lines: TraceLine[]; disagreements: string[] }> => {
  const next = random(seed)
  let { game, scaler } = start()
  const lines: TraceLine[] = [{ state: observed(game, scaler) }]
  const disagreements: string[] = []
  for (let move = 0; move < MOVES; move += 1) {
    disagreements.push(...disagreementsAt(game, scaler, move))
    const roll = next()
    if (roll < 0.1) {
      // The load changes: not a step of the model.
      game = { ...game, users: pick(next, USERS) }
    } else if (roll < 0.2) {
      const lo = pick(next, MINS)
      const hi = pick(next, MAXES)
      const changed = Actions.setAutoscaler(game, scaler, { minCopies: lo, maxCopies: hi })
      if (Result.isSuccess(changed)) {
        game = changed.success
        lines.push({ action: 'set_scaler', args: [lo, hi], state: observed(game, scaler) })
      }
    } else if (roll < 0.27) {
      const restarted = Actions.restart(game, 'server')
      if (Result.isSuccess(restarted)) {
        game = restarted.success
        lines.push({ action: 'restart', args: [], state: observed(game, scaler) })
      }
    } else {
      game = step(game, TICK).game
      lines.push({ action: 'tick', args: [null, null], state: observed(game, scaler) })
    }
  }
  return { lines, disagreements }
}

describe('a Server autoscaling against verification/autoscaler.spock', () => {
  test('random runs of the real code are behaviors of the code model', () => {
    let landed = 0
    let shrank = 0
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { lines, disagreements } = run(seed)
      expect(disagreements).toEqual([])
      for (let at = 1; at < lines.length; at += 1) {
        const was = lines[at - 1]?.state
        const now = lines[at]?.state
        if (was?.['scaler'] === 'Scaling' && now?.['scaler'] === 'Steady') landed += 1
        if (Number(now?.['replicas']) < Number(was?.['replicas'])) shrank += 1
      }
      expect(traceRefusal('autoscaler.spock', 'code', lines), `seed ${seed}`).toBeNull()
    }
    // The runs land booting copies and scale in, so the trace checks those steps.
    expect(landed).toBeGreaterThan(0)
    expect(shrank).toBeGreaterThan(0)
  })
})
