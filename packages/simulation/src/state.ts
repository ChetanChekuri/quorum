import { Effect, Schema } from 'effect'
import { Life } from './life.ts'
import {
  DATA_PATTERNS,
  INSIGHT_POOLS,
  START_KLOC,
  IAC_TOOLS,
  SYNC_MODES,
  MOOD_START,
  DEVICES,
  NO_DEVICE_LATENCY,
} from './catalog.ts'
import { COMPONENT_FIELDS, COMPONENT_FIELD_ORDER } from './components/fields.ts'
import { DrillState } from './drill-machine.ts'
import { BridgeState } from './bridge-machine.ts'
import { QuarterState } from './quarter-machine.ts'
import { StudyQueue } from './study-machine.ts'
import { Breaker } from './breaker-machine.ts'
import { Autoscaler } from './autoscaler-machine.ts'
import { EraRound } from './era-round-machine.ts'
import { DataMovePhase } from './data-move-machine.ts'
import { NodeService } from './node-service-machine.ts'
import { BlockKind, WorkBlock } from './work-item-machine.ts'
import { Incident, IncidentState } from './incident-machine.ts'
import { MirrorSync, NodeSpec, Observed } from './mirror-machine.ts'
import { FeaturePhase } from './feature-machine.ts'

import { ComponentId } from './generated/components.ts'
import { FamilyId } from './generated/instances.ts'
import { FrameworkId, LanguageId, RuntimeId } from './generated/runtimes.ts'
import { IncidentId } from './generated/incidents.ts'
import { MutatorId } from './generated/ventures.ts'
import { PolicyId } from './generated/team.ts'
import { ResearchId } from './generated/research.ts'
import { VentureId } from './generated/ventures.ts'
import { FeatureId } from './generated/work.ts'
import { RequestKind } from './generated/kinds.ts'
import { FixId } from './generated/ids.ts'

export { ComponentId } from './generated/components.ts'
export { FamilyId } from './generated/instances.ts'
export { FrameworkId, LanguageId, RuntimeId } from './generated/runtimes.ts'
export { IncidentId } from './generated/incidents.ts'
export { MutatorId } from './generated/ventures.ts'
export { PolicyId } from './generated/team.ts'
export { ResearchId } from './generated/research.ts'
export { VentureId } from './generated/ventures.ts'
export { FeatureId } from './generated/work.ts'
export { RequestKind } from './generated/kinds.ts'
export { FixId, LeverKindId } from './generated/ids.ts'

export { DbEngine } from './generated/database.ts'
import { DbEngine } from './generated/database.ts'

export { DownCause } from './life.ts'

export { Zone } from './generated/ids.ts'
import { Zone } from './generated/ids.ts'

export { RegionId } from './generated/regions.ts'
import { RegionId } from './generated/regions.ts'

export const PerRegion = Schema.Struct({
  na: Schema.Finite,
  eu: Schema.Finite,
  apac: Schema.Finite,
  sa: Schema.Finite,
})
export type PerRegion = typeof PerRegion.Type

export const NodeParts = Schema.Struct({
  cpu: Schema.Boolean,
  ram: Schema.Boolean,
  disk: Schema.Boolean,
})
export type NodeParts = typeof NodeParts.Type

export const FULL_PARTS: NodeParts = { cpu: true, ram: true, disk: true }
export const EMPTY_PARTS: NodeParts = { cpu: false, ram: false, disk: false }

export { PricingId } from './generated/components.ts'
import { PricingId } from './generated/components.ts'

export { LbPolicy } from './generated/lb.ts'
export { PmMode, Collector, Fanout } from './generated/server.ts'
export { CacheEngine, CacheStrategy } from './generated/cache.ts'
export {
  Backup,
  IopsClass,
  DbRetention,
  ShardKey,
  Shards,
  DbTopology,
} from './generated/database.ts'
import { DbTopology, ShardKey, Shards } from './generated/database.ts'
export { VecIndexType } from './generated/vec.ts'
export { Acks } from './generated/log.ts'
export { SearchRefresh, SearchVariant, SearchHeap } from './generated/search.ts'
export { StorageClass, StoreVariant } from './generated/storage.ts'
export { PoolerMode } from './generated/pooler.ts'
export { GpuType } from './generated/gpu.ts'
export { ScaleSignal } from './generated/autoscaler.ts'
export { DeployStrategy } from './generated/ci.ts'
export { CacheKey } from './generated/cdn.ts'

