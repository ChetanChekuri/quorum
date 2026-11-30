import type {
  Advice,
  AdviceAction,
  AdviceFrom,
  AdviceTopic,
  AdviceVars,
} from '@quorum/simulation/goals'
import type { Game, Postmortem } from '@quorum/simulation/state'
import type { Mail } from './model.ts'
import type { MailMessage, MailVars, Snippet } from './mail-text.ts'
import {
  COMPONENTS,
  CVE_DEFS,
  DEV_HOURS_PER_DAY,
  FEATURES,
  FOUNDER_OUTPUT,
  INCIDENTS,
  KINDS,
  LANGUAGES,
  REGION_INFO,
  RESEARCH,
  patchCost,
  patchWindow,
  type ResearchId,
  type FeatureId,
} from '@quorum/simulation/catalog'
import type { ChurnCause, RegionChurn } from '@quorum/simulation/churn'
import { alertActions, cloudActions } from '@quorum/simulation/goals'
import { has, securityStaffed } from '@quorum/simulation/lookups'
import { compact, money } from '@quorum/ui/game/format'
import type { WorkItem } from '@quorum/simulation/state'
import type { StudyStall } from '@quorum/simulation/studies'
import { stallReason } from '@quorum/ui/game/pools'
import { languageOfService, languagesInUse, unhappy } from '@quorum/simulation/team'
import { featureRefusal, itemName } from '@quorum/simulation/work'
import {
  ADVICE,
  CHURN_LETTERS,
  CVE_LETTERS,
  CVES,
  EASY_MODE,
  TEAM_INTRO,
  EVENTS,
  HIRE,
  POSTMORTEM,
  REQUESTS,
  REWRITES,
  SENDERS,
  SPAM,
  STALL,
  TEAMMATES,
  TICKETS,
  type Cve,
  type CveVars,
  type EventMail,
  type EventTopic,
  type EventVars,
  type From,
  type Letters,
  type Pitch,
  type PostmortemVars,
  type SenderKind,
  type Written,
} from './copy/index.ts'

export type { SenderKind } from './copy/index.ts'

export const needsAction = (mail: Mail): boolean =>
  mail.phase._tag === 'Active' && mail.actions.some((action) => !action.id.startsWith('show'))

export interface Sender {
  readonly name: string
  readonly address: string
  readonly kind: SenderKind
  readonly color: string
  readonly looks: SenderKind
  readonly sign: string
  readonly signIndex?: number
}

const KIND_LABEL: Record<SenderKind, string> = {
  cloud: 'Cloud',
  monitoring: 'Alerts',
  vendor: 'Vendor',
  investor: 'Investor',
  finance: 'Finance',
  customers: 'Customer',
  mentor: 'Mentor',
  teammate: 'Team',
  security: 'Security',
  spam: 'Spam',
}

const hashOf = (...parts: ReadonlyArray<number | string>): number => {
  let hash = 0x81_1c_9d_c5
  for (const char of parts.join(':')) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 0x01_00_01_93) >>> 0
  }
  return hash
}

const pick = <A>(items: ReadonlyArray<A>, ...parts: ReadonlyArray<number | string>): A =>
  items[hashOf(...parts) % items.length] as A

export const identityOf = (
  engineerId: string,
): Readonly<{ index: number; name: string; sign: string }> => {
  const hired = Number(engineerId.slice(1))
  const index =
    (Number.isInteger(hired) && hired >= 0 ? hired : hashOf(engineerId)) % TEAMMATES.length
  const mate = TEAMMATES[index]!
  return { index, ...mate }
}

export const senderOf = (id: string): Sender => {
  const known = SENDERS[id]
  if (known) return { ...known, looks: known.looks ?? known.kind }
  const mate = identityOf(id.replace('mate:', ''))
  return {
    kind: 'teammate',
    name: mate.name,
    address: `${mate.name.toLowerCase().replace(/[^a-z]+/g, '.')}@quorum.team`,
    color: `oklch(0.52 0.12 ${150 + (hashOf(id) % 5) * 9 - 18})`,
    looks: 'teammate',
    sign: mate.sign,
    signIndex: mate.index,
  }
}

