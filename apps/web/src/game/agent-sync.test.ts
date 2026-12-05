// Drives agent-room.ts (`syncAgent`, `setAgentAccess`, `pruneAgentRooms` and the `send` timer)
// with random moves, and checks each run against `code` in verification/agent_sync.spock. The test
// plays everything around it: the Model (only its playing Company, read through `playingId`), the
// settings Command that calls `setAgentAccess`, the Company index (a deleted Company is pruned),
// localStorage, the interval, `roomIdOf` (each hash resolves when the test says), and the server
// behind `fetch` (a PUT lands, then replies ok, refused or not at all, then its body parses; each
// DELETE lands when the test says). `uploadOf` is a stub that has something to send until two PUTs
// went out. The machine's phase is read through a spy on `agentSyncStep`. A move that changes
// nothing the trace shows is logged as nothing. Room numbers follow the order records are written.
// The test also checks the model's guard for `send_start` against whether the code's `send` acted.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AgentSync, AgentSyncEvent } from './agent-sync-machine.ts'
import type { Model } from './model.ts'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import { AGENT_ROOMS_KEY } from './storage.ts'

const hooks = vi.hoisted(() => ({
  phase: { _tag: 'Off' } as AgentSync,
  events: [] as Array<AgentSyncEvent['_tag']>,
  keys: 0,
  context: null as string | null,
  hashes: [] as Array<{ key: string; company: string | null; resolve: () => void }>,
  uploads: 0,
  uploaded: 0,
  wantUpload: true,
}))

vi.mock('./agent-sync-machine.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./agent-sync-machine.ts')>()
  return {
    ...real,
    agentSyncStep: (state: AgentSync, event: AgentSyncEvent): AgentSync => {
      const next = real.agentSyncStep(state, event)
      hooks.phase = next
      hooks.events.push(event._tag)
      return next
    },
  }
})
vi.mock('@quorum/agent/room-id', () => ({
  newWriteKey: () => `wk${++hooks.keys}`,
  roomIdOf: (key: string) =>
    new Promise<string>((resolve) =>
      hooks.hashes.push({ key, company: hooks.context, resolve: () => resolve(`room-${key}`) }),
    ),
}))
vi.mock('@quorum/agent/sync', () => ({
  uploadOf: () => {
    hooks.uploads += 1
    return hooks.wantUpload && hooks.uploaded < 2 ? { head: {} } : null
  },
}))
vi.mock('./agent-tools.ts', () => ({ snapshotOfModel: () => ({}) }))
vi.mock('./model.ts', () => ({
  playingId: (model: { playing: string | null }) => model.playing,
}))

const COMPANIES = ['c1', 'c2'] as const
const MAX_ENV = 5

