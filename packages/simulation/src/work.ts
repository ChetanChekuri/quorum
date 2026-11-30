import { Result } from 'effect'
import {
  BLOCK_SIZE_AT,
  BLOCK_REMIND_DAYS,
  CALENDAR_DAY,
  COMPONENTS,
  CONTENT_MOOD,
  DATA_TEAM_HOURS,
  DB_ENGINES,
  DOC_PATTERN_FACTOR,
  DOC_SHAPE_DH,
  ELIXIR_HOT_UPGRADE_DEV_HOURS,
  ERAS,
  FREEZE_MOOD_DAYS,
  PAGE_MOOD,
  PAY_GAP_MOOD_DAYS,
  RUNTIMES,
  SIM_SECONDS_PER_DEV_HOUR,
  TIME_OFF_DAYS,
  UNHAPPY_MOOD,
  DATASTORE_MOVE_DH,
  SERVICE_HANDOFF_DH,
  SERVICE_SETUP_DH,
  type ComponentId,
  BACKGROUND_FEATURES,
  FEATURES,
  FEATURE_IDS,
  FRAMEWORKS,
  INTERNAL_TOOL_FEATURES,
  FIXES,
  INCIDENTS,
  INCIDENT_IDS,
  HOTFIX_DEBT,
  KLOC_PER_DH,
  KINDS,
  REQUEST_KINDS,
  CORE_KIND_KLOC,
  LANGUAGES,
  LEVER_CAPS,
  LEVER_OWNER,
  LEVER_REFUND,
  LIVE_TUNING,
  MAX_LEVER_STEP,
  MIGRATION_FACTORS,
  MIGRATION_FEATURE_SPEED,
  WORKER_MIGRATION_FEATURE_SPEED,
  MOOD_START,
  POLICIES,
  REFACTOR_PER_DH,
  RUSH_BUG_CHANCE,
  RUSH_DEBT,
  RESEARCH,
  type ResearchId,
  TASKS,
  TASK_LINK_TIMEOUT_SECONDS,
  LOAD_TEST_DAYS,
  AUTH_MOVE_DH,
  ENGINE_FACTOR,
  ENGINE_COPY_MINUTES_PER_GB,
  EXPAND_CONTRACT_DH,
  ONLINE_MIGRATION_DH,
  RESHARD_DH,
  RESHARD_MINUTES_PER_GB,
  SHARD_COUNTS,
  UNSTRUCTURED_DEBT,
  isLeverKind,
  leverDh,
  leverStepEra,
  type FeatureId,
  type FixId,
  type FrameworkId,
  type LeverKind,
  type PolicyId,
  type IncidentId,
  type LanguageId,
  type RequestKind,
  type RuntimeId,
  type TaskId,
  type Tuning,
} from './catalog.ts'
import {
  Refusal,
  setFramework,
  setRuntime,
  setTopology,
  shortOfCash,
  type Action,
} from './actions.ts'
import { startIncident } from './director.ts'
import { StepEvent } from './events.ts'
import type { Ledger } from './ledger.ts'
import {
  dataGroupOf,
  databasesOfGroup,
  groupDataOf,
  has,
  eraOf,
  frameworkReady,
  isDown,
  restarted,
  runtimeReady,
  sreStaffed,
  topologyOfGroup,
} from './lookups.ts'
import { step as moveStep } from './data-move-machine.ts'
import { step as blockStep } from './work-item-machine.ts'
import { currentStudy } from './study-machine.ts'
import { boostRateOf, studyStall } from './studies.ts'
import { step as featureStep } from './feature-machine.ts'
import { canBoost, teamBoosting, teamHasEngineers, teamReady } from './research-team.ts'
import { awaitingFeatures, isBuilt, isFeatureLive, mixOf } from './features.ts'
import { ventureOf } from './founding.ts'
import {
  bugsFixed,
  cancelMigration,
  isIdle as migrationIdle,
  isReady,
  shiftMigration,
  startMigration,
  stepOf,
  targetOf,
  trancheBuilt,
} from './migration.ts'
import { nextRandom } from './random.ts'
import { openRegions } from './regions.ts'
import { NEW_ENGINEER, activeIncident } from './state.ts'
import { updateIncident } from './incident-machine.ts'
import { warming } from './life.ts'
import type {
  GameNode,
  BlockKind,
  DbEngine,
  DbTopology,
  ShardKey,
  Game,
  Service,
  Team,
  TeamKind,
  WorkItem,
} from './state.ts'
import {
  blastService,
  dataStaffed,
  days,
  deployEvery,
  deployMinutesOf,
  enqueue,
  fixed,
  finishTraining,
  hireSeconds,
  kindChangeSeconds,
  languageOfService,
  languagesInUse,
  memberOf,
  membersOf,
  moraleSeconds,
  nextBadDeployChance,
  offsiteCost,
  offsiteSeconds,
  ownerOf,
  paidIndex,
  payGapOf,
  platformStaffed,
  policyNow,
  featureTouches,
  nodeServiceOf,
  serversOfService,
  serviceOf,
  serviceOfFeature,
  serviceOfId,
  serviceOfKind,
  velocityOfService,
  velocityOfStack,
  workerStackOf,
  sharesDatabase,
  signingOf,
  trainCost,
  trainSeconds,
  trainingOf,
  stackOf,
  debtGrowthOf,
  teamOutputs,
  withService,
  withServiceId,
} from './team.ts'
import { rollOutcome } from './features.ts'
import { budgetVelocity } from './slo.ts'

const ok = (game: Game): Action => Result.succeed(game)
const no = (refusal: Refusal): Action => Result.fail(refusal)
const notAllowed = (reason: string): Action => no(Refusal.NotAllowed({ reason }))
const refuse = (reason: string): Refusal => Refusal.NotAllowed({ reason })

const SPIKE_HOURS_UNSIZED = Number.MAX_SAFE_INTEGER
const SANDBOX = 'A Sandbox has no Team.'
export const MAX_TEAMS = 4
export const MAX_NAME_CHARS = 32
export const PLATFORM_STAGE = 3
export const AUTO_REFACTOR = 0.3

export const itemName = (item: WorkItem): string => {
  if (item.kind === 'feature') return FEATURES[item.ref as FeatureId]?.name ?? item.ref
  if (item.kind === 'task') {
    const name = TASKS[item.ref as TaskId]?.name ?? item.ref
    return item.ref === 'runbook' && item.target
      ? `${name}: ${INCIDENTS[item.target as IncidentId]?.name ?? item.target}`
      : name
  }
  if (item.kind === 'patch')
    return `Patch ${COMPONENTS[item.target as ComponentId]?.name ?? 'Design'}`
  if (item.kind === 'spike') return `Spike: ${RESEARCH[item.ref as ResearchId]?.name ?? item.ref}`
  if (item.kind === 'split')
    return item.target
      ? `Carve out ${KINDS[item.target as RequestKind]?.label ?? item.target}`
      : 'Split a service'
  if (item.kind === 'lever') return `${KINDS[item.ref as RequestKind]?.label ?? item.ref} lever`
  if (item.kind === 'move')
    return item.ref === 'auth'
      ? 'Move auth in-house'
      : item.ref === 'reshard'
        ? 'Reshard the database'
        : item.ref === 'handoff'
          ? 'Hand off a service'
          : item.ref === 'datastore'
            ? 'Move a service datastore'
            : 'Change the database engine'
  return `Migration step ${item.ref.slice(5)}`
}

const queued = (game: Game, ref: string): boolean => game.backlog.some((item) => item.ref === ref)

const planned = (game: Game, id: FeatureId): boolean => isBuilt(game, id) || queued(game, id)

export const engineCost = (game: Game): number =>
  Math.max(0.5, Math.round(serviceOf(game).codebase * ENGINE_FACTOR * 10) / 10)

export const queueAuthMove = (game: Game): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  if (!game.nodes.some((node) => node.type === 'auth'))
    return notAllowed('There is no Auth Provider to move off.')
  if (queued(game, 'auth')) return notAllowed('Moving auth in-house is on the backlog.')
  return ok(enqueue(game, 'move', 'auth', AUTH_MOVE_DH))
}

export const queueEngineChange = (game: Game, nodeId: string, to: DbEngine): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const node = game.nodes.find((entry) => entry.id === nodeId)
  if (!node || node.type !== 'database') return notAllowed('Only a Database changes engine.')
  if (node.dbEngine === to) return notAllowed(`It already runs ${DB_ENGINES[to].name}.`)
  if (game.engineChange.phase._tag !== 'Idle' || queued(game, 'engine'))
    return notAllowed('A Database engine change is already running.')
  return ok({
    ...enqueue(game, 'move', 'engine', engineCost(game), false, { target: nodeId }),
    engineChange: {
      node: nodeId,
      to,
      phase: moveStep(game.engineChange.phase, { _tag: 'Queued' }),
    },
  })
}

export const queueTopology = (game: Game, nodeId: string, topology: DbTopology): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const node = game.nodes.find((entry) => entry.id === nodeId)
  if (!node || node.type !== 'database') return notAllowed('Only a Database changes topology.')
  const group = dataGroupOf(game, node)
  if (topologyOfGroup(game, group) === topology) return ok(game)
  if (topology === 'single' && databasesOfGroup(game, group).length > 1)
    return notAllowed(
      'Single primary holds one Database. Split the Data Group, or pick Sharded or Multi-leader.',
    )
  if (game.reshard.phase._tag !== 'Idle' || queued(game, 'reshard'))
    return notAllowed('A resharding is already running.')
  if (databasesOfGroup(game, group).length <= 1) return setTopology(game, nodeId, topology)
  return ok({
    ...enqueue(game, 'move', 'reshard', RESHARD_DH, false, { target: nodeId }),
    reshard: {
      node: nodeId,
      group,
      shards: node.shards,
      key: node.shardKey,
      topology,
      phase: moveStep(game.reshard.phase, { _tag: 'Queued' }),
    },
  })
}

export const queueReshard = (
  game: Game,
  nodeId: string,
  change: Readonly<{ shards?: number; key?: ShardKey }>,
): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const node = game.nodes.find((entry) => entry.id === nodeId)
  if (!node || node.type !== 'database') return notAllowed('Only a Database shards.')
  const shards = change.shards ?? node.shards
  const key = change.key ?? node.shardKey
  if (!(SHARD_COUNTS as ReadonlyArray<number>).includes(shards))
    return notAllowed(`Shard counts are ${SHARD_COUNTS.join(', ')}.`)
  if (shards > 1 && !has(game, 'sharding'))
    return Result.fail(Refusal.Locked({ what: 'Sharding', research: RESEARCH.sharding.name }))
  if (shards === node.shards && key === node.shardKey) return ok(game)
  if (game.reshard.phase._tag !== 'Idle' || queued(game, 'reshard'))
    return notAllowed('A resharding is already running.')
  return ok({
    ...enqueue(game, 'move', 'reshard', RESHARD_DH, false, { target: nodeId }),
    reshard: {
      node: nodeId,
      group: dataGroupOf(game, node),
      shards: shards as GameNode['shards'],
      key,
      topology: node.topology,
      phase: moveStep(game.reshard.phase, { _tag: 'Queued' }),
    },
  })
}