const POOLS: Record<SenderKind, ReadonlyArray<string>> = {
  cloud: ['cloud', 'cloud-gooble', 'cloud-azzure'],
  monitoring: ['monitoring', 'monitoring-grafauna', 'monitoring-centry'],
  vendor: ['vendor', 'vendor-paypaul'],
  investor: ['investor', 'investor-sequel', 'investor-ycombinator'],
  finance: ['finance', 'finance-zero'],
  customers: ['customers', 'customers-intercomatose'],
  mentor: ['mentor', 'mentor-dijkstrah', 'mentor-hoppertunity'],
  security: ['security', 'security-dumpster'],
  teammate: ['mentor'],
  spam: ['spam-datadug'],
}

const senderFor = (kind: SenderKind, game: Game, key: string): string => {
  const pool = POOLS[kind]
  return pool[hashOf(game.seed, key) % pool.length] ?? kind
}

const write = <V>(
  id: string,
  letters: Letters<V>,
  vars: V,
  sender: string,
  game: Game,
  key: string,
  salt: number | string = '',
): Composed => {
  const variant = hashOf(game.seed, key, game.time, salt) % letters.length
  const quoted = { ...vars, from: senderOf(sender).name }
  const written = (letters[variant] as (vars: V & From) => Written)(quoted)
  return {
    ...written,
    message: {
      letter: { id, variant, vars: quoted as unknown as MailVars },
      before: [],
      after: [],
    },
  }
}

interface Composed extends Written {
  readonly message: MailMessage
}

const lead = (composed: Composed, snippet: Snippet, english: string): Composed => ({
  subject: composed.subject,
  body: `${english}\n\n${composed.body}`,
  message: { ...composed.message, before: [snippet, ...composed.message.before] },
})

const tail = (composed: Composed, snippet: Snippet, english: string): Composed => ({
  subject: composed.subject,
  body: `${composed.body}\n\n${english}`,
  message: { ...composed.message, after: [...composed.message.after, snippet] },
})

export interface Fact {
  readonly key: string
  readonly sender: string
  readonly subject: string
  readonly text: string
  readonly actions: ReadonlyArray<AdviceAction>
  readonly spam: boolean
  readonly message?: MailMessage
}

const fact = (
  key: string,
  sender: string,
  written: Composed,
  actions: ReadonlyArray<AdviceAction> = [],
  spam = false,
): Fact => ({
  key,
  sender,
  subject: written.subject,
  text: written.body,
  actions,
  spam,
  message: written.message,
})

export const factOf = (advice: Advice, game: Game, salt: number | string = ''): Fact => {
  const sender = senderFor(advice.from, game, advice.key)
  const letters = ADVICE[advice.topic] as unknown as Letters<Advice['vars']>
  return fact(
    advice.key,
    sender,
    write(`advice.${advice.topic}`, letters, advice.vars, sender, game, advice.key, salt),
    [...advice.actions],
  )
}

export const EVENT_EVERY_SECONDS = 45

const severity = (score: number): CveVars['severity'] =>
  score >= 9 ? 'critical' : score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low'

const minutes = (seconds: number): string => `${Math.max(1, Math.round(seconds / 60))} min`

const nodesOf = (game: Game, type: string | undefined): ReadonlyArray<string> => {
  const seen = new Map<string, number>()
  const names: Array<string> = []
  for (const node of game.nodes) {
    const base = COMPONENTS[node.type].name
    const count = (seen.get(base) ?? 0) + 1
    seen.set(base, count)
    if (node.type === type) names.push(count > 1 ? `${base} ${count}` : base)
  }
  return names
}

