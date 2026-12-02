import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { newGame } from '@quorum/simulation/company'
import { Message } from './message.ts'
import { initialModel, update } from './update.ts'
import { pruneAgentRooms, setAgentAccess, syncAgent } from './agent-room.ts'
import type { Model } from './model.ts'
import { SAVE_FORMAT } from './save-file.ts'
import { fileFor } from './saves.ts'

type Call = Readonly<{ method: string; key: string }>

const playing = (id: string): Model => {
  const game = newGame()
  const file = fileFor({
    id,
    name: id,
    logo: 'bolt',
    founding: game.founding,
    game,
    now: 1,
  })
  const index = JSON.stringify({ lastPlayed: id, companies: [file] })
  const waiting = update(initialModel(), Message.SavesLoaded({ index, now: 0 })).model
  const json = JSON.stringify({ format: SAVE_FORMAT, ...game })
  const loaded = update(waiting, Message.CompanyLoaded({ id, open: true, json })).model
  return { ...loaded, prefs: { ...loaded.prefs, agentAccess: true } }
}

const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 30))
}

describe('agent room sync', () => {
  const calls: Array<Call> = []

  /* Creating the write key hashes it, which can outlast one settle on a loaded runner. Advance the
     sync interval until the first upload has gone out. */
  const tick = async (): Promise<void> => {
    await settle()
    for (let attempt = 0; attempt < 20; attempt++) {
      vi.advanceTimersByTime(5_000)
      await settle()
      if (calls.some((call) => call.method === 'PUT')) return
    }
  }
  let putReply: 'lost' | 'ok' = 'ok'
  let lose: () => void = () => {}

  beforeEach(() => {
    calls.length = 0
    putReply = 'ok'
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { method: string; headers: { Authorization: string } }) => {
        calls.push({ method: init.method, key: init.headers.Authorization })
        if (init.method === 'PUT' && putReply === 'lost')
          return new Promise<Response>((_, reject) => {
            lose = () => reject(new Error('offline'))
          })
        return new Response(JSON.stringify({ epoch: 'e', rev: 1 }), { status: 200 })
      }),
    )
  })
  afterEach(() => {
    setAgentAccess(false)
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  test('a Model update before the access setting still starts and stops the sync', async () => {
    const model = playing('c-sync')
    syncAgent(model)
    setAgentAccess(true)
    await tick()
    const key = calls.find((call) => call.method === 'PUT')?.key
    expect(key).toBeDefined()
    syncAgent({ ...model, prefs: { ...model.prefs, agentAccess: false } })
    setAgentAccess(false)
    await settle()
    expect(calls.some((call) => call.method === 'DELETE' && call.key === key)).toBe(true)
  })

  test('a PUT that fails after access went off still deletes the Room', async () => {
    putReply = 'lost'
    const model = playing('c-lost')
    setAgentAccess(true)
    syncAgent(model)
    await tick()
    setAgentAccess(false)
    lose()
    await settle()
    const puts = calls.filter((call) => call.method === 'PUT')
    const key = puts[0]?.key
    expect(key).toBeDefined()
    // clearAll's DELETE, then the one `send` makes after the lost reply.
    expect(calls.filter((call) => call.method === 'DELETE' && call.key === key)).toHaveLength(2)
  })

  test('pruning a Company deletes its Room before the key is dropped', async () => {
    const model = playing('c-prune')
    setAgentAccess(true)
    syncAgent(model)
    await tick()
    const put = calls.find((call) => call.method === 'PUT')
    expect(put).toBeDefined()
    pruneAgentRooms(new Set())
    await settle()
    expect(calls.some((call) => call.method === 'DELETE' && call.key === put?.key)).toBe(true)
  })
})
