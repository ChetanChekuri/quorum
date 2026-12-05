// Drives the real Design actions through random moves and checks each run against
// verification/design.spock with `spock trace`, and checks that the model's `connect` guard
// agrees with `linkRefusalOf` for every pair of Nodes in every state the run reaches.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { COMPONENTS, DATA_KINDS, RESEARCH_IDS, type ComponentId } from '../src/catalog.ts'
import { setLbVariant } from '../src/components/lb.rule.ts'
import { node, preseedGame } from '../src/company.ts'
import { RUNNING, down } from '../src/life.ts'
import { isDown } from '../src/lookups.ts'
import type { Game } from '../src/state.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

// The model's atoms, `model code` in design.spock, with their Component.
const ATOMS = {
  u: 'users',
  l1: 'lb',
  l2: 'lb',
  s: 'server',
  w: 'worker',
  q: 'queue',
  k1: 'cluster',
  k2: 'cluster',
  m: 'mesh',
  d1: 'database',
  d2: 'database',
  r: 'replica',
  a: 'analytics',
  c: 'cdc',
  p: 'payments',
} as const satisfies Record<string, ComponentId>
type Atom = keyof typeof ATOMS
const IDS = Object.keys(ATOMS) as ReadonlyArray<Atom>
const STORES: ReadonlyArray<Atom> = ['d1', 'd2', 'r']

// The model's catalog copy: `outbound`, `accepts`, `sends`, `max_out` in design.spock.
type Kind = 'Web' | 'Read' | 'Write' | 'Task' | 'Change' | 'Other'
type Comp = (typeof ATOMS)[Atom]
const OUTBOUND: Record<Comp, ReadonlyArray<Comp>> = {
  users: ['lb', 'server'],
  lb: ['database', 'lb', 'replica', 'server'],
  server: ['cluster', 'database', 'mesh', 'queue', 'replica'],
  worker: ['cluster', 'database', 'mesh', 'replica'],
  queue: ['worker'],
  database: ['cdc', 'replica'],
  cluster: [],
  mesh: [],
  replica: [],
  analytics: [],
  cdc: [],
  payments: [],
}
const ACCEPTS: Record<Comp, ReadonlyArray<Kind>> = {
  users: [],
  lb: ['Web', 'Read', 'Write'],
  server: ['Web'],
  worker: ['Task'],
  queue: ['Task'],
  database: ['Read', 'Write'],
  replica: ['Read'],
  cluster: [],
  mesh: [],
  analytics: [],
  cdc: [],
  payments: [],
}
const SENDS: Record<Comp, ReadonlyArray<Kind>> = {
  users: ['Web'],
  lb: ['Web', 'Read', 'Write'],
  server: ['Read', 'Write', 'Task', 'Other'],
  worker: ['Read', 'Write', 'Other'],
  queue: ['Task'],
  cdc: ['Change'],
  database: [],
  replica: [],
  cluster: [],
  mesh: [],
  analytics: [],
  payments: [],
}
const MAX_OUT: Record<Comp, number> = {
  users: 1,
  cdc: 1,
  cluster: 0,
  mesh: 0,
  database: 0,
  replica: 0,
  analytics: 0,
  payments: 0,
  lb: 99,
  server: 99,
  worker: 99,
  queue: 99,
}

const kindOf = (kind: string): Kind =>
  COMPONENTS.users.sends.includes(kind as never)
    ? 'Web'
    : kind === 'q-read' || kind === 'q-scan'
      ? 'Read'
      : (DATA_KINDS as ReadonlyArray<string>).includes(kind)
        ? 'Write'
        : kind === 'task'
          ? 'Task'
          : kind === 'change'
            ? 'Change'
            : 'Other'

type Seen = Readonly<{
  present: ReadonlyArray<Atom>
  links: ReadonlyArray<readonly [Atom, Atom]>
  boxes: ReadonlyArray<ReadonlyArray<Atom>>
  l4: ReadonlyArray<Atom>
  down: ReadonlyArray<Atom>
}>

const byText = (x: ReadonlyArray<string>, y: ReadonlyArray<string>): number =>
  x.join().localeCompare(y.join())

