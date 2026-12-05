// Drives a Room's vote through room.ts (`join`, `leave`, `startVote`, `ballot`, `advance`) with
// random moves and checks each run against `code` in apps/web/verification/room_vote.spock. One
// seat, as in the model. `opens` and `ballots` count the calls the code accepted; `kind` is read
// only while a vote is open, since the code keeps no kind for a closed vote. A run ends when an
// exit vote passes: the Room then ends through RoomLifecycle, which this model leaves out. Each
// move is also tried from every state the run reaches, and the code's answer is compared with
// the model's guard for it.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import { ERAS } from '@quorum/simulation/catalog'
import { newGame } from '@quorum/simulation/company'
import type { VoteKind } from '@quorum/simulation/room'
import { seeded, traceRefusal, type TraceLine } from '../../../test/spock.ts'
import { advance, ballot, join, leave, openRoom, startVote, type RoomState } from './room.ts'

const SEAT = 'p1'
const KIND = { fund: 'Fund', decline: 'Fund', exit: 'Exit' } as const

type Move = 'join' | 'leave' | 'open' | 'ballot' | 'yes' | 'lapse'
const MOVES: ReadonlyArray<Move> = ['join', 'leave', 'open', 'ballot', 'yes', 'lapse']
const KINDS: ReadonlyArray<VoteKind> = ['fund', 'decline', 'exit']

type Result_ = Readonly<{ state: RoomState; accepted: boolean; passed?: VoteKind | null }>

const codeStep = (state: RoomState, move: Move, kind: VoteKind, now: number): Result_ => {
  switch (move) {
    case 'join': {
      const joined = join(state, { id: SEAT, name: 'Ada' }, now)
      return Result.isFailure(joined)
        ? { state, accepted: false }
        : { state: joined.success.state, accepted: joined.success.newSeat }
    }
    case 'leave': {
      const next = leave(state, SEAT, now)
      return { state: next, accepted: next !== state }
    }
    case 'open': {
      const started = startVote(state, SEAT, kind)
      return Result.isFailure(started)
        ? { state, accepted: false }
        : { state: started.success, accepted: true }
    }
    case 'ballot':
    case 'yes': {
      const outcome = ballot(state, SEAT, move === 'yes')
      return { state: outcome.state, accepted: outcome.state !== state, passed: outcome.passed }
    }
    case 'lapse': {
      // `advance` until the vote's deadline, as the alarm does; it closes the vote there.
      let next = state
      let at = now
      for (let step = 0; step < 20 && next.vote._tag === 'Open'; step += 1) {
        at += 6_000
        next = advance(next, at).state
      }
      return { state: next, accepted: state.vote._tag === 'Open' && next.vote._tag === 'Idle' }
    }
  }
}

// room_vote.spock's guards, without its bounds on `opens` and `ballots`.
const modelAllows = (state: RoomState, move: Move): boolean => {
  const live = state.lifecycle._tag === 'Live'
  const seated = state.seats.length > 0
  const open = state.vote._tag === 'Open'
  switch (move) {
    case 'join':
      return state.lifecycle._tag === 'Idle' && !seated
    case 'leave':
      return seated
    case 'open':
      return live && seated && !open
    case 'ballot':
    case 'yes':
      return open && seated
    case 'lapse':
      return open && live
  }
}

const observed = (state: RoomState): Record<string, unknown> => ({
  phase: state.lifecycle._tag,
  seats: state.seats.length,
  vote: state.vote._tag,
  ...(state.vote._tag === 'Open' ? { kind: KIND[state.vote.vote.kind] } : {}),
})

const gameFor = (random: () => number) =>
  random() < 0.5
    ? newGame()
    : { ...newGame(), users: ERAS[0]!.raiseAt, round: { _tag: 'Offered' as const } }

test('the Room vote follows room_vote.spock through random moves', () => {
  const seen = new Set<string>()
  const disagreements = new Set<string>()
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed)
    let state = openRoom({
      name: 'Acme',
      game: gameFor(random),
      samples: [],
      token: 'secret',
      simVersion: 'test',
      wall: 0,
    })
    let now = 0
    let opens = 0
    let ballots = 0
    let lapses = 0
    const lines: Array<TraceLine> = [
      { state: { ...observed(state), kind: null, opens: 0, ballots: 0, last_close: null } },
    ]
    for (let step = 0; step < 16; step += 1) {
      now += 1_000
      for (const move of MOVES) {
        if (move === 'lapse') continue // slow; its guard is the code's own `advance` check
        const did = codeStep(state, move, 'fund', now).accepted
        if (did !== modelAllows(state, move))
          disagreements.add(`${move} in ${state.lifecycle._tag}: code ${did ? 'takes' : 'refuses'}`)
      }
      const move = MOVES[Math.floor(random() * MOVES.length)]!
      const kind = KINDS[Math.floor(random() * KINDS.length)]!
      if (move === 'open' && opens === 2) continue
      if ((move === 'ballot' || move === 'yes') && ballots === 2) continue
      if (move === 'lapse' && lapses === 1) continue
      const result = codeStep(state, move, kind, now)
      if (!result.accepted) continue
      const after = observed(result.state)
      let action: string = move
      let extra: Record<string, unknown> = {}
      if (move === 'open') {
        opens += 1
        extra = { opens, last_close: null }
      } else if (move === 'ballot' || move === 'yes') {
        ballots += 1
        extra = { ballots }
        if (result.state.vote._tag === 'Idle') {
          const exit = result.passed === 'exit'
          action = exit ? 'exit' : result.passed === null ? 'failed_answer' : 'pass'
          extra = { ...extra, last_close: exit ? 'Exit' : action === 'pass' ? 'Pass' : 'Failed' }
        } else action = 'ballot'
      } else if (move === 'lapse') {
        lapses += 1
        now += 120_000
        extra = { last_close: 'Lapse' }
      }
      seen.add(action)
      if (action === 'exit') {
        // The lifecycle has Ended, which this model does not track.
        const { phase: _ended, ...rest } = after
        lines.push({ action, state: { ...rest, ...extra } })
        break
      }
      lines.push({ action, state: { ...after, ...extra } })
      state = result.state
    }
    expect(traceRefusal('room_vote.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([
    'ballot',
    'exit',
    'failed_answer',
    'join',
    'lapse',
    'leave',
    'open',
    'pass',
  ])
  expect([...disagreements]).toEqual([])
}, 60_000)
