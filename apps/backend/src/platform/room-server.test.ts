// Drives the RoomObject (room-object.ts) through its handlers with random moves, and checks each
// run against `played` in apps/web/verification/room_server.spock (`code` from the
// Room `publish` leaves, with no alarm). The test plays the runtime: three
// socket slots k1..k3 (a socket is Off while it is not in `getWebSockets()`, and closing once the
// object called `close` on it and its `webSocketClose` has not run), the storage and its alarm, the
// wall clock (W0 and W1, more than ROOM_IDLE_MS apart), and a restart that builds a new object on
// the same storage with no socket attached. Seats s1 and s2 say Hello with those ids; s1 carries
// the owner's token. A frame the object ignores or refuses is logged as nothing; an Intents frame
// or a Ballot the object accepted is logged even when nothing the model shows changed, since the
// model records it in `last`. A Ballot may come from a closing socket: the client sent it before
// the server's close frame reached it. After each step the pure guards in room.ts are compared with
// the model's guards for the same state.
import { Result } from 'effect'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '@quorum/simulation/company'
import { SIM_VERSION } from '@quorum/simulation/version'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import {
  apply,
  ballot as ballotOf,
  expired,
  join,
  kick as kickOf,
  startVote,
  ALARM_MS,
  ROOM_IDLE_MS,
  type RoomState,
} from '../contexts/room/room.ts'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}))
vi.mock('@sentry/cloudflare', () => ({
  instrumentDurableObjectWithSentry: (_options: unknown, base: unknown) => base,
}))

const { RoomObject } = await import('./room-object.ts')

const W0 = 1_000_000
const W1 = W0 + ROOM_IDLE_MS + 2_000
const SOCKS = ['k1', 'k2', 'k3'] as const
const SEATS = ['s1', 's2'] as const
type Sock = (typeof SOCKS)[number]
type SeatAtom = (typeof SEATS)[number]

class FakeSocket {
  attachment: unknown = null
  closed: number | null = null
  serializeAttachment(value: unknown): void {
    this.attachment = value
  }
  deserializeAttachment(): unknown {
    return this.attachment
  }
  send(): void {}
  close(code: number): void {
    this.closed ??= code
  }
}

type TestRoom = {
  publish(input: object): Promise<unknown>
  info(): Promise<unknown>
  fetch(request: unknown): Promise<unknown>
  alarm(): Promise<void>
  webSocketMessage(ws: FakeSocket, text: string): Promise<void>
  webSocketClose(ws: FakeSocket): Promise<void>
  state: RoomState | null
}

const hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest).subarray(0, 16), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}
const SEAT_ID = Object.fromEntries(
  await Promise.all(SEATS.map(async (s) => [s, await hex(s)] as const)),
) as Record<SeatAtom, string>
const atomOf = (id: string): SeatAtom => {
  const atom = SEATS.find((s) => SEAT_ID[s] === id)
  if (atom === undefined) throw new Error(`unknown seat ${id}`)
  return atom
}

type Alarm = Readonly<{ at: number; ticking: boolean }>

const harness = async () => {
  let clock = W0
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
  const data = new Map<string, unknown>()
  let alarm: Alarm | null = null
  const storage = {
    get: async (keys: ReadonlyArray<string>) =>
      new Map(
        keys.filter((key) => data.has(key)).map((key) => [key, structuredClone(data.get(key))]),
      ),
    put: async (writes: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(writes)) data.set(key, structuredClone(value))
    },
    delete: async (key: string) => void data.delete(key),
    deleteAll: async () => data.clear(),
    setAlarm: async (at: number) => {
      alarm = { at, ticking: at === clock + ALARM_MS }
    },
    deleteAlarm: async () => {
      alarm = null
    },
  }
  let sockets: Array<FakeSocket> = []
  const slots = new Map<Sock, FakeSocket | null>(SOCKS.map((k) => [k, null]))
  const build = async (): Promise<TestRoom> => {
    let ready: Promise<void> = Promise.resolve()
    const ctx = {
      blockConcurrencyWhile: (run: () => Promise<void>) => (ready = run()),
      getWebSockets: () => sockets,
      acceptWebSocket: (ws: FakeSocket) => void sockets.push(ws),
      storage,
    }
    const made = new (RoomObject as unknown as new (c: unknown, e: unknown) => TestRoom)(ctx, {})
    await ready
    return made
  }
  let room = await build()
  await room.publish({
    name: 'Acme',
    game: newGame(),
    samples: [],
    token: 'secret',
    simVersion: SIM_VERSION,
  })
  let wakes = 0
  return {
    get room() {
      return room
    },
    get clock() {
      return clock
    },
    get alarm() {
      return alarm
    },
    wakes: () => wakes,
    slot: (k: Sock) => slots.get(k) ?? null,
    tick: () => {
      clock = W1
    },
    wake: async () => {
      sockets = []
      for (const k of SOCKS) slots.set(k, null)
      wakes += 1
      room = await build()
    },
    connect: async (k: Sock) => {
      const before = sockets.length
      await room.fetch({ headers: new Map([['Upgrade', 'websocket']]) })
      if (sockets.length > before) slots.set(k, sockets[sockets.length - 1]!)
    },
    part: async (k: Sock) => {
      const ws = slots.get(k)!
      sockets = sockets.filter((other) => other !== ws)
      slots.set(k, null)
      await room.webSocketClose(ws)
    },
    say: (k: Sock, message: object) =>
      room.webSocketMessage(slots.get(k)!, JSON.stringify(message)),
    fireAlarm: async () => {
      alarm = null
      await room.alarm()
    },
  }
}
type Harness = Awaited<ReturnType<typeof harness>>