const observe = (game: Game): Seen => ({
  present: game.nodes.map((entry) => entry.id as Atom).toSorted(),
  links: game.links.map((link) => [link.from as Atom, link.to as Atom] as const).toSorted(byText),
  boxes: game.boxes.map((box) => box.nodes.map((id) => id as Atom).toSorted()).toSorted(byText),
  l4: game.nodes
    .filter((entry) => entry.type === 'lb' && entry.variant === 'l4')
    .map((entry) => entry.id as Atom),
  down: game.nodes
    .filter((entry) => entry.type === 'cluster' && isDown(entry))
    .map((entry) => entry.id as Atom),
})

// `State::can_link` in design.spock, over what the code exposes.
const modelCanLink = (seen: Seen, a: Atom, b: Atom): boolean => {
  const ta = ATOMS[a]
  const tb = ATOMS[b]
  const control = (c: Comp) => c === 'cluster' || c === 'mesh'
  const calls = (c: Comp) => c === 'server' || c === 'worker'
  const store = (c: Comp) => c === 'database' || c === 'replica'
  const declared = OUTBOUND[ta].includes(tb)
  const out = (x: Atom) => seen.links.filter(([from]) => from === x).map(([, to]) => to)
  const reaches = (from: Atom, to: Atom): boolean => {
    const seenAt = new Set<Atom>([from])
    const stack = [from]
    while (stack.length > 0) {
      const at = stack.pop()!
      if (at === to) return true
      for (const next of out(at))
        if (!seenAt.has(next)) {
          seenAt.add(next)
          stack.push(next)
        }
    }
    return false
  }
  const inCluster = (x: Atom) =>
    calls(ATOMS[x]) && out(x).some((y) => ATOMS[y] === 'cluster' && !seen.down.includes(y))
  const primaries = (n: Atom) =>
    seen.links.filter(([x, y]) => y === n && ATOMS[x] === 'database').map(([x]) => x)
  const boxed = (n: Atom) => seen.boxes.find((box) => box.includes(n))?.join() ?? n
  const group = (n: Atom) => {
    const ps = primaries(n).toSorted()
    return ATOMS[n] === 'replica' && ps.length > 0 ? boxed(ps[0]!) : boxed(n)
  }
  const relays = (k: Kind) =>
    !(k === 'Read' || k === 'Write') ||
    [a, b].every((x) => ATOMS[x] !== 'lb' || seen.l4.includes(x))
  if (!seen.present.includes(a) || !seen.present.includes(b) || a === b) return false
  if (seen.links.some(([x, y]) => x === a && y === b)) return false
  if (ta === 'server' && tb === 'worker') return false
  if (control(tb))
    return (
      calls(ta) &&
      declared &&
      !out(a).some((y) => ATOMS[y] === tb) &&
      !(tb === 'mesh' && !inCluster(a))
    )
  // actions.ts `splitCallers` over a list of Links.
  const splitWith = (links: ReadonlyArray<readonly [Atom, Atom]>): ReadonlySet<Atom> => {
    const groupIn = (n: Atom) => {
      const ps = links
        .filter(([x, y]) => y === n && ATOMS[x] === 'database')
        .map(([x]) => x)
        .toSorted()
      return ATOMS[n] === 'replica' && ps.length > 0 ? boxed(ps[0]!) : boxed(n)
    }
    return new Set(
      links
        .filter(
          ([x, y]) =>
            ATOMS[x] !== 'database' &&
            store(ATOMS[y]) &&
            links.some(([p, q]) => p === x && store(ATOMS[q]) && groupIn(q) !== groupIn(y)),
        )
        .map(([x]) => x),
    )
  }
  if (tb === 'replica' && ta === 'database') {
    const before = splitWith(seen.links)
    const after = splitWith([...seen.links, [a, b] as const])
    return declared && primaries(b).length === 0 && [...after].every((x) => before.has(x))
  }
  if (tb === 'cdc') return ta === 'database' && declared
  if (tb === 'analytics') return ta !== 'analytics' && ta !== 'payments'
  if (ta === 'database' && (tb === 'database' || tb === 'replica')) return false
  const carried = SENDS[ta].filter((k) => ACCEPTS[tb].includes(k) && relays(k))
  return (
    MAX_OUT[ta] > 0 &&
    SENDS[ta].length > 0 &&
    ACCEPTS[tb].length > 0 &&
    declared &&
    carried.length > 0 &&
    !(
      store(tb) &&
      carried.some((k) => k === 'Read' || k === 'Write') &&
      out(a).some((y) => y !== b && store(ATOMS[y]) && group(y) !== group(b))
    ) &&
    out(a).filter((y) => ATOMS[y] !== 'analytics').length < MAX_OUT[ta] &&
    !reaches(b, a)
  )
}

