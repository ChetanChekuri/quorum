import type { ComponentId, IncidentId, RequestKind, ResearchId } from './catalog.ts'
import { company, link, node } from './company.ts'
import type { Ledger } from './ledger.ts'
import { type SandboxId } from './sandbox-ids.ts'
import { SIZES } from './catalog.ts'
import { normalizeOrdinals } from './labels.ts'
import type { Game, GameLink, GameNode } from './state.ts'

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

export const seriesAData = (size = 4): ReadonlyArray<GameNode> => [
  node('database', 'database', 880, 220, { size }),
  node('storage', 'storage', 880, 420),
  node('psp', 'psp', 880, 580),
]
export const seriesALinks = (
  servers: ReadonlyArray<string>,
): ReadonlyArray<readonly [string, string]> =>
  servers.flatMap((server): ReadonlyArray<readonly [string, string]> => [
    ['lb', server],
    [server, 'database'],
    [server, 'storage'],
    [server, 'psp'],
  ])
export const SERIES_A_RESEARCH: ReadonlyArray<ResearchId> = [
  'load-balancing',
  'health-checks',
  'percentiles',
  'object-storage',
  'checkout',
  'multi-az',
]

export const seriesBData = (warehouse: boolean): ReadonlyArray<GameNode> => [
  node('storage', 'storage', 880, 420),
  node('psp', 'psp', 880, 560),
  node('llm', 'llm', 880, 700),
  node('queue', 'queue', 360, 40),
  node('worker', 'worker', 880, 60, { size: 3, runtime: 'go' }),
  ...(warehouse ? [node('warehouse', 'warehouse', 1120, 420)] : []),
]
export const seriesBLinks = (
  servers: ReadonlyArray<string>,
  warehouse: boolean,
): ReadonlyArray<readonly [string, string]> => [
  ['users', 'lb'],
  ['queue', 'worker'],
  ['worker', 'database'],
  ['worker', 'storage'],
  ...servers.flatMap((server): ReadonlyArray<readonly [string, string]> => [
    ['lb', server],
    [server, 'database'],
    [server, 'storage'],
    [server, 'psp'],
    [server, 'llm'],
    [server, 'queue'],
    ...(warehouse ? [[server, 'warehouse'] as const] : []),
  ]),
]
export const SERIES_B_RESEARCH: ReadonlyArray<ResearchId> = [
  ...SERIES_A_RESEARCH,
  'lang-go',
  'background-jobs',
  'queues',
  'hosted-models',
  'data-warehouse',
]

export const seriesCData = (scale = 1): ReadonlyArray<GameNode> => [
  node('search', 'search', 1120, 60, { size: 2 + scale }),
  node('warehouse', 'warehouse', 1120, 220),
  node('storage', 'storage', 880, 420),
  node('psp', 'psp', 880, 560, { size: scale }),
  node('llm', 'llm', 880, 700, { size: 1 + scale }),
  node('msgp', 'msgp', 880, 840),
  node('queue', 'queue', 360, 40),
  node('worker', 'worker', 880, 60, {
    size: scale > 1 ? SIZES.length - 1 : 4,
    replicas: scale > 1 ? 3 : 1,
    runtime: 'go',
    concurrency: scale > 1 ? 250 : 10,
  }),
]
export const seriesCLinks = (
  servers: ReadonlyArray<string>,
  store: string,
): ReadonlyArray<readonly [string, string]> => [
  ['users', 'lb'],
  ['queue', 'worker'],
  ['worker', store],
  ['worker', 'storage'],
  ['worker', 'msgp'],
  ...servers.flatMap((server): ReadonlyArray<readonly [string, string]> => [
    ['lb', server],
    [server, store],
    [server, 'storage'],
    [server, 'psp'],
    [server, 'llm'],
    [server, 'queue'],
    [server, 'search'],
    [server, 'warehouse'],
  ]),
]
export const SERIES_C_RESEARCH: ReadonlyArray<ResearchId> = [
  ...SERIES_B_RESEARCH,
  'notifications',
  'replication',
  'sharding',
  'leaderless',
  'multi-region',
  'geo-dns',
]

export const answered = serving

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
