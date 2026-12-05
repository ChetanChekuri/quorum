// Drives one Mirror through random moves on the real code and checks each run against the `played`
// model of verification/mirror.spock with `spock trace`. The Mirror copies `na` into `eu` on
// Terraform, and `na` holds only the App Server it copies, so the Mirror manages one Node and an
// Apply of it waits one refresh. A tick moves the clock half a minute and runs `advanceMirrors`.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import {
  MIRROR_TIME_MINUTES,
  REFRESH_TIME_MINUTES,
  RESEARCH_IDS,
  STAGE_WAIT_MINUTES,
  SYNC_POLL_MINUTES,
} from '../src/catalog.ts'
import { preseedGame } from '../src/company.ts'
import * as Mirrors from '../src/mirror.ts'
import type { Game, GameNode, SyncMode } from '../src/state.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const RUNS = 40
const MOVES = 260
// The `played` model's bounds and delays, in ticks.
const MAX_TIME = 160
const MAX_RUNS = 3
const TICK = REFRESH_TIME_MINUTES

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

const ok = (action: Actions.Action): Game => {
  if (Result.isFailure(action)) throw new Error(JSON.stringify(action.failure))
  return action.success
}

const MODES: Readonly<Record<string, string>> = { null: 'NoSync', all: 'All', staged: 'Staged' }

const mirrorOf = (game: Game) => {
  const mirror = Mirrors.mirrorOf(game, 'eu')
  if (!mirror) throw new Error('No Mirror in eu.')
  return mirror
}

const copyOf = (game: Game): GameNode | undefined => {
  const id = mirrorOf(game).nodes['server']
  return game.nodes.find((node) => node.id === id)
}

const sourceOf = (game: Game): GameNode => game.nodes.find((node) => node.id === 'server')!

const differs = (node: GameNode, spec: Readonly<Record<string, unknown>>): boolean =>
  Mirrors.MANAGED.some((field) => spec[field] !== undefined && spec[field] !== node[field])

const modeOf = (game: Game): string =>
  MODES[String(game.iac._tag === 'Chosen' ? game.iac.sync : null)] ?? 'NoSync'

type Counts = { paid: number; created: number; sold: number; applies: number }

const start = (): Game => {
  let game: Game = {
    ...preseedGame(),
    stage: 5,
    cash: 1e9,
    researched: [...RESEARCH_IDS],
    nextIncidentAt: Number.POSITIVE_INFINITY,
  }
  game = ok(Actions.sell(game, 'database'))
  game = ok(Actions.sell(game, 'analytics'))
  game = ok(Mirrors.pickIacTool(game, 'terraform'))
  game = ok(Mirrors.startMirror(game, 'eu', 'na'))
  game = ok(Mirrors.applyMirror(game, 'eu'))
  while (mirrorOf(game).sync._tag === 'Applying')
    game = Mirrors.advanceMirrors({ ...game, time: game.time + TICK })
  return game
}