export const disclosureFact = (item: WorkItem, game: Game, spam = false, at = 0): Fact => {
  const cve = CVES.find((entry) => entry.id === item.ref) ?? CVES[0]!
  const score = CVE_DEFS.find((def) => def.id === cve.id)?.score ?? 5
  const key = `security:${cve.id}`
  const sender = senderFor('security', game, cve.id)
  const misfiled =
    spam || (has(game, 'spam-filter') && hashOf(game.seed, 'misfile', cve.id, at) % 8 === 0)
  const exposed = has(game, 'dependency-scanning') ? nodesOf(game, item.target) : []
  const node =
    exposed.length > 0 ? game.nodes.find((entry) => entry.type === item.target) : undefined
  const vars: CveVars = {
    ...cve,
    score,
    severity: severity(score),
    exposed: exposed.length > 0 ? exposed.join(', ') : null,
  }
  const written = write('cve', CVE_LETTERS, vars, sender, game, key, at)
  const ticket = `${itemName(item)}, ${item.cost} DH, due in ${minutes((item.due ?? game.time) - game.time)}. Overdue, it turns red on the Team backlog; a minute later it is exploited.`
  return fact(
    key,
    sender,
    lead(
      written,
      {
        id: 'patchTicket',
        vars: {
          item: itemName(item),
          cost: item.cost,
          due: minutes((item.due ?? game.time) - game.time),
        },
      },
      `Ticket filed: ${ticket}`,
    ),
    [
      { id: `first:${item.id}`, label: 'Patch now' },
      { id: `rush:${item.id}`, label: 'Rush patch' },
      ...(node ? [{ id: `show:${node.id}`, label: 'Show on Board' }] : []),
      { id: 'team', label: 'Open Team' },
    ],
    misfiled,
  )
}

const sampleTicket = (cve: Cve, game: Game, id: number): WorkItem => {
  const def = CVE_DEFS.find((entry) => entry.id === cve.id)
  return {
    id,
    kind: 'patch',
    ref: cve.id,
    cost: patchCost(def?.score ?? 5),
    spent: 0,
    block: { _tag: 'Free' },
    answered: null,
    due: game.time + patchWindow(def?.score ?? 5),
    ...(def?.affects[0] ? { target: def.affects[0] } : {}),
  }
}

const mateOf = (game: Game, at: number): string =>
  `mate:${game.engineers[at % Math.max(1, game.engineers.length)]?.id ?? `e${at % 8}`}`

const writerOf = (game: Game, at: number, key: string): string =>
  game.engineers.length > 0 ? mateOf(game, at) : senderFor('mentor', game, key)

const hireActions = (game: Game): ReadonlyArray<{ id: string; label: string }> => {
  const languages = languagesInUse(game)
  return languages.length > 1
    ? languages.map((language) => ({
        id: `hire:${language}`,
        label: `Approve ${LANGUAGES[language].name} hire`,
      }))
    : [{ id: 'hire', label: 'Approve hire' }]
}

const hireFact = (game: Game, mate: string, salt: number): Fact => {
  const key = `team:hire:${game.engineers.length}`
  const backlog = String(Math.max(3, game.backlog.length))
  return fact(key, mate, write('hire', HIRE, { backlog }, mate, game, key, salt), [
    ...hireActions(game),
    { id: 'later', label: 'Later' },
  ])
}

const rewriteFact = (
  game: Game,
  mate: string,
  salt: number,
  inbox: ReadonlyArray<Mail>,
): Fact | null => {
  const key = `team:rewrite:${mate}`
  if (inbox.some((mail) => mail.key === key && !mail.trashed && needsAction(mail))) return null
  if (!game.nodes.some((node) => node.type === 'server')) return null
  if (game.services.some((service) => service.migration._tag !== 'Idle')) return null
  if (game.apdex >= 0.9 && !game.services.some((service) => service.debt >= 0.25)) return null
  const current = LANGUAGES[languageOfService(game)].name
  const open = REWRITES.filter((entry) => entry.language !== current)
  if (open.length === 0) return null
  const rewrite = pick(open, mate, 'rewrite')
  return fact(
    key,
    mate,
    write(`rewrite.${rewrite.language}`, rewrite.letters, {}, mate, game, key, salt),
    [
      { id: `rewrite:${rewrite.language}`, label: `Review ${rewrite.language} migration` },
      { id: 'decline', label: 'Decline' },
    ],
  )
}

const customerFact = (game: Game, n: number): Fact => {
  const key = 'customers:slow'
  const sender = senderFor('customers', game, `slow:${n}`)
  return fact(key, sender, write('ticket', TICKETS, {}, sender, game, key, n))
}

export const EASY_MODE_KEY = 'mentor:easy-mode'

export const easyModeFact = (game: Game): Fact => {
  const sender = senderFor('mentor', game, EASY_MODE_KEY)
  return fact(EASY_MODE_KEY, sender, write('easy', EASY_MODE, {}, sender, game, EASY_MODE_KEY), [
    { id: 'easy', label: 'Turn on Easy mode' },
  ])
}

export const TEAM_INTRO_KEY = 'team:intro'