const moved = (game: Game, item: WorkItem, tuning: Tuning): Game => {
  if (item.ref === 'auth') {
    const gone = new Set(game.nodes.filter((node) => node.type === 'auth').map((node) => node.id))
    return {
      ...game,
      nodes: game.nodes.filter((node) => !gone.has(node.id)),
      links: game.links.filter((link) => !gone.has(link.from) && !gone.has(link.to)),
    }
  }
  if (item.ref === 'handoff') {
    const serviceId = item.service
    const teamId = item.target
    if (!serviceId || !teamId) return game
    if (!game.teams.some((team) => team.id === teamId)) return game
    if (!game.services.some((service) => service.id === serviceId)) return game
    return withServiceId(game, serviceId, { owner: teamId })
  }
  if (item.ref === 'setup') return game
  if (item.ref === 'datastore') {
    const serviceId = item.service
    if (!serviceId) return game
    const pinned = item.target && item.target !== '' ? item.target : null
    if (
      pinned !== null &&
      !game.nodes.some((node) => node.id === pinned && node.type === 'database')
    )
      return game
    if (!game.services.some((service) => service.id === serviceId)) return game
    return withServiceId(game, serviceId, {
      datastore: pinned === null ? { _tag: 'Auto' } : { _tag: 'Pinned', id: pinned },
    })
  }
  if (item.ref === 'reshard') {
    const reshard = game.reshard
    if (reshard.phase._tag === 'Idle') return game
    const rows = groupDataOf(game, reshardGroupOf(game, reshard))
    const copy = Math.max(1, (rows * RESHARD_MINUTES_PER_GB * 60) / CALENDAR_DAY)
    return {
      ...game,
      reshard: {
        ...reshard,
        phase: moveStep(reshard.phase, { _tag: 'Built', until: game.time + days(copy, tuning) }),
      },
    }
  }
  const change = game.engineChange
  if (change.phase._tag === 'Idle') return game
  const copy = (game.data * ENGINE_COPY_MINUTES_PER_GB * 60) / CALENDAR_DAY
  return {
    ...game,
    engineChange: {
      ...change,
      phase: moveStep(change.phase, { _tag: 'Built', until: game.time + days(copy, tuning) }),
    },
  }
}

const reshardGroupOf = (game: Game, reshard: Game['reshard']): string => {
  if (reshard.group) return reshard.group
  const node = game.nodes.find((entry) => entry.id === reshard.node)
  return node ? dataGroupOf(game, node) : ''
}

const finishReshard = (game: Game): Game => {
  const reshard = game.reshard
  if (reshard.phase._tag !== 'Copying' || game.time < reshard.phase.until) return game
  const group = reshardGroupOf(game, reshard)
  const taking = game.nodes.filter(
    (node) =>
      node.type === 'database' && (dataGroupOf(game, node) === group || node.id === reshard.node),
  )
  if (taking.some((node) => node.service._tag === 'Shut')) return game
  return {
    ...game,
    reshard: {
      ...reshard,
      phase: moveStep(reshard.phase, { _tag: 'Finished' }),
    },
    nodes: game.nodes.map((node) =>
      node.type === 'database'
        ? {
            ...node,
            ...(dataGroupOf(game, node) === group ? { topology: reshard.topology } : {}),
            ...(node.id === reshard.node ? { shards: reshard.shards, shardKey: reshard.key } : {}),
          }
        : node,
    ),
  }
}

const finishEngineChange = (game: Game): Game => {
  const change = game.engineChange
  if (change.phase._tag !== 'Copying' || game.time < change.phase.until) return game
  if (game.nodes.some((node) => node.type === 'database' && node.service._tag === 'Shut'))
    return game
  return {
    ...game,
    engineChange: {
      ...change,
      phase: moveStep(change.phase, { _tag: 'Finished' }),
    },
    nodes: game.nodes.map((node) =>
      node.type === 'database' ? { ...node, dbEngine: change.to } : node,
    ),
  }
}

export const featureRefusal = (game: Game, id: FeatureId): Refusal | null => {
  const def = FEATURES[id]
  if (game.sandbox) return Refusal.NotAllowed({ reason: SANDBOX })
  if (isFeatureLive(game, id)) return Refusal.NotAllowed({ reason: `${def.name} is live.` })
  if (isBuilt(game, id))
    return Refusal.NotAllowed({ reason: `${def.name} waits for the next deploy.` })
  if (queued(game, id)) return Refusal.NotAllowed({ reason: `${def.name} is on the backlog.` })
  if (def.era > game.stage)
    return Refusal.TooEarly({ what: def.name, era: ERAS[def.era]?.name ?? 'a later Era' })
  if (def.research && !has(game, def.research))
    return Refusal.Locked({ what: def.name, research: RESEARCH[def.research].name })
  const missing = def.requires.filter((needed) => !planned(game, needed))
  if (missing.length > 0)
    return Refusal.NotAllowed({
      reason: `${def.name} needs ${missing.map((needed) => FEATURES[needed].name).join(' and ')}.`,
    })
  if (id === 'data-residency' && !openRegions(game).includes('eu'))
    return Refusal.NotAllowed({ reason: `${def.name} needs an open EU region.` })
  if (id === 'email-digests' && !game.nodes.some((node) => node.type === 'queue'))
    return Refusal.NotAllowed({ reason: `${def.name} need a Queue to send through.` })
  return null
}

const onLoop = (node: Game['nodes'][number]): boolean =>
  RUNTIMES[node.runtime].language === 'node' ||
  (RUNTIMES[node.runtime].language === 'python' && RUNTIMES[node.runtime].model === 'loop')

const callerOf = (game: Game, link: Game['links'][number]): boolean =>
  game.nodes.some(
    (node) => node.id === link.from && (node.type === 'server' || node.type === 'worker'),
  )

const policed = (link: Game['links'][number]): boolean =>
  link.timeout <= TASK_LINK_TIMEOUT_SECONDS && link.retries === 'backoff'

export const taskRefusal = (game: Game, id: TaskId): Refusal | null => {
  const def = TASKS[id]
  if (game.sandbox) return Refusal.NotAllowed({ reason: SANDBOX })
  if (def.internal) return Refusal.NotAllowed({ reason: `${def.name} comes with a migration.` })
  if (def.research && !has(game, def.research))
    return Refusal.Locked({ what: def.name, research: RESEARCH[def.research].name })
  if (queued(game, id)) return Refusal.NotAllowed({ reason: `${def.name} is on the backlog.` })
  if ((FIXES as ReadonlyArray<string>).includes(id) && serviceOf(game).fixes.includes(id as FixId))
    return Refusal.NotAllowed({ reason: `${def.name} is done.` })
  if (
    id === 'add-index' &&
    serviceOf(game).shapes <= 0 &&
    activeIncident(game)?.kind !== 'slow-query'
  )
    return Refusal.NotAllowed({ reason: 'Every query has an index.' })
  if (id === 'refactor' && serviceOf(game).debt <= 0)
    return Refusal.NotAllowed({ reason: 'There is no tech debt.' })
  if (id === 'upgrade-cluster' && !game.nodes.some((node) => node.type === 'cluster'))
    return Refusal.NotAllowed({ reason: 'There is no Kubernetes Cluster to upgrade.' })
  if (id === 'runbook')
    return Refusal.NotAllowed({ reason: 'Choose the incident a runbook covers.' })
  if (id === 'off-loop' && !game.nodes.some((node) => node.type === 'server' && onLoop(node)))
    return Refusal.NotAllowed({ reason: 'No App Server runs Node.js or Python on an event loop.' })
  if (
    id === 'timeouts-retries' &&
    !game.links.some((link) => callerOf(game, link) && !policed(link))
  )
    return Refusal.NotAllowed({ reason: 'Every Link out of a server already has a policy.' })
  if (id === 'load-test' && game.time < game.loadTestUntil)
    return Refusal.NotAllowed({ reason: 'A load test is already running.' })
  if (def.kind !== null && (mixOf(game)[def.kind] ?? 0) <= 0)
    return Refusal.NotAllowed({
      reason: `The Company does not serve ${KINDS[def.kind]?.label ?? def.kind}.`,
    })
  const incident = activeIncident(game)?.kind
  if (def.ends.length > 0 && (incident === undefined || !def.ends.includes(incident)))
    return Refusal.NotAllowed({
      reason: `Only during ${def.ends.map((kind) => INCIDENTS[kind].name).join(' or ')}.`,
    })
  return null
}

const NO_RUNBOOK: ReadonlyArray<IncidentId> = ['dr-drill', 'breach', 'credential-leak']

export const runbookRefusal = (game: Game, kind: IncidentId): Refusal | null => {
  const name = INCIDENTS[kind].name
  if (game.sandbox) return Refusal.NotAllowed({ reason: SANDBOX })
  if (NO_RUNBOOK.includes(kind))
    return Refusal.NotAllowed({ reason: `${name} has no response to automate.` })
  if (!has(game, 'runbooks'))
    return Refusal.Locked({ what: 'A runbook', research: RESEARCH.runbooks.name })
  if (!sreStaffed(game))
    return Refusal.NotAllowed({ reason: 'A runbook needs an SRE team with an engineer on it.' })
  if (game.runbooks.includes(kind))
    return Refusal.NotAllowed({ reason: `${name} already has a runbook.` })
  if (!game.handled.includes(kind))
    return Refusal.NotAllowed({ reason: `Handle ${name} by hand first.` })
  if (
    game.backlog.some(
      (item) => item.kind === 'task' && item.ref === 'runbook' && item.target === kind,
    )
  )
    return Refusal.NotAllowed({ reason: `${name}’s runbook is on the backlog.` })
  return null
}

export const runbookKinds = (game: Game): ReadonlyArray<IncidentId> =>
  INCIDENT_IDS.filter(
    (kind) =>
      game.handled.includes(kind) && !game.runbooks.includes(kind) && !NO_RUNBOOK.includes(kind),
  )

const refused = (refusal: Refusal | null, apply: () => Game): Action =>
  refusal ? no(refusal) : ok(apply())