const CORE_FIELD_ORDER = [
  'id',
  'type',
  'ordinal',
  'x',
  'y',
  'size',
  'family',
  'parts',
  'runtime',
  'framework',
  'sample',
  'credits',
  'leak',
  'service',
  'downAt',
  'ttl',
  'certUntil',
  'dbEngine',
  'restore',
  'depth',
  'attempts',
  'concurrency',
  'zone',
  'standby',
  'standbySync',
  'pricing',
  'pricingUntil',
  'replicas',
  'scaler',
  'scaledAt',
  'region',
  'serviceId',
  'n',
  'spread',
] as const

const NODE_FIELD_ORDER = [...CORE_FIELD_ORDER, ...COMPONENT_FIELD_ORDER] as const

const NODE_FIELDS_UNORDERED = {
  id: Schema.String,
  type: ComponentId,
  ordinal: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  x: Schema.Finite,
  y: Schema.Finite,
  size: Schema.Finite,
  family: FamilyId,
  parts: NodeParts.pipe(Schema.withDecodingDefaultKey(Effect.succeed(FULL_PARTS))),
  runtime: RuntimeId,
  framework: FrameworkId,
  sample: Schema.Finite,
  credits: Schema.Finite,
  leak: Schema.Finite,
  service: NodeService.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'InService' } as const)),
  ),
  downAt: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  ttl: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(300))),
  certUntil: Schema.NullOr(Schema.Finite).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  dbEngine: DbEngine.pipe(Schema.withDecodingDefaultKey(Effect.succeed('postgres' as const))),
  restore: Schema.Literals(['ok', 'failed']).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed('ok' as const)),
  ),
  depth: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  attempts: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(25))),
  concurrency: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(10))),
  zone: Zone.pipe(Schema.withDecodingDefaultKey(Effect.succeed('a' as const))),
  standby: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  standbySync: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  pricing: PricingId.pipe(Schema.withDecodingDefaultKey(Effect.succeed('on-demand' as const))),
  pricingUntil: Schema.NullOr(Schema.Finite).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  replicas: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
  scaler: Autoscaler.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed<Autoscaler>({ _tag: 'Steady' })),
  ) as unknown as typeof Autoscaler,
  scaledAt: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  region: RegionId.pipe(Schema.withDecodingDefaultKey(Effect.succeed('na' as const))),
  serviceId: Schema.optionalKey(Schema.NullOr(Schema.String)),
  n: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(3))),
  spread: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  ...COMPONENT_FIELDS,
} as const

const NODE_FIELDS = Object.fromEntries(
  NODE_FIELD_ORDER.map((key) => [key, NODE_FIELDS_UNORDERED[key]]),
) as typeof NODE_FIELDS_UNORDERED

export const GameNode = Schema.Struct({ ...NODE_FIELDS, life: Life })
export type GameNode = typeof GameNode.Type

export const Retries = Schema.Literals(['none', 'naive', 'backoff'])
export type Retries = typeof Retries.Type

export const GameLink = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  timeout: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(30))),
  retries: Retries.pipe(Schema.withDecodingDefaultKey(Effect.succeed('none' as const))),
  kinds: Schema.NullOr(Schema.Array(RequestKind)).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  breaker: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  bulkhead: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  hedge: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  fuse: Breaker.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed<Breaker>({ _tag: 'Closed' })),
  ) as unknown as typeof Breaker,
  failure: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
})
export type GameLink = typeof GameLink.Type

export { Incident, IncidentState } from './incident-machine.ts'
export type { IncidentPhase } from './incident-machine.ts'

export const Postmortem = Schema.Struct({
  id: Schema.Finite,
  kind: IncidentId,
  target: Schema.NullOr(Schema.String),
  duration: Schema.Finite,
  mttr: Schema.Finite,
  mttd: Schema.NullOr(Schema.Finite).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  mtta: Schema.NullOr(Schema.Finite).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  lostUsers: Schema.Finite,
  lostRevenue: Schema.Finite,
  failed: Schema.Finite,
  action: Schema.NullOr(ResearchId),
  severity: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(3))),
  endedAt: Schema.Finite,
  auto: Schema.optionalKey(Schema.Boolean),
  causedBy: Schema.NullOr(IncidentId).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  service: Schema.optionalKey(Schema.NullOr(Schema.String)),
})
export type Postmortem = typeof Postmortem.Type

