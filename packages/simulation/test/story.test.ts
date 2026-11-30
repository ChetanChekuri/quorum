import { Result, Schema } from 'effect'
import { beforeAll, describe, expect, test } from 'vitest'
import { clockOf } from '../src/calendar.ts'
import { preseedGame } from '../src/company.ts'
import { HistoryRow, ipoExit } from '../src/exit.ts'
import { acceptBridge } from '../src/runway.ts'
import { solveFlow } from '../src/solve.ts'
import { step } from '../src/step.ts'
import { ranOutOfCash, storyOf } from '../src/story.ts'
import { Game, type Sample } from '../src/state.ts'

type Hour = { key: string; revenue: number; apdex: number; seconds: number; demand: number }

const ERA_CHANGE = 1_800
const PLAYED = 3_600

/* One Company played second by second, with an Era change halfway, and its own hourly fold of
   the Dashboard samples to check the story against. */
let played: Game
let hours: ReadonlyArray<Hour>

beforeAll(() => {
  let game = preseedGame()
  const folded: Array<Hour> = []
  for (let second = 0; second < PLAYED; second += 1) {
    if (second === ERA_CHANGE) game = { ...game, stage: game.stage + 1, stageAt: game.time }
    const { day, hour } = clockOf(game.time)
    game = step(game, 1).game
    const sample = game.history.at(-1) as Sample
    const key = `${day}:${hour}`
    const last = folded.at(-1)
    const entry: Hour =
      last?.key === key ? last : { key, revenue: 0, apdex: 0, seconds: 0, demand: 0 }
    if (entry !== last) folded.push(entry)
    entry.revenue += sample.revenue
    entry.apdex += sample.apdex
    entry.demand += sample.demand
    entry.seconds += 1
  }
  played = game
  hours = folded.filter((hour) => hour.demand > 0)
}, 60_000)

describe('the Company story', () => {
  test('gives every Era its own span, incidents, and bottleneck', () => {
    const story = storyOf(played)
    const start = preseedGame()
    expect(story.eras.map((era) => era.stage)).toEqual([start.stage, start.stage + 1])
    expect(story.eras[0]?.from).toBe(start.stageAt)
    expect(story.eras[0]?.until).toBe(start.time + ERA_CHANGE)
    expect(story.eras[1]?.until).toBe(played.time)
    expect(story.eras.every((era) => era.bottleneck !== null)).toBe(true)
    // More incidents end than the four Postmortems the Game keeps, and every one is counted once.
    expect(played.postmortemSeq).toBeGreaterThan(4)
    expect(story.incidents).toBe(played.postmortemSeq)
    expect(story.eras.reduce((sum, era) => sum + era.incidents, 0)).toBe(played.postmortemSeq)
    expect(story.incident).not.toBeNull()
  })

  test('picks the best hour by revenue and the worst by Apdex', () => {
    const story = storyOf(played)
    const best = Math.max(...hours.map((hour) => hour.revenue))
    const worst = Math.min(...hours.map((hour) => hour.apdex / hour.seconds))
    expect(story.best?.revenue).toBeCloseTo(best, 9)
    expect(story.worst?.apdex).toBeCloseTo(worst, 9)
    expect(story.best && clockOf(story.best.at).minute).toBe(0)
  })

  test('marks the shutdown when the bridge expires, and not when the player takes it', () => {
    const offered: Game = {
      ...played,
      cash: -1e12,
      bridge: { _tag: 'Offered', grant: 1, dilution: 0.08 },
    }
    const shut = step(offered, 1).game
    expect(ranOutOfCash(offered, shut)).toBe(true)
    expect(storyOf(shut).outOfCashAt).toBe(shut.time)
    expect(storyOf(shut).bridge).toBe('expired')

    const taken = Result.getOrThrow(acceptBridge(offered))
    const after = step(taken, 1).game
    expect(ranOutOfCash(taken, after)).toBe(false)
    expect(storyOf(after).bridge).toBe('taken')
  })

  test('an Exit keeps the story, and older saves still load', () => {
    const row = ipoExit(played, solveFlow(played)).row
    expect(row.story).toEqual(storyOf(played))

    const { story: _row, ...oldRow } = Schema.encodeSync(HistoryRow)(row)
    expect(Schema.decodeUnknownSync(HistoryRow)(oldRow).story).toBeNull()

    const { story: _game, ...oldGame } = Schema.encodeSync(Game)(played) as Record<string, unknown>
    const loaded = Schema.decodeUnknownSync(Game)(oldGame)
    const resumed = step(loaded, 1).game
    // A save from before the story starts it in the current Era, without the earlier incidents.
    expect(storyOf(resumed).eras.map((era) => [era.stage, era.incidents])).toEqual([
      [played.stage, resumed.postmortemSeq - played.postmortemSeq],
    ])
  })
})