const stackForFeature = (game: Game, id: FeatureId, service: Service) =>
  (BACKGROUND_FEATURES.includes(id) ? workerStackOf(game, service) : null) ?? stackOf(game, service)

export const featureServiceOf = (game: Game, id: FeatureId, chosen?: string): Service => {
  const carrier = serviceOfFeature(game, id)
  if (carrier.id !== serviceOf(game).id) return carrier
  const unlocked = FEATURES[id].unlocks?.kind as RequestKind | undefined
  const kinds = unlocked ? [unlocked] : REQUEST_KINDS.filter((kind) => featureTouches(id, kind))
  const holder = kinds
    .map((kind) => serviceOfKind(game, kind))
    .find((entry) => entry.id !== serviceOf(game).id)
  if (holder) return holder
  return game.services.find((entry) => entry.id === chosen) ?? carrier
}

export const featureHoursOf = (game: Game, id: FeatureId, chosen?: string): number => {
  const def = FEATURES[id]
  const data =
    dataStaffed(game) && def.unlocks && DATA_KINDS.includes(def.unlocks.kind as RequestKind)
      ? DATA_TEAM_HOURS
      : 1
  const framework =
    FRAMEWORKS[stackForFeature(game, id, featureServiceOf(game, id, chosen)).framework]
  const tooling =
    (INTERNAL_TOOL_FEATURES.includes(id) ? (framework.internalTools ?? 1) : 1) *
    (BACKGROUND_FEATURES.includes(id) ? (framework.workerHours ?? 1) : 1)
  const documents = game.nodes.some(
    (node) => node.type === 'doc' && !isDown(node) && node.service._tag !== 'Shut',
  )
  if (!documents)
    return (
      def.dh *
      data *
      tooling *
      (def.shapes > 0
        ? has(game, 'expand-contract')
          ? EXPAND_CONTRACT_DH
          : has(game, 'online-migrations')
            ? ONLINE_MIGRATION_DH
            : 1
        : 1)
    )
  return def.dh * data * tooling * (def.shapes > 0 ? DOC_SHAPE_DH : DOC_PATTERN_FACTOR)
}

const DATA_KINDS: ReadonlyArray<RequestKind> = ['report', 'ai']

export const queueFeature = (game: Game, id: FeatureId, serviceId?: string): Action =>
  refused(featureRefusal(game, id), () =>
    enqueue(rollOutcome(game, id), 'feature', id, featureHoursOf(game, id, serviceId), false, {
      service: featureServiceOf(game, id, serviceId).id,
    }),
  )

export const itemVelocityOf = (game: Game, item: WorkItem): number => {
  const service = serviceOfItem(game, item)
  const worker =
    item.kind === 'feature' && BACKGROUND_FEATURES.includes(item.ref as FeatureId)
      ? workerStackOf(game, service)
      : null
  return worker ? velocityOfStack(game, worker) : velocityOfService(game, service)
}

export const queueTask = (game: Game, id: TaskId): Action =>
  refused(taskRefusal(game, id), () => enqueue(game, 'task', id, TASKS[id].dh))

const leverCapOf = (game: Game, kind: LeverKind): number | null => {
  const cap = LEVER_CAPS[ventureOf(game).id]
  return cap !== undefined && cap.kind === kind ? cap.step : null
}

export const leverRefusal = (game: Game, kind: string): Refusal | null => {
  if (!isLeverKind(kind))
    return refuse(`${KINDS[kind as RequestKind]?.label ?? kind} has no Product lever.`)
  const step = game.levers[kind] ?? 0
  const name = KINDS[kind].label
  if (game.sandbox) {
    if (game.fixedMix) return refuse('A Challenge pins its mix.')
    return step >= MAX_LEVER_STEP ? refuse(`The ${name} lever is at its last step.`) : null
  }
  if (step >= MAX_LEVER_STEP) return refuse(`The ${name} lever is at its last step.`)
  if ((mixOf(game)[kind] ?? 0) <= 0) return refuse(`The Company does not serve ${name}.`)
  if (game.backlog.some((item) => item.kind === 'lever' && item.ref === kind))
    return refuse(`A ${name} lever step is already on the backlog.`)
  const next = step + 1
  const opens = leverStepEra(kind, next)
  if (game.stage < opens)
    return refuse(`The ${name} lever step ${next} opens in ${ERAS[opens]?.name ?? 'a later Era'}.`)
  const cap = leverCapOf(game, kind)
  if (cap !== null && next > cap)
    return refuse(`${ventureOf(game).name} caps the ${name} lever at its first step.`)
  return null
}

export const leverRemoveRefusal = (game: Game, kind: string): Refusal | null => {
  if (!isLeverKind(kind))
    return refuse(`${KINDS[kind as RequestKind]?.label ?? kind} has no Product lever.`)
  const step = game.levers[kind] ?? 0
  const name = KINDS[kind].label
  if (step <= 0) return refuse(`The ${name} lever is already off.`)
  if (game.sandbox && game.fixedMix) return refuse('A Challenge pins its mix.')
  if (game.backlog.some((item) => item.kind === 'lever' && item.ref === kind))
    return refuse(`A ${name} lever step is on the backlog.`)
  return null
}

export const queueLever = (game: Game, kind: LeverKind): Action => {
  const refusal = leverRefusal(game, kind)
  if (refusal) return no(refusal)
  const step = (game.levers[kind] ?? 0) + 1
  if (game.sandbox) return ok({ ...game, levers: { ...game.levers, [kind]: step } })
  const service = serviceOfFeature(game, LEVER_OWNER[kind])
  return ok(enqueue(game, 'lever', kind, leverDh(step), false, { service: service.id, step }))
}

export const removeLever = (game: Game, kind: LeverKind): Action => {
  const refusal = leverRemoveRefusal(game, kind)
  if (refusal) return no(refusal)
  const step = game.levers[kind] ?? 0
  const levers = { ...game.levers, [kind]: step - 1 }
  return ok(
    game.sandbox
      ? { ...game, levers }
      : { ...game, levers, devHours: game.devHours + leverDh(step) * LEVER_REFUND },
  )
}

export const removeRefusal = (game: Game, id: FeatureId): Refusal | null => {
  const def = FEATURES[id]
  if (game.sandbox) return Refusal.NotAllowed({ reason: SANDBOX })
  if (!isFeatureLive(game, id)) return Refusal.NotAllowed({ reason: `${def.name} is not live.` })
  const dependents = FEATURE_IDS.filter(
    (other) => other !== id && FEATURES[other].requires.includes(id) && planned(game, other),
  )
  if (dependents.length > 0)
    return Refusal.NotAllowed({
      reason: `${dependents.map((other) => FEATURES[other].name).join(' and ')} need${dependents.length === 1 ? 's' : ''} it.`,
    })
  return null
}

export const removeFeature = (game: Game, id: FeatureId): Action => {
  const refusal = removeRefusal(game, id)
  if (refusal) return no(refusal)
  const service = serviceOfFeature(game, id)
  const removed: Game = {
    ...game,
    features: Object.fromEntries(Object.entries(game.features).filter(([entry]) => entry !== id)),
    rushedFeatures: Object.fromEntries(
      Object.entries(game.rushedFeatures).filter(([entry]) => entry !== id),
    ),
    outcomes: Object.fromEntries(Object.entries(game.outcomes).filter(([entry]) => entry !== id)),
  }
  return ok(
    withServiceId(removed, service.id, {
      features: service.features.filter((entry) => entry !== id),
      lastDeploy: service.lastDeploy.filter((entry) => entry !== id),
    }),
  )
}

export const queueRunbook = (game: Game, kind: IncidentId): Action =>
  refused(runbookRefusal(game, kind), () =>
    enqueue(game, 'task', 'runbook', TASKS.runbook.dh, false, { target: kind }),
  )

export type SplitRequest = Readonly<{
  kinds: ReadonlyArray<RequestKind>
  service: string
}>

export const capabilityFeatures = (
  game: Game,
  kind: RequestKind,
  from: Service = serviceOfKind(game, kind),
): ReadonlyArray<FeatureId> => {
  const start = serviceOf(game).id
  return FEATURE_IDS.filter((id) => {
    if (!isBuilt(game, id) || !featureTouches(id, kind)) return false
    const unlocked = FEATURES[id].unlocks?.kind
    if (unlocked !== undefined && unlocked !== kind) return false
    return from.id === start
      ? !game.services.slice(1).some((entry) => entry.features.includes(id))
      : from.features.includes(id)
  })
}

export const capabilityKloc = (game: Game, kind: RequestKind): number => {
  const features = capabilityFeatures(game, kind)
  const core = FEATURE_IDS.some((id) => FEATURES[id].unlocks?.kind === kind) ? 0 : CORE_KIND_KLOC
  return features.reduce((sum, id) => sum + FEATURES[id].dh * KLOC_PER_DH, core)
}

const kindsOf = (request: SplitRequest): ReadonlyArray<RequestKind> => [...new Set(request.kinds)]

const kindCost = (game: Game, request: SplitRequest, kind: RequestKind): number => {
  const service = game.services.find((entry) => entry.id === request.service)
  const to = service ? stackOf(game, service) : null
  const from = RUNTIMES[stackOf(game, serviceOfKind(game, kind)).runtime].language
  const language = to ? RUNTIMES[to.runtime].language : from
  const factor =
    language === from
      ? MIGRATION_FACTORS.split
      : MIGRATION_FACTORS.language / LANGUAGES[language].velocity
  return Math.max(0.5, Math.round(capabilityKloc(game, kind) * factor * 10) / 10)
}

export const splitCost = (game: Game, request: SplitRequest): number =>
  Math.round(kindsOf(request).reduce((sum, kind) => sum + kindCost(game, request, kind), 0) * 10) /
  10

const kindRefusal = (game: Game, request: SplitRequest, kind: RequestKind): Refusal | null => {
  const label = KINDS[kind]?.label ?? kind
  if ((mixOf(game)[kind] ?? 0) <= 0)
    return Refusal.NotAllowed({ reason: `The Company does not serve ${label}.` })
  if (game.backlog.some((item) => item.kind === 'split' && item.target === kind))
    return Refusal.NotAllowed({ reason: `${label} is already moving.` })
  const target = game.services.find((entry) => entry.id === request.service)
  if (target && target.id === serviceOfKind(game, kind).id)
    return Refusal.NotAllowed({ reason: `${target.name} already serves ${label}.` })
  return null
}

