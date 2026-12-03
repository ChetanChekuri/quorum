import type { ComponentId, IncidentId, RequestKind, ResearchId } from './catalog.ts'
import { company, link, node } from './company.ts'
import { drillPassed } from './drill-machine.ts'
import type { Ledger } from './ledger.ts'
import { normalizeOrdinals } from './labels.ts'
import type { SandboxId } from './sandbox-ids.ts'
import { activeIncident, type Game, type GameLink, type GameNode } from './state.ts'

export type Objective = Condition &
  Readonly<{
    goal: string
    users?: number
    hold: number
    incident?: Readonly<{
      kind: IncidentId
      only?: ComponentId
      survive: boolean
      magnitude?: number
    }>
  }>

export type GuidedSandbox = Readonly<{
  id: SandboxId
  name: string
  start: () => Game
  objectives: ReadonlyArray<Objective>
}>

export const INCIDENT_AFTER_SIM_SECONDS = 20

export type Watch = Readonly<{
  label: string
  unit: 'ms' | 'share'
  value: (ledger: Ledger, game: Game) => number
}>

export type Condition = Readonly<{
  met: (game: Game, ledger: Ledger) => boolean
  apdex?: number
  burn?: number
  watch?: Watch
}>

/*
 * A Sandbox is data, generated from `content/sandbox/*.qm`. The Simulation builds the Game and
 * the condition functions from it, so a new scenario is content and not a hand-written closure.
 */
export type SandboxDef = Readonly<{
  id: SandboxId
  name: string
  theme: string
  era: number
  users: number
  research: ReadonlyArray<ResearchId>
  nodes: ReadonlyArray<SandboxNodeDef>
  links: ReadonlyArray<SandboxLinkDef>
  mix?: Readonly<Partial<Record<RequestKind, number>>>
  cash?: number
  objectives: ReadonlyArray<SandboxObjectiveDef>
}>

export type SandboxNodeDef = Readonly<{
  id: string
  type: ComponentId
  x: number
  y: number
  fields?: Readonly<Partial<GameNode>>
}>

export type SandboxLinkDef = Readonly<{
  from: string
  to: string
  fields?: Readonly<Partial<GameLink>>
}>

export type SandboxObjectiveDef = Readonly<{
  goal: string
  hold: number
  users?: number
  incident?: Readonly<{
    kind: IncidentId
    only?: ComponentId
    survive: boolean
    magnitude?: number
  }>
  condition: SandboxCondition
}>

export type SandboxCondition =
  | Readonly<{ kind: 'apdex'; apdex: number }>
  | Readonly<{ kind: 'serve'; apdex: number }>
  | Readonly<{ kind: 'within'; apdex: number; burn: number }>
  | Readonly<{ kind: 'draining'; apdex: number; depth: number }>
  | Readonly<{ kind: 'fast'; p99: number }>
  | Readonly<{ kind: 'checkout'; apdex: number }>
  | Readonly<{ kind: 'steady-reads'; p99: number; burn?: number }>
  | Readonly<{ kind: 'fresh' }>
  | Readonly<{ kind: 'nearby'; apdex: number; mean: number }>
  | Readonly<{ kind: 'keeps-customers'; apdex: number; minUsers: number }>
  | Readonly<{ kind: 'delivering' }>
  | Readonly<{
      kind: 'answering'
      apdex: number
      unless: 'rolling-back' | 'config-answered'
      tolerance: number
    }>
  | Readonly<{ kind: 'uncompromised'; apdex: number }>
  | Readonly<{ kind: 'back-within'; seconds: number }>
  | Readonly<{ kind: 'drilled' }>
  | Readonly<{ kind: 'drilled-and-quiet' }>
  | Readonly<{ kind: 'shielded'; apdex: number }>
  | Readonly<{ kind: 'shut-out'; incident: IncidentId; minUsers: number }>
  | Readonly<{ kind: 'no-personal-page' }>
  | Readonly<{ kind: 'connected'; apdex: number }>
  | Readonly<{ kind: 'kept-most'; apdex: number }>

export const serving = (apdex: number): Condition => ({
  apdex,
  met: (_, ledger) => ledger.errorShare < 0.01 && ledger.apdex >= apdex,
})

