import { type SandboxId } from '../sandbox-ids.ts'
import { node } from '../company.ts'
import { TUNED_PRE_SEED_MIX, TUNED_SEED_MIX } from '../catalog.ts'
import { drillPassed } from '../drill-machine.ts'
import { activeIncident } from '../state.ts'
import {
  SERIES_C_RESEARCH,
  board,
  serving,
  type Condition,
  type GuidedSandbox,
} from '../sandbox-kit.ts'

const DDOS_USERS = 3_000
const DDOS_GROWN_USERS = 8_000
const CERTIFICATE_EXPIRES_AT = 150
const REGEX_USERS = 12_000
const LEAK_USERS = 16_000
const AUDIT_USERS = 8_000
const INTRUDER_USERS = 6_000
const AUDIT_MIX = { page: 0.3, read: 0.4, write: 0.2, buy: 0.1 }

const appServers = (size: number, runtime: 'php_fpm' = 'php_fpm') =>
  [0, 1].map((index) =>
    node(`server${index + 1}`, 'server', 600, 180 + index * 240, { size, runtime, workers: 24 }),
  )

const behindLoadBalancer = (
  entry: string,
  extra: ReadonlyArray<string> = [],
): ReadonlyArray<readonly [string, string]> => [
  ['users', entry],
  ...(entry === 'lb' ? [] : ([[entry, 'lb']] as const)),
  ...[1, 2].flatMap((index): ReadonlyArray<readonly [string, string]> => [
    ['lb', `server${index}`],
    [`server${index}`, 'database'],
    ...extra.map((to): readonly [string, string] => [`server${index}`, to]),
  ]),
]

const drilled: Condition = { met: (game) => drillPassed(game.drill) }

const drilledAndQuiet: Condition = {
  met: (game) => drillPassed(game.drill) && activeIncident(game) === null,
}

const FALSE_POSITIVES = 0.03

const shielded = (apdex: number): Condition => ({
  apdex,
  met: (_, ledger) => ledger.errorShare < FALSE_POSITIVES && ledger.apdex >= apdex,
})

const KEPT_CUSTOMERS = 0.9

const shutOut = (kind: 'breach' | 'credential-leak'): Condition => ({
  apdex: 0.9,
  watch: {
    label: 'Customers kept',
    unit: 'share',
    value: (_, game) => game.users / INTRUDER_USERS,
  },
  met: (game, ledger) =>
    serving(0.9).met(game, ledger) &&
    activeIncident(game)?.kind !== kind &&
    game.users >= INTRUDER_USERS * KEPT_CUSTOMERS,
})

const intruderBoard = () =>
  board(
    2,
    INTRUDER_USERS,
    ['php-fpm', 'load-balancing', 'waf', 'percentiles', 'object-storage'],
    [
      node('lb', 'lb', 360, 280),
      ...appServers(3),
      node('database', 'database', 880, 220, { size: 4 }),
      node('storage', 'storage', 880, 440),
    ],
    behindLoadBalancer('lb', ['storage']),
    TUNED_SEED_MIX,
  )

const sharesNoPersonalPage: Condition = {
  watch: { label: 'Page mean', unit: 'ms', value: (ledger) => ledger.kinds.page?.mean ?? 0 },
  met: (game, ledger) =>
    serving(0.9).met(game, ledger) &&
    game.nodes.every((entry) => entry.type !== 'cdn' || entry.cacheKey === 'full'),
}