export const splitRefusal = (game: Game, request: SplitRequest): Refusal | null => {
  if (game.sandbox) return Refusal.NotAllowed({ reason: SANDBOX })
  if (!has(game, 'service-carve-out'))
    return Refusal.Locked({
      what: 'Carving out a Service',
      research: RESEARCH['service-carve-out'].name,
    })
  const kinds = kindsOf(request)
  if (kinds.length === 0) return Refusal.NotAllowed({ reason: 'Choose what to carve out.' })
  for (const kind of kinds) {
    const refusal = kindRefusal(game, request, kind)
    if (refusal) return refusal
  }
  const target = game.services.find((entry) => entry.id === request.service)
  if (!target) return Refusal.NotAllowed({ reason: 'Choose a Service to carve into.' })
  if (target.id === serviceOf(game).id)
    return Refusal.NotAllowed({ reason: 'Move these back by carving them out again.' })
  if (serversOfService(game, target).length === 0)
    return Refusal.NotAllowed({ reason: `No App Server runs ${target.name}.` })
  return null
}

/** Queues one split item per kind, so each kind moves when its own work finishes. */
export const splitService = (game: Game, request: SplitRequest): Action => {
  const refusal = splitRefusal(game, request)
  if (refusal) return no(refusal)
  const kinds = kindsOf(request)
  return ok(
    kinds.reduce(
      (acc, kind) =>
        enqueue(acc, 'split', request.service, kindCost(game, request, kind), false, {
          service: request.service,
          target: kind,
        }),
      game,
    ),
  )
}

export type ServiceRequest = Readonly<{
  name: string
  runtime: RuntimeId
  framework: FrameworkId
}>

/** True while the Service's setup is on the backlog. No App Server can run it until then. */
export const settingUp = (game: Game, serviceId: string): boolean =>
  game.backlog.some(
    (item) => item.kind === 'move' && item.ref === 'setup' && item.service === serviceId,
  )

export const serviceRefusal = (game: Game, request: ServiceRequest): Refusal | null => {
  if (game.sandbox) return Refusal.NotAllowed({ reason: SANDBOX })
  if (!has(game, 'service-carve-out'))
    return Refusal.Locked({
      what: 'A new Service',
      research: RESEARCH['service-carve-out'].name,
    })
  const runtime = RUNTIMES[request.runtime]
  if (!runtimeReady(game, request.runtime) && runtime.research)
    return Refusal.Locked({ what: runtime.name, research: RESEARCH[runtime.research].name })
  const framework = FRAMEWORKS[request.framework]
  if (framework.language !== null && framework.language !== runtime.language)
    return Refusal.NotAllowed({
      reason: `${framework.name} needs ${LANGUAGES[framework.language].name}.`,
    })
  if (!frameworkReady(game, request.framework))
    return Refusal.NotAllowed({ reason: `Research ${framework.name} first.` })
  const name = request.name.trim()
  if (
    name !== '' &&
    game.services.some((service) => service.name.toLowerCase() === name.toLowerCase())
  )
    return Refusal.NotAllowed({ reason: `A Service is already called ${name}.` })
  return null
}

/** Adds an empty Service on its own Stack and queues its setup. */
export const createService = (game: Game, request: ServiceRequest): Action => {
  const refusal = serviceRefusal(game, request)
  if (refusal) return no(refusal)
  let seq = game.services.length + 1
  while (game.services.some((service) => service.id === `service-${seq}`)) seq += 1
  const id = `service-${seq}`
  const service: Service = {
    id,
    name: request.name.trim() || `Service ${seq}`,
    debt: 0,
    codebase: 0,
    fixes: [],
    shapes: 0,
    indexes: 0,
    migration: { _tag: 'Idle' },
    nextDeployAt: serviceOf(game).nextDeployAt,
    lastDeploy: [],
    owner: serviceOf(game).owner,
    features: [],
    kinds: [],
    datastore: { _tag: 'Auto' },
    stack: { runtime: request.runtime, framework: request.framework },
  }
  return ok(
    enqueue(
      { ...game, services: [...game.services, service] },
      'move',
      'setup',
      SERVICE_SETUP_DH,
      false,
      { service: id, target: service.name },
    ),
  )
}

const carvedOut = (game: Game, item: WorkItem): Game => {
  const kind = item.target as RequestKind | undefined
  const target = game.services.find((entry) => entry.id === item.service)
  if (!kind || !target) return game
  const source = serviceOfKind(game, kind)
  if (source.id === target.id) return game
  const features = capabilityFeatures(game, kind, source)
  const kloc = capabilityKloc(game, kind)
  const start = serviceOf(game).id
  return {
    ...game,
    services: game.services.map((entry) => {
      if (entry.id === target.id)
        return {
          ...entry,
          codebase: entry.codebase + kloc,
          kinds: [...entry.kinds.filter((each) => each !== kind), kind],
          features: [...entry.features, ...features.filter((id) => !entry.features.includes(id))],
        }
      if (entry.id === source.id)
        return {
          ...entry,
          codebase: Math.max(0, entry.codebase - kloc),
          kinds: entry.kinds.filter((each) => each !== kind),
          features:
            entry.id === start
              ? entry.features
              : entry.features.filter((id) => !features.includes(id)),
        }
      return entry
    }),
  }
}

export const moveService = (game: Game, serviceId: string, teamId: string): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  if (!has(game, 'service-boundaries'))
    return no(
      Refusal.Locked({
        what: 'Giving a Service its own team',
        research: RESEARCH['service-boundaries'].name,
      }),
    )
  const service = game.services.find((entry) => entry.id === serviceId)
  if (!service) return no(Refusal.Missing())
  if (!game.teams.some((team) => team.id === teamId)) return no(Refusal.Missing())
  if (service.owner === teamId) return ok(game)
  if (
    game.backlog.some(
      (item) => item.kind === 'move' && item.ref === 'handoff' && item.service === serviceId,
    )
  )
    return notAllowed('That Service is already being handed off.')
  return ok(
    enqueue(game, 'move', 'handoff', SERVICE_HANDOFF_DH, false, {
      target: teamId,
      service: serviceId,
    }),
  )
}

export const setDatastore = (game: Game, serviceId: string, datastore: string | null): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const service = game.services.find((entry) => entry.id === serviceId)
  if (!service) return no(Refusal.Missing())
  if (
    datastore !== null &&
    !game.nodes.some((node) => node.id === datastore && node.type === 'database')
  )
    return notAllowed('That Database is not on the Board.')
  const current = service.datastore._tag === 'Pinned' ? service.datastore.id : null
  if (current === datastore) return ok(game)
  if (
    game.backlog.some(
      (item) => item.kind === 'move' && item.ref === 'datastore' && item.service === serviceId,
    )
  )
    return notAllowed('That Service is already changing its datastore.')
  return ok(
    enqueue(game, 'move', 'datastore', DATASTORE_MOVE_DH, false, {
      target: datastore ?? '',
      service: serviceId,
    }),
  )
}

export const serviceOfNode = nodeServiceOf

export const assignService = (game: Game, nodeId: string, serviceId: string | null): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const node = game.nodes.find((entry) => entry.id === nodeId)
  const service = game.services.find((entry) => entry.id === serviceId)
  if (!node || (serviceId !== null && !service)) return no(Refusal.Missing())
  if (node.type !== 'server' && node.type !== 'worker')
    return notAllowed('Only an App Server or a Worker belongs to a Service.')
  if (serviceId === null && node.type === 'worker')
    return notAllowed('A Worker always pulls from its Queue.')
  if ((nodeServiceOf(game, node)?.id ?? null) === serviceId) return ok(game)
  if (service && settingUp(game, service.id))
    return notAllowed(`${service.name} is still being set up.`)
  const stack = service ? stackOf(game, service) : null
  // The App Server or Worker keeps its runtime when it already runs the Service's language.
  const runtime =
    stack && RUNTIMES[node.runtime].language !== RUNTIMES[stack.runtime].language
      ? stack.runtime
      : node.runtime
  const restacked = stack
    ? Result.flatMap(setRuntime(game, nodeId, runtime), (next) =>
        setFramework(next, nodeId, stack.framework),
      )
    : ok(game)
  return Result.map(restacked, (next) => ({
    ...next,
    nodes: next.nodes.map((entry) =>
      entry.id === nodeId
        ? {
            ...entry,
            serviceId,
            ...(entry.life._tag === 'Stopped' || serviceId === null ? {} : { life: warming(0) }),
          }
        : entry,
    ),
  }))
}

export const nodesOfService = (game: Game, serviceId: string): ReadonlyArray<GameNode> =>
  game.nodes.filter(
    (node) =>
      (node.type === 'server' || node.type === 'worker') &&
      nodeServiceOf(game, node)?.id === serviceId,
  )

export const loadBalancersOf = (game: Game, serviceId: string): ReadonlyArray<GameNode> => {
  const members = new Set(nodesOfService(game, serviceId).map((node) => node.id))
  const ids = new Set(game.links.filter((link) => members.has(link.to)).map((link) => link.from))
  return game.nodes.filter((node) => node.type === 'lb' && ids.has(node.id))
}

export const serviceOfItem = (game: Game, item: WorkItem): Service =>
  item.kind === 'feature' && item.service === undefined
    ? serviceOfFeature(game, item.ref as FeatureId)
    : serviceOfId(game, item.service)

export const worksOn = (game: Game, team: Team, item: WorkItem): boolean => {
  if (game.services.length <= 1) return true
  const service = serviceOfItem(game, item)
  if (service.owner === team.id) return true
  return (
    !game.services.some((entry) => entry.owner === team.id) && service.id === serviceOf(game).id
  )
}

export const setFix = (game: Game, id: FixId, on: boolean): Action => {
  if (!game.scenario?.tasks) return notAllowed(SANDBOX)
  const research = TASKS[id].research
  if (research && !has(game, research))
    return no(Refusal.Locked({ what: TASKS[id].name, research: RESEARCH[research].name }))
  const fixes = serviceOf(game).fixes
  if (fixes.includes(id) === on) return ok(game)
  return ok(
    withService(game, { fixes: on ? [...fixes, id] : fixes.filter((entry) => entry !== id) }),
  )
}

export const queueSpike = (game: Game): Action => {
  const running = currentStudy(game.studies)
  if (game.sandbox) return notAllowed(SANDBOX)
  if (!running) return notAllowed('No Study is running.')
  if (queued(game, running.id))
    return notAllowed(`A Team already spikes ${RESEARCH[running.id].name}.`)
  return ok(enqueue(game, 'spike', running.id, SPIKE_HOURS_UNSIZED, true))
}

const withItem = (game: Game, id: number, apply: (index: number) => Action): Action => {
  const index = game.backlog.findIndex((item) => item.id === id)
  return index === -1 ? no(Refusal.Missing()) : apply(index)
}

