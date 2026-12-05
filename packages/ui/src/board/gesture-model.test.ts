// Drives the board's real pointer handlers (pointer.ts `bindPointer`) and controller.ts
// (`beginPinch`, `advanceHold`, `letGo`, `gestureStep`) with random touches, and checks each run
// against the `code` model of packages/simulation/verification/gesture.spock with `spock trace`.
// Hit testing, drawing and the camera are stubbed: the test picks what each press lands on.
import { preseedGame } from '@quorum/simulation/company'
import type { GameNode } from '@quorum/simulation/state'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { traceRefusal, type TraceLine } from '../spock.ts'
import { BoardController } from './controller.ts'
import type { BoardEvents } from './types.ts'

const RUNS = 60
const MOVES = 120

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

type Target = 'empty' | 'node' | 'footer' | 'port'
type View = { held: boolean; lifted: boolean; root: object; setHold(): void; celebrate(): void }

const game = preseedGame()
const nodeOf = (id: string): GameNode => game.nodes.find((node) => node.id === id)!

let clock = 1_000
const hadWindow = 'window' in globalThis
beforeAll(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  if (!hadWindow) Object.assign(globalThis, { window: new EventTarget() })
})
afterAll(() => {
  vi.restoreAllMocks()
  if (!hadWindow) Reflect.deleteProperty(globalThis, 'window')
})

const board = () => {
  const canvas = Object.assign(new EventTarget(), {
    style: {} as Record<string, string>,
    setPointerCapture: () => {},
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
  })
  const hit = { target: 'empty' as Target, node: 'server' }
  const seen = { links: 0, boxes: 0, footers: 0, holding: false }
  const views = new Map<string, View>(
    game.nodes.map((node) => [
      node.id,
      { held: false, lifted: false, root: {}, setHold: () => {}, celebrate: () => {} },
    ]),
  )
  const events = {
    onNodeTap: () => {},
    onSlot: () => {},
    onNodeMove: () => {},
    // Only the answer `advanceHold` fires is the model's `footers`; a footer tap is outside it.
    onFooter: () => {
      if (seen.holding) seen.footers += 1
    },
    onLink: () => {
      seen.links += 1
    },
    onUnlink: () => {},
    onPlace: () => {},
    onEmptyTap: () => {},
    onNodeToggle: () => {},
    onBox: () => {
      seen.boxes += 1
    },
  } satisfies BoardEvents
  const at = (id: string) => (hit.target !== 'empty' && hit.node === id ? nodeOf(id) : null)
  const c = Object.assign(
    Object.create(BoardController.prototype) as BoardController,
    {
      app: { canvas },
      abort: new AbortController(),
      events,
      views,
      cards: { addChild: () => {} },
      world: { position: { x: 0, y: 0 }, scale: { x: 1 } },
      state: { game, readOnly: false, stamp: null, placing: null, selection: [] },
      selectionFrame: () => null,
      gesture: { _tag: 'Idle' },
      dropped: null,
      slotPress: null,
      selectedLink: null,
      wake: () => {},
      paint: () => {},
      syncCards: () => {},
      aimHover: () => {},
      zoomBetween: () => {},
      springBack: () => {},
      selectLink: () => {},
      toWorld: (event: { clientX: number; clientY: number }) => ({
        x: event.clientX,
        y: event.clientY,
      }),
      toClient: (point: { x: number; y: number }) => point,
      shown: () => new Map(),
      nodes: () => game.nodes,
      linkAt: () => null,
      linkIsLegal: () => true,
      landingOf: () => null,
      slotAt: () => null,
      nodeAt: () => at(hit.node),
      outPortAt: () => (hit.target === 'port' ? nodeOf(hit.node) : null),
      footerAt: () => hit.target === 'footer',
    } as unknown as Partial<BoardController>,
  )
  c.bindPointer()
  const send = (type: string, props: Readonly<Record<string, unknown>>) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        pointerType: 'touch',
        button: 0,
        shiftKey: false,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        ...props,
      }),
    )
  const advanceHold = () => {
    seen.holding = true
    c.advanceHold()
    seen.holding = false
  }
  return { c, hit, seen, views, send, advanceHold }
}

