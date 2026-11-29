import { preseedGame } from '@quorum/simulation/company'
import { solveFlow } from '@quorum/simulation/solve'
import { expect, test } from 'vitest'
import { AppRoute } from '../app/routes.ts'
import type { Model } from './model.ts'
import { scoreOf } from './music.ts'
import { initialModel } from './update.ts'

const onBoard = (): Model => ({
  ...initialModel(),
  route: AppRoute.Company(),
  board: { ...initialModel().board, game: preseedGame() },
})

test('every busy Link on the Board plays, the busiest first, with more notes for more traffic', () => {
  const model = onBoard()
  const busy = solveFlow(model.board.game).links.filter((link) => link.rate > 0.01)
  const score = scoreOf(model)
  expect(score.playing).toBe(true)
  expect(score.voices.length).toBe(Math.min(8, busy.length))
  expect(score.voices.length).toBeGreaterThan(1)
  const hits = score.voices.map((voice) => voice.hits)
  expect(hits).toEqual(hits.toSorted((a, b) => b - a))
})

test('the music stops off the Board, when muted, and at a music level of zero', () => {
  const model = onBoard()
  expect(scoreOf({ ...model, route: AppRoute.Title() }).playing).toBe(false)
  expect(scoreOf({ ...model, prefs: { ...model.prefs, muted: true } }).playing).toBe(false)
  expect(scoreOf({ ...model, prefs: { ...model.prefs, music: 0 } }).playing).toBe(false)
})