export const Sample = Schema.Struct({
  users: Schema.Finite,
  demand: Schema.Finite,
  served: Schema.Finite,
  revenue: Schema.Finite,
  burn: Schema.Finite,
  cash: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  latency: Schema.Finite,
  p99: Schema.Finite,
  apdex: Schema.Finite,
  errors: Schema.Finite,
  device: Schema.Record(Schema.Literals(DEVICES), Schema.Finite).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(NO_DEVICE_LATENCY)),
  ),
  slow: Schema.NullOr(RequestKind).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type Sample = typeof Sample.Type

export const BudgetHour = Schema.Struct({
  hour: Schema.Finite,
  requests: Schema.Finite,
  failed: Schema.Finite,
  users: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
})
export type BudgetHour = typeof BudgetHour.Type

export const Alarms = Schema.Struct({
  errors: Schema.Finite,
  latency: Schema.Finite,
  saturation: Schema.Finite,
  queue: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  budget: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
})
export type Alarms = typeof Alarms.Type

export const AlertRules = Schema.Struct({
  errors: Schema.Finite,
  latency: Schema.Finite,
  saturation: Schema.Finite,
  queue: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(30))),
  budget: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(10))),
})
export type AlertRules = typeof AlertRules.Type

export const FalseAlarms = Schema.Struct({
  day: Schema.Finite,
  errors: Schema.Finite,
  latency: Schema.Finite,
  saturation: Schema.Finite,
  queue: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  budget: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
})
export type FalseAlarms = typeof FalseAlarms.Type

export const Training = Schema.Struct({
  language: LanguageId,
  readyAt: Schema.Finite,
})
export type Training = typeof Training.Type

export const Engineer = Schema.Struct({
  id: Schema.String,
  team: Schema.String,
  language: LanguageId,
  hiredAt: Schema.Finite,
  salary: Schema.NullOr(Schema.Finite).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  learning: Schema.NullOr(Training).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  mood: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(MOOD_START))),
  pages: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  offUntil: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  unhappyAt: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
})
export type Engineer = typeof Engineer.Type

export const NEW_ENGINEER = {
  salary: null,
  learning: null,
  mood: MOOD_START,
  pages: 0,
  offUntil: 0,
  unhappyAt: 0,
} as const

export const Hire = Schema.Struct({
  id: Schema.String,
  team: Schema.String,
  language: LanguageId,
  readyAt: Schema.Finite,
})
export type Hire = typeof Hire.Type

export const TeamKind = Schema.Literals(['product', 'platform', 'sre', 'data', 'security'])
export type TeamKind = typeof TeamKind.Type

export const Team = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  kind: TeamKind.pipe(Schema.withDecodingDefaultKey(Effect.succeed('product' as const))),
  policy: PolicyId,
  previous: PolicyId,
  since: Schema.Finite,
  kindAt: Schema.optionalKey(Schema.Finite),
  offsiteUntil: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  offsiteReadyAt: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
})
export type Team = typeof Team.Type

const MIGRATION_FIELDS = {
  runtime: RuntimeId,
  framework: FrameworkId,
  fromRuntime: RuntimeId,
  fromFramework: FrameworkId,
  total: Schema.Finite,
  bugs: Schema.Boolean,
  scope: Schema.Literals(['design', 'worker']).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed('design' as const)),
  ),
} as const

export const Migration = Schema.TaggedUnion({
  Idle: {},
  Building: {
    ...MIGRATION_FIELDS,
    step: Schema.Finite,
  },
  Ready: {
    ...MIGRATION_FIELDS,
    step: Schema.Finite,
  },
  Finishing: { ...MIGRATION_FIELDS },
})
export type Migration = typeof Migration.Type

export const MigrationState = Migration
export type MigrationState = typeof MigrationState.Type

export const EngineChange = Schema.Struct({
  node: Schema.String,
  to: DbEngine,
  phase: DataMovePhase,
})
export type EngineChange = typeof EngineChange.Type