export const teamIntroFact = (game: Game): Fact => {
  const sender = senderFor('mentor', game, TEAM_INTRO_KEY)
  const hours = String(Math.round(DEV_HOURS_PER_DAY * FOUNDER_OUTPUT * 10) / 10)
  return fact(
    TEAM_INTRO_KEY,
    sender,
    write('teamIntro', TEAM_INTRO, { hours }, sender, game, TEAM_INTRO_KEY),
  )
}

export const stallFact = (game: Game, id: ResearchId, stall: StudyStall): Fact => {
  const vars = {
    research: RESEARCH[id].name,
    reason: stallReason(stall),
    stall: stall._tag,
    unit: stall._tag === 'Breadth' ? stall.unit : null,
    target: stall._tag === 'Breadth' ? stall.target : null,
    current: stall._tag === 'Breadth' ? stall.current : null,
    pool: stall._tag === 'Pool' ? stall.pool : null,
    feature: stall._tag === 'Pool' ? (stall.feature ?? null) : null,
    shape: stall._tag === 'Shape' ? stall.shape : null,
    value: stall._tag === 'Shape' ? stall.value : null,
    shapeCurrent: stall._tag === 'Shape' ? stall.current : null,
  }
  const written = STALL[0]!({ ...vars, from: '' })
  return {
    key: `research:stalled:${id}`,
    sender: writerOf(game, hashOf(id), `research:stalled:${id}`),
    subject: written.subject,
    text: written.body,
    actions: [{ id: `research:${id}`, label: 'Open Research' }],
    spam: false,
    message: { letter: { id: 'stall', variant: 0, vars }, before: [], after: [] },
  }
}

const requestFact = (game: Game, salt: number): Fact | null => {
  const open = (Object.keys(FEATURES) as ReadonlyArray<FeatureId>).filter(
    (id) => featureRefusal({ ...game, sandbox: false }, id) === null,
  )
  if (open.length === 0) return null
  const id = pick(open, game.seed, 'feature', salt)
  const key = `customers:feature:${id}`
  const sender = senderFor('customers', game, key)
  return fact(
    key,
    sender,
    write('request', REQUESTS, { feature: FEATURES[id].name }, sender, game, key, salt),
    [{ id: `backlog:${id}`, label: 'Add to backlog' }],
  )
}

export const churnFact = (game: Game, region: RegionChurn): Fact => {
  const key = `customers:churn:${region.region}`
  const sender = senderFor('customers', game, key)
  const causes = region.rows
    .slice(0, 2)
    .map((row) => `- ${KINDS[row.kind].label}: ${CAUSE_TEXT[row.cause]}`)
    .join('\n\n')
  return fact(
    key,
    sender,
    write(
      'churn',
      CHURN_LETTERS,
      {
        region: REGION_INFO[region.region].name,
        users: compact(region.users),
        perHour: compact(Math.abs(region.perHour)),
        inADay: compact(region.inADay),
        causes: causes || '- nothing one cause explains',
      },
      sender,
      game,
      key,
    ),
    [{ id: 'churn', label: 'Open Churn breakdown' }],
  )
}

const CAUSE_TEXT: Record<ChurnCause, string> = {
  far: 'slow from far away',
  slow: 'slow',
  failed: 'errors',
  stranded: 'not available at all',
  dropped: 'requests dropped',
  refused: 'connection refused',
  down: 'down',
  stale: 'old data',
  oom: 'crashes (out of memory)',
  timeout: 'timeouts',
  crash: 'crashes',
  blocked: 'blocked by the firewall',
  upstream: 'a provider is down',
  throttled: 'rate limited',
  duplicate: 'charged twice',
  misrouted: 'sent to the wrong Service',
}

const vendorOffer = (game: Game, salt: number): ResearchId | null => {
  if (hashOf(game.seed, 'vendor', salt) % 4 !== 0) return null
  const open = (Object.keys(RESEARCH) as ReadonlyArray<ResearchId>).filter(
    (id) =>
      RESEARCH[id].track === 'observability' &&
      RESEARCH[id].era <= game.stage &&
      !has(game, id) &&
      !game.discounts.includes(id),
  )
  return open.length === 0 ? null : pick(open, game.seed, 'vendor-item', salt)
}

