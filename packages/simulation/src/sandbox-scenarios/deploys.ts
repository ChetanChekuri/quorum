import { TUNED_SEED_MIX } from '../catalog.ts'
import { node } from '../company.ts'
import { type SandboxId } from '../sandbox-ids.ts'
import { board, serving, type Condition, type GuidedSandbox } from '../sandbox-kit.ts'
import { activeIncident, type Game, type GameNode } from '../state.ts'
import type { ResearchId } from '../catalog.ts'

const fleet = (
  users: number,
  runtime: GameNode['runtime'],
  count: number,
  size: number,
  researched: ReadonlyArray<ResearchId>,
  pipeline = false,
  workers?: number,
): Game => {
  const servers = Array.from({ length: count }, (_, index) => `server${index + 1}`)
  return board(
    2,
    users,
    ['load-balancing', 'health-checks', 'percentiles', 'object-storage', ...researched],
    [
      node('lb', 'lb', 360, 280),
      ...servers.map((id, index) =>
        node(id, 'server', 600, 180 + index * 200, {
          size,
          runtime,
          ...(workers ? { workers } : {}),
        }),
      ),
      node('database', 'database', 880, 220, { size: 4 }),
      node('storage', 'storage', 880, 440),
      ...(pipeline ? [node('ci', 'ci', 600, 40)] : []),
    ],
    [
      ['users', 'lb'],
      ...servers.flatMap((id): ReadonlyArray<readonly [string, string]> => [
        ['lb', id],
        [id, 'database'],
        [id, 'storage'],
      ]),
    ],
    TUNED_SEED_MIX,
  )
}

const served = {
  label: 'Requests served',
  unit: 'share',
  value: (ledger: { errorShare: number }) => 1 - ledger.errorShare,
} as const

/* A response in progress counts as holding: the objective keeps its clock while the player answers. */
const answering = (
  apdex: number,
  answered: (game: Game) => boolean,
  tolerance = 0.01,
): Condition => ({
  apdex,
  watch: served,
  met: (game, ledger) => (ledger.errorShare < tolerance && ledger.apdex >= apdex) || answered(game),
})

const rollingBack = (game: Game): boolean => {
  const incident = activeIncident(game)
  return incident?.kind === 'bad-deploy' && incident.rollingBack === true
}

const configAnswered = (game: Game): boolean => {
  const incident = activeIncident(game)
  if (incident) return incident.kind === 'config' && incident.remaining <= 0
  return game.nodes.some((entry) => entry.type === 'server' && entry.life._tag === 'Restarting')
}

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

export const DEPLOYS: Partial<Record<SandboxId, GuidedSandbox>> = {
  'bad-deploy': {
    id: 'bad-deploy',
    name: 'Bad Deploy',
    start: () => fleet(4_000, 'node', 2, 3, ['ci', 'blue-green', 'canary'], true),
    objectives: [
      {
        goal: 'Ship to two App Servers. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'A deploy shipped a bug. Requests to the App Servers fail. Keep Apdex above 0.9 and fewer than 1 request in 10 failing for 2 minutes.',
        hold: 120,
        incident: { kind: 'bad-deploy', survive: true },
        ...answering(0.9, rollingBack, 0.1),
      },
    ],
  },
  'latency-regression': {
    id: 'latency-regression',
    name: 'Latency Regression',
    start: () => fleet(4_000, 'node', 2, 3, ['lang-go', 'tracing']),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A deploy put one more synchronous call on every request: each answer is 150 ms slower. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'latency-regression', survive: true },
        ...serving(0.9),
      },
    ],
  },
  'stale-opcache': {
    id: 'stale-opcache',
    name: 'Stale OPcache',
    start: () => fleet(6_000, 'php_fpm', 2, 3, ['php-fpm', 'opcache', 'ci'], false, 24),
    objectives: [
      { goal: 'Keep Apdex above 0.95 for 90 seconds.', hold: 90, ...serving(0.95) },
      {
        goal: 'A deploy did not reset OPcache. The PHP servers keep running the old code against the new schema, and some requests fail. Serve every request for 2 minutes.',
        hold: 120,
        incident: { kind: 'stale-opcache', survive: true },
        ...answering(0.95, () => false),
      },
    ],
  },
  'bun-compat': {
    id: 'bun-compat',
    name: 'Bun Compat',
    start: () => fleet(5_000, 'bun', 3, 3, ['lang-node', 'bun']),
    objectives: [
      { goal: 'Keep Apdex above 0.95 for 90 seconds.', hold: 90, ...serving(0.95) },
      {
        goal: 'A package that works on Node.js does not work on Bun. Requests that touch it fail. Serve every request for 2 minutes.',
        hold: 120,
        incident: { kind: 'bun-compat', survive: true },
        ...answering(0.95, () => false),
      },
    ],
  },
  'gevent-compat': {
    id: 'gevent-compat',
    name: 'Gevent Compat',
    start: () => fleet(5_000, 'gevent', 4, 3, ['lang-python', 'gevent']),
    objectives: [
      { goal: 'Keep Apdex above 0.95 for 90 seconds.', hold: 90, ...serving(0.95) },
      {
        goal: 'gevent patches the standard library, and one library did not survive it. Its calls block the hub and some requests fail. Serve every request for 2 minutes.',
        hold: 120,
        incident: { kind: 'gevent-compat', survive: true },
        ...answering(0.95, () => false),
      },
    ],
  },
  config: {
    id: 'config',
    name: 'Bad Config Push',
    start: () => fleet(6_000, 'node', 3, 3, ['infra-as-code']),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A config change reached every App Server at once, and they crashed together. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'config', survive: true },
        ...answering(0.9, configAnswered),
      },
    ],
  },
  'supply-chain': {
    id: 'supply-chain',
    name: 'Supply Chain',
    start: () => fleet(6_000, 'node', 2, 3, ['ci', 'dependency-scanning']),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A dependency published a malicious version, and a deploy installed it. The package runs in the App Servers and ships data out. Get it out of production and keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'supply-chain', survive: true },
        ...uncompromised(0.9),
      },
    ],
  },
  'jvm-warmup': {
    id: 'jvm-warmup',
    name: 'JVM Warmup',
    start: () => fleet(8_000, 'tomcat', 2, 1, ['lang-java']),
    objectives: [
      {
        goal: 'Your Java API runs on two App Servers. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'A spike adds Java App Servers, and the new copies run cold: 30% speed for their first 30 seconds. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'jvm-warmup', survive: true },
        ...serving(0.9),
      },
    ],
  },
}
