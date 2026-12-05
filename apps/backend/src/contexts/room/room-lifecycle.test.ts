// Drives a Room's lifecycle through room.ts (`openRoom`, `join`, `leave`, `resting`, `expired`,
// `advance`, `startVote`, `ballot`, `restoreRoom`) and the machine's own `step` (Revived), with
// random moves, and checks each run against `code` in apps/web/verification/room_lifecycle.spock.
// The test plays the RoomObject around them: it counts the one socket (`fetch` refuses an Ended
// Room or a gone one), and a `wake` drops it. One seat, as in the model. `now` is the wall clock
// at W0 or W1, more than ROOM_IDLE_MS apart. `steps`, `revivals` and `rests` count the moves the
// code accepted, and `vote` is the model's flag: true from the first vote opened until it passes.
// A run ends when the Room is gone. Each move is also tried from every state the run reaches, and
// the code's answer is compared with the model's guard for it.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import { newGame } from '@quorum/simulation/company'
import { seeded, traceRefusal, type TraceLine } from '../../../test/spock.ts'
import { RoomLifecycleEvent, step as stepLifecycle } from './room-lifecycle-machine.ts'
import {
  advance,
  ballot,
  expired,
  join,
  leave,
  openRoom,
  resting,
  restoreRoom,
  startVote,
  ROOM_IDLE_MS,
  type RoomState,
} from './room.ts'

const SEAT = 'p1'
const W0 = 1_000
const W1 = W0 + ROOM_IDLE_MS + 1

type World = {
  state: RoomState
  exists: boolean
  sockets: number
  // The socket has said Hello and holds the seat: only such a socket can send a vote frame.
  greeted: boolean
  now: 0 | 1
  steps: number
  vote: boolean
  revivals: number
  rests: number
}

const wall = (world: World): number => (world.now === 0 ? W0 : W1)

const observed = (world: World): Record<string, unknown> => {
  const lifecycle = world.state.lifecycle
  return {
    phase: lifecycle._tag,
    seats: world.state.seats.length,
    sockets: world.sockets,
    // A Live or Ended Room keeps no `since`; the model keeps the last one.
    ...(lifecycle._tag === 'Idle' || lifecycle._tag === 'Abandoned'
      ? { since: lifecycle.since === W0 ? 0 : 1 }
      : {}),
    now: world.now,
    exists: world.exists,
    steps: world.steps,
    vote: world.vote,
    revivals: world.revivals,
    rests: world.rests,
  }
}

const MOVES = [
  'tick',
  'wake',
  'connect',
  'hello',
  'leave',
  'expire',
  'step',
  'rest',
  'start_vote',
  'exit_passes',
  'clear',
  'revive',
] as const
type Move = (typeof MOVES)[number]

// The code's answer to a move: the World after it and the model's action name, or null when the
// code refused it or it changed nothing.
const codeStep = (world: World, move: Move): Readonly<{ world: World; action: string }> | null => {
  const { state } = world
  const now = wall(world)
  const tag = state.lifecycle._tag
  if (!world.exists) return null
  switch (move) {
    case 'tick':
      return world.now === 0 ? { world: { ...world, now: 1 }, action: 'tick' } : null
    case 'wake': {
      // The constructor restores what `save` wrote; no socket is attached.
      if (world.sockets === 0 || tag === 'Ended') return null
      const restored = restoreRoom(JSON.parse(JSON.stringify(state)) as RoomState, 'test')
      if (restored === null) throw new Error('restoreRoom refused its own Room')
      return { world: { ...world, state: restored, sockets: 0, greeted: false }, action: 'wake' }
    }
    case 'connect':
      // room-object.ts `fetch`.
      if (tag === 'Ended' || world.sockets >= 1) return null
      return { world: { ...world, sockets: 1 }, action: 'connect' }
    case 'hello': {
      if (world.sockets === 0) return null
      const joined = join(state, { id: SEAT, name: 'Ada' }, now)
      if (
        Result.isFailure(joined) ||
        (!joined.success.newSeat && joined.success.state.lifecycle === state.lifecycle)
      )
        return null
      return {
        world: { ...world, state: joined.success.state, greeted: true },
        action: joined.success.newSeat ? 'join' : 'rejoin',
      }
    }
    case 'leave': {
      // `part`: `leave`, then `rest` closes every socket and `stop` rests the Room.
      const left = leave(state, SEAT, now)
      if (left === state) return null
      return {
        world: { ...world, state: resting(left, now), sockets: 0, greeted: false },
        action: 'leave',
      }
    }
    case 'expire':
      return expired(state, now) ? { world: { ...world, exists: false }, action: 'expire' } : null
    case 'step': {
      if (world.sockets === 0 || world.steps >= 1) return null
      const advanced = advance(state, state.lastStepAt + 100, state.lastStepAt)
      if (advanced.steps === 0) return null
      return { world: { ...world, state: advanced.state, steps: 1 }, action: 'step' }
    }
    case 'rest': {
      // `stop` from `alarm`: a Room that is not Live, or has no socket.
      if (tag === 'Ended' || (tag === 'Live' && world.sockets > 0) || world.rests >= 1) return null
      return { world: { ...world, state: resting(state, now), rests: 1 }, action: 'rest' }
    }
    case 'start_vote': {
      if (world.vote || !world.greeted) return null
      const started = startVote(state, SEAT, 'exit')
      if (Result.isFailure(started)) return null
      return { world: { ...world, state: started.success, vote: true }, action: 'start_vote' }
    }
    case 'exit_passes': {
      if (!world.greeted) return null
      const outcome = ballot(state, SEAT, true)
      if (outcome.passed !== 'exit') return null
      return { world: { ...world, state: outcome.state, vote: false }, action: 'exit_passes' }
    }
    case 'clear':
      return { world: { ...world, exists: false }, action: 'clear' }
    case 'revive': {
      if (world.revivals >= 1) return null
      const lifecycle = stepLifecycle(state.lifecycle, RoomLifecycleEvent.cases.Revived.make({}))
      if (lifecycle === state.lifecycle) return null
      return {
        world: { ...world, state: { ...state, lifecycle }, revivals: world.revivals + 1 },
        action: 'revive',
      }
    }
  }
}