const run = (seed: number) => {
  const next = random(seed)
  let game = start()
  const t0 = game.time
  const ticks = (time: number): number => Math.round((time - t0) / TICK)
  // What Terraform last wrote over the copy: a field that differs from it is a hand edit.
  let landed: GameNode = copyOf(game)!
  const counts: Counts = { paid: 0, created: 0, sold: 0, applies: 0 }

  const observed = (g: Game): Record<string, unknown> => {
    const mirror = mirrorOf(g)
    const copy = copyOf(g)
    const sync = mirror.sync
    return {
      sync: sync._tag,
      ...(sync._tag === 'Drifted' ? { since: ticks(sync.since) } : {}),
      ...(sync._tag === 'Applying' ? { ready_at: ticks(sync.readyAt) } : {}),
      time: ticks(g.time),
      mode: modeOf(g),
      node_live: copy !== undefined,
      hand: copy !== undefined && differs(copy, landed),
      behind: differs(sourceOf(g), mirror.code['server'] ?? {}),
      ...counts,
    }
  }

  const lines: TraceLine[] = [{ state: observed(game) }]
  const disagreements: string[] = []
  const stats = { lands: 0, autoWrites: 0, stagedWrites: 0, recreated: 0 }
  // Each run leans on a few moves so some reach a Staged Apply and others sell and Apply often.
  // A Staged run starts in Staged and seldom edits, so a drift can wait out `STAGE_WAIT_MINUTES`.
  const staged = next() < 0.4
  const busy = staged ? 0.15 * next() : next()

  // Log `action` when the code took the step and something observable changed.
  const take = (action: string, args: ReadonlyArray<unknown>, before: Game, after: Game) => {
    const was = JSON.stringify(observed(before))
    game = after
    const now = observed(game)
    if (JSON.stringify(now) !== was) lines.push({ action, args, state: now })
  }
  if (staged) take('set_mode', ['Staged'], game, ok(Mirrors.setSyncMode(game, 'staged')))

  for (let move = 0; move < MOVES; move += 1) {
    const state = observed(game)
    const applying = state['sync'] === 'Applying'
    if (counts.applies >= MAX_RUNS && !applying) break
    const roll = next()
    if (roll < 0.03) {
      const sync: SyncMode | null = next() < 0.25 ? null : staged || next() < 0.3 ? 'staged' : 'all'
      const changed = ok(Mirrors.setSyncMode(game, sync))
      take('set_mode', [MODES[String(sync)]], game, changed)
    } else if (roll < 0.03 + 0.08 * busy) {
      // The player edits a managed field on the copy (pool sizes 8 or 12: never the design's).
      const copy = copyOf(game)
      const workers = copy?.workers === 8 ? 12 : 8
      const changed = Actions.setWorkers(game, copy?.id ?? '', workers)
      const guard = state['node_live'] === true && state['hand'] === false
      if (Result.isFailure(changed)) {
        if (guard) disagreements.push(`hand_edit refused at move ${move}`)
        continue
      }
      const before = lines.length
      take('hand_edit', [], game, changed.success)
      if (lines.length > before !== guard) disagreements.push(`hand_edit at move ${move}`)
    } else if (roll < 0.03 + 0.16 * busy) {
      // The source region's design moves on (pool sizes 20, 24 or 28: never
      // the copy's hand values, and never the plan's, so a second edit keeps it behind).
      const planned = mirrorOf(game).code['server']?.['workers']
      const current = sourceOf(game).workers
      const workers = [20, 24, 28].find((value) => value !== planned && value !== current)!
      const guard = state['behind'] === false
      const changed = ok(Actions.setWorkers(game, 'server', workers))
      const before = lines.length
      take('design_edit', [], game, changed)
      if (lines.length > before !== guard) disagreements.push(`design_edit at move ${move}`)
    } else if (roll < 0.03 + 0.22 * busy) {
      if (counts.sold >= MAX_RUNS) continue
      const copy = copyOf(game)
      const guard = state['node_live'] === true && !applying
      const sold = Actions.sell(game, copy?.id ?? mirrorOf(game).nodes['server'] ?? '')
      if (Result.isSuccess(sold) !== guard) disagreements.push(`sell at move ${move}`)
      if (Result.isFailure(sold)) continue
      counts.sold += 1
      take('sell', [], game, sold.success)
    } else if (roll < 0.03 + 0.28 * busy) {
      if (counts.applies >= MAX_RUNS) continue
      const applied = Mirrors.applyMirror(game, 'eu')
      if (Result.isSuccess(applied) !== !applying) disagreements.push(`apply at move ${move}`)
      if (Result.isFailure(applied)) continue
      const live = state['node_live'] === true
      counts.applies += 1
      if (applied.success.cash < game.cash) counts.paid += 1
      if (live === applied.success.cash < game.cash) disagreements.push(`apply bill at ${move}`)
      take('apply', [], game, applied.success)
    } else {
      if (ticks(game.time) >= MAX_TIME) break
      const before = game
      const wasLive = copyOf(before) !== undefined
      const ticked = Mirrors.advanceMirrors({ ...before, time: before.time + TICK })
      const t = ticks(ticked.time)
      const from = mirrorOf(before).sync._tag
      const to = mirrorOf(ticked).sync._tag
      let action: string
      if (from === 'Applying' && to !== 'Applying') {
        action = 'land'
        stats.lands += 1
        if (!wasLive && copyOf(ticked) !== undefined) {
          counts.created += 1
          stats.recreated += 1
        }
        landed = copyOf(ticked) ?? landed
      } else if (from === 'Applying') action = 'wait_applying'
      else if (to === 'Applying') {
        action = 'scan_write'
        counts.applies += 1
        if (ticked.cash < before.cash) counts.paid += 1
        stats.autoWrites += 1
        if (modeOf(ticked) === 'Staged') stats.stagedWrites += 1
      } else if (modeOf(ticked) === 'NoSync') action = 'scan_off'
      else if (to === 'Drifted') action = 'scan_drifted'
      else action = 'scan_clean'
      game = ticked
      lines.push({
        action,
        args: action === 'scan_drifted' || action === 'scan_write' ? [t, null] : [t],
        state: observed(game),
      })
    }
  }
  return { lines, disagreements, stats }
}

describe('a Mirror against verification/mirror.spock', () => {
  test('the played model uses the code’s delays', () => {
    expect(SYNC_POLL_MINUTES / TICK).toBe(6)
    expect(STAGE_WAIT_MINUTES / TICK).toBe(120)
    expect(MIRROR_TIME_MINUTES / TICK).toBe(60)
  })

  test('random runs of the real code are behaviors of the played model', () => {
    const total = { lands: 0, autoWrites: 0, stagedWrites: 0, recreated: 0 }
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { lines, disagreements, stats } = run(seed)
      expect(disagreements, `seed ${seed}`).toEqual([])
      for (const key of Object.keys(total) as Array<keyof typeof total>) total[key] += stats[key]
      expect(traceRefusal('mirror.spock', 'played', lines), `seed ${seed}`).toBeNull()
    }
    // The runs land Applies, rebuild a sold copy, and start automatic Applies in both modes.
    expect(total.lands).toBeGreaterThan(0)
    expect(total.recreated).toBeGreaterThan(0)
    expect(total.autoWrites).toBeGreaterThan(total.stagedWrites)
    expect(total.stagedWrites).toBeGreaterThan(0)
  }, 30_000)
})