const start = (): Game => ({
  ...preseedGame(),
  cash: 1e9,
  researched: [...RESEARCH_IDS],
  nodes: IDS.map((id, at) => node(id, ATOMS[id], 100 + at * 60, 280)),
  links: [],
  boxes: [],
})

// A small seeded generator, so a failing run can be replayed.
const random = (seed: number) => {
  let state = seed >>> 0
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

type Move = Readonly<{ action: string; args: ReadonlyArray<unknown>; result: Actions.Action }>

const withLife = (game: Game, id: string, goesDown: boolean): Actions.Action => {
  const target = game.nodes.find((entry) => entry.id === id)
  if (!target || target.type !== 'cluster' || isDown(target) === goesDown)
    return Result.fail(Actions.Refusal.Missing())
  return Result.succeed({
    ...game,
    nodes: game.nodes.map((entry) =>
      entry.id !== id
        ? entry
        : goesDown
          ? { ...entry, ...down(entry.life, 60, 'failure'), downAt: game.time }
          : { ...entry, life: RUNNING },
    ),
  })
}

const pickMove = (game: Game, roll: () => number): Move => {
  const pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(roll() * list.length)]!
  const present = game.nodes.map((entry) => entry.id as Atom)
  const r = roll()
  if (r < 0.45) {
    const legal = IDS.flatMap((a) =>
      IDS.filter((b) => Actions.linkRefusalOf(game, a, b) === null).map((b) => [a, b] as const),
    )
    const [a, b] = legal.length > 0 && roll() < 0.8 ? pick(legal) : [pick(IDS), pick(IDS)]
    return { action: 'connect', args: [a, b], result: Actions.connect(game, a, b) }
  }
  if (r < 0.6) {
    const [a, b] =
      game.links.length > 0 && roll() < 0.9
        ? (() => {
            const link = pick(game.links)
            return [link.from, link.to]
          })()
        : [pick(IDS), pick(IDS)]
    return {
      action: 'disconnect',
      args: [a, b],
      result: Result.succeed(Actions.disconnect(game, a, b)),
    }
  }
  if (r < 0.66) {
    const n = pick(IDS)
    return { action: 'sell', args: [n], result: Actions.sell(game, n) }
  }
  if (r < 0.76) {
    const chosen = STORES.filter((id) => present.includes(id) && roll() < 0.7)
    return { action: 'box', args: [chosen], result: Actions.boxNodes(game, chosen) }
  }
  if (r < 0.82) {
    const n = pick(STORES)
    return { action: 'unbox', args: [n], result: Actions.unboxNodes(game, [n]) }
  }
  if (r < 0.92) {
    const l = pick(['l1', 'l2'] as const)
    const variant = roll() < 0.6 ? 'l4' : 'l7'
    return { action: `to_${variant}`, args: [l], result: setLbVariant(game, l, variant) }
  }
  const k = pick(['k1', 'k2'] as const)
  const goesDown = roll() < 0.6
  return {
    action: goesDown ? 'cluster_down' : 'cluster_up',
    args: [k],
    result: withLife(game, k, goesDown),
  }
}

const RUNS = 40
const MOVES = 30