export const within = (apdex: number, burn: number): Condition => ({
  apdex,
  burn,
  met: (game, ledger) => serving(apdex).met(game, ledger) && ledger.burn <= burn + 1e-9,
})

export const draining = (apdex: number, depth: number): Condition => ({
  apdex,
  met: (game, ledger) =>
    serving(apdex).met(game, ledger) &&
    game.nodes.every((entry) => entry.type !== 'queue' || entry.depth < depth),
})

export const fast = (p99: number): Condition => ({
  met: (_, ledger) => ledger.errorShare < 0.01 && ledger.p99 <= p99,
})

export const checkingOut = (apdex: number): Condition => ({
  apdex,
  watch: { label: 'Checkout', unit: 'share', value: (ledger) => ledger.kinds.buy?.success ?? 1 },
  met: (_, ledger) => (ledger.kinds.buy?.success ?? 1) >= 0.995 && ledger.apdex >= apdex,
})

export const steadyReads = (p99: number, burn?: number): Condition => ({
  ...(burn === undefined ? {} : { burn }),
  watch: { label: 'Read p99', unit: 'ms', value: (ledger) => ledger.kinds.read?.p99 ?? 0 },
  met: (_, ledger) =>
    ledger.errorShare < 0.01 &&
    (ledger.kinds.read?.p99 ?? 0) <= p99 &&
    ledger.burn <= (burn ?? Number.POSITIVE_INFINITY) + 1e-9,
})

export const fresh: Condition = {
  watch: {
    label: 'Fresh reads',
    unit: 'share',
    value: (ledger) => ledger.kinds.read?.success ?? 1,
  },
  met: (_, ledger) => (ledger.kinds.read?.success ?? 1) >= 0.995 && ledger.errorShare < 0.01,
}

export const nearby = (apdex: number, mean: number): Condition => ({
  apdex,
  watch: { label: 'Read mean', unit: 'ms', value: (ledger) => ledger.kinds.read?.mean ?? 0 },
  met: (game, ledger) => serving(apdex).met(game, ledger) && (ledger.kinds.read?.mean ?? 0) <= mean,
})

const apdexOnly = (apdex: number): Condition => ({
  apdex,
  met: (_, ledger) => ledger.apdex >= apdex,
})

const keepsCustomers = (apdex: number, minUsers: number): Condition => ({
  apdex,
  met: (game, ledger) => serving(apdex).met(game, ledger) && game.users >= minUsers,
})

const delivering: Condition = {
  watch: {
    label: 'Delivered messages',
    unit: 'share',
    value: (ledger) => ledger.kinds.rt?.success ?? 1,
  },
  met: (_, ledger) => (ledger.kinds.rt?.success ?? 1) >= 0.995 && ledger.errorShare < 0.01,
}

const rollingBack = (game: Game): boolean => {
  const incident = activeIncident(game)
  return incident?.kind === 'bad-deploy' && incident.rollingBack === true
}

const configAnswered = (game: Game): boolean => {
  const incident = activeIncident(game)
  if (incident) return incident.kind === 'config' && incident.remaining <= 0
  return game.nodes.some((entry) => entry.type === 'server' && entry.life._tag === 'Restarting')
}

const answering = (
  apdex: number,
  unless: 'rolling-back' | 'config-answered',
  tolerance: number,
): Condition => ({
  apdex,
  watch: { label: 'Requests served', unit: 'share', value: (ledger) => 1 - ledger.errorShare },
  met: (game, ledger) =>
    (ledger.errorShare < tolerance && ledger.apdex >= apdex) ||
    (unless === 'rolling-back' ? rollingBack(game) : configAnswered(game)),
})

const uncompromised = (apdex: number): Condition => ({
  apdex,
  met: (game, ledger) => {
    const incident = activeIncident(game)
    return (
      serving(apdex).met(game, ledger) &&
      !(incident?.kind === 'supply-chain' && incident.remaining > 0)
    )
  },
})

const backWithin = (seconds: number): Condition => ({
  apdex: 0.85,
  watch: { label: 'Reachable', unit: 'share', value: (ledger) => 1 - ledger.errorShare },
  met: (game, ledger) => {
    if (serving(0.85).met(game, ledger)) return true
    const incident = activeIncident(game)
    return incident !== null && game.time - incident.startedAt < seconds
  },
})