const seatOf = (ws: FakeSocket): string => (ws.attachment as { seat: string } | null)?.seat ?? ''

const sinceAtom = (at: number): number => (at === W0 ? 0 : 1)

const observed = (h: Harness): Record<string, unknown> => {
  const state = h.room.state
  const lifecycle = state?.lifecycle
  const open = state?.vote._tag === 'Open' ? state.vote.vote : null
  const alarm = h.alarm
  return {
    exists: state !== null,
    phase: lifecycle?._tag ?? 'Idle',
    ...(lifecycle === undefined
      ? { since: 0 }
      : lifecycle._tag === 'Idle' || lifecycle._tag === 'Abandoned'
        ? { since: sinceAtom(lifecycle.since) }
        : {}),
    now: h.clock === W0 ? 0 : 1,
    seats: (state?.seats ?? []).map((seat) => atomOf(seat.id)),
    owner: state === null || state.ownerSeat === '' ? null : { Some: atomOf(state.ownerSeat) },
    sock: SOCKS.map((k) => {
      const ws = h.slot(k)
      return [
        k,
        ws === null ? 'Off' : seatOf(ws) === '' ? 'Accepted' : { Seated: atomOf(seatOf(ws)) },
      ]
    }),
    closing: SOCKS.filter((k) => h.slot(k)?.closed != null),
    alarm: alarm === null ? 'Unset' : alarm.ticking ? 'Ticking' : 'IdleAlarm',
    ...(alarm !== null && !alarm.ticking
      ? { due: sinceAtom(alarm.at - ROOM_IDLE_MS - 1_000) + 1 }
      : alarm === null && state === null
        ? { due: 0 }
        : {}),
    vote: open === null ? 'Closed' : 'Open',
    kind: open === null ? null : { Some: open.kind === 'exit' ? 'Exit' : 'Fund' },
    yes: (open?.yes ?? []).map(atomOf),
    wakes: h.wakes(),
  }
}

// The model's guards for the steps room.ts decides, against room.ts's answer, from `state`.
const disagreementsAt = (state: RoomState, now: number): ReadonlyArray<string> => {
  const tag = state.lifecycle._tag
  const out: Array<string> = []
  const check = (what: string, code: boolean, model: boolean) => {
    if (code !== model) out.push(`${what} in ${tag}: code ${code ? 'takes' : 'refuses'}`)
  }
  const held = (s: SeatAtom) => state.seats.some((seat) => seat.id === SEAT_ID[s])
  const open = state.vote._tag === 'Open'
  check(
    'hello',
    Result.isSuccess(join(state, { id: SEAT_ID.s2, name: 's2' }, now)),
    tag !== 'Ended' && !expired(state, now),
  )
  check('intents', Result.isSuccess(apply(state, [])), tag === 'Live')
  for (const s of SEATS) {
    check(
      `start_vote ${s}`,
      Result.isSuccess(startVote(state, SEAT_ID[s], 'fund')),
      tag === 'Live' && !open && held(s),
    )
    const voted = ballotOf(state, SEAT_ID[s], true).state
    check(`ballot ${s}`, voted !== state, open && held(s))
    check(
      `kick ${s}`,
      kickOf(state, SEAT_ID[s], now) !== state,
      held(s) && SEAT_ID[s] !== state.ownerSeat,
    )
  }
  return out
}

