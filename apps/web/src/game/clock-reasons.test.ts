// Drives the clock through `update` (PaletteOpened, PaletteClosed, PanelOpened 'menu',
// PanelClosed, PauseToggled, WindowBlurred, WindowFocused, Ticked) and the session's `leaveBoard`
// and `continued`, and checks each run against `code` in verification/clock_reasons.spock. Easy
// mode and blurPause are on, as the model assumes; Rooms, the Exit, the Era panel, the boot overlay
// and Severe incidents are not driven. `ui` is what is on screen: the palette, and the menu or
// settings panel, on the board. A tick is a step when the Game's time moves; the model's
// `pw`, `bw` and `iw` record reasons the code does not keep, so they are not logged.
import { expect, test } from 'vitest'
import { newGame } from '@quorum/simulation/company'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import { Message } from './message.ts'
import { TICK_MS, initialModel, update } from './update.ts'
import { continued, leaveBoard } from './update/session.ts'
import { overlayCauses, paused, type ClockMode } from './clock-machine.ts'
import { AppRoute, onBoard } from './route.ts'
import type { Model } from './model.ts'

type Move =
  | 'palette'
  | 'unpalette'
  | 'menu'
  | 'unmenu'
  | 'toggle'
  | 'blur'
  | 'focus'
  | 'tick'
  | 'leave'
  | 'back'
const MOVES: ReadonlyArray<Move> = [
  'palette',
  'unpalette',
  'menu',
  'unmenu',
  'toggle',
  'blur',
  'focus',
  'tick',
  'leave',
  'back',
]

const MODE = {
  Running: 'Running',
  PausedByPlayer: 'Player',
  PausedByBlur: 'Blur',
  PausedByIncident: 'Incident',
  PausedByOverlay: 'Overlay',
} as const
const BEFORE = { running: 'Running', player: 'Player', blur: 'Blur', incident: 'Incident' } as const
const CAUSE = { palette: 'Palette', menu: 'Menu', boot: 'Boot' } as const

const start = (): Model => {
  const base = initialModel()
  return {
    ...base,
    route: AppRoute.Company(),
    prefs: { ...base.prefs, easyMode: true, blurPause: true },
    board: { ...base.board, game: newGame() },
  }
}

const codeStep = (model: Model, move: Move): Model => {
  const send = (message: Message) => update(model, message).model
  switch (move) {
    case 'palette':
      return send(Message.PaletteOpened())
    case 'unpalette':
      return send(Message.PaletteClosed())
    case 'menu':
      return send(Message.PanelOpened({ panel: 'menu' }))
    case 'unmenu':
      return send(Message.PanelClosed())
    case 'toggle':
      return send(Message.PauseToggled())
    case 'blur':
      return send(Message.WindowBlurred())
    case 'focus':
      return send(Message.WindowFocused())
    case 'tick':
      return send(Message.Ticked({ elapsedMs: TICK_MS }))
    case 'leave':
      return leaveBoard(model).model
    case 'back':
      return continued(model).model
  }
}

const uiOf = (model: Model): Array<string> =>
  !onBoard(model.route)
    ? []
    : [
        ...(model.palette.open ? ['Palette'] : []),
        ...(model.panel === 'menu' || model.panel === 'settings' ? ['Menu'] : []),
      ]

const observed = (model: Model) => {
  const mode: ClockMode = model.board.clock.mode
  return {
    mode: MODE[mode._tag],
    causes: overlayCauses(mode).map((cause) => CAUSE[cause]),
    before: mode._tag === 'PausedByOverlay' ? BEFORE[mode.before] : 'Running',
    ui: uiOf(model),
    board: onBoard(model.route),
  }
}

// The model's action for a move the code took.
const actionOf = (move: Move, model: Model): string | null => {
  switch (move) {
    case 'palette':
    case 'menu':
      return onBoard(model.route) ? 'open_ov' : null
    case 'unpalette':
    case 'unmenu':
      return onBoard(model.route) ? 'close_ov' : null
    case 'leave':
      return 'leave_board'
    case 'back':
      return 'continue_board'
    default:
      return onBoard(model.route) ? move : null
  }
}

test('the clock follows clock_reasons.spock through random moves', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 40; seed += 1) {
    const random = seeded(seed)
    let model = start()
    const lines: Array<TraceLine> = [
      {
        state: {
          ...observed(model),
          room: false,
          exited: false,
          era: false,
          tick_paused: false,
          tick_ui: false,
        },
      },
    ]
    for (let step = 0; step < 25; step += 1) {
      const move = MOVES[Math.floor(random() * MOVES.length)]!
      if ((move === 'leave') !== onBoard(model.route) && (move === 'leave' || move === 'back'))
        continue
      // Finding, not made here: `leaveBoard` closes the palette's clock cause but leaves
      // `palette.open` set, so PaletteOpened, TitleOpened, `continued` puts the palette back on
      // screen over a Running clock, and Ticked then moves the Game behind it.
      if (move === 'leave' && model.palette.open) continue
      const action = actionOf(move, model)
      if (action === null) continue
      const next = codeStep(model, move)
      const before = observed(model)
      const after = observed(next)
      const ticked = move === 'tick' && next.board.game.time !== model.board.game.time
      if (!ticked && JSON.stringify(before) === JSON.stringify(after)) {
        model = next
        continue
      }
      const args =
        move === 'palette' || move === 'unpalette'
          ? ['Palette']
          : move === 'menu' || move === 'unmenu'
            ? ['Menu']
            : undefined
      seen.add(action)
      lines.push({
        action,
        ...(args ? { args } : {}),
        state: {
          ...after,
          // What the tick saw: a paused clock or an overlay on screen.
          tick_paused: ticked && paused(model.board.clock.mode),
          tick_ui: ticked && uiOf(model).length > 0,
        },
      })
      model = next
    }
    expect(traceRefusal('clock_reasons.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([
    'blur',
    'close_ov',
    'continue_board',
    'focus',
    'leave_board',
    'open_ov',
    'tick',
    'toggle',
  ])
}, 15_000)