// room_lifecycle.spock's guards, without its bounds, for the moves the pure code decides.
const modelAllows = (world: World, move: Move): boolean => {
  const tag = world.state.lifecycle._tag
  const seats = world.state.seats.length
  const since =
    tag === 'Idle' || tag === 'Abandoned' ? (world.state.lifecycle.since === W0 ? 0 : 1) : 0
  const isExpired = (tag === 'Idle' || tag === 'Abandoned') && world.now > since
  switch (move) {
    case 'hello':
      // join or rejoin, with a socket
      return tag !== 'Ended' && !isExpired && (seats === 0 || tag === 'Idle' || tag === 'Abandoned')
    case 'expire':
      return isExpired
    case 'step':
      return tag === 'Live'
    case 'start_vote':
      return tag === 'Live' && seats > 0 && !world.vote
    case 'revive':
      return tag !== 'Live'
    default:
      return true
  }
}

const CHECKED: ReadonlyArray<Move> = ['hello', 'expire', 'step', 'start_vote', 'revive']

test('the Room lifecycle follows room_lifecycle.spock through random moves', () => {
  const seen = new Set<string>()
  const disagreements = new Set<string>()
  for (let seed = 1; seed <= 80; seed += 1) {
    const random = seeded(seed)
    let world: World = {
      state: openRoom({
        name: 'Acme',
        game: newGame(),
        samples: [],
        token: 'secret',
        simVersion: 'test',
        wall: W0,
      }),
      exists: true,
      sockets: 0,
      greeted: false,
      now: 0,
      steps: 0,
      vote: false,
      revivals: 0,
      rests: 0,
    }
    const lines: Array<TraceLine> = [{ state: observed(world) }]
    for (let turn = 0; turn < 60 && world.exists; turn += 1) {
      for (const move of CHECKED) {
        // The bounds are the test's, not the code's: try the move with them lifted, and with the
        // model's vote flag read from the code's vote.
        const probe = {
          ...world,
          sockets: 1,
          greeted: true,
          steps: 0,
          revivals: 0,
          vote: world.state.vote._tag === 'Open',
        }
        const did = codeStep(probe, move) !== null
        if (did !== modelAllows(probe, move))
          disagreements.add(
            `${move} in ${world.state.lifecycle._tag}: code ${did ? 'takes' : 'refuses'}`,
          )
      }
      const move = MOVES[Math.floor(random() * MOVES.length)]!
      if ((move === 'clear' || move === 'expire') && random() < 0.9) continue
      // `rests` stops at one, so spend it mostly on a Live Room, and let an Abandoned Room wait
      // for its seat to come back.
      if (move === 'rest' && world.state.lifecycle._tag !== 'Live' && random() < 0.9) continue
      if (move === 'leave' && world.state.lifecycle._tag === 'Abandoned' && random() < 0.9) continue
      const result = codeStep(world, move)
      if (result === null) continue
      world = result.world
      seen.add(result.action)
      lines.push({ action: result.action, state: observed(world) })
      // `ballot` hands the Room over at once: `handOver` clears it.
      if (result.action === 'exit_passes') {
        world = { ...world, exists: false }
        lines.push({ action: 'clear', state: observed(world) })
      }
    }
    expect(traceRefusal('room_lifecycle.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual(
    [...MOVES.filter((move) => move !== 'hello'), 'join', 'rejoin'].sort(),
  )
  expect([...disagreements]).toEqual([])
}, 60_000)
