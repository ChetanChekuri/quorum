// Drives the browser Room phase (room-machine.ts `roomStep`, and the RoomStatusChanged handler in
// update/room.ts for the socket's statuses) through random moves and checks each run against
// `code` in verification/room_client.spock. The socket's status is an event the handler reads,
// not state the app keeps, so only the phase is logged. Each move is also tried from every state
// the run reaches, and the code's answer (the phase changed or not) is compared with the model's
// guard for that move; a move the code takes and the model refuses is not made in the run.
import { expect, test } from 'vitest'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import { roomStep, type RoomPhase } from './room-machine.ts'
import { Message } from './message.ts'
import { initialModel, update } from './update.ts'
import type { RoomStatus } from '@/platform/room-socket.ts'

type Phase = RoomPhase['_tag']
type Move = 'connect' | 'welcome' | 'left' | 'ended' | 'closed' | 'error' | 'full'

const base = initialModel()

const onStatus = (phase: RoomPhase, status: RoomStatus): RoomPhase =>
  update({ ...base, room: { ...base.room, phase } }, Message.RoomStatusChanged({ status })).model
    .room.phase

// What the code does with each move: the next phase, the same object when it ignores it.
const codeStep = (phase: RoomPhase, move: Move): RoomPhase => {
  switch (move) {
    case 'connect':
      return roomStep(phase, { _tag: 'Connecting', code: 'ROOM' })
    case 'welcome':
      return roomStep(phase, { _tag: 'Joined', seat: 's1', owner: false })
    case 'left':
      return roomStep(phase, { _tag: 'Left' })
    case 'ended':
      return roomStep(phase, { _tag: 'Ended', reason: 'expired' })
    default:
      return onStatus(phase, move)
  }
}

// Whether room_client.spock has a step for the move that changes the phase. Its `fail` on a
// Reconnecting phase changes only the status, which the app does not keep. `full` needs status
// Full, which no step of the model sets, and the model has no step for the server's Ended.
const modelAllows = (phase: Phase, move: Move): boolean => {
  switch (move) {
    case 'connect':
      return phase === 'Idle' || phase === 'Closed' || phase === 'Failed'
    case 'welcome':
      return phase === 'Connecting' || phase === 'Reconnecting' || phase === 'Failed'
    case 'left':
      return phase !== 'Idle'
    case 'closed':
    case 'error':
      return phase === 'Connecting' || phase === 'Online'
    case 'full':
    case 'ended':
      return false
  }
}

const MOVES: ReadonlyArray<Move> = [
  'connect',
  'welcome',
  'left',
  'ended',
  'closed',
  'error',
  'full',
]

const lineOf = (move: Move, before: RoomPhase, after: RoomPhase): TraceLine => {
  const state = { phase: after._tag }
  if (move === 'closed' && before._tag === 'Online') return { action: 'drop', state }
  if (move === 'closed' || move === 'error')
    return { action: 'fail', args: [move === 'closed' ? 'Closed' : 'Error'], state }
  return { action: move, state }
}

test('the Room phase follows room_client.spock through random moves', () => {
  const disagreements = new Set<string>()
  const seen = new Set<string>()
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed)
    let phase: RoomPhase = { _tag: 'Idle' }
    let failures = 0
    const lines: Array<TraceLine> = [
      { state: { phase: 'Idle', status: 'Open', welcomed: false, failures: 0 } },
    ]
    for (let step = 0; step < 30; step += 1) {
      for (const move of MOVES) {
        const takes = codeStep(phase, move) !== phase
        if (takes !== modelAllows(phase._tag, move))
          disagreements.add(`${move} in ${phase._tag}: code ${takes ? 'takes' : 'refuses'} it`)
      }
      const move = MOVES[Math.floor(random() * MOVES.length)]!
      if (!modelAllows(phase._tag, move)) continue
      const next = codeStep(phase, move)
      if (next === phase) continue
      const line = lineOf(move, phase, next)
      if (line.action === 'fail' && failures === 3) continue
      if (line.action === 'fail') failures += 1
      seen.add(line.action!)
      lines.push(line)
      phase = next
    }
    expect(traceRefusal('room_client.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual(['connect', 'drop', 'fail', 'left', 'welcome'])
  // Where the code and the model disagree; see the report in the model's test notes.
  expect([...disagreements].sort()).toEqual([
    'connect in Online: code takes it',
    'ended in Connecting: code takes it',
    'ended in Online: code takes it',
    'ended in Reconnecting: code takes it',
    'full in Connecting: code takes it',
    'full in Online: code takes it',
  ])
}, 60_000)