describe('the Design graph against design.spock', () => {
  test("the model's copy of the catalog matches the catalog", () => {
    const comps = Object.keys(OUTBOUND) as ReadonlyArray<Comp>
    for (const comp of comps) {
      const def = COMPONENTS[comp]
      const groups = (kinds: ReadonlyArray<string>) => [...new Set(kinds.map(kindOf))].toSorted()
      expect(def.outbound.filter((to) => comps.includes(to as Comp)).toSorted(), comp).toEqual(
        [...OUTBOUND[comp]].toSorted(),
      )
      expect(groups(def.accepts), comp).toEqual([...ACCEPTS[comp]].toSorted())
      expect(groups(def.sends), comp).toEqual([...SENDS[comp]].toSorted())
      expect(Math.min(def.maxOut, 99), comp).toBe(MAX_OUT[comp])
      expect([def.control, def.tap, def.mirror], comp).toEqual([
        comp === 'cluster' || comp === 'mesh',
        comp === 'analytics',
        comp === 'cdc',
      ])
    }
  })

  test('random moves are behaviors of the model, and its connect guard is linkRefusalOf', () => {
    const logged = new Set<string>()
    const disagreements: Array<string> = []
    for (let run = 0; run < RUNS; run += 1) {
      const roll = random(run + 1)
      let game = start()
      let seen = observe(game)
      const lines: Array<TraceLine> = [{ state: seen }]
      const compare = (at: number) => {
        for (const a of IDS)
          for (const b of IDS) {
            const code = Actions.linkRefusalOf(game, a, b)
            if ((code === null) !== modelCanLink(seen, a, b))
              disagreements.push(
                `run ${run} move ${at}: connect(${a}, ${b}) code says ${code ?? 'ok'}, ` +
                  `model says ${modelCanLink(seen, a, b) ? 'ok' : 'refused'} in ${JSON.stringify(seen)}`,
              )
          }
      }
      compare(0)
      for (let at = 1; at <= MOVES; at += 1) {
        const move = pickMove(game, roll)
        if (Result.isFailure(move.result)) continue
        game = move.result.success
        const after = observe(game)
        expect(new Set(after.links.map((link) => link.join('>'))).size).toBe(after.links.length)
        if (JSON.stringify(after) === JSON.stringify(seen)) continue
        seen = after
        lines.push({ action: move.action, args: move.args, state: seen })
        logged.add(move.action)
        compare(at)
      }
      const refusal = traceRefusal('design.spock', 'code', lines)
      expect(refusal, `run ${run}\n${lines.map((l) => JSON.stringify(l)).join('\n')}`).toBeNull()
    }
    expect(disagreements.slice(0, 5)).toEqual([])
    expect([...logged].toSorted()).toEqual(
      [
        'box',
        'cluster_down',
        'cluster_up',
        'connect',
        'disconnect',
        'sell',
        'to_l4',
        'to_l7',
        'unbox',
      ].toSorted(),
    )
  }, 60_000)

  // The runs that broke the rules before the fixes: random moves rarely reach them.
  const SCRIPTS: ReadonlyArray<ReadonlyArray<readonly [string, ReadonlyArray<string>]>> = [
    [
      ['connect', ['s', 'k1']],
      ['connect', ['s', 'm']],
      ['disconnect', ['s', 'k1']],
    ],
    [
      ['connect', ['s', 'k1']],
      ['connect', ['s', 'm']],
      ['sell', ['k1']],
    ],
    [
      ['connect', ['s', 'k1']],
      ['connect', ['s', 'm']],
      ['cluster_down', ['k1']],
    ],
    [
      ['connect', ['s', 'd1']],
      ['box', ['d1', 'd2']],
      ['connect', ['s', 'd2']],
      ['unbox', ['d1']],
    ],
    [
      ['connect', ['s', 'd1']],
      ['box', ['d1', 'r']],
      ['connect', ['s', 'r']],
      ['connect', ['d2', 'r']],
    ],
    [
      ['connect', ['d1', 'r']],
      ['box', ['d1', 'd2']],
      ['connect', ['s', 'r']],
      ['connect', ['s', 'd2']],
      ['disconnect', ['d1', 'r']],
    ],
  ]

  test.each(
    SCRIPTS.map(
      (script) =>
        [script.map(([a, args]) => `${a}(${args.join(', ')})`).join('; '), script] as const,
    ),
  )('%s is a behavior of the model', (_, script) => {
    let game = start()
    let seen = observe(game)
    const lines: Array<TraceLine> = [{ state: seen }]
    for (const [action, args] of script) {
      const [a = '', b = ''] = args
      const result =
        action === 'connect'
          ? Actions.connect(game, a, b)
          : action === 'disconnect'
            ? Result.succeed(Actions.disconnect(game, a, b))
            : action === 'sell'
              ? Actions.sell(game, a)
              : action === 'box'
                ? Actions.boxNodes(game, args)
                : action === 'unbox'
                  ? Actions.unboxNodes(game, args)
                  : withLife(game, a, true)
      if (Result.isFailure(result)) continue
      game = result.success
      const after = observe(game)
      if (JSON.stringify(after) === JSON.stringify(seen)) continue
      seen = after
      lines.push({ action, args: action === 'box' ? [args] : args, state: seen })
    }
    expect(traceRefusal('design.spock', 'code', lines)).toBeNull()
  })
})