type Put = {
  key: string
  stage: 'Inflight' | 'Landed' | 'Parsing'
  reply: (response: unknown) => void
  fail: () => void
  parse: (rev: number) => void
  parseFail: () => void
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

const some = (value: string | null) => (value === null ? null : { Some: value })

const run = async (seed: number) => {
  const random = seeded(seed)
  const pick = <T>(items: ReadonlyArray<T>): T => items[Math.floor(random() * items.length)]!

  hooks.phase = { _tag: 'Off' }
  hooks.events = []
  hooks.keys = 0
  hooks.context = null
  hooks.hashes = []
  hooks.uploads = 0
  hooks.uploaded = 0

  const stored = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    },
  })
  // The server: each Room's rev, and the requests in flight.
  const roomOfKey = new Map<string, number>()
  const srev = new Map<number, number>([
    [1, 0],
    [2, 0],
    [3, 0],
  ])
  let put: Put | null = null
  let fromSend = false
  const deletes: Array<{ room: number; send: boolean; land: () => void }> = []
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: { method: string; headers: { Authorization: string } }) => {
      const key = init.headers.Authorization.replace('Bearer ', '')
      const room = roomOfKey.get(key)!
      if (init.method === 'DELETE')
        return new Promise((resolve) =>
          deletes.push({
            room,
            send: fromSend,
            land: () => {
              srev.set(room, 0)
              resolve({ ok: true })
            },
          }),
        )
      hooks.uploaded += 1
      return new Promise((resolve, reject) => {
        let parsed: (rev: number) => void = () => {}
        let parseFailed: () => void = () => {}
        put = {
          key,
          stage: 'Inflight',
          reply: resolve,
          fail: () => reject(new Error('network')),
          parse: (rev) => parsed(rev),
          parseFail: () => parseFailed(),
        }
        const json = () =>
          new Promise((ok, bad) => {
            parsed = (rev) => ok({ epoch: 'e', rev })
            parseFailed = () => bad(new Error('body'))
          })
        put.reply = (response) => resolve({ ...(response as object), json })
      })
    }),
  )

  vi.resetModules()
  const agent = await import('./agent-room.ts')

  // The world around the code.
  let pref = false
  let applyPending = false
  let playing: string | null = null
  let alive = new Set<string>(COMPANIES)
  let env = 0
  let latest = false
  let sendPc: 'Idle' | 'Ensuring' | 'Inflight' | 'Landed' | 'Parsing' | 'Deleting' = 'Idle'
  const thens = new Map<string, number>(COMPANIES.map((c) => [c, 0]))
  const waiters = new Map<string, Array<'then' | 'send'>>(COMPANIES.map((c) => [c, []]))
  const disagreements: Array<string> = []

  const rooms = (): Record<string, { roomId: string }> =>
    JSON.parse(stored.get(AGENT_ROOMS_KEY) ?? '{}')
  const roomOf = (company: string): number => {
    const record = rooms()[company]
    return record === undefined ? 0 : roomOfKey.get(record.roomId.replace('room-', ''))!
  }
  const roomNumber = (roomId: string) => roomOfKey.get(roomId.replace('room-', ''))!
  const ready = (phase: AgentSync) => phase._tag === 'Ready' || phase._tag === 'Uploading'

  const observed = (): Record<string, unknown> => {
    const phase = hooks.phase
    return {
      phase: phase._tag,
      pco: some('companyId' in phase ? phase.companyId : null),
      proom: ready(phase) ? roomNumber(phase.roomId) : 0,
      prev: ready(phase) ? phase.rev : 0,
      pref,
      apply_pending: applyPending,
      timer: vi.getTimerCount() > 0,
      playing: some(playing),
      alive: [...alive],
      rooms: COMPANIES.map((c) => [c, roomOf(c)]),
      next_room: roomOfKey.size + 1,
      thens: COMPANIES.map((c) => [c, thens.get(c)!]),
      send_pc: sendPc,
      srev: [...srev],
      dels: [...new Set(deletes.filter((d) => !d.send).map((d) => d.room))],
      ups: hooks.uploaded,
      env,
    }
  }

  const lines: Array<TraceLine> = [{ state: observed() }]
  const log = (action: string, args: ReadonlyArray<unknown> = []) =>
    lines.push({ action, args, state: observed() })

  // Calls `syncAgent` or `setAgentAccess` for `company` and books a then for its Watching; `logCall`
  // logs the call (it gets whether the call registered a then). Over an existing record the then
  // runs in the next microtask, which is logged as its own step.
  const watched = async (
    company: string | null,
    call: () => void,
    logCall: (registered: boolean) => void,
  ): Promise<void> => {
    const before = hooks.events.length
    hooks.context = company
    call()
    hooks.context = null
    const registered = company !== null && hooks.events.slice(before).includes('Watching')
    if (registered) thens.set(company, thens.get(company)! + 1)
    logCall(registered)
    if (!registered) return
    if (roomOf(company) === 0) {
      waiters.get(company)!.push('then')
      return
    }
    await flush()
    thens.set(company, thens.get(company)! - 1)
    log('then_run', [company])
  }
  const changed = () => JSON.stringify(observed()) !== JSON.stringify(lines.at(-1)!.state)
  // The Model as `syncAgent` reads it: the mocked `playingId` reads only `playing`.
  const model = () => ({ playing }) as unknown as Model

  // After a PUT ends, `send` may DELETE its Room.
  const finish = async (settle: () => void) => {
    fromSend = true
    settle()
    await flush()
    fromSend = false
    put = null
    sendPc = deletes.some((d) => d.send) ? 'Deleting' : 'Idle'
  }

  for (let turn = 0; turn < 40; turn += 1) {
    hooks.wantUpload = random() < 0.85
    const moves: Array<() => Promise<void>> = []
    const playingThens = playing === null ? 0 : thens.get(playing)!
    if (env < MAX_ENV) {
      moves.push(async () => {
        pref = !pref
        applyPending = true
        latest = true
        env += 1
        log('toggle')
      })
      for (const c of alive)
        if (playing !== c && thens.get(c)! < 2)
          moves.push(async () => {
            playing = c
            latest = true
            env += 1
            log('play', [c])
            // CompanyPage calls `syncAgent` on every Model update.
            await watched(
              c,
              () => agent.syncAgent(model()),
              (registered) => {
                if (registered || changed()) log('sync_call')
              },
            )
          })
      for (const c of alive)
        moves.push(async () => {
          alive = new Set([...alive].filter((id) => id !== c))
          if (playing === c) playing = null
          env += 1
          // The index the pruning reads: every Company but this one, so a record written late
          // for a Company deleted before stays, as in the model.
          agent.pruneAgentRooms(new Set(COMPANIES.filter((id) => id !== c)))
          log('delete', [c])
          await watched(
            playing,
            () => agent.syncAgent(model()),
            (registered) => {
              if (registered || changed()) log('sync_call')
            },
          )
        })
    }
    if (latest && playingThens < 2)
      moves.push(() =>
        watched(
          playing,
          () => agent.syncAgent(model()),
          (registered) => {
            if (registered || changed()) log('sync_call')
          },
        ),
      )
    if (applyPending && playingThens < 2)
      moves.push(async () => {
        applyPending = false
        const company = pref && hooks.phase._tag === 'Off' && latest ? playing : null
        await watched(
          company,
          () => agent.setAgentAccess(pref),
          () => log('apply_access'),
        )
      })
    for (const hash of hooks.hashes)
      if (roomOfKey.size < 3)
        moves.push(async () => {
          hooks.hashes = hooks.hashes.filter((other) => other !== hash)
          const company = hash.company!
          roomOfKey.set(hash.key, roomOfKey.size + 1)
          const queue = waiters.get(company)!
          waiters.set(company, [])
          const phaseBefore = hooks.phase
          const eventsBefore = hooks.events.length
          hash.resolve()
          await flush()
          if (queue.includes('send')) sendPc = put === null ? 'Idle' : 'Inflight'
          if (queue.length === 1 && queue[0] === 'then') {
            const model = phaseBefore._tag === 'Creating' && phaseBefore.companyId === company
            const code = hooks.events.slice(eventsBefore).includes('RoomCreated')
            if (model !== code)
              disagreements.push(
                `then_run in ${phaseBefore._tag}: code ${code ? 'takes' : 'refuses'}`,
              )
          }
          queue.forEach((waiter, index) => {
            if (waiter === 'then') thens.set(company, thens.get(company)! - 1)
            const action = waiter === 'then' ? 'then_run' : 'ensure_done'
            const args = waiter === 'then' ? [company] : []
            if (index === queue.length - 1) log(action, args)
            else lines.push({ action, args })
          })
        })
    if (vi.getTimerCount() > 0)
      moves.push(async () => {
        const phase = hooks.phase
        const guard = sendPc === 'Idle' && phase._tag === 'Ready' && latest
        const uploadsBefore = hooks.uploads
        const eventsBefore = hooks.events.length
        const hashesBefore = hooks.keys
        const ensuring = guard && roomOf((phase as { companyId: string }).companyId) === 0
        if (ensuring) {
          const company = (phase as { companyId: string }).companyId
          waiters.get(company)!.push('send')
          hooks.context = company
        }
        vi.advanceTimersByTime(5_000)
        hooks.context = null
        await flush()
        const acted =
          hooks.uploads > uploadsBefore ||
          hooks.events.length > eventsBefore ||
          hooks.keys > hashesBefore ||
          ensuring
        if (acted !== guard)
          disagreements.push(`send_start in ${phase._tag}: code ${acted ? 'takes' : 'refuses'}`)
        if (!acted) return
        sendPc = ensuring ? 'Ensuring' : put === null ? 'Idle' : 'Inflight'
        if (!ensuring && !changed()) return
        log('send_start')
      })
    const current = put as Put | null
    if (current !== null) {
      const room = roomOfKey.get(current.key)!
      if (current.stage === 'Inflight') {
        moves.push(async () => {
          srev.set(room, srev.get(room)! + 1)
          current.stage = 'Landed'
          sendPc = 'Landed'
          log('put_land')
        })
        moves.push(async () => {
          await finish(() => current.reply({ ok: false }))
          log('put_refused')
        })
      }
      if (current.stage === 'Landed')
        moves.push(async () => {
          current.reply({ ok: true })
          await flush()
          current.stage = 'Parsing'
          sendPc = 'Parsing'
          log('put_ok')
        })
      if (current.stage === 'Parsing')
        moves.push(async () => {
          await finish(() => current.parse(srev.get(room)!))
          log('parsed')
        })
      moves.push(async () => {
        await finish(() => (current.stage === 'Parsing' ? current.parseFail() : current.fail()))
        log('put_network_error')
      })
    }
    const own = deletes.find((d) => d.send)
    if (own !== undefined)
      moves.push(async () => {
        deletes.splice(deletes.indexOf(own), 1)
        own.land()
        await flush()
        sendPc = 'Idle'
        log('off_deleted')
      })
    for (const room of new Set(deletes.filter((d) => !d.send).map((d) => d.room)))
      moves.push(async () => {
        // Every DELETE in flight for that Room lands together: the model keeps a set.
        for (const d of deletes.filter((other) => !other.send && other.room === room)) {
          deletes.splice(deletes.indexOf(d), 1)
          d.land()
        }
        await flush()
        log('delete_land', [room])
      })
    if (moves.length === 0) break
    await pick(moves)()
  }
  agent.setAgentAccess(false)
  await flush()
  return { lines, disagreements }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('agent-room.ts follows agent_sync.spock through random moves', async () => {
  const seen = new Set<string>()
  const disagreements = new Set<string>()
  for (let seed = 1; seed <= 70; seed += 1) {
    const result = await run(seed)
    for (const line of result.lines) if (line.action !== undefined) seen.add(line.action)
    for (const line of result.disagreements) disagreements.add(line)
    expect(traceRefusal('agent_sync.spock', 'code', result.lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [
      'apply_access',
      'delete',
      'delete_land',
      'ensure_done',
      'off_deleted',
      'parsed',
      'play',
      'put_land',
      'put_network_error',
      'put_ok',
      'put_refused',
      'send_start',
      'sync_call',
      'then_run',
      'toggle',
    ].sort(),
  )
  expect([...disagreements]).toEqual([])
}, 60_000)
