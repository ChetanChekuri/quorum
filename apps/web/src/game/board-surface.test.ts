// Drives the board mount through `update` (BoardReady, BoardFailed, Ticked, PauseToggled) and the
// session's `continued` and `leaveBoard`, and checks each run against `code` in
// verification/board_surface.spock. A tick is a step when the Game's time moves. Each move is also
// tried from every state the run reaches, and where the code and the model's guard disagree the
// move is listed and not made in the run (see the expected list at the end).
import { expect, test } from 'vitest'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import { Message } from './message.ts'
import { TICK_MS, initialModel, update } from './update.ts'
import { continued, leaveBoard } from './update/session.ts'
import { paused } from './clock-machine.ts'
import { onBoard } from './route.ts'
import type { Model } from './model.ts'

type Move = 'open' | 'ready' | 'unavailable' | 'leave' | 'pause' | 'tick'
const MOVES: ReadonlyArray<Move> = ['open', 'ready', 'unavailable', 'leave', 'pause', 'tick']

const start = (): Model => {
  const base = initialModel()
  return { ...base, prefs: { ...base.prefs, easyMode: true } }
}

const codeStep = (model: Model, move: Move): Model => {
  switch (move) {
    case 'open':
      return onBoard(model.route) ? model : continued(model).model
    case 'leave':
      return onBoard(model.route) ? leaveBoard(model).model : model
    case 'ready':
      return update(model, Message.BoardReady()).model
    case 'unavailable':
      return update(model, Message.BoardFailed({ reason: 'webgl' })).model
    case 'pause':
      return update(model, Message.PauseToggled()).model
    case 'tick':
      return update(model, Message.Ticked({ elapsedMs: TICK_MS })).model
  }
}

const observed = (model: Model) => ({
  on_board: onBoard(model.route),
  surface: model.board.surface._tag,
  clock: paused(model.board.clock.mode) ? 'Paused' : 'Running',
})

type Seen = ReturnType<typeof observed>

// board_surface.spock's guard for each move.
const modelAllows = (s: Seen, move: Move): boolean => {
  switch (move) {
    case 'open':
      return !s.on_board
    case 'ready':
      return s.on_board && s.surface !== 'Ready'
    case 'unavailable':
      return s.on_board && s.surface !== 'Unavailable'
    case 'leave':
    case 'pause':
      return s.on_board
    case 'tick':
      return s.on_board && s.clock === 'Running' && s.surface === 'Ready'
  }
}

// Whether the code takes the move: the tick moves the Game's time, the rest change what is seen.
const takes = (before: Model, after: Model, move: Move): boolean =>
  move === 'tick'
    ? after.board.game.time !== before.board.game.time
    : JSON.stringify(observed(after)) !== JSON.stringify(observed(before))

test('the board mount follows board_surface.spock through random moves', () => {
  const disagreements = new Set<string>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 40; seed += 1) {
    const random = seeded(seed)
    let model = start()
    let ticks = 0
    const lines: Array<TraceLine> = [{ state: { ...observed(model), ticks: 0, tick_ok: false } }]
    for (let step = 0; step < 25; step += 1) {
      const s = observed(model)
      for (const move of MOVES) {
        // Only the mounted board sends BoardReady and BoardFailed, and the tick and the Space key
        // are the board page's subscriptions.
        if (!s.on_board && move !== 'open') continue
        const did = takes(model, codeStep(model, move), move)
        if (did !== modelAllows(s, move))
          disagreements.add(
            `${move} on ${s.surface}, ${s.clock}: code ${did ? 'takes' : 'refuses'} it`,
          )
      }
      const move = MOVES[Math.floor(random() * MOVES.length)]!
      if (!modelAllows(s, move) || (move === 'tick' && ticks === 4)) continue
      const next = codeStep(model, move)
      if (!takes(model, next, move)) continue
      const after = observed(next)
      // The model's `open` starts the surface over; the code keeps the board's surface.
      if (move === 'open' && after.surface !== 'Starting') {
        disagreements.add(`open keeps the surface ${after.surface}`)
        break
      }
      if (move === 'tick') ticks += 1
      seen.add(move)
      lines.push({ action: move, state: move === 'tick' ? { ...after, ticks } : after })
      model = next
    }
    expect(traceRefusal('board_surface.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([...MOVES].sort())
  expect([...disagreements].sort()).toEqual([
    'open keeps the surface Ready',
    'open keeps the surface Unavailable',
    'tick on Starting, Running: code takes it',
    'tick on Unavailable, Running: code takes it',
  ])
}, 60_000)