const spamFact = (pitch: Pitch, game: Game, salt: number): Fact => {
  const key = `spam:${pitch.sender}`
  const written = write(`spam.${pitch.sender}`, pitch.letters, {}, pitch.sender, game, key, salt)
  const hint =
    pitch.sender === 'spam-recruiter' && game.engineers.some(unhappy)
      ? tail(
          written,
          { id: 'recruiterHint', vars: {} },
          'P.S. One of your engineers looks ready to listen.',
        )
      : written
  const offered = pitch.sender === 'spam-datadug' ? vendorOffer(game, salt) : null
  const body = offered
    ? tail(
        hint,
        { id: 'realDemo', vars: { research: RESEARCH[offered].name } },
        `P.S. This one is a real demo. It covers ${RESEARCH[offered].name}.`,
      )
    : hint
  const actions = offered ? [{ id: `vendor:${offered}`, label: 'Book the demo' }] : pitch.actions
  return fact(key, pitch.sender, body, actions, has(game, 'spam-filter'))
}

export const eventMail = (
  game: Game,
  bucket: number,
  inbox: ReadonlyArray<Mail> = [],
): Fact | null => {
  const draw = hashOf(game.seed, bucket)
  const roll = draw % 100
  const at = draw >>> 8
  const mate = game.engineers.length > 0 ? mateOf(game, at) : null

  if (roll < 15)
    return mate === null
      ? null
      : game.backlog.length >= 3 && game.hires.length === 0
        ? hireFact(game, mate, at)
        : rewriteFact(game, mate, at, inbox)
  if (roll < 25) return game.apdex < 0.9 ? customerFact(game, at) : requestFact(game, at)
  if (roll < 45) return spamFact(pick(SPAM, at), game, at)
  return null
}

export interface Sample {
  readonly id: string
  readonly group: string
  readonly label: string
  readonly make: (game: Game, n: number) => Fact
}

const own = (fact: Fact, n: number): Fact => ({ ...fact, key: `${fact.key}#${n}` })

const ROUND: ReadonlyArray<AdviceAction> = [
  { id: 'raise', label: 'Raise' },
  { id: 'decline', label: 'Decline' },
]

const ADVICE_SAMPLES: {
  readonly [T in AdviceTopic]: {
    readonly label: string
    readonly from: AdviceFrom
    readonly vars: AdviceVars[T]
    readonly actions?: ReadonlyArray<AdviceAction>
  }
} = {
  credits: { label: 'CPU credits exhausted', from: 'cloud', vars: { node: 'App Server' } },
  draining: { label: 'CPU credits nearly gone', from: 'cloud', vars: { node: 'App Server' } },
  cpu: { label: 'CPU at 100%', from: 'cloud', vars: { node: 'App Server' } },
  memory: { label: 'Out of memory', from: 'cloud', vars: { node: 'App Server' } },
  'memory-shared': {
    label: 'Out of memory, Postgres shares the box',
    from: 'cloud',
    vars: { node: 'App Server' },
  },
  network: { label: 'Network at line rate', from: 'cloud', vars: { node: 'Load Balancer' } },
  disk: { label: 'Working set left RAM', from: 'cloud', vars: { node: 'Database' } },
  workers: { label: 'All workers busy', from: 'monitoring', vars: { node: 'App Server' } },
  'workers-pool': {
    label: 'All workers busy, pool',
    from: 'monitoring',
    vars: { node: 'App Server', runtime: 'Python' },
  },
  connections: { label: 'Postgres refuses connections', from: 'monitoring', vars: {} },
  throughput: { label: 'Past its throughput', from: 'monitoring', vars: { node: 'Cache' } },
  limit: { label: 'Limits the Design', from: 'monitoring', vars: { node: 'Database' } },
  failed: { label: 'Node failed', from: 'monitoring', vars: { node: 'Database' } },
  restarting: { label: 'Node restarting', from: 'monitoring', vars: { node: 'App Server' } },
  'slow-query-fix': { label: 'Query has no index, Add index', from: 'monitoring', vars: {} },
  'slow-query': { label: 'Query has no index, no research', from: 'monitoring', vars: {} },
  'failing-writes': { label: 'Writes failing', from: 'monitoring', vars: { kind: 'Write' } },
  failing: { label: 'Requests failing', from: 'monitoring', vars: { kind: 'Upload' } },
  stranded: { label: 'Requests with nowhere to go', from: 'monitoring', vars: { node: 'CDN' } },
  drawer: { label: 'Payments drawer full', from: 'vendor', vars: {} },
  collect: { label: 'Revenue waiting', from: 'vendor', vars: {} },
  negative: { label: 'Cash negative', from: 'finance', vars: {} },
  guidance: { label: 'Quarterly Guidance', from: 'finance', vars: {} },
  round: { label: 'Term sheet', from: 'investor', vars: { round: 'Series A' }, actions: ROUND },
  research: { label: 'Spend your Insight', from: 'mentor', vars: {} },
  ipo: { label: 'Going public', from: 'mentor', vars: { users: '1,000,000' } },
  grow: {
    label: 'Grow to the next round',
    from: 'mentor',
    vars: { round: 'Seed', users: '1,000' },
  },
}