const drilled: Condition = { met: (game) => drillPassed(game.drill) }

const drilledAndQuiet: Condition = {
  met: (game) => drillPassed(game.drill) && activeIncident(game) === null,
}

const shielded = (apdex: number): Condition => ({
  apdex,
  met: (_, ledger) => ledger.errorShare < 0.03 && ledger.apdex >= apdex,
})

const shutOut = (incident: IncidentId, minUsers: number): Condition => ({
  apdex: 0.9,
  watch: {
    label: 'Customers kept',
    unit: 'share',
    value: (_, game) => game.users / minUsers,
  },
  met: (game, ledger) =>
    serving(0.9).met(game, ledger) &&
    activeIncident(game)?.kind !== incident &&
    game.users >= minUsers,
})

const noPersonalPage: Condition = {
  watch: { label: 'Page mean', unit: 'ms', value: (ledger) => ledger.kinds.page?.mean ?? 0 },
  met: (game, ledger) =>
    serving(0.9).met(game, ledger) &&
    game.nodes.every((entry) => entry.type !== 'cdn' || entry.cacheKey === 'full'),
}

const connected = (apdex: number): Condition => ({
  apdex,
  watch: { label: 'Realtime', unit: 'share', value: (ledger) => ledger.kinds.rt?.success ?? 1 },
  met: (_, ledger) => (ledger.kinds.rt?.success ?? 1) >= 0.99 && ledger.apdex >= apdex,
})

const keptMost = (apdex: number): Condition => ({
  apdex,
  watch: { label: 'Reachable', unit: 'share', value: (ledger) => 1 - ledger.errorShare },
  met: (game, ledger) => {
    if (serving(apdex).met(game, ledger)) return true
    const reclaiming =
      activeIncident(game) !== null || game.nodes.some((entry) => entry.life._tag === 'Restarting')
    return reclaiming && ledger.errorShare < 0.5
  },
})

export const conditionOf = (spec: SandboxCondition): Condition => {
  switch (spec.kind) {
    case 'apdex':
      return apdexOnly(spec.apdex)
    case 'serve':
      return serving(spec.apdex)
    case 'within':
      return within(spec.apdex, spec.burn)
    case 'draining':
      return draining(spec.apdex, spec.depth)
    case 'fast':
      return fast(spec.p99)
    case 'checkout':
      return checkingOut(spec.apdex)
    case 'steady-reads':
      return steadyReads(spec.p99, spec.burn)
    case 'fresh':
      return fresh
    case 'nearby':
      return nearby(spec.apdex, spec.mean)
    case 'keeps-customers':
      return keepsCustomers(spec.apdex, spec.minUsers)
    case 'delivering':
      return delivering
    case 'answering':
      return answering(spec.apdex, spec.unless, spec.tolerance)
    case 'uncompromised':
      return uncompromised(spec.apdex)
    case 'back-within':
      return backWithin(spec.seconds)
    case 'drilled':
      return drilled
    case 'drilled-and-quiet':
      return drilledAndQuiet
    case 'shielded':
      return shielded(spec.apdex)
    case 'shut-out':
      return shutOut(spec.incident, spec.minUsers)
    case 'no-personal-page':
      return noPersonalPage
    case 'connected':
      return connected(spec.apdex)
    case 'kept-most':
      return keptMost(spec.apdex)
  }
}

export const SEED = 20_261_101

export const board = (
  stage: number,
  users: number,
  researched: ReadonlyArray<ResearchId>,
  nodes: ReadonlyArray<GameNode>,
  links: ReadonlyArray<readonly [string, string]>,
  mix?: Partial<Record<RequestKind, number>>,
  fixed = true,
): Game =>
  normalizeOrdinals({
    ...company(SEED),
    sandbox: true,
    fixedMix: fixed,
    cash: 0,
    stage,
    users,
    researched: ['stripe', 'logs', 'metrics', ...researched],
    nodes: [node('users', 'users', 120, 280), ...nodes],
    links: links.map(([from, to]): GameLink => link(from, to)),
    nextId: 1,
    boxes: [],
    ...(mix ? { scenario: { mix } } : {}),
  })