export const moveItem = (game: Game, id: number, direction: 1 | -1): Action =>
  withItem(game, id, (index) => {
    const to = index + direction
    if (to < 0 || to >= game.backlog.length) return ok(game)
    const backlog = [...game.backlog]
    const [item] = backlog.splice(index, 1)
    if (item) backlog.splice(to, 0, item)
    return ok({ ...game, backlog })
  })

/** Put a queued item at `index` among the other queued items, which skips the ones a Team is building. */
export const placeItem = (game: Game, id: number, index: number): Action =>
  withItem(game, id, (at) => {
    const item = game.backlog[at]
    const building = new Set([...assignments(game).values()].map((entry) => entry.id))
    if (!item || building.has(id)) return ok(game)
    const rest = game.backlog.filter((entry) => entry.id !== id)
    const queue = rest.filter((entry) => !building.has(entry.id))
    const before = queue[Math.max(0, Math.min(index, queue.length))]
    const to = before ? rest.indexOf(before) : rest.length
    rest.splice(to, 0, item)
    return ok({ ...game, backlog: rest })
  })

export const prioritizeItem = (game: Game, id: number): Action =>
  withItem(game, id, (index) => {
    const item = game.backlog[index]
    if (!item) return no(Refusal.Missing())
    return ok({ ...game, backlog: [item, ...game.backlog.filter((entry) => entry.id !== id)] })
  })

export const cancelItem = (game: Game, id: number): Action =>
  withItem(game, id, (index) => {
    const item = game.backlog[index]
    if (item?.kind === 'migration') return notAllowed('Cancel the migration instead.')
    if (item?.ref === 'fix-bugs') return notAllowed('The migration needs its bugs fixed.')
    if (item?.kind === 'patch') return notAllowed('A patch stays until it is built or it expires.')
    if ([...assignments(game).values()].some((entry) => entry.id === id))
      return ok({
        ...game,
        backlog: game.backlog.map((entry) =>
          entry.id === id
            ? { ...entry, block: blockStep(entry.block, { _tag: 'Held', since: game.time }) }
            : entry,
        ),
      })
    const gone = { ...game, backlog: game.backlog.filter((entry) => entry.id !== id) }
    if (item?.ref === 'reshard')
      return ok({
        ...gone,
        reshard: {
          ...gone.reshard,
          phase: moveStep(gone.reshard.phase, { _tag: 'Finished' }),
        },
      })
    if (item?.ref === 'engine')
      return ok({
        ...gone,
        engineChange: {
          ...gone.engineChange,
          phase: moveStep(gone.engineChange.phase, { _tag: 'Finished' }),
        },
      })
    return ok(gone)
  })

export const resumeItem = (game: Game, id: number): Action =>
  withItem(game, id, (index) =>
    ok({
      ...game,
      backlog: game.backlog.map((entry, at) =>
        at === index ? { ...entry, block: blockStep(entry.block, { _tag: 'Resumed' }) } : entry,
      ),
    }),
  )

export const rushItem = (game: Game, id: number): Action =>
  withItem(game, id, (index) => {
    const item = game.backlog[index]
    if (!item) return no(Refusal.Missing())
    if (item.kind === 'spike') return notAllowed('A Spike ends when its Study completes.')
    if (item.block._tag === 'Blocked') return notAllowed('It waits on you first.')
    if (item.block._tag === 'Held') return notAllowed('Resume it first.')
    if (game.devHours < 0.01) return notAllowed('The Dev Hours pool is empty.')
    const paid = Math.min(game.devHours, item.cost - item.spent)
    const backlog = game.backlog.map((entry, at) =>
      at === index
        ? { ...entry, spent: entry.spent + paid, rushed: (entry.rushed ?? 0) + paid }
        : entry,
    )
    return ok({ ...game, devHours: game.devHours - paid, backlog })
  })

const rushedShareOf = (item: WorkItem, pool: number): number => {
  if (item.cost <= 0) return 0
  const paid = Math.max(0, Math.min(pool, item.cost - item.spent))
  return Math.min(1, ((item.rushed ?? 0) + paid) / item.cost)
}

export const rushDebtOf = (item: WorkItem, pool: number): number =>
  RUSH_DEBT * rushedShareOf(item, pool)

export const rushBugOf = (game: Game, item: WorkItem, pool: number): number =>
  game.stage >= 1 && item.kind === 'feature' ? RUSH_BUG_CHANCE * rushedShareOf(item, pool) : 0

export const setAutopilot = (game: Game, autopilot: boolean): Game => ({ ...game, autopilot })

export const setResearchTeam = (game: Game, teamId: string | null): Action => {
  if (teamId === null) return ok({ ...game, researchTeam: null })
  const team = game.teams.find((entry) => entry.id === teamId)
  if (!team) return no(Refusal.Missing())
  const study = currentStudy(game.studies)
  if (!study) return notAllowed('No Study is running.')
  if (!teamReady(game, team)) return notAllowed('The team is still learning its new role.')
  if (assignments(game).has(team.id)) return notAllowed('The team is building something else.')
  if (!teamHasEngineers(game, team)) return notAllowed('The team has no engineers.')
  if (!canBoost(game, team, study.id))
    return notAllowed(`That team can't boost ${RESEARCH[study.id].name}.`)
  if (game.researchTeam === team.id) return ok(game)
  return ok({ ...game, researchTeam: team.id })
}

export const blockRemind = (tuning: Tuning = LIVE_TUNING): number =>
  (BLOCK_REMIND_DAYS * CALENDAR_DAY) / tuning.calendarPace

export const blockReason = (game: Game, item: WorkItem): BlockKind | null => {
  if (item.kind === 'patch') return null
  const service = serviceOfItem(game, item)
  if (service.shapes > 0) return 'index'
  if (sharesDatabase(game, service)) return 'copy'
  if (membersOf(game, ownerOf(game, service)).length >= BLOCK_SIZE_AT) return 'size'
  if (game.apdex < eraOf(game).apdexTarget) return 'decision'
  return null
}

export const approveBlock = (game: Game, id: number): Action =>
  withItem(game, id, (index) => {
    const item = game.backlog[index]
    if (!item || item.block._tag !== 'Blocked')
      return notAllowed('Nothing on that item waits on you.')
    return ok({
      ...game,
      backlog: game.backlog.map((entry, at) =>
        at === index && entry.block._tag === 'Blocked'
          ? { ...entry, block: blockStep(entry.block, { _tag: 'Approved' }) }
          : entry,
      ),
    })
  })

export const laterBlock = (game: Game, id: number, tuning: Tuning = LIVE_TUNING): Action =>
  withItem(game, id, (index) => {
    const item = game.backlog[index]
    if (!item || item.block._tag !== 'Blocked')
      return notAllowed('Nothing on that item waits on you.')
    return ok({
      ...game,
      backlog: game.backlog.map((entry, at) =>
        at === index && entry.block._tag === 'Blocked'
          ? {
              ...entry,
              block: blockStep(entry.block, {
                _tag: 'Later',
                remindAt: game.time + blockRemind(tuning),
              }),
            }
          : entry,
      ),
    })
  })

const answerPatch = (game: Game, id: number, answer: 'now' | 'queued'): Action =>
  withItem(game, id, (index) => {
    const item = game.backlog[index]
    if (item?.kind !== 'patch') return notAllowed('No advisory waits on that item.')
    const answered = game.backlog.map((entry, at) =>
      at === index ? { ...entry, answered: answer } : entry,
    )
    return ok({
      ...game,
      backlog:
        answer === 'now'
          ? [answered[index]!, ...answered.filter((_, at) => at !== index)]
          : answered,
    })
  })

export const patchNow = (game: Game, id: number): Action => answerPatch(game, id, 'now')

export const queuePatch = (game: Game, id: number): Action => answerPatch(game, id, 'queued')

export const addIndex = (game: Game, nodeId: string): Action => {
  const node = game.nodes.find((entry) => entry.id === nodeId)
  if (!node) return no(Refusal.Missing())
  if (node.type !== 'database') return notAllowed('Indexes live on the Database.')
  if (!has(game, 'query-analysis'))
    return no(Refusal.Locked({ what: 'Add index', research: RESEARCH['query-analysis'].name }))
  if (game.sandbox) {
    const incident = activeIncident(game)
    if (incident?.kind !== 'slow-query') return notAllowed('Every query has an index.')
    return ok({ ...game, incident: updateIncident(game.incident, { remaining: 0 }) })
  }
  const existing = game.backlog.find((item) => item.ref === 'add-index')
  const queuedTop: Action = existing
    ? ok({ ...game, backlog: [existing, ...game.backlog.filter((item) => item !== existing)] })
    : refused(taskRefusal(game, 'add-index'), () =>
        enqueue(game, 'task', 'add-index', TASKS['add-index'].dh, true),
      )
  return Result.map(queuedTop, (next) => {
    const top = next.backlog[0]
    return top && next.devHours > 0.01 ? Result.getOrElse(rushItem(next, top.id), () => next) : next
  })
}

export const hire = (
  game: Game,
  language: LanguageId = languageOfService(game),
  tuning: Tuning = LIVE_TUNING,
): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  if (game.stage < 1) return no(Refusal.TooEarly({ what: 'Hiring', era: ERAS[1]?.name ?? '' }))
  if (shortOfCash(game))
    return notAllowed('Out of Cash: no placement, upgrade, or hire until Cash is above zero.')
  if (!languagesInUse(game).includes(language))
    return notAllowed(`No App Server runs ${LANGUAGES[language].name}.`)
  const price = signingOf(game, language)
  if (game.cash < price)
    return no(Refusal.Unaffordable({ what: 'A hire', price, currency: 'cash' }))
  const team = game.teams[0]?.id ?? 'core'
  return ok({
    ...game,
    cash: game.cash - price,
    workSeq: game.workSeq + 1,
    hires: [
      ...game.hires,
      {
        id: `e${game.workSeq + 1}`,
        team,
        language,
        readyAt: game.time + hireSeconds(game, language, tuning),
      },
    ],
  })
}

export const layoff = (game: Game, engineerId: string, tuning: Tuning = LIVE_TUNING): Action => {
  if (!game.engineers.some((engineer) => engineer.id === engineerId)) return no(Refusal.Missing())
  return ok({
    ...game,
    engineers: game.engineers.filter((engineer) => engineer.id !== engineerId),
    moraleUntil: game.time + moraleSeconds(tuning),
  })
}

