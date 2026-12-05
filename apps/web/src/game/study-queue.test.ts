// Drives the Study queue through random moves and checks each run against `code` in
// verification/study_queue.spock. `study`, `cancelStudy` and `moveStudy` (actions.ts) are called
// as the player calls them; tick, finish and drop send the queue machine the events
// `advanceStudies` (studies.ts) sends: Ticked for the head, Finished after a tick of the head, and
// Cancelled for one id already researched. The model's a, b and c are php-fpm, opcache (which
// needs php-fpm) and gzip. Each move is also tried from every state the run reaches, and the
// code's answer is compared with the model's guard for it.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import { newGame } from '@quorum/simulation/company'
import { cancelStudy, moveStudy, study } from '@quorum/simulation/actions'
import { queueStep, studyList, type StudyQueue } from '@quorum/simulation/study-machine'
import type { Game, ResearchId } from '@quorum/simulation/state'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'

const IDS = ['php-fpm', 'opcache', 'gzip'] as const satisfies ReadonlyArray<ResearchId>
const ATOM: Record<(typeof IDS)[number], string> = { 'php-fpm': 'A', opcache: 'B', gzip: 'C' }
type Id = (typeof IDS)[number]

type Move =
  | Readonly<{ action: 'add'; id: Id; first: boolean }>
  | Readonly<{ action: 'cancel' | 'drop' | 'move_up' | 'move_down'; id: Id }>
  | Readonly<{ action: 'tick' | 'finish' }>

const MOVES: ReadonlyArray<Move> = [
  ...IDS.flatMap((id) => [
    { action: 'add', id, first: false } as const,
    { action: 'add', id, first: true } as const,
    { action: 'cancel', id } as const,
    { action: 'drop', id } as const,
    { action: 'move_up', id } as const,
    { action: 'move_down', id } as const,
  ]),
  { action: 'tick' },
  { action: 'finish' },
]

const order = (queue: StudyQueue): ReadonlyArray<Id> =>
  studyList(queue).map((entry) => entry.id as Id)

type World = Readonly<{ game: Game; ticked: Id | null; finished: number; cancels: number }>

// The code's answer: the next world, or null when it refuses.
const codeStep = (world: World, move: Move): World | null => {
  const game = world.game
  const action = (result: Result.Result<Game, unknown>) =>
    Result.isFailure(result) ? null : { ...world, game: result.success }
  const queue = (studies: StudyQueue) =>
    studies === game.studies ? null : { ...world, game: { ...game, studies } }
  switch (move.action) {
    case 'add':
      return action(study(game, move.id, move.first))
    case 'cancel': {
      const next = action(cancelStudy(game, move.id))
      return next && { ...next, cancels: world.cancels + 1 }
    }
    case 'move_up':
      return action(moveStudy(game, move.id, -1))
    case 'move_down':
      return action(moveStudy(game, move.id, 1))
    case 'drop':
      return order(game.studies).includes(move.id)
        ? queue(queueStep(game.studies, { _tag: 'Cancelled', ids: [move.id] }))
        : null
    case 'tick': {
      const head = studyList(game.studies)[0]
      if (!head) return null
      const next = queue(
        queueStep(game.studies, {
          _tag: 'Ticked',
          study: { ...head, phase: { _tag: 'Running', progress: head.phase.progress + 0.25 } },
        }),
      )
      return next && { ...next, ticked: head.id as Id }
    }
    case 'finish': {
      const head = studyList(game.studies)[0]
      if (!head || world.ticked !== head.id) return null
      const next = queue(queueStep(game.studies, { _tag: 'Finished' }))
      return next && { ...next, finished: world.finished + 1 }
    }
  }
}

// study_queue.spock's guards, over the queue the code holds.
const needs = (x: Id, y: Id) => x === 'opcache' && y === 'php-fpm'
const modelAllows = (world: World, move: Move): boolean => {
  const q = order(world.game.studies)
  switch (move.action) {
    case 'add':
      return !q.includes(move.id) || move.first
    case 'cancel':
    case 'drop':
      return q.includes(move.id)
    case 'move_up': {
      const i = q.indexOf(move.id)
      return i > 0 && !needs(move.id, q[i - 1]!)
    }
    case 'move_down': {
      const i = q.indexOf(move.id)
      return i !== -1 && i < q.length - 1 && !needs(q[i + 1]!, move.id)
    }
    case 'tick':
      return q.length > 0
    case 'finish':
      return q.length > 0 && world.ticked === q[0]
  }
}

const name = (move: Move) =>
  move.action === 'add'
    ? `add(${move.id}, ${move.first})`
    : 'id' in move
      ? `${move.action}(${move.id})`
      : move.action

test('the Study queue follows study_queue.spock through random moves', () => {
  const seen = new Set<string>()
  const disagreements = new Set<string>()
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed)
    let world: World = { game: newGame(), ticked: null, finished: 0, cancels: 0 }
    const lines: Array<TraceLine> = [
      { state: { q: [], tag: 'Empty', ticked: null, cancelled: null, cancels: 0, finished: 0 } },
    ]
    for (let step = 0; step < 30; step += 1) {
      for (const move of MOVES) {
        const next = codeStep(world, move)
        // An accepted move that leaves the order alone (a tick, or a move onto itself) still counts.
        const takes =
          next !== null && (move.action === 'tick' || next.game.studies !== world.game.studies)
        if (takes !== modelAllows(world, move))
          disagreements.add(
            `${name(move)} on [${order(world.game.studies).join(', ')}]: code ${takes ? 'takes' : 'refuses'} it`,
          )
      }
      const move = MOVES[Math.floor(random() * MOVES.length)]!
      if (move.action === 'cancel' && world.cancels === 1) continue
      if (move.action === 'finish' && world.finished === 1) continue
      const next = codeStep(world, move)
      if (next === null) continue
      const before = order(world.game.studies)
      const after = order(next.game.studies)
      world = next
      if (move.action !== 'tick' && JSON.stringify(before) === JSON.stringify(after)) continue
      seen.add(move.action)
      const args =
        move.action === 'add'
          ? [ATOM[move.id], move.first]
          : 'id' in move
            ? [ATOM[move.id]]
            : undefined
      lines.push({
        action: move.action,
        ...(args ? { args } : {}),
        state: {
          q: after.map((id) => ATOM[id]),
          tag: next.game.studies._tag === 'Empty' ? 'Empty' : 'Working',
          cancels: next.cancels,
          finished: next.finished,
        },
      })
    }
    expect(traceRefusal('study_queue.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([
    'add',
    'cancel',
    'drop',
    'finish',
    'move_down',
    'move_up',
    'tick',
  ])
  expect([...disagreements].sort()).toEqual([])
}, 60_000)