const run = (seed: number) => {
  const next = random(seed)
  const { c, hit, seen, views, send, advanceHold } = board()
  // The fingers down, in the order they went down.
  let down: number[] = []
  let nextId = 1
  const observed = (): Record<string, unknown> => {
    const g = c.gesture
    const cards = [...views.values()]
    return {
      gesture: g._tag,
      ...(g._tag === 'PressPending' ? { since: g.since === null ? 'Unset' : 'Set' } : {}),
      ...(g._tag === 'Holding' ? { since: 'Set' } : {}),
      ...(g._tag === 'Dragging' ? { moved: g.moved } : {}),
      touches: g._tag === 'Pinching' ? g.touches.length : down.length,
      card: cards.some((view) => view.lifted)
        ? 'Lifted'
        : cards.some((view) => view.held)
          ? 'Held'
          : 'NoCard',
      links: Math.min(1, seen.links),
      boxes: Math.min(1, seen.boxes),
      footers: Math.min(1, seen.footers),
    }
  }
  const lines: TraceLine[] = [{ state: { ...observed(), since: 'Unset', moved: false } }]
  const disagreements: string[] = []
  const stats = { pinchedCard: 0, holds: 0, retouch: 0, refused: 0, springBack: 0 }
  const log = (before: string, action?: string, args: ReadonlyArray<unknown> = []) => {
    const now = observed()
    if (JSON.stringify(now) === before) return false
    lines.push(action === undefined ? { state: now } : { action, args, state: now })
    return true
  }

  for (let move = 0; move < MOVES; move += 1) {
    const g = c.gesture
    const before = JSON.stringify(observed())
    const touches = g._tag === 'Pinching' ? g.touches.length : down.length
    const roll = next()
    if (down.length === 0) {
      // A first finger: the press lands on empty board, a node, its footer, or its out port.
      const target = (['empty', 'node', 'footer', 'port'] as const)[Math.floor(next() * 4)]!
      const box = target === 'empty' && next() < 0.4
      const holds = next() < 0.6
      hit.target = target
      hit.node = target === 'footer' ? (holds ? 'server' : 'payments') : 'server'
      const id = nextId++
      down = [id]
      send('pointerdown', {
        pointerId: id,
        isPrimary: true,
        clientX: 100,
        clientY: 100,
        shiftKey: box,
      })
      if (target === 'empty') log(before, 'press', [box])
      else if (target === 'node') log(before, 'press_node')
      else if (target === 'port') log(before, 'press_port')
      else log(before, 'press_footer', [holds ? 'Set' : 'Unset'])
    } else if (roll < 0.15) {
      // Another finger goes down.
      const pinching = g._tag === 'Pinching'
      const card = observed()['card'] !== 'NoCard'
      const id = nextId++
      send('pointerdown', { pointerId: id, isPrimary: false, clientX: 160, clientY: 140 })
      // The model's `second` guard.
      const model = g._tag !== 'Idle' && touches === 1
      const took = c.gesture._tag === 'Pinching' && observed()['touches'] === touches + 1
      if (model !== took) disagreements.push(`second from ${g._tag} with ${touches}`)
      if (took) {
        down = [...down, id]
        if (card) stats.pinchedCard += 1
        if (pinching) stats.retouch += 1
        log(before, 'second')
      } else {
        // The code ignored it: lift it again, which the code ignores too.
        stats.refused += 1
        send('pointerup', { pointerId: id, isPrimary: false, clientX: 160, clientY: 140 })
        if (log(before)) disagreements.push(`an ignored finger changed the board at ${move}`)
      }
    } else if (roll < 0.5) {
      // The first finger moves, far or within the drag threshold.
      const far = next() < 0.7
      const d = far ? 5 + next() * 30 : next() * 2
      hit.target = next() < 0.5 ? 'node' : 'empty'
      hit.node = 'database'
      send('pointermove', {
        pointerId: down[0],
        isPrimary: true,
        clientX: 100 + d,
        clientY: 100 + d,
      })
      // The model's `move_far` guard; when it is false the move must change nothing it sees.
      const model = far && ['PressPending', 'Holding', 'Dragging'].includes(g._tag)
      const dragged = c.gesture._tag === 'Dragging' && c.gesture.moved
      const changed = log(before, 'move_far')
      if (model ? !dragged : changed) disagreements.push(`move_far from ${g._tag}`)
    } else if (roll < 0.75) {
      // The clock moves and the frame loop runs `advanceHold`.
      clock += next() * 700
      advanceHold()
      const started = c.gesture._tag === 'Holding' && g._tag === 'PressPending'
      const done = c.gesture._tag === 'Idle' && g._tag === 'Holding'
      if (done) stats.holds += 1
      // `tick_start` needs a press time, and the code starts at the first tick that has one.
      // `tick_done` stands for the tick that reaches HOLD_S, which the model does not time.
      if (g._tag === 'PressPending' && started !== (g.since !== null))
        disagreements.push(`tick_start from ${g.since === null ? 'Unset' : 'Set'}`)
      const changed = log(before, done ? 'tick_done' : 'tick_start')
      if (changed && !started && !done) disagreements.push(`tick from ${g._tag}`)
    } else {
      // A finger lifts, or the browser cancels it.
      const cancel = next() < 0.25
      const id = g._tag === 'Pinching' ? down[Math.floor(next() * down.length)]! : down[0]!
      hit.target = next() < 0.6 ? 'node' : 'empty'
      hit.node = 'database'
      const links = seen.links
      send(cancel ? 'pointercancel' : 'pointerup', {
        pointerId: id,
        isPrimary: id === down[0],
        clientX: 120,
        clientY: 120,
      })
      down = down.filter((finger) => finger !== id)
      // `up` and `cancel` take any finger; `over` is whether the release linked.
      const linked = seen.links > links
      if (g._tag === 'Linking' && !cancel && !linked) stats.springBack += 1
      const left = observed()['touches']
      if (left !== (g._tag === 'Pinching' ? touches - 1 : 0))
        disagreements.push(`${cancel ? 'cancel' : 'up'} from ${g._tag}`)
      if (cancel) log(before, 'cancel')
      else log(before, 'up', [linked])
    }
  }
  c.abort.abort()
  return { lines, disagreements, stats }
}

describe('the board gesture against verification/gesture.spock', () => {
  test('random touches on the real handlers are behaviors of the code model', () => {
    const total = { pinchedCard: 0, holds: 0, retouch: 0, refused: 0, springBack: 0 }
    const disagreements = new Set<string>()
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { lines, disagreements: found, stats } = run(seed)
      for (const entry of found) disagreements.add(entry.replace(/ at \d+$/, ''))
      for (const key of Object.keys(total) as Array<keyof typeof total>) total[key] += stats[key]
      expect(traceRefusal('gesture.spock', 'code', lines), `seed ${seed}`).toBeNull()
    }
    // The runs pinch a held or lifted card, complete holds, and touch again under a pinch.
    expect(total.pinchedCard).toBeGreaterThan(0)
    expect(total.holds).toBeGreaterThan(0)
    expect(total.retouch).toBeGreaterThan(0)
    expect(total.refused).toBeGreaterThan(0)
    expect(total.springBack).toBeGreaterThan(0)
    // The model's guards and the code's refusals agree on every recorded state.
    expect([...disagreements]).toEqual([])
  }, 30_000)
})