export const Resharding = Schema.Struct({
  node: Schema.String,
  shards: Shards,
  key: ShardKey,
  group: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed(''))),
  topology: DbTopology.pipe(Schema.withDecodingDefaultKey(Effect.succeed('single' as const))),
  phase: DataMovePhase,
})
export type Resharding = typeof Resharding.Type

export const NO_ENGINE_CHANGE: EngineChange = {
  node: '',
  to: 'postgres',
  phase: { _tag: 'Idle' },
}

export const NO_RESHARD: Resharding = {
  node: '',
  shards: 1,
  key: 'hash',
  group: '',
  topology: 'single',
  phase: { _tag: 'Idle' },
}

export const Datastore = Schema.TaggedUnion({
  Auto: {},
  Pinned: { id: Schema.String },
})
export type Datastore = typeof Datastore.Type

export const Service = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  debt: Schema.Finite,
  codebase: Schema.Finite,
  fixes: Schema.Array(FixId),
  shapes: Schema.Finite,
  indexes: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  migration: MigrationState.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Idle' } as const)),
  ),
  nextDeployAt: Schema.Finite,
  lastDeploy: Schema.Array(FeatureId),
  owner: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed('core'))),
  features: Schema.Array(FeatureId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  kinds: Schema.Array(RequestKind).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  datastore: Datastore.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Auto' } as const)),
  ),
  /** The language and framework the code is written in. A save without it reads its App Servers. */
  stack: Schema.optionalKey(Schema.Struct({ runtime: RuntimeId, framework: FrameworkId })),
})
export type Service = typeof Service.Type

export const WorkKind = Schema.Literals([
  'feature',
  'task',
  'migration',
  'spike',
  'patch',
  'split',
  'move',
  'lever',
])
export type WorkKind = typeof WorkKind.Type

export { BlockKind }

export const WorkItem = Schema.Struct({
  id: Schema.Finite,
  kind: WorkKind,
  ref: Schema.String,
  cost: Schema.Finite,
  spent: Schema.Finite,
  rushed: Schema.optionalKey(Schema.Finite),
  due: Schema.optionalKey(Schema.Finite),
  target: Schema.optionalKey(Schema.String),
  service: Schema.optionalKey(Schema.String),
  owner: Schema.optionalKey(Schema.String),
  block: WorkBlock.pipe(Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Free' } as const))),
  answered: Schema.NullOr(Schema.Literals(['now', 'queued'])).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  step: Schema.optionalKey(Schema.Finite),
})
export type WorkItem = typeof WorkItem.Type

export const CORE_TEAM: Team = {
  id: 'core',
  name: 'Core',
  kind: 'product',
  policy: 'balanced',
  previous: 'balanced',
  since: 0,
  offsiteUntil: 0,
  offsiteReadyAt: 0,
}

export const monolith = (fixes: ReadonlyArray<FixId>): Service => ({
  id: 'monolith',
  name: 'Monolith',
  debt: 0,
  codebase: START_KLOC,
  fixes,
  shapes: 0,
  indexes: 0,
  migration: { _tag: 'Idle' },
  nextDeployAt: 0,
  lastDeploy: [],
  owner: 'core',
  features: [],
  kinds: [],
  datastore: { _tag: 'Auto' },
})

const OLD_MONOLITH = monolith([
  'eager-loading',
  'session-state',
  'idempotency-keys',
  'off-loop',
  'graceful-shutdown',
  'health-check',
])

export { Quarter, QuarterResult, QuarterState } from './quarter-machine.ts'

export const Founding = Schema.Struct({
  venture: VentureId,
  mutators: Schema.Array(MutatorId),
  perks: Schema.Record(Schema.String, Schema.Finite),
})
export type Founding = typeof Founding.Type

export const DEFAULT_FOUNDING: Founding = { venture: 'b2b-saas', mutators: [], perks: {} }

export const InsightPools = Schema.Struct(
  Object.fromEntries(
    INSIGHT_POOLS.map((pool) => [
      pool,
      Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
    ]),
  ) as Record<(typeof INSIGHT_POOLS)[number], Schema.withDecodingDefaultKey<typeof Schema.Finite>>,
)
export type InsightPools = typeof InsightPools.Type

export const NO_INSIGHT: InsightPools = Object.fromEntries(
  INSIGHT_POOLS.map((pool) => [pool, 0]),
) as InsightPools

export { Study, StudyQueue } from './study-machine.ts'

export const Scenario = Schema.Struct({
  mix: Schema.optionalKey(Schema.Record(Schema.String, Schema.Finite)),
  daily: Schema.optionalKey(Schema.Boolean),
  tasks: Schema.optionalKey(Schema.Boolean),
  value: Schema.optionalKey(Schema.Record(Schema.String, Schema.Finite)),
})
export type Scenario = typeof Scenario.Type

export const IacTool = Schema.Literals(IAC_TOOLS)
export type IacTool = typeof IacTool.Type

export const SyncMode = Schema.Literals(SYNC_MODES)
export type SyncMode = typeof SyncMode.Type

export const DataPattern = Schema.Literals(DATA_PATTERNS)
export type DataPattern = typeof DataPattern.Type

const INFRA_FIELDS = {
  tool: IacTool,
  until: Schema.Finite,
  sync: Schema.NullOr(SyncMode),
} as const

export const Infra = Schema.Struct(INFRA_FIELDS)
export type Infra = typeof Infra.Type

export const Iac = Schema.TaggedUnion({
  NotChosen: {},
  Chosen: INFRA_FIELDS,
})
export type Iac = typeof Iac.Type

export { NodeSpec, Observed }

export const Mirror = Schema.Struct({
  region: RegionId,
  source: RegionId,
  nodes: Schema.Record(Schema.String, Schema.String),
  data: Schema.Record(Schema.String, DataPattern),
  code: Schema.Record(Schema.String, NodeSpec),
  links: Schema.Array(Schema.String),
  sync: MirrorSync.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'InSync', seen: null } as const)),
  ),
  hold: Schema.Array(Schema.String),
  overrides: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  computed: Schema.Boolean,
})
export type Mirror = typeof Mirror.Type

