import { describe, expect, test, vi } from 'vitest'
import { newGame } from '@quorum/simulation/company'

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

class FakeSocket {
  attachment: unknown = null
  readonly sent: Array<{ _tag: string; [key: string]: unknown }> = []
  closed: number | null = null
  serializeAttachment(value: unknown): void {
    this.attachment = value
  }
  deserializeAttachment(): unknown {
    return this.attachment
  }
  send(text: string): void {
    this.sent.push(JSON.parse(text))
  }
  close(code: number): void {
    this.closed = code
  }
}

// What the tests reach into: the handlers and the stored state, which are private on the class.
type TestRoom = {
  publish(input: object): Promise<unknown>
  webSocketMessage(ws: FakeSocket, text: string): Promise<void>
  webSocketClose(ws: FakeSocket): Promise<void>
  state: {
    seats: ReadonlyArray<{ id: string }>
    ownerSeat: string
    speed: number
  }
}

const roomWith = async () => {
  const sockets: Array<FakeSocket> = []
  const ctx = {
    blockConcurrencyWhile: (run: () => Promise<void>) => run(),
    getWebSockets: () => sockets,
    storage: {
      get: async () => new Map(),
      put: async () => {},
      delete: async () => {},
      deleteAll: async () => {},
      setAlarm: async () => {},
      deleteAlarm: async () => {},
    },
  }
  const room = new (RoomObject as unknown as new (c: unknown, e: unknown) => TestRoom)(ctx, {})
  await room.publish({
    name: 'Acme',
    game: newGame(),
    samples: [],
    token: 'secret',
    simVersion: 'test',
  })
  const connect = (): FakeSocket => {
    const ws = new FakeSocket()
    ws.serializeAttachment({ seat: '', sampleAt: 0 })
    sockets.push(ws)
    return ws
  }
  const say = (ws: FakeSocket, message: object) =>
    room.webSocketMessage(ws, JSON.stringify(message))
  return { room, sockets, connect, say }
}

const hello = (seat: string, token?: string) => ({
  _tag: 'Hello',
  seat,
  name: seat,
  ...(token === undefined ? {} : { token }),
})

describe('RoomObject', () => {
  test('a closing socket does not remove the seat its replacement holds', async () => {
    const { room, connect, say } = await roomWith()
    const owner = connect()
    await say(owner, hello('owner', 'secret'))
    const first = connect()
    await say(first, hello('guest'))
    const second = connect()
    await say(second, hello('guest'))
    expect(first.closed).toBe(4000)
    // The runtime may still list `first`; its close event arrives after the move.
    await room.webSocketClose(first)
    expect(room.state.seats).toHaveLength(2)
    const seat = (second.attachment as { seat: string }).seat
    expect(room.state.seats.some((entry) => entry.id === seat)).toBe(true)
  })

  test('a socket that never said Hello cannot kick, speed up, or take an ownerless Room offline', async () => {
    const { room, connect, say, sockets } = await roomWith()
    const stranger = connect()
    const guest = connect()
    await say(guest, hello('guest'))
    expect(room.state.ownerSeat).toBe('')
    const seat = (guest.attachment as { seat: string }).seat
    await say(stranger, { _tag: 'Kick', seat })
    await say(stranger, { _tag: 'Speed', value: 2 })
    await say(stranger, { _tag: 'TakeOffline' })
    expect(room.state.seats.some((entry) => entry.id === seat)).toBe(true)
    expect(room.state.speed).toBe(1)
    expect(room.state).not.toBeNull()
    expect(sockets.every((ws) => ws.closed === null)).toBe(true)
  })
})
