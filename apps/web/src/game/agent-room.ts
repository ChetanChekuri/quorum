import { Option, Schema } from 'effect'
import { AGENT_ROOM_PATH } from '@quorum/rpc'
import type { Ack } from '@quorum/agent/snapshot'
import { newWriteKey, roomIdOf } from '@quorum/agent/room-id'
import { uploadOf, type SyncState } from '@quorum/agent/sync'
import { snapshotOfModel } from './agent-tools.ts'
import { playingId, type Model } from './model.ts'
import { AgentSync, agentSyncEnabled, agentSyncStep } from './agent-sync-machine.ts'
import { AGENT_ROOMS_KEY, readStored, writeStored } from './storage.ts'

const INTERVAL_MS = 5_000

type RoomRecord = Readonly<{ writeKey: string; roomId: string; epoch: string }>

const RoomRecord = Schema.Struct({
  writeKey: Schema.String,
  roomId: Schema.String,
  epoch: Schema.String,
})
const Rooms = Schema.Record(Schema.String, RoomRecord)
const decodeRooms = Schema.decodeUnknownOption(Schema.fromJsonString(Rooms))

let memory: Record<string, RoomRecord> = {}
const pending = new Map<string, Promise<RoomRecord>>()
let phase: AgentSync = { _tag: 'Off' }
let timer: ReturnType<typeof setInterval> | undefined
let latest: Model | null = null
let active: Readonly<{ companyId: string; room: RoomRecord }> | null = null
let sync: SyncState | null = null
let sending = false

const readRooms = (): Record<string, RoomRecord> => {
  const stored = readStored(AGENT_ROOMS_KEY)
  return stored === null ? memory : Option.getOrElse(decodeRooms(stored), () => memory)
}

const writeRooms = (rooms: Record<string, RoomRecord>): void => {
  memory = rooms
  writeStored(AGENT_ROOMS_KEY, JSON.stringify(rooms))
}

export const agentRoomId = (companyId: string): string | null =>
  readRooms()[companyId]?.roomId ?? null

export const pruneAgentRooms = (companyIds: ReadonlySet<string>): void => {
  const rooms = readRooms()
  const dropped = Object.entries(rooms).filter(([id]) => !companyIds.has(id))
  if (dropped.length === 0) return
  // The DELETE goes out with the write key before the record is dropped.
  for (const [id, room] of dropped) {
    void deleteRoom(room)
    if (active?.companyId === id) {
      active = null
      sync = null
    }
  }
  writeRooms(Object.fromEntries(Object.entries(rooms).filter(([id]) => companyIds.has(id))))
}

const deleteRoom = async (room: RoomRecord): Promise<void> => {
  try {
    await fetch(AGENT_ROOM_PATH, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${room.writeKey}` },
    })
  } catch {
    // The Room expires on its own.
  }
}

const ensureRoom = (companyId: string): Promise<RoomRecord> => {
  const existing = readRooms()[companyId]
  if (existing) return Promise.resolve(existing)
  const waiting = pending.get(companyId)
  if (waiting) return waiting
  const made = (async () => {
    const writeKey = newWriteKey()
    const record: RoomRecord = {
      writeKey,
      roomId: await roomIdOf(writeKey),
      epoch: crypto.randomUUID(),
    }
    const rooms = readRooms()
    if (rooms[companyId] === undefined) {
      rooms[companyId] = record
      writeRooms(rooms)
    }
    return rooms[companyId] ?? record
  })().finally(() => pending.delete(companyId))
  pending.set(companyId, made)
  return made
}

const stillReady = (companyId: string, roomId: string): boolean =>
  phase._tag === 'Ready' && phase.companyId === companyId && phase.roomId === roomId

const send = async (): Promise<void> => {
  if (sending || phase._tag !== 'Ready' || latest === null) return
  sending = true
  try {
    const { companyId, roomId, rev: knownRev } = phase
    const room = await ensureRoom(companyId)
    if (!stillReady(companyId, roomId)) return
    if (room.roomId !== roomId) {
      phase = agentSyncStep(phase, {
        _tag: 'RoomCreated',
        companyId,
        roomId: room.roomId,
        epoch: room.epoch,
      })
      return
    }
    if (active?.room.roomId !== room.roomId) {
      active = { companyId, room }
      sync = { epoch: room.epoch, rev: knownRev, acked: null, headJson: null }
    }
    if (sync === null) return

    const upload = uploadOf(snapshotOfModel(latest), sync)
    if (upload === null) return

    phase = agentSyncStep(phase, { _tag: 'Uploading' })
    try {
      const response = await fetch(AGENT_ROOM_PATH, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${room.writeKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(upload),
      })
      if (!response.ok) {
        phase = agentSyncStep(phase, { _tag: 'Failed', reason: 'upload refused' })
      } else {
        const ack = (await response.json()) as Ack
        if (agentSyncEnabled(phase)) {
          sync = {
            epoch: ack.epoch,
            rev: ack.rev,
            acked: ack,
            headJson: JSON.stringify(upload.head),
          }
          phase = agentSyncStep(phase, { _tag: 'Uploaded', rev: ack.rev })
        }
      }
    } catch {
      phase = agentSyncStep(phase, { _tag: 'Failed', reason: 'network' })
    }
    // Whatever the PUT did, it may have landed after the DELETE that turned access off, or
    // after the record was pruned, and it recreates the Room.
    if (!agentSyncEnabled(phase) || readRooms()[companyId]?.roomId !== room.roomId)
      await deleteRoom(room)
  } finally {
    sending = false
  }
}

const clearAll = async (): Promise<void> => {
  active = null
  sync = null
  await Promise.all(Object.values(readRooms()).map(deleteRoom))
}

export const syncAgent = (model: Model): void => {
  latest = model
  // Only setAgentAccess turns the machine on or off, so the order of the two never matters.
  if (phase._tag === 'Off') return
  const companyId = playingId(model)
  if (companyId === null) return
  if (phase._tag === 'Creating' && phase.companyId === companyId) return
  if ((phase._tag === 'Ready' || phase._tag === 'Uploading') && phase.companyId === companyId)
    return
  phase = agentSyncStep(phase, { _tag: 'Watching', companyId })
  void ensureRoom(companyId).then((room) => {
    if (phase._tag === 'Creating' && phase.companyId === companyId)
      phase = agentSyncStep(phase, {
        _tag: 'RoomCreated',
        companyId,
        roomId: room.roomId,
        epoch: room.epoch,
      })
  })
}

export const setAgentAccess = (on: boolean): void => {
  if (on === agentSyncEnabled(phase)) return
  if (on) {
    phase = agentSyncStep(phase, { _tag: 'Enabled' })
    if (latest !== null) syncAgent(latest)
    timer ??= setInterval(() => void send(), INTERVAL_MS)
    void send()
  } else {
    phase = agentSyncStep(phase, { _tag: 'Disabled' })
    if (timer !== undefined) clearInterval(timer)
    timer = undefined
    void clearAll()
  }
}