export const Policies = Schema.Struct({
  research: Schema.Boolean,
  hire: Schema.Boolean,
  upgrade: Schema.Boolean,
})
export type Policies = typeof Policies.Type

export const DEFAULT_ALERT_RULES: AlertRules = {
  errors: 0.01,
  latency: 4,
  saturation: 0.9,
  queue: 30,
  budget: 10,
}
export const NO_FALSE_ALARMS: FalseAlarms = {
  day: 0,
  errors: 0,
  latency: 0,
  saturation: 0,
  queue: 0,
  budget: 0,
}

export const Box = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  nodes: Schema.Array(Schema.String),
})
export type Box = typeof Box.Type

export const StoryHour = Schema.Struct({
  at: Schema.Finite,
  stage: Schema.Finite,
  revenue: Schema.Finite,
  apdex: Schema.Finite,
  users: Schema.Finite,
})
export type StoryHour = typeof StoryHour.Type

export const StoryIncident = Schema.Struct({
  kind: IncidentId,
  stage: Schema.Finite,
  endedAt: Schema.Finite,
  duration: Schema.Finite,
  lostUsers: Schema.Finite,
  lostRevenue: Schema.Finite,
})
export type StoryIncident = typeof StoryIncident.Type

export const Story = Schema.Struct({
  eras: Schema.Array(
    Schema.Struct({
      stage: Schema.Finite,
      from: Schema.Finite,
      incidents: Schema.Finite,
      heat: Schema.Record(Schema.String, Schema.Finite),
    }),
  ),
  seen: Schema.Finite,
  hour: Schema.Struct({
    at: Schema.Finite,
    stage: Schema.Finite,
    seconds: Schema.Finite,
    revenue: Schema.Finite,
    apdex: Schema.Finite,
    demand: Schema.Finite,
    users: Schema.Finite,
  }),
  best: Schema.NullOr(StoryHour),
  worst: Schema.NullOr(StoryHour),
  incident: Schema.NullOr(StoryIncident),
  outOfCashAt: Schema.NullOr(Schema.Finite),
})
export type Story = typeof Story.Type

export const NO_STORY: Story = {
  eras: [],
  seen: 0,
  hour: { at: 0, stage: 0, seconds: 0, revenue: 0, apdex: 0, demand: 0, users: 0 },
  best: null,
  worst: null,
  incident: null,
  outOfCashAt: null,
}