const EVENT_SAMPLES: {
  readonly [T in EventTopic]: {
    readonly label: string
    readonly tag: string
    readonly vars: EventVars[T]
  }
} = {
  'incident-instance': {
    label: 'Instance failed',
    tag: 'IncidentStarted',
    vars: { node: 'App Server' },
  },
  'incident-slow-query': { label: 'Slow query', tag: 'IncidentStarted', vars: {} },
  'incident-poison': { label: 'Poison message', tag: 'IncidentStarted', vars: {} },
  'incident-ddos': { label: 'DDoS (Cloudscare)', tag: 'IncidentStarted', vars: {} },
  'incident-stampede': { label: 'Cache stampede', tag: 'IncidentStarted', vars: {} },
  'incident-zone': { label: 'Zone outage', tag: 'IncidentStarted', vars: { zone: 'B' } },
  'incident-breach': { label: 'Data breach', tag: 'IncidentStarted', vars: {} },
  'incident-phishing': {
    label: 'Credential leak (phishing)',
    tag: 'IncidentStarted',
    vars: {},
  },
  'incident-psp': { label: 'Payment provider outage', tag: 'IncidentStarted', vars: {} },
  resolved: {
    label: 'Incident over',
    tag: 'IncidentResolved',
    vars: { incident: 'Zone outage' },
  },
  'resolved-action': {
    label: 'Incident over, with action item',
    tag: 'IncidentResolved',
    vars: { incident: 'Cache stampede', action: 'Request coalescing' },
  },
  drawer: { label: 'Drawer full', tag: 'DrawerFull', vars: {} },
  oom: { label: 'Out of memory, restarted', tag: 'OutOfMemory', vars: { node: 'App Server' } },
  credits: { label: 'Out of CPU credits', tag: 'CreditsExhausted', vars: { node: 'App Server' } },
  alert: {
    label: 'Alert fired',
    tag: 'AlertFired',
    vars: { alert: 'Error rate above 1%', seconds: '30' },
  },
  'alert-ignored': {
    label: 'Alert ignored',
    tag: 'AlertIgnored',
    vars: { alert: 'A Node above 90% load' },
  },
  hired: { label: 'New hire says hello', tag: 'Hired', vars: {} },
  finished: { label: 'Task finished', tag: 'WorkFinished', vars: { item: 'Add index' } },
  deployed: { label: 'Deployed', tag: 'Deployed', vars: { features: 'Search, Uploads' } },
  'deployed-bad': { label: 'Bad deploy', tag: 'Deployed', vars: { features: 'Checkout' } },
  migration: { label: 'Migration step', tag: 'MigrationShifted', vars: { share: '25%' } },
  blocked: {
    label: 'Blocked item',
    tag: 'Blocked',
    vars: { item: 'Checkout', reason: 'waiting on a decision' },
  },
  unhappy: { label: 'Engineer unhappy', tag: 'EngineerUnhappy', vars: { pages: '6', gap: '5%' } },
  'patch-proposed': {
    label: 'Proposal to patch',
    tag: 'PatchProposed',
    vars: { item: 'Patch App Server', target: 'App Server', due: '6 min' },
  },
}

const entries = <K extends string, V>(record: { readonly [P in K]: V }): ReadonlyArray<[K, V]> =>
  Object.entries(record) as Array<[K, V]>

export const randomSample = (game: Game, n: number): Sample => pick(SAMPLES, game.seed, 'bench', n)