export const SECURITY: Partial<Record<SandboxId, GuidedSandbox>> = {
  breach: {
    id: 'breach',
    name: 'Data Breach',
    start: intruderBoard,
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A disclosed vulnerability stayed unpatched past its deadline, and someone used it. Every minute the attacker stays in, you lose customers. Shut them out before you lose 10% of them, then keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'breach', survive: false },
        ...shutOut('breach'),
      },
    ],
  },
  'credential-leak': {
    id: 'credential-leak',
    name: 'Credential Leak',
    start: intruderBoard,
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A phishing page took the Company credentials, and a stranger used them. Every minute the stranger stays in, you lose customers. Shut them out before you lose 10% of them, then keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'credential-leak', survive: false },
        ...shutOut('credential-leak'),
      },
    ],
  },
  ddos: {
    id: 'ddos',
    name: 'DDoS',
    start: () =>
      board(
        2,
        DDOS_USERS,
        ['php-fpm', 'load-balancing', 'waf', 'percentiles', 'object-storage'],
        [
          node('waf', 'waf', 240, 280),
          node('lb', 'lb', 400, 280),
          ...appServers(3),
          node('database', 'database', 880, 220, { size: 4 }),
        ],
        behindLoadBalancer('waf'),
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...shielded(0.9) },
      {
        goal: 'An attacker floods the edge with 50 times normal traffic. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        incident: { kind: 'ddos', survive: true },
        ...shielded(0.9),
      },
      {
        goal: 'You have more than twice the customers now, and the attacker is back. Keep Apdex above 0.9 for 90 seconds.',
        users: DDOS_GROWN_USERS,
        hold: 90,
        incident: { kind: 'ddos', survive: true },
        ...shielded(0.9),
      },
    ],
  },
  certificate: {
    id: 'certificate',
    name: 'Certificate Expired',
    start: () =>
      board(
        2,
        6_000,
        ['php-fpm', 'load-balancing', 'cert-automation', 'percentiles', 'object-storage'],
        [
          node('lb', 'lb', 360, 280, { certUntil: CERTIFICATE_EXPIRES_AT }),
          ...appServers(3),
          node('database', 'database', 880, 220, { size: 4 }),
          node('storage', 'storage', 880, 440),
        ],
        behindLoadBalancer('lb', ['storage']),
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'The TLS certificate on the Load Balancer runs out a minute from now, and every browser will refuse the site. Keep Apdex above 0.9 for 3 minutes.',
        hold: 180,
        ...serving(0.9),
      },
    ],
  },
  regex: {
    id: 'regex',
    name: 'Regex Backtracking',
    start: () =>
      board(
        2,
        REGEX_USERS,
        ['php-fpm', 'load-balancing', 'waf', 'percentiles', 'object-storage'],
        [
          node('waf', 'waf', 240, 280, { paranoia: 3 }),
          node('lb', 'lb', 400, 280),
          ...appServers(3),
          node('database', 'database', 880, 220, { size: 4 }),
          node('storage', 'storage', 880, 440),
        ],
        behindLoadBalancer('waf', ['storage']),
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...shielded(0.9) },
      {
        goal: 'A new WAF rule backtracks on long inputs, and the WAF runs at 100% CPU. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'regex', survive: false },
        ...shielded(0.9),
      },
    ],
  },
  'page-leak': {
    id: 'page-leak',
    name: 'Cached Page Leak',
    start: () =>
      board(
        2,
        LEAK_USERS,
        ['php-fpm', 'load-balancing', 'cdn', 'esi', 'percentiles'],
        [
          node('cdn', 'cdn', 220, 280, { cacheKey: 'path' }),
          node('lb', 'lb', 400, 280),
          ...appServers(2),
          node('database', 'database', 880, 220, { size: 4 }),
        ],
        behindLoadBalancer('cdn'),
        TUNED_PRE_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'Customers open their account pages through a CDN. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'The CDN caches a logged-in page under a key that leaves out the cookie, and serves one customer’s page to another. Stop sharing personal pages and keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        ...sharesNoPersonalPage,
      },
    ],
  },
  audit: {
    id: 'audit',
    name: 'Audit Finding',
    start: () =>
      board(
        5,
        AUDIT_USERS,
        [...SERIES_C_RESEARCH, 'dr-drills'],
        [
          node('lb', 'lb', 360, 280),
          node('server1', 'server', 600, 280, { size: 3, runtime: 'go' }),
          node('wide', 'wide', 880, 220, { size: 2, n: 3, r: 2, w: 2 }),
          node('storage', 'storage', 880, 420),
          node('psp', 'psp', 880, 580),
        ],
        [
          ['users', 'lb'],
          ['lb', 'server1'],
          ['server1', 'wide'],
          ['server1', 'storage'],
          ['server1', 'psp'],
        ],
        AUDIT_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'Your SOC 2 audit needs a passed DR drill: a scripted failure of the home region. Serve every kind from another region within the hour, without losing writes.',
        hold: 10,
        ...drilled,
      },
      {
        goal: 'An auditor found a gap, and the drill you passed no longer counts. Pass the drill again.',
        hold: 30,
        incident: { kind: 'audit', survive: false },
        ...drilledAndQuiet,
      },
    ],
  },
}