export const teamOffsite = (game: Game, teamId: string, tuning: Tuning = LIVE_TUNING): Action => {
  const team = game.teams.find((entry) => entry.id === teamId)
  if (!team) return no(Refusal.Missing())
  if (game.sandbox) return notAllowed(SANDBOX)
  if (game.time < team.offsiteReadyAt)
    return notAllowed('This team is still recovering from its last offsite.')
  const members = game.engineers.filter((engineer) => engineer.team === teamId)
  const staffed = team.id === game.teams[0]?.id || members.length > 0
  if (!staffed) return notAllowed('This team has no engineers.')
  const needsMorale = game.time < game.moraleUntil && game.time >= team.offsiteUntil
  const needsMood = members.some((engineer) => engineer.mood < CONTENT_MOOD)
  if (!needsMorale && !needsMood) return notAllowed('Everyone on this team is content.')
  if (shortOfCash(game)) return notAllowed('Out of Cash: no offsite until Cash is above zero.')
  const price = offsiteCost(game, team)
  if (game.cash < price)
    return no(Refusal.Unaffordable({ what: 'A team offsite', price, currency: 'cash' }))
  const shield =
    game.time < game.moraleUntil ? Math.max(team.offsiteUntil, game.moraleUntil) : team.offsiteUntil
  return ok({
    ...game,
    cash: game.cash - price,
    teams: game.teams.map((entry) =>
      entry.id === teamId
        ? { ...entry, offsiteUntil: shield, offsiteReadyAt: game.time + offsiteSeconds(tuning) }
        : entry,
    ),
    engineers: game.engineers.map((engineer) =>
      engineer.team === teamId ? { ...engineer, mood: MOOD_START, unhappyAt: 0 } : engineer,
    ),
  })
}

export const train = (
  game: Game,
  engineerId: string,
  language: LanguageId,
  tuning: Tuning = LIVE_TUNING,
): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const engineer = game.engineers.find((entry) => entry.id === engineerId)
  if (!engineer) return no(Refusal.Missing())
  if (engineer.language === language)
    return notAllowed(`They already know ${LANGUAGES[language].name}.`)
  if (trainingOf(engineer)) return notAllowed('They are already learning a language.')
  if (shortOfCash(game))
    return notAllowed('Out of Cash: no placement, upgrade, or hire until Cash is above zero.')
  const price = trainCost(game, language)
  if (game.cash < price)
    return no(Refusal.Unaffordable({ what: 'Training', price, currency: 'cash' }))
  return ok({
    ...game,
    cash: game.cash - price,
    engineers: game.engineers.map((entry) =>
      entry.id === engineerId
        ? {
            ...entry,
            learning: { language, readyAt: game.time + trainSeconds(language, tuning) },
          }
        : entry,
    ),
  })
}

export const giveTimeOff = (
  game: Game,
  engineerId: string,
  tuning: Tuning = LIVE_TUNING,
): Action => {
  if (!game.engineers.some((engineer) => engineer.id === engineerId)) return no(Refusal.Missing())
  const off = (TIME_OFF_DAYS * CALENDAR_DAY) / tuning.calendarPace
  return ok({
    ...game,
    engineers: game.engineers.map((engineer) =>
      engineer.id === engineerId
        ? { ...engineer, offUntil: game.time + off, mood: MOOD_START, unhappyAt: 0 }
        : engineer,
    ),
  })
}

export const raiseSalary = (game: Game, engineerId: string): Action => {
  const engineer = game.engineers.find((entry) => entry.id === engineerId)
  if (!engineer) return no(Refusal.Missing())
  if (paidIndex(game, engineer) >= eraOf(game).salaryIndex)
    return notAllowed('They already earn the Era’s rate.')
  return ok({
    ...game,
    engineers: game.engineers.map((entry) =>
      entry.id === engineerId
        ? { ...entry, salary: eraOf(game).salaryIndex, mood: MOOD_START, unhappyAt: 0 }
        : entry,
    ),
  })
}

export const acceptResignation = (game: Game, engineerId: string): Action => {
  if (!game.engineers.some((engineer) => engineer.id === engineerId)) return no(Refusal.Missing())
  return ok({
    ...game,
    engineers: game.engineers.filter((engineer) => engineer.id !== engineerId),
  })
}

export const createTeam = (game: Game): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  if (game.stage < 1)
    return no(Refusal.TooEarly({ what: 'A second team', era: ERAS[1]?.name ?? '' }))
  if (game.teams.length >= MAX_TEAMS) return notAllowed(`At most ${MAX_TEAMS} teams.`)
  const id = `t${game.workSeq + 1}`
  return ok({
    ...game,
    workSeq: game.workSeq + 1,
    teams: [
      ...game.teams,
      {
        id,
        name: `Team ${game.teams.length + 1}`,
        kind: 'product',
        policy: 'balanced',
        previous: 'balanced',
        since: game.time,
        offsiteUntil: 0,
        offsiteReadyAt: 0,
      },
    ],
  })
}

export const removeTeam = (game: Game, teamId: string): Action => {
  const first = game.teams[0]
  if (!first || first.id === teamId) return notAllowed('The founder’s team stays.')
  if (!game.teams.some((team) => team.id === teamId)) return no(Refusal.Missing())
  return ok({
    ...game,
    researchTeam: game.researchTeam === teamId ? null : game.researchTeam,
    teams: game.teams.filter((team) => team.id !== teamId),
    engineers: game.engineers.map((engineer) =>
      engineer.team === teamId ? { ...engineer, team: first.id } : engineer,
    ),
    hires: game.hires.map((entry) =>
      entry.team === teamId ? { ...entry, team: first.id } : entry,
    ),
  })
}

export const assign = (game: Game, engineerId: string, teamId: string): Action => {
  if (!game.teams.some((team) => team.id === teamId)) return no(Refusal.Missing())
  if (!game.engineers.some((engineer) => engineer.id === engineerId)) return no(Refusal.Missing())
  return ok({
    ...game,
    engineers: game.engineers.map((engineer) =>
      engineer.id === engineerId ? { ...engineer, team: teamId } : engineer,
    ),
  })
}

const cleanedName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_CHARS)

export const renameTeam = (game: Game, teamId: string, name: string): Action => {
  const team = game.teams.find((entry) => entry.id === teamId)
  if (!team) return no(Refusal.Missing())
  const clean = cleanedName(name)
  if (clean === '') return notAllowed('A name is needed.')
  if (clean === team.name) return ok(game)
  if (
    game.teams.some(
      (entry) => entry.id !== teamId && entry.name.toLowerCase() === clean.toLowerCase(),
    )
  )
    return notAllowed('That name is taken.')
  return ok({
    ...game,
    teams: game.teams.map((entry) => (entry.id === teamId ? { ...entry, name: clean } : entry)),
  })
}

export const renameService = (game: Game, serviceId: string, name: string): Action => {
  const service = game.services.find((entry) => entry.id === serviceId)
  if (!service) return no(Refusal.Missing())
  const clean = cleanedName(name)
  if (clean === '') return notAllowed('A name is needed.')
  if (clean === service.name) return ok(game)
  if (
    game.services.some(
      (entry) => entry.id !== serviceId && entry.name.toLowerCase() === clean.toLowerCase(),
    )
  )
    return notAllowed('That name is taken.')
  return ok({
    ...game,
    services: game.services.map((entry) =>
      entry.id === serviceId ? { ...entry, name: clean } : entry,
    ),
  })
}

export const setTeamKind = (
  game: Game,
  teamId: string,
  kind: TeamKind,
  tuning: Tuning = LIVE_TUNING,
): Action => {
  const team = game.teams.find((entry) => entry.id === teamId)
  if (!team) return no(Refusal.Missing())
  if (team.kind === kind) return ok(game)
  if (game.time < (team.kindAt ?? 0)) return notAllowed('The team is still learning its new role.')
  if (kind === 'platform') {
    if (game.stage < PLATFORM_STAGE)
      return no(
        Refusal.TooEarly({ what: 'A Platform team', era: ERAS[PLATFORM_STAGE]?.name ?? '' }),
      )
    if (!has(game, 'platform-team'))
      return no(
        Refusal.Locked({ what: 'A Platform team', research: RESEARCH['platform-team'].name }),
      )
    if (game.teams[0]?.id === teamId) return notAllowed('The founder’s team builds the product.')
  }
  if (kind === 'sre') {
    if (!has(game, 'sre-team'))
      return no(Refusal.Locked({ what: 'An SRE team', research: RESEARCH['sre-team'].name }))
    if (game.teams[0]?.id === teamId) return notAllowed('The founder’s team builds the product.')
  }
  if (kind === 'data') {
    if (!has(game, 'data-team'))
      return no(Refusal.Locked({ what: 'A Data team', research: RESEARCH['data-team'].name }))
    if (game.teams[0]?.id === teamId) return notAllowed('The founder’s team builds the product.')
  }
  if (kind === 'security') {
    if (!has(game, 'security-team'))
      return no(
        Refusal.Locked({ what: 'A Security team', research: RESEARCH['security-team'].name }),
      )
    if (game.teams[0]?.id === teamId) return notAllowed('The founder’s team builds the product.')
  }
  return ok({
    ...game,
    researchTeam: game.researchTeam === teamId ? null : game.researchTeam,
    teams: game.teams.map((entry) =>
      entry.id === teamId
        ? { ...entry, kind, kindAt: game.time + kindChangeSeconds(tuning) }
        : entry,
    ),
  })
}

export const setTeamPolicy = (
  game: Game,
  teamId: string,
  policy: PolicyId,
  tuning: Tuning = LIVE_TUNING,
): Action => {
  const team = game.teams.find((entry) => entry.id === teamId)
  if (!team) return no(Refusal.Missing())
  if (team.policy === policy) return ok(game)
  const now = policyNow(game, team, tuning).id
  return ok({
    ...game,
    teams: game.teams.map((entry) =>
      entry.id === teamId ? { ...entry, policy, previous: now, since: game.time } : entry,
    ),
  })
}