export const SAMPLES: ReadonlyArray<Sample> = [
  {
    id: 'random',
    group: 'Mixed',
    label: 'A random event',
    make: (game, n) => eventMail(game, n) ?? spamFact(SPAM[0]!, game, n),
  },
  {
    id: 'thread',
    group: 'Mixed',
    label: 'Repeating thread (same key)',
    make: (game, n) =>
      factOf(
        {
          key: 'cloud:cpu:sandbox',
          from: 'cloud',
          subject: '',
          text: '',
          topic: 'cpu',
          vars: { node: 'App Server' },
          actions: [],
        },
        game,
        n,
      ),
  },
  ...entries(ADVICE_SAMPLES).map(([topic, sample]): Sample => ({
    id: `advice:${topic}`,
    group: 'Advice',
    label: `${KIND_LABEL[sample.from]}: ${sample.label}`,
    make: (game, n) =>
      factOf(
        {
          key: `${sample.from}:${topic}#${n}`,
          from: sample.from,
          subject: '',
          text: '',
          topic,
          vars: sample.vars,
          actions: sample.actions ?? [],
        },
        game,
        n,
      ),
  })),
  ...entries(EVENT_SAMPLES).map(([topic, sample]): Sample => ({
    id: `event:${topic}`,
    group: 'What happened',
    label: sample.label,
    make: (game, n) =>
      own(
        eventFact(
          {
            _tag: sample.tag,
            engineerId: mateOf(game, n).replace('mate:', ''),
            ...(topic === 'blocked' || topic === 'patch-proposed'
              ? {
                  item: {
                    id: n,
                    kind: 'feature',
                    ref: 'checkout',
                    cost: 320,
                    spent: 0,
                    block: { _tag: 'Free' },
                    answered: null,
                  } satisfies WorkItem,
                }
              : {}),
          },
          { topic, vars: sample.vars } as EventMail,
          game,
          n,
        ),
        n,
      ),
  })),
  ...CVES.map((cve): Sample => ({
    id: `cve-${cve.id}`,
    group: 'World',
    label: `CVE: ${cve.id}, ${cve.title}`,
    make: (game, n) => own(disclosureFact(sampleTicket(cve, game, -n), game, false, n), n),
  })),
  {
    id: 'cve-spam',
    group: 'World',
    label: 'CVE misfiled in Spam',
    make: (game, n) => own(disclosureFact(sampleTicket(CVES[0]!, game, -n), game, true, n), n),
  },
  {
    id: 'hire',
    group: 'World',
    label: 'Teammate: hire request',
    make: (game, n) => own(hireFact(game, mateOf(game, n), n), n),
  },
  ...REWRITES.map((rewrite): Sample => ({
    id: `rewrite:${rewrite.language}`,
    group: 'World',
    label: `Teammate: rewrite it in ${rewrite.language}`,
    make: (game, n) => {
      const mate = mateOf(game, n)
      const key = `team:rewrite:${mate}#${n}`
      return fact(
        key,
        mate,
        write(`rewrite.${rewrite.language}`, rewrite.letters, {}, mate, game, key, n),
        [
          { id: `rewrite:${rewrite.language}`, label: `Review ${rewrite.language} migration` },
          { id: 'decline', label: 'Decline' },
        ],
      )
    },
  })),
  {
    id: 'customer',
    group: 'World',
    label: 'Customer: it is slow',
    make: (game, n) => own(customerFact(game, n), n),
  },
  {
    id: 'request',
    group: 'World',
    label: 'Customer: asks for a feature',
    make: (game, n) => own(requestFact(game, n) ?? customerFact(game, n), n),
  },
  ...SPAM.map((pitch): Sample => ({
    id: pitch.sender,
    group: 'Spam',
    label: `${pitch.actions ? 'Trap' : 'Spam'}: ${SENDERS[pitch.sender]?.name ?? pitch.sender}`,
    make: (game, n) => own(spamFact(pitch, game, n), n),
  })),
]