export const Game = Schema.Struct({
  nodes: Schema.Array(GameNode),
  boxes: Schema.Array(Box).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  links: Schema.Array(GameLink),
  nextId: Schema.Finite,
  cash: Schema.Finite,
  bridge: BridgeState.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'None' } as const)),
  ),
  insight: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  pools: InsightPools.pipe(Schema.withDecodingDefaultKey(Effect.succeed(NO_INSIGHT))),
  studies: StudyQueue.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Empty' } as const)),
  ),
  users: Schema.Finite,
  pending: Schema.Finite,
  spilled: Schema.Finite,
  researched: Schema.Array(ResearchId),
  stage: Schema.Finite,
  stageAt: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  equity: Schema.Finite,
  round: EraRound.pipe(Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Waiting' } as const))),
  time: Schema.Finite,
  seed: Schema.Finite,
  apdex: Schema.Finite,
  userShares: Schema.NullOr(PerRegion).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  steady: Schema.NullOr(PerRegion).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  regionApdex: Schema.NullOr(PerRegion).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  incident: IncidentState.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Quiet' } as const)),
  ),
  lastIncident: Schema.NullOr(IncidentId),
  nextIncidentAt: Schema.Finite,
  postmortems: Schema.Array(Postmortem),
  postmortemSeq: Schema.Finite,
  openActions: Schema.Array(ResearchId),
  handled: Schema.Array(IncidentId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  runbooks: Schema.Array(IncidentId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  alarms: Alarms,
  servedKinds: Schema.Array(RequestKind).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(['page', 'read'] as const)),
  ),
  alertRules: AlertRules.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_ALERT_RULES))),
  falseAlarms: FalseAlarms.pipe(Schema.withDecodingDefaultKey(Effect.succeed(NO_FALSE_ALARMS))),
  earned: Schema.Finite,
  history: Schema.Array(Sample),
  sandbox: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  scenario: Schema.optionalKey(Scenario),
  devHours: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  engineers: Schema.Array(Engineer).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  hires: Schema.Array(Hire).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  teams: Schema.Array(Team).pipe(Schema.withDecodingDefaultKey(Effect.succeed([CORE_TEAM]))),
  moraleUntil: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  loadTestUntil: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  reshard: Resharding.pipe(Schema.withDecodingDefaultKey(Effect.succeed(NO_RESHARD))),
  engineChange: EngineChange.pipe(Schema.withDecodingDefaultKey(Effect.succeed(NO_ENGINE_CHANGE))),
  services: Schema.Array(Service).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed([OLD_MONOLITH])),
  ),
  backlog: Schema.Array(WorkItem).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  workSeq: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  cves: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  features: Schema.Record(Schema.String, FeaturePhase).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({})),
  ),
  rushedFeatures: Schema.Record(Schema.String, Schema.Finite).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({})),
  ),
  outcomes: Schema.Record(Schema.String, Schema.Finite).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({})),
  ),
  backdoorAt: Schema.NullOr(Schema.Finite).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  discounts: Schema.Array(ResearchId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  policies: Policies.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ research: false, hire: false, upgrade: false })),
  ),
  researchTeam: Schema.NullOr(Schema.String).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  policyAt: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  autopilot: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  deploys: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  badDeploys: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  stored: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  data: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  uploads: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  budget: Schema.Array(BudgetHour).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  drill: DrillState.pipe(Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'Idle' } as const))),
  chaos: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  weakest: Schema.NullOr(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  quarter: QuarterState.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'NotStarted' } as const)),
  ),
  founding: Founding.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_FOUNDING))),
  banked: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  peak: Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  iac: Iac.pipe(Schema.withDecodingDefaultKey(Effect.succeed({ _tag: 'NotChosen' } as const))),
  mirrors: Schema.Array(Mirror).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  levers: Schema.Record(Schema.String, Schema.Finite).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed({})),
  ),
  fixedMix: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  story: Story.pipe(Schema.withDecodingDefaultKey(Effect.succeed(NO_STORY))),
})
export type Game = typeof Game.Type

export const activeIncident = (game: Game): Incident | null =>
  game.incident._tag === 'Active' ? game.incident.incident : null