export const changeStack = (
  game: Game,
  nodeId: string,
  choice: Readonly<{ runtime?: RuntimeId; framework?: FrameworkId }>,
): Action => {
  const node = game.nodes.find((entry) => entry.id === nodeId)
  if (!node) return no(Refusal.Missing())
  if (game.sandbox || (node.type !== 'server' && node.type !== 'worker'))
    return choice.runtime
      ? setRuntime(game, nodeId, choice.runtime)
      : setFramework(game, nodeId, choice.framework ?? node.framework)
  const target = targetOf(node, choice)
  const owner = nodeServiceOf(game, node)
  if (!owner)
    return Result.flatMap(setRuntime(game, nodeId, target.runtime), (next) =>
      setFramework(next, nodeId, target.framework),
    )
  const migration = owner.migration
  const code = stackOf(game, owner)
  if (node.type === 'worker') {
    // A Worker runs its Service's code: only its runtime variant is a choice.
    if (
      RUNTIMES[target.runtime].language !== RUNTIMES[code.runtime].language ||
      (choice.framework !== undefined && choice.framework !== code.framework)
    )
      return notAllowed(
        `A Worker runs ${owner.name}'s language and framework. Change them on the Service.`,
      )
    if (!migrationIdle(migration))
      return notAllowed(`${owner.name} is migrating; its Workers follow.`)
    return Result.flatMap(setRuntime(game, nodeId, target.runtime), (next) =>
      setFramework(next, nodeId, code.framework),
    )
  }
  if (
    !migrationIdle(migration) &&
    ((target.runtime === migration.runtime && target.framework === migration.framework) ||
      (target.runtime === node.runtime && target.framework === node.framework))
  )
    return ok(game)
  // Another runtime for the same code is a deployment change: this App Server restarts on it.
  if (
    migrationIdle(migration) &&
    RUNTIMES[target.runtime].language === RUNTIMES[code.runtime].language &&
    target.framework === code.framework
  )
    return Result.map(setRuntime(game, nodeId, target.runtime), (next) =>
      withServiceId(next, owner.id, {
        stack: { runtime: target.runtime, framework: code.framework },
      }),
    )
  return startMigration(game, target, owner)
}

/** Rewrites a Service in another language or framework. Its App Servers move in steps. */
export const changeServiceStack = (
  game: Game,
  serviceId: string,
  choice: Readonly<{ runtime?: RuntimeId; framework?: FrameworkId }>,
): Action => {
  if (game.sandbox) return notAllowed(SANDBOX)
  const service = game.services.find((entry) => entry.id === serviceId)
  if (!service) return no(Refusal.Missing())
  const from = stackOf(game, service)
  const runtime = choice.runtime ?? from.runtime
  const framework =
    choice.framework ??
    (FRAMEWORKS[from.framework].language === RUNTIMES[runtime].language ? from.framework : 'none')
  return startMigration(game, { runtime, framework }, service)
}

export { cancelMigration, shiftMigration }

const deployed = (
  features: Game['features'],
  batch: ReadonlyArray<FeatureId>,
): Game['features'] => {
  const rest = Object.entries(features).filter(([id]) => !batch.includes(id as FeatureId))
  const live = batch.map((id) => {
    const phase = features[id]
    return [id, featureStep(phase ?? { _tag: 'Awaiting' }, { _tag: 'Deployed' })] as const
  })
  return Object.fromEntries([...rest, ...live])
}

export const rollback = (game: Game): Action => {
  const incident = activeIncident(game)
  if (incident?.kind !== 'bad-deploy') return notAllowed('No deploy needs rolling back.')
  if (incident.rollingBack) return notAllowed('That deploy is already rolling back.')
  if (!has(game, 'ci')) return no(Refusal.Locked({ what: 'Roll back', research: RESEARCH.ci.name }))
  const minutes = deployMinutesOf(game) * (platformStaffed(game) ? 0.5 : 1)
  return ok({
    ...game,
    incident: updateIncident(game.incident, { rollingBack: true, remaining: minutes }),
  })
}

type Advance = Readonly<{ game: Game; events: ReadonlyArray<StepEvent> }>

export const nextFeature = (game: Game): FeatureId | undefined =>
  FEATURE_IDS.find((id) => featureRefusal(game, id) === null)

const autopilot = (game: Game, ledger: Ledger, events: Array<StepEvent>): Game => {
  let next = game
  for (const service of next.services) {
    const migration = service.migration
    if (!isReady(migration)) continue
    const shifted = shiftMigration(next, service.id)
    if (Result.isSuccess(shifted)) {
      next = shifted.success
      events.push(
        StepEvent.MigrationShifted({ step: stepOf(migration) + 1, scope: migration.scope }),
      )
    }
  }
  while (next.backlog.length < next.teams.length) {
    const feature = nextFeature(next)
    if (feature) {
      next = enqueue(next, 'feature', feature, featureHoursOf(next, feature), false, {
        service: serviceOfFeature(next, feature).id,
      })
      continue
    }
    if (serviceOf(next).debt >= AUTO_REFACTOR && !queued(next, 'refactor')) {
      next = enqueue(next, 'task', 'refactor', TASKS.refactor.dh)
      continue
    }
    break
  }
  return has(next, 'rnd-roadmap') ? roadmap(next, ledger) : next
}

/**
 * R&D roadmap: unanswered patches go to the top of the backlog, and the idle Product team with the
 * strongest boost takes the running Study. A stalled Study gets no Team, so its hours reach the pool.
 */
const roadmap = (game: Game, ledger: Ledger): Game => {
  const fresh = game.backlog.filter((item) => item.kind === 'patch' && item.answered === null)
  const next: Game =
    fresh.length === 0
      ? game
      : {
          ...game,
          backlog: [
            ...fresh.map((item) => ({ ...item, answered: 'now' as const })),
            ...game.backlog.filter((item) => !fresh.includes(item)),
          ],
        }
  const running = currentStudy(next.studies)
  if (!running) return next
  if (studyStall(next, ledger, running.id) !== null)
    return next.researchTeam === null ? next : { ...next, researchTeam: null }
  if (next.researchTeam !== null) return next
  const best = next.teams
    .filter((team) => team.kind === 'product')
    .map((team) => ({ team, rate: boostRateOf(next, ledger, team, running.id) }))
    .filter((entry) => entry.rate > 0)
    .toSorted((a, b) => b.rate - a.rate)[0]
  return best ? { ...next, researchTeam: best.team.id } : next
}

const clampMood = (mood: number): number => Math.max(0, Math.min(MOOD_START, mood))

export const advanceMorale = (
  game: Game,
  before: Game,
  seconds: number,
  tuning: Tuning = LIVE_TUNING,
  events: Array<StepEvent> = [],
): Game => {
  if (game.sandbox || game.engineers.length === 0) return game
  const days = (seconds * tuning.calendarPace) / CALENDAR_DAY
  const freeze = budgetVelocity(game) < 1 ? days / FREEZE_MOOD_DAYS : 0
  const incident = activeIncident(game)
  const fresh =
    incident !== null && incident.startedAt !== (activeIncident(before)?.startedAt ?? -1)
  const pagedId = fresh ? ownerOf(game, blastService(game)).id : null
  const engineers = game.engineers.map((engineer) => {
    const page = pagedId !== null && engineer.team === pagedId ? PAGE_MOOD : 0
    const wear = freeze + payGapOf(game, engineer) * (days / PAY_GAP_MOOD_DAYS) + page
    const mood = clampMood(engineer.mood - wear)
    const unhappyAt =
      mood >= CONTENT_MOOD
        ? 0
        : engineer.unhappyAt === 0 && mood <= UNHAPPY_MOOD
          ? game.time
          : engineer.unhappyAt
    if (unhappyAt !== engineer.unhappyAt && unhappyAt !== 0)
      events.push(StepEvent.EngineerUnhappy({ engineerId: engineer.id }))
    return { ...engineer, mood, pages: engineer.pages + (page > 0 ? 1 : 0), unhappyAt }
  })
  return { ...game, engineers }
}

const complete = (game: Game, item: WorkItem, tuning: Tuning): Game => {
  const done = completed(game, item, tuning)
  if (item.cost <= 0) return done
  const rushed = Math.min(1, (item.rushed ?? 0) / item.cost)
  if (rushed <= 0) return done
  const withRush: Game =
    item.kind === 'feature'
      ? { ...done, rushedFeatures: { ...done.rushedFeatures, [item.ref]: rushed } }
      : done
  const service = serviceOfItem(withRush, item)
  return withServiceId(withRush, service.id, {
    debt: Math.min(1, service.debt + RUSH_DEBT * rushed),
  })
}

const completed = (game: Game, item: WorkItem, tuning: Tuning): Game => {
  if (item.kind === 'split') return carvedOut(game, item)
  if (item.kind === 'spike' || item.kind === 'patch') return game
  if (item.kind === 'lever') {
    const step = item.step ?? (game.levers[item.ref] ?? 0) + 1
    return {
      ...game,
      levers: { ...game.levers, [item.ref]: Math.max(game.levers[item.ref] ?? 0, step) },
    }
  }
  if (item.kind === 'move') return moved(game, item, tuning)
  const service = serviceOfItem(game, item)
  if (item.kind === 'migration')
    return withServiceId(game, service.id, { migration: trancheBuilt(service.migration) })
  if (item.kind === 'feature') {
    const id = item.ref as FeatureId
    const team = game.teams[0]
    const policy = team ? policyNow(game, team) : POLICIES.balanced
    const grows =
      (policy.debt + (stackOf(game, service).framework === 'none' ? UNSTRUCTURED_DEBT : 0)) *
      debtGrowthOf(game)
    const phase = game.features[id] ?? { _tag: 'Awaiting' as const }
    return withServiceId(
      { ...game, features: { ...game.features, [id]: featureStep(phase, { _tag: 'Built' }) } },
      service.id,
      {
        debt: Math.min(1, service.debt + grows),
        codebase: service.codebase + FEATURES[id].dh * KLOC_PER_DH,
        ...(service.id !== serviceOf(game).id && !service.features.includes(id)
          ? { features: [...service.features, id] }
          : {}),
      },
    )
  }
  const id = item.ref as TaskId
  const hotfix = activeIncident(game) !== null && id !== 'refactor' ? HOTFIX_DEBT : 0
  const after = withService(game, { debt: Math.min(1, service.debt + hotfix) })
  switch (id) {
    case 'add-index':
      return withService(
        activeIncident(after)?.kind === 'slow-query'
          ? { ...after, incident: updateIncident(after.incident, { remaining: 0 }) }
          : after,
        { shapes: Math.max(0, service.shapes - 1), indexes: service.indexes + 1 },
      )
    case 'fix-leak': {
      const leak = activeIncident(after)?.kind === 'leak' ? activeIncident(after) : null
      const cleaned: Game = leak
        ? {
            ...after,
            nodes: after.nodes.map((node) =>
              node.id === leak.nodeId ? { ...node, leak: 0 } : node,
            ),
            incident: updateIncident(after.incident, { remaining: 0 }),
          }
        : after
      return withService(cleaned, { fixes: [...service.fixes, 'fix-leak'] })
    }
    case 'roll-back':
    case 'renew-certificate':
    case 'clear-logs':
    case 'revert-config':
    case 'fix-regex':
    case 'reset-opcache':
    case 'purge-pages':
    case 'vacuum-tables':
      return TASKS[id].ends.includes(activeIncident(after)?.kind as IncidentId)
        ? { ...after, incident: updateIncident(after.incident, { remaining: 0 }) }
        : after
    case 'lazy-images':
    case 'select-columns':
    case 'cache-search':
    case 'resize-uploads':
    case 'adaptive-bitrate':
    case 'limit-reports':
    case 'trim-feed':
    case 'eager-loading':
    case 'session-state':
    case 'idempotency-keys':
    case 'off-loop':
    case 'graceful-shutdown':
    case 'health-check':
      return withService(after, { fixes: [...service.fixes, id] })
    case 'timeouts-retries':
      return {
        ...after,
        links: after.links.map((link) =>
          callerOf(after, link)
            ? {
                ...link,
                timeout: Math.min(link.timeout, TASK_LINK_TIMEOUT_SECONDS),
                retries: 'backoff',
              }
            : link,
        ),
      }
    case 'load-test':
      return { ...after, loadTestUntil: after.time + days(LOAD_TEST_DAYS, tuning) }
    case 'refactor':
      return withService(after, { debt: Math.max(0, service.debt - item.cost * REFACTOR_PER_DH) })
    case 'fix-bugs':
      return bugsFixed(after, item.service)
    case 'upgrade-cluster': {
      const nodes = after.nodes.map((node) =>
        node.type === 'cluster' ? { ...node, upgradedAt: after.time } : node,
      )
      const incident =
        activeIncident(after)?.kind === 'cluster-upgrade'
          ? updateIncident(after.incident, { remaining: 0 })
          : after.incident
      return { ...after, nodes, incident }
    }
    case 'runbook': {
      const kind = item.target as IncidentId | undefined
      return kind && INCIDENT_IDS.includes(kind) && !after.runbooks.includes(kind)
        ? { ...after, runbooks: [...after.runbooks, kind] }
        : after
    }
  }
}