export const postmortemFact = (
  postmortem: Postmortem,
  game: Game,
  salt: number | string = '',
): Fact => {
  const incident = INCIDENTS[postmortem.kind].name
  const key = `team:postmortem:${postmortem.id}`
  const mate = writerOf(game, postmortem.id, key)
  const vars: PostmortemVars = {
    incident,
    severity: `SEV${postmortem.severity}`,
    target: postmortem.target ?? 'the whole Design',
    mttr: `${Math.round(postmortem.mttr)} s`,
    lostUsers: compact(postmortem.lostUsers),
    lostRevenue: money(postmortem.lostRevenue),
    failed: compact(postmortem.failed),
    action: postmortem.action ? RESEARCH[postmortem.action].name : null,
  }
  return fact(key, mate, write('postmortem', POSTMORTEM, vars, mate, game, key, salt), [
    { id: `postmortem:${postmortem.id}`, label: 'File postmortem' },
    ...(postmortem.action
      ? [{ id: `postmortem-take:${postmortem.id}`, label: 'File and research the action item' }]
      : []),
  ])
}

const EVENT_FROM: Record<string, SenderKind> = {
  CreditsExhausted: 'cloud',
  OutOfMemory: 'cloud',
  DrawerFull: 'vendor',
  AlertFired: 'monitoring',
  AlertIgnored: 'monitoring',
  IncidentStarted: 'monitoring',
  IncidentResolved: 'monitoring',
  MigrationShifted: 'monitoring',
}

const SECURITY_PAGES: ReadonlyArray<EventMail['topic']> = ['incident-phishing', 'incident-breach']

const PINNED: Partial<Record<EventMail['topic'], string>> = { 'incident-ddos': 'cloud-cloudscare' }

const eventNode = (event: { readonly [field: string]: unknown }): string | null => {
  if (typeof event.nodeId === 'string') return event.nodeId
  const incident = event.incident as { readonly nodeId?: unknown } | undefined
  return typeof incident?.nodeId === 'string' ? incident.nodeId : null
}

const eventActions = (
  game: Game,
  from: SenderKind | undefined,
  nodeId: string | null,
): ReadonlyArray<AdviceAction> =>
  from === 'cloud'
    ? nodeId === null
      ? []
      : cloudActions(game, nodeId)
    : from === 'monitoring'
      ? alertActions(nodeId)
      : []

const workActions = (
  event: { readonly [field: string]: unknown },
  mail: EventMail,
): ReadonlyArray<AdviceAction> => {
  const item = event.item as WorkItem | undefined
  if (mail.topic === 'blocked' && item)
    return [
      { id: `approve:${item.id}`, label: 'Approve' },
      { id: `defer:${item.id}`, label: 'Later' },
    ]
  if (mail.topic === 'unhappy' && typeof event.engineerId === 'string')
    return [
      { id: `timeoff:${event.engineerId}`, label: 'Give time off' },
      { id: `payrise:${event.engineerId}`, label: 'Raise salary' },
      { id: `resign:${event.engineerId}`, label: 'Accept resignation' },
    ]
  if (mail.topic === 'patch-proposed' && item)
    return [
      { id: `patch:${item.id}`, label: 'Patch now' },
      { id: `queue:${item.id}`, label: 'Queue the patch' },
      { id: 'team', label: 'Open Team' },
    ]
  return []
}

export const eventFact = (
  event: { readonly _tag: string; readonly [field: string]: unknown },
  mail: EventMail,
  game: Game,
  salt: number | string = '',
): Fact => {
  const work = event.item as { readonly id?: unknown } | undefined
  const itemKey =
    (mail.topic === 'blocked' || mail.topic === 'patch-proposed') && typeof work?.id === 'number'
      ? `item:${work.id}`
      : null
  const about =
    itemKey ?? [event.nodeId, event.rule, event.engineerId].find((v) => typeof v === 'string') ?? ''
  const key = mail.topic === 'credits' ? `cloud:credits:${about}` : `event:${mail.topic}:${about}`
  const from = EVENT_FROM[event._tag]
  const sender =
    PINNED[mail.topic] ??
    (securityStaffed(game) && SECURITY_PAGES.includes(mail.topic)
      ? senderFor('security', game, key)
      : from
        ? senderFor(from, game, key)
        : typeof event.engineerId === 'string'
          ? `mate:${event.engineerId}`
          : writerOf(game, 0, key))
  const letters = EVENTS[mail.topic] as unknown as Letters<EventMail['vars']>
  return fact(
    key,
    sender,
    write(`event.${mail.topic}`, letters, mail.vars, sender, game, key, salt),
    [...workActions(event, mail), ...eventActions(game, from, eventNode(event))],
  )
}
