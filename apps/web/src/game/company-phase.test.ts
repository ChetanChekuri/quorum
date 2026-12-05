// Drives the Company phase through `update` (SavesLoaded, CompanyOpened, CompanyFounded,
// CompanyLoaded, CompanyUnread, the delete confirmation, ExitTaken) and `leaveExited`, and checks
// each run against `code` in verification/company_phase.spock. The test plays the runtime: it keeps
// the files on disk (written by `found`, removed by every DeleteCompany command) and the LoadCompany
// commands in flight, and answers each Load in any order. Real ids map to the model's atoms c1 and
// c2 in the order they appear; a founding that would need a third id is not made.
import { expect, test } from 'vitest'
import { newGame, preseedGame } from '@quorum/simulation/company'
import { seeded, traceRefusal, type TraceLine } from '../../test/spock.ts'
import { Message } from './message.ts'
import { initialModel, update } from './update.ts'
import type { UpdateResult } from './update/shared.ts'
import { leaveExited } from './update/companies.ts'
import { savesOf } from './saves-machine.ts'
import { SAVE_FORMAT } from './save-file.ts'
import { fileFor } from './saves.ts'
import { companyIdOf } from './company-machine.ts'
import type { Model } from './model.ts'

const ATOMS = ['c1', 'c2'] as const
const PHASE = { None: 'NoCompany', Opening: 'Opening', Open: 'Open', Exited: 'Exited' } as const
const json = JSON.stringify({ format: SAVE_FORMAT, ...newGame() })

type World = {
  model: Model
  // The save index on disk, which SavesLoaded reads.
  index: string
  disk: Set<string>
  loads: Array<string>
  atom: Map<string, string>
}

const commandsOf = (result: UpdateResult) =>
  (result.commands ?? []) as ReadonlyArray<{ name: string; args?: { id?: string } }>

// Applies an update: the model, then the commands the test plays (Loads, deletes).
const apply = (world: World, result: UpdateResult): World => {
  const disk = new Set(world.disk)
  const loads = [...world.loads]
  for (const command of commandsOf(result)) {
    const id = command.args?.id
    if (command.name === 'LoadCompany' && id) loads.push(id)
    if (command.name === 'DeleteCompany' && id) disk.delete(id)
  }
  return { ...world, model: result.model, disk, loads }
}

const observed = (world: World) => {
  const atom = (id: string | null) => (id === null ? null : world.atom.get(id)!)
  // Before SavesLoaded the code holds no list; the model's list is the one on disk.
  const saves =
    world.model.saves._tag === 'Ready'
      ? savesOf(world.model.saves)
      : (JSON.parse(world.index) as { lastPlayed: string | null; companies: Array<{ id: string }> })
  return {
    phase: PHASE[world.model.companyPhase._tag],
    pid: atom(companyIdOf(world.model.companyPhase)),
    saves: saves.companies.map((file) => atom(file.id)),
    last: atom(saves.lastPlayed),
    disk: [...world.disk].map(atom),
    loads: ATOMS.map((a) => [a, world.loads.filter((id) => atom(id) === a).length]),
    booted: world.model.saves._tag === 'Ready',
  }
}

const startWorld = (random: () => number): World => {
  const ids = ATOMS.filter(() => random() < 0.6) as Array<string>
  const files = ids.map((id) =>
    fileFor({ id, name: id, logo: 'bolt', founding: newGame().founding, game: newGame(), now: 1 }),
  )
  const last = ids.length > 0 && random() < 0.7 ? ids[Math.floor(random() * ids.length)]! : null
  return {
    model: initialModel(),
    index: JSON.stringify({ lastPlayed: last, companies: files }),
    disk: new Set(ids),
    loads: [],
    atom: new Map(ids.map((id) => [id, id])),
  }
}

const send = (world: World, message: Message): World => apply(world, update(world.model, message))

type Move = Readonly<{ action: string; arg?: string; run: () => World | null }>