const deployService = (
  game: Game,
  ledger: Ledger,
  tuning: Tuning,
  events: Array<StepEvent>,
  service: Service,
  hotUpgrade: boolean,
): Game => {
  if (game.time < service.nextDeployAt) return game
  const after: Game = withServiceId(game, service.id, {
    nextDeployAt:
      game.time +
      deployEvery(game, tuning) +
      (hotUpgrade ? ELIXIR_HOT_UPGRADE_DEV_HOURS * SIM_SECONDS_PER_DEV_HOUR : 0),
  })
  if (activeIncident(game)?.kind === 'bad-deploy') return after
  const batch = awaitingFeatures(game).filter((id) => serviceOfFeature(game, id).id === service.id)
  if (batch.length === 0) return after
  const chance = nextBadDeployChance(after, tuning, service)
  let next: Game = {
    ...after,
    features: deployed(after.features, batch),
    deploys: after.deploys + 1,
  }
  next = withServiceId(next, service.id, {
    lastDeploy: batch,
    shapes: service.shapes + batch.reduce((sum, id) => sum + FEATURES[id].shapes, 0),
    fixes: service.fixes.filter((fix) => fix !== 'fix-leak'),
  })
  next = {
    ...next,
    nodes: next.nodes.map((node) =>
      node.type === 'server' &&
      node.service._tag !== 'Shut' &&
      RUNTIMES[node.runtime].hotReload !== true &&
      node.life._tag !== 'Restarting'
        ? fixed(next, 'graceful-shutdown')
          ? { ...node, life: warming(0) }
          : { ...node, ...restarted(node) }
        : node.type === 'cdn' && node.service._tag !== 'Shut'
          ? node.purge
            ? { ...node, life: warming(0) }
            : { ...node, staleUntil: next.time + node.ttl }
          : node,
    ),
  }
  let bad = false
  if (chance > 0) {
    const [roll, seed] = nextRandom(next.seed)
    next = { ...next, seed }
    const started =
      roll < chance ? startIncident(next, ledger, 'bad-deploy', roll, undefined, service.id) : null
    if (started) {
      next = { ...started.game, badDeploys: next.badDeploys + 1 }
      bad = true
      events.push(StepEvent.IncidentStarted({ incident: started.incident }))
    }
  }
  events.push(StepEvent.Deployed({ features: batch, bad }))
  return next
}

const deploy = (game: Game, ledger: Ledger, tuning: Tuning, events: Array<StepEvent>): Game => {
  const hotUpgrade = game.nodes.some(
    (node) =>
      node.type === 'server' &&
      node.service._tag !== 'Shut' &&
      RUNTIMES[node.runtime].language === 'elixir' &&
      RUNTIMES[node.runtime].hotReload === true,
  )
  return game.services.reduce(
    (current, service) =>
      deployService(
        current,
        ledger,
        tuning,
        events,
        current.services.find((entry) => entry.id === service.id) ?? service,
        hotUpgrade,
      ),
    game,
  )
}

export const takeable = (game: Game, item: WorkItem): boolean =>
  item.block._tag !== 'Held' &&
  (item.kind !== 'spike' || currentStudy(game.studies)?.id === item.ref) &&
  (item.kind === 'patch' || item.block._tag !== 'Blocked')

const builds = (game: Game, team: Team, index: number): boolean =>
  team.kind === 'product' && (index === 0 || membersOf(game, team).length > 0)

const nextItem = <Item extends WorkItem>(
  game: Game,
  backlog: ReadonlyArray<Item>,
  team: Team,
  taken: ReadonlySet<number>,
): Item | undefined =>
  backlog.find(
    (entry) => !taken.has(entry.id) && takeable(game, entry) && worksOn(game, team, entry),
  )

export const assignments = (game: Game): ReadonlyMap<string, WorkItem> => {
  const taken = new Set<number>()
  const assigned = new Map<string, WorkItem>()
  game.teams.forEach((team, index) => {
    if (!builds(game, team, index)) return
    const item = nextItem(game, game.backlog, team, taken)
    if (!item) return
    taken.add(item.id)
    assigned.set(team.id, item)
  })
  return assigned
}

export const advanceTeam = (
  game: Game,
  ledger: Ledger,
  seconds: number,
  tuning: Tuning = LIVE_TUNING,
): Advance => {
  if (game.sandbox) return { game, events: [] }
  const events: Array<StepEvent> = []
  let next = game

  const joined = next.hires.filter((hire) => hire.readyAt <= next.time)
  if (joined.length > 0) {
    const teams = new Set(next.teams.map((team) => team.id))
    next = {
      ...next,
      hires: next.hires.filter((hire) => !joined.includes(hire)),
      engineers: [
        ...next.engineers,
        ...joined.map((hire) => ({
          id: hire.id,
          team: teams.has(hire.team) ? hire.team : (next.teams[0]?.id ?? 'core'),
          language: hire.language,
          hiredAt: hire.readyAt,
          ...NEW_ENGINEER,
          salary: eraOf(next).salaryIndex,
        })),
      ],
    }
    for (const hire of joined) events.push(StepEvent.Hired({ engineerId: hire.id }))
  }

  next = finishTraining(next)

  if (next.autopilot) next = autopilot(next, ledger, events)

  const featureSpeedOf = (item: WorkItem): number => {
    if (item.kind !== 'feature') return 1
    const migration = serviceOfItem(next, item).migration
    const worker = serviceOf(next).migration
    if (!migrationIdle(migration))
      return migration.scope === 'worker' ? WORKER_MIGRATION_FEATURE_SPEED : MIGRATION_FEATURE_SPEED
    return !migrationIdle(worker) && worker.scope === 'worker' ? WORKER_MIGRATION_FEATURE_SPEED : 1
  }
  const backlog = next.backlog.map((item) => ({ ...item }))
  const taken = new Set<number>()
  let pool = next.devHours
  let paydown = 0
  for (const item of backlog) {
    const block = item.block
    if (block._tag !== 'Blocked' || block.remindAt > next.time) continue
    item.block = blockStep(block, { _tag: 'Later', remindAt: next.time + blockRemind(tuning) })
    events.push(
      StepEvent.Blocked({
        item: { ...item },
        reason: block.reason,
        engineerId: block.owner,
      }),
    )
  }
  for (const [index, output] of teamOutputs(next, ledger, tuning).entries()) {
    if (!builds(next, output.team, index)) continue
    const made = output.devHoursPerSecond * seconds
    const kept = made * policyNow(next, output.team, tuning).paydown
    paydown += kept
    const item = nextItem(next, backlog, output.team, taken)
    if (item && next.researchTeam === output.team.id) next = { ...next, researchTeam: null }
    const boosting = teamBoosting(next, output.team)
    if (!item) {
      if (!boosting) pool += made - kept
      continue
    }
    if (item.block._tag === 'Free' && item.spent <= 0 && item.kind !== 'spike') {
      const reason = blockReason(next, item)
      const owner = memberOf(next, ownerOf(next, serviceOfItem(next, item)).id, item.id)
      if (reason !== null && owner) {
        item.block = blockStep(item.block, {
          _tag: 'Blocked',
          reason,
          owner: owner.id,
          at: next.time,
          remindAt: next.time + blockRemind(tuning),
        })
        events.push(StepEvent.Blocked({ item: { ...item }, reason, engineerId: owner.id }))
        pool += made - kept
        continue
      }
    }
    taken.add(item.id)
    const speed =
      featureSpeedOf(item) * (output.stack > 0 ? itemVelocityOf(next, item) / output.stack : 1)
    const put = Math.min(item.cost - item.spent, (made - kept) * speed)
    item.spent += put
    pool += made - kept - put / speed
  }
  const finished = backlog.filter(
    (item) =>
      (item.block._tag === 'Free' || item.block._tag === 'Approved') &&
      item.spent >= item.cost - 1e-9,
  )
  const service = serviceOf(next)
  next = withService(
    {
      ...next,
      devHours: pool,
      backlog: backlog.filter((item) => !finished.includes(item)),
    },
    { debt: Math.max(0, service.debt - paydown * REFACTOR_PER_DH) },
  )
  for (const item of finished) {
    next = complete(next, item, tuning)
    events.push(StepEvent.WorkFinished({ item }))
  }

  if (platformStaffed(next) && next.nodes.some((node) => node.type === 'cluster'))
    next = {
      ...next,
      nodes: next.nodes.map((node) =>
        node.type === 'cluster' && node.upgradedAt !== next.time
          ? { ...node, upgradedAt: next.time }
          : node,
      ),
    }

  next = finishEngineChange(next)
  next = finishReshard(next)
  next = deploy(next, ledger, tuning, events)
  return { game: next, events }
}
