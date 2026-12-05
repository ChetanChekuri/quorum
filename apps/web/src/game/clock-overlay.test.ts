// Drives the real clock machine (clock-machine.ts) through random moves and checks each run
// against `code` in verification/clock_overlay.spock. That model covers the overlays, the player
// pause, blur and Severe on a Running clock; a move it leaves to clock_reasons.spock (a blur,
// focus or Severe behind an overlay, a second overlay, a toggle out of Blur or Incident) is not
// made here. The palette, menu or boot panel opening is a fact on screen, so an open or a close is
// always logged; a clock event the machine ignores is logged as nothing.
import { expect, test } from 'vitest'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import {
  ClockMode,
  clockStep,
  overlayCauses,
  overlayClose,
  overlayOpen,
  paused,
  type OverlayCause,
} from './clock-machine.ts'

const CAUSES: ReadonlyArray<OverlayCause> = ['palette', 'menu', 'boot']
const causeName = { palette: 'Palette', menu: 'Menu', boot: 'Boot' } as const
const beforeName = {
  running: 'Running',
  player: 'Player',
  blur: 'Blur',
  incident: 'Incident',
} as const
const clockName = {
  Running: 'Running',
  PausedByPlayer: 'Player',
  PausedByBlur: 'Blur',
  PausedByIncident: 'Incident',
  PausedByOverlay: 'Overlay',
} as const

const observed = (mode: ClockMode): Record<string, unknown> => ({
  clock: clockName[mode._tag],
  overlays: overlayCauses(mode).map((cause) => causeName[cause]),
  ...(mode._tag === 'PausedByOverlay' ? { before: beforeName[mode.before] } : {}),
})

const run = (seed: number): ReadonlyArray<TraceLine> => {
  const random = seeded(seed)
  let mode: ClockMode = ClockMode.cases.Running.make({})
  const open = new Set<OverlayCause>()
  let ticks = 0
  const lines: Array<TraceLine> = [{ state: { ...observed(mode), ticks: 0, tick_ok: false } }]
  const event = (
    action: string,
    tag: 'PauseToggled' | 'Blurred' | 'Focused' | 'SevereIncident',
  ) => {
    const next = clockStep(mode, { _tag: tag })
    if (next === mode) return
    mode = next
    lines.push({ action, state: observed(mode) })
  }
  for (let move = 0; move < 40; move += 1) {
    const overlay = mode._tag === 'PausedByOverlay'
    const pick = Math.floor(random() * 6)
    const cause = CAUSES[Math.floor(random() * CAUSES.length)]!
    if (pick === 0 && open.size === 0) {
      open.add(cause)
      mode = overlayOpen(mode, cause)
      lines.push({ action: 'open_new', args: [causeName[cause]], state: observed(mode) })
    } else if (pick === 1 && open.size > 0) {
      const shut = [...open][Math.floor(random() * open.size)]!
      open.delete(shut)
      mode = overlayClose(mode, shut)
      lines.push({ action: 'close_new', args: [causeName[shut]], state: observed(mode) })
    } else if (pick === 2 && mode._tag !== 'PausedByBlur' && mode._tag !== 'PausedByIncident')
      event('pause', 'PauseToggled')
    else if (pick === 3 && !overlay) event('blur', 'Blurred')
    else if (pick === 4 && !overlay) event('focus', 'Focused')
    else if (pick === 5 && !overlay && random() < 0.5) event('severe', 'SevereIncident')
    else if (pick === 5 && !paused(mode) && ticks < 4) {
      // clock.ts `tick` runs only when `clockPaused` is false; outside a Room that is `paused`.
      ticks += 1
      lines.push({ action: 'tick', state: { ...observed(mode), ticks } })
    }
  }
  return lines
}

test('the clock machine follows clock_overlay.spock through random moves', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 60; seed += 1) {
    const lines = run(seed)
    for (const line of lines) if (line.action) seen.add(line.action)
    expect(traceRefusal('clock_overlay.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([
    'blur',
    'close_new',
    'focus',
    'open_new',
    'pause',
    'severe',
    'tick',
  ])
}, 60_000)