const movesOf = (world: World, random: () => number): ReadonlyArray<Move> => {
  const model = world.model
  const booted = model.saves._tag === 'Ready'
  const phase = model.companyPhase
  const saves = booted ? savesOf(model.saves).companies.map((file) => file.id) : []
  const moves: Array<Move> = []
  if (!booted)
    moves.push({
      action: 'boot_saves',
      run: () => send(world, Message.SavesLoaded({ index: world.index, now: 0 })),
    })
  if (booted && phase._tag !== 'Exited') {
    for (const id of saves)
      if (world.loads.filter((load) => load === id).length < 2)
        moves.push({
          action: 'open_company',
          arg: id,
          run: () => send(world, Message.CompanyOpened({ id })),
        })
    moves.push({
      action: 'found',
      run: () => {
        const result = update(model, Message.CompanyFounded())
        const id = companyIdOf(result.model.companyPhase)!
        const atom = new Map(world.atom)
        if (!atom.has(id)) {
          // An atom is free when no id holds it, or its id is gone from the list, the disk, the
          // Loads in flight and the phase, so the model's state for it is empty.
          const saves = savesOf(model.saves).companies.map((file) => file.id)
          const gone = (old: string) =>
            !saves.includes(old) &&
            !world.disk.has(old) &&
            !world.loads.includes(old) &&
            companyIdOf(model.companyPhase) !== old &&
            savesOf(model.saves).lastPlayed !== old
          const free = ATOMS.find((a) => [...atom].every(([old, held]) => held !== a || gone(old)))
          if (free === undefined) return null
          for (const [old, held] of atom) if (held === free) atom.delete(old)
          atom.set(id, free)
        }
        const next = apply({ ...world, atom }, result)
        next.disk.add(id)
        return next
      },
    })
  }
  for (const id of new Set(world.loads)) {
    const resolve = (message: Message): World => {
      const loads = [...world.loads]
      loads.splice(loads.indexOf(id), 1)
      return send({ ...world, loads }, message)
    }
    const onDisk = world.disk.has(id)
    if (onDisk)
      moves.push({
        action: 'loaded',
        arg: id,
        run: () => resolve(Message.CompanyLoaded({ id, open: true, json })),
      })
    moves.push({
      action: 'unread',
      arg: id,
      run: () => resolve(Message.CompanyUnread({ id, open: true })),
    })
    moves.push({
      action: 'dropped',
      arg: id,
      run: () =>
        resolve(
          Message.CompanyLoaded({ id, open: true, json: onDisk && random() < 0.5 ? '{' : null }),
        ),
    })
  }
  if (booted)
    for (const id of saves)
      moves.push({
        action: 'delete',
        arg: id,
        run: () => {
          const chosen = send(world, Message.CompanyChosen({ id }))
          return send(send(chosen, Message.CompanyDeleteAsked()), Message.CompanyDeleteConfirmed())
        },
      })
  if (phase._tag === 'Open')
    moves.push({
      action: 'exit',
      run: () => {
        // An Exit is offered from stage 4; the phase and the saves are the code's own.
        const game = { ...preseedGame(), stage: 4, users: 200_000, cash: 1e8 }
        const ready = { ...world, model: { ...model, board: { ...model.board, game } } }
        return send(ready, Message.ExitTaken({ exit: 'acquisition' }))
      },
    })
  if (phase._tag === 'Exited')
    moves.push({ action: 'close', run: () => apply(world, leaveExited(model, 'found')) })
  return moves
}

test('the Company phase follows company_phase.spock through random moves', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 30; seed += 1) {
    const random = seeded(seed)
    let world = startWorld(random)
    const lines: Array<TraceLine> = [{ state: observed(world) }]
    for (let step = 0; step < 30; step += 1) {
      const moves = movesOf(world, random)
      // Pick the kind of move first, so the few moves of a rare kind still come up.
      const kinds = [...new Set(moves.map((entry) => entry.action))]
      const kind = kinds[Math.floor(random() * kinds.length)]
      if (kind === undefined) break
      const ofKind = moves.filter((entry) => entry.action === kind)
      const move = ofKind[Math.floor(random() * ofKind.length)]!
      const next = move.run()
      if (next === null) continue
      const before = JSON.stringify(observed(world))
      const after = observed(next)
      if (JSON.stringify(after) === before) {
        world = next
        continue
      }
      seen.add(move.action)
      const args = move.arg === undefined ? undefined : [next.atom.get(move.arg)!]
      lines.push({ action: move.action, ...(args ? { args } : {}), state: after })
      world = next
    }
    expect(traceRefusal('company_phase.spock', 'code', lines), `seed ${seed}`).toBeNull()
  }
  expect([...seen].sort()).toEqual([
    'boot_saves',
    'close',
    'delete',
    'dropped',
    'exit',
    'found',
    'loaded',
    'open_company',
    'unread',
  ])
}, 15_000)