beforeEach(() => {
  vi.stubGlobal(
    'Response',
    class {
      constructor(
        readonly body: unknown,
        readonly init?: { status?: number },
      ) {}
    },
  )
  vi.stubGlobal('WebSocketPair', function () {
    return { 0: new FakeSocket(), 1: new FakeSocket() }
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const MOVES = [
  'tick',
  'wake',
  'alarm',
  'info',
  'connect',
  'connect',
  'part',
  'hello',
  'hello',
  'intents',
  'start_vote',
  'ballot',
  'ballot',
  'kick',
  'take_offline',
] as const
type Move = (typeof MOVES)[number]

test('the RoomObject follows room_server.spock through random moves', async () => {
  const seen = new Set<string>()
  const disagreements = new Set<string>()
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed)
    const pick = <T>(items: ReadonlyArray<T>): T => items[Math.floor(random() * items.length)]!
    const h = await harness()
    const lines: Array<TraceLine> = [{ state: observed(h) }]
    // Every third run opens with the owner and a guest seated and a vote open, so the moves that
    // need both (a kick during a vote, a late Ballot) come up often.
    const opening: ReadonlyArray<readonly [Move, Sock, SeatAtom?]> =
      seed % 3 === 0
        ? [
            ['connect', 'k1'],
            ['hello', 'k1', 's1'],
            ['connect', 'k2'],
            ['hello', 'k2', 's2'],
            ['start_vote', 'k1'],
          ]
        : []
    for (let turn = 0; turn < 40; turn += 1) {
      const state = h.room.state
      if (state !== null)
        for (const line of disagreementsAt(state, h.clock)) disagreements.add(line)
      const before = JSON.stringify(observed(h))
      const scripted = opening[turn]
      const k = scripted?.[1] ?? pick(SOCKS)
      const ws = h.slot(k)
      const open = ws !== null && ws.closed === null
      let action: string
      let args: ReadonlyArray<unknown> = []
      let accepted = false
      switch (scripted?.[0] ?? pick(MOVES)) {
        case 'tick':
          if (h.clock !== W0) continue
          h.tick()
          action = 'tick'
          break
        case 'wake':
          if (h.wakes() >= 1 || SOCKS.every((s) => h.slot(s) === null)) continue
          await h.wake()
          action = 'wake'
          break
        case 'alarm': {
          const alarm = h.alarm
          if (alarm === null || (!alarm.ticking && h.clock < alarm.at)) continue
          await h.fireAlarm()
          action = 'alarm'
          break
        }
        case 'info':
          await h.room.info()
          action = 'info'
          break
        case 'connect':
          if (ws !== null) continue
          await h.connect(k)
          action = 'connect'
          args = [k]
          break
        case 'part':
          if (ws === null) continue
          await h.part(k)
          action = 'part'
          args = [k]
          break
        case 'hello': {
          if (!open || seatOf(ws) !== '') continue
          const s = scripted?.[2] ?? pick(SEATS)
          await h.say(k, {
            _tag: 'Hello',
            seat: s,
            name: s,
            ...(s === 's1' ? { token: 'secret' } : {}),
          })
          action = 'hello'
          args = [k, s]
          break
        }
        case 'intents': {
          // A frame to a gone Room ends the socket, which the model leaves out.
          if (!open || state === null) continue
          await h.say(k, { _tag: 'Intents', id: turn, intents: [] })
          accepted = h.room.state !== null && h.room.state.revision !== state.revision
          action = 'intents'
          args = [k]
          break
        }
        case 'start_vote':
          if (!open || state === null) continue
          await h.say(k, { _tag: 'StartVote', kind: random() < 0.5 ? 'exit' : 'fund' })
          action = 'start_vote'
          args = [k]
          break
        case 'ballot': {
          // A closing socket may still deliver a Ballot it sent before the close; prefer one that
          // still carries a seat, such as a kicked player's.
          const late = SOCKS.find((s) => h.slot(s)?.closed != null && seatOf(h.slot(s)!) !== '')
          const from = late !== undefined && random() < 0.7 ? late : k
          if (h.slot(from) === null || state === null || state.vote._tag !== 'Open') continue
          const yes = random() < 0.7
          await h.say(from, { _tag: 'Ballot', vote: state.vote.vote.id, yes })
          accepted = h.room.state === null || h.room.state.vote !== state.vote
          action = 'ballot'
          args = [from, yes]
          break
        }
        case 'kick': {
          // Mostly from the owner's socket, the only one whose Kick lands.
          const owner = SOCKS.find(
            (s) => h.slot(s)?.closed === null && seatOf(h.slot(s)!) === SEAT_ID.s1,
          )
          const from = owner !== undefined && random() < 0.7 ? owner : k
          if (h.slot(from)?.closed !== null) continue
          await h.say(from, { _tag: 'Kick', seat: SEAT_ID.s2 })
          action = 'kick'
          args = [from, 's2']
          break
        }
        case 'take_offline':
          if (!open || random() < 0.7) continue
          await h.say(k, { _tag: 'TakeOffline' })
          action = 'take_offline'
          args = [k]
          break
      }
      const after = observed(h)
      if (!accepted && JSON.stringify(after) === before) continue
      seen.add(action)
      if (action === 'ballot' && state !== null && h.room.state === null) {
        // An exit vote passed: `ballot` ends the Room, then `handOver` closes the other sockets
        // and clears it, in the same handler.
        lines.push({ action, args })
        lines.push({ action: 'hand_over', state: after })
        seen.add('hand_over')
        continue
      }
      lines.push({ action, args, state: after })
    }
    expect(traceRefusal('room_server.spock', 'played', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([...new Set(MOVES), 'hand_over'].sort())
  expect([...disagreements]).toEqual([])
}, 60_000)
