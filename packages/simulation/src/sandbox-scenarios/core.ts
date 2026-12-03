import { type SandboxId } from '../sandbox-ids.ts'
import { node } from '../company.ts'
import { TUNED_PRE_SEED_MIX, TUNED_SEED_MIX, TUNED_SERIES_A_MIX } from '../catalog.ts'
import {
  SERIES_A_RESEARCH,
  SERIES_B_RESEARCH,
  SERIES_C_RESEARCH,
  answered,
  board,
  checkingOut,
  draining,
  fast,
  fresh,
  nearby,
  seriesAData,
  seriesALinks,
  seriesBData,
  seriesBLinks,
  seriesCData,
  seriesCLinks,
  serving,
  steadyReads,
  within,
  type GuidedSandbox,
} from '../sandbox-kit.ts'

const STAMPEDE_USERS = 6_000
const STAMPEDE_BURN = 8
const BOTS_USERS = 12_000
const BOTS_BURN = 10.8
const ZONE_USERS = 8_000
const ZONE_BURN = 22.2
const COLD_USERS = 8_000
const COLD_BURN = 17.4
const COLD_SPIKE = 4
const COLD_DATABASE = 5

const STALE_USERS = 8_000
const GC_USERS = 2800
const GC_P99 = 110
const GC_BURN = 93.2
const STORM_USERS = 10_000
const STORM_BURN = 197
const ANALYTICS_USERS = 8_000
const ANALYTICS_BURN = 254

const FAR_USERS = 8_000
const FAR_READ_MS = 140
const MISSED_USERS = 8_000
const HOT_USERS = 1_000_000

const STUFFING_USERS = 6_000
const STUFFING_BURN = 9

export const CORE: Partial<Record<SandboxId, GuidedSandbox>> = {
  'out-of-credits': {
    id: 'out-of-credits',
    name: 'Out of Credits',
    start: () =>
      board(
        0,
        700,
        [],
        [
          node('server', 'server', 440, 280, { family: 'burstable', credits: 3 }),
          node('database', 'database', 760, 280, { size: 2 }),
        ],
        [
          ['users', 'server'],
          ['server', 'database'],
        ],
      ),
    objectives: [
      {
        goal: 'Your blog runs on a burstable VM and its free credits are draining. Serve every request for 90 seconds.',
        hold: 90,
        ...serving(0.85),
      },
      {
        goal: 'A newsletter goes out and traffic jumps 4×. Keep Apdex above 0.85 for 2 minutes.',
        users: 2_400,
        hold: 120,
        ...serving(0.85),
      },
      {
        goal: 'The rush is over but the bill still counts. Keep Apdex above 0.85 with Burn at $0.12/s or less.',
        users: 600,
        hold: 120,
        ...within(0.85, 0.12),
      },
    ],
  },
  'shared-box': {
    id: 'shared-box',
    name: 'Shared Box',
    start: () =>
      board(
        0,
        1_400,
        [],
        [node('server', 'server', 440, 280, { localDb: true })],
        [['users', 'server']],
      ),
    objectives: [
      {
        goal: 'The app and its database share one VM. Keep Apdex above 0.85 for 90 seconds.',
        hold: 90,
        ...serving(0.85),
      },
      {
        goal: 'A product launch doubles demand. Keep Apdex above 0.9 with Burn at $0.16/s or less.',
        users: 2_800,
        hold: 120,
        ...within(0.9, 0.16),
      },
      {
        goal: 'Launch week is over. Keep Apdex above 0.9 with Burn at $0.11/s or less.',
        users: 1_400,
        hold: 90,
        ...within(0.9, 0.11),
      },
    ],
  },
  'second-server': {
    id: 'second-server',
    name: 'Second Server',
    start: () =>
      board(
        0,
        2_400,
        ['load-balancing'],
        [node('server', 'server', 440, 280), node('database', 'database', 760, 280, { size: 3 })],
        [
          ['users', 'server'],
          ['server', 'database'],
        ],
      ),
    objectives: [
      {
        goal: 'One App Server carries the whole site. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'The host under your server dies. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'instance', only: 'server', survive: true },
        ...serving(0.85),
      },
      {
        goal: 'Traffic doubles and another host fails. Keep Apdex above 0.9 through it.',
        users: 4_800,
        hold: 120,
        incident: { kind: 'instance', only: 'server', survive: true },
        ...serving(0.9),
      },
    ],
  },
  'connection-limit': {
    id: 'connection-limit',
    name: 'Connection Limit',
    start: () =>
      board(
        1,
        3_000,
        ['php-fpm', 'load-balancing', 'pooling', 'percentiles'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1, 2].map((index) =>
            node(`server${index + 1}`, 'server', 600, 40 + index * 240, {
              runtime: 'php_fpm',
              workers: 40,
            }),
          ),
          node('database', 'database', 880, 280, { size: 3 }),
        ],
        [
          ['users', 'lb'],
          ...[1, 2, 3].flatMap((index): ReadonlyArray<readonly [string, string]> => [
            ['lb', `server${index}`],
            [`server${index}`, 'database'],
          ]),
        ],
        TUNED_PRE_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'Three PHP servers share one Postgres. Serve every request for 90 seconds.',
        hold: 90,
        ...serving(0.85),
      },
      {
        goal: 'A promotion doubles demand. Keep Apdex above 0.9 for 2 minutes.',
        users: 6_000,
        hold: 120,
        ...serving(0.9),
      },
      {
        goal: 'A deploy doubles every connection pool and Postgres refuses the excess. Keep errors under 1%.',
        hold: 90,
        incident: { kind: 'connections', survive: true },
        ...serving(0),
      },
    ],
  },
  'event-loop-stall': {
    id: 'event-loop-stall',
    name: 'Event Loop Stall',
    start: () =>
      board(
        1,
        6_000,
        ['lang-node', 'node-cluster', 'php-fpm', 'load-balancing', 'api-gateway', 'percentiles'],
        [
          node('server', 'server', 440, 280, { size: 3, runtime: 'node' }),
          node('database', 'database', 760, 280, { size: 3 }),
        ],
        [
          ['users', 'server'],
          ['server', 'database'],
        ],
        TUNED_PRE_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'Your Node.js API runs on a single event loop. Keep p99 under 300 ms for 2 minutes.',
        hold: 120,
        ...fast(300),
      },
      {
        goal: 'Security raises password hashing cost, so each login takes 4× the CPU. Keep p99 under 600 ms for 2 minutes.',
        hold: 120,
        incident: { kind: 'loop', survive: true },
        ...fast(600),
      },
    ],
  },
  'read-mostly': {
    id: 'read-mostly',
    name: 'Read Mostly',
    start: () =>
      board(
        1,
        4_000,
        [
          'php-fpm',
          'load-balancing',
          'caching',
          'replication',
          'pooling',
          'percentiles',
          'query-analysis',
        ],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'php_fpm',
              workers: 24,
            }),
          ),
          node('database', 'database', 880, 280, { size: 1 }),
        ],
        [
          ['users', 'lb'],
          ...[1, 2].flatMap((index): ReadonlyArray<readonly [string, string]> => [
            ['lb', `server${index}`],
            [`server${index}`, 'database'],
          ]),
        ],
        TUNED_PRE_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'Most traffic is reads from one small Database. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'A feature goes viral and demand doubles. Keep Apdex above 0.9 with Burn at $2.60/s or less.',
        users: 8_000,
        hold: 120,
        ...within(0.9, 2.6),
      },
      {
        goal: 'A new feature ships a query with no index, and every read scans the whole table. Keep Apdex above 0.85 for 2 minutes after.',
        hold: 120,
        incident: { kind: 'slow-query', survive: false },
        ...serving(0.85),
      },
    ],
  },
  stampede: {
    id: 'stampede',
    name: 'Stampede',
    start: () =>
      board(
        2,
        STAMPEDE_USERS,
        [
          'php-fpm',
          'load-balancing',
          'caching',
          'stampede-protection',
          'cache-warming',
          'percentiles',
          'full-text-search',
          'object-storage',
        ],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'php_fpm',
              workers: 24,
            }),
          ),
          node('cache', 'cache', 880, 160, { ttl: 3_600 }),
          node('database', 'database', 1120, 280, { size: 2 }),
          node('search', 'search', 880, 400),
          node('storage', 'storage', 880, 560),
        ],
        [
          ['users', 'lb'],
          ...[1, 2].flatMap((index): ReadonlyArray<readonly [string, string]> => [
            ['lb', `server${index}`],
            [`server${index}`, 'cache'],
            [`server${index}`, 'search'],
            [`server${index}`, 'storage'],
          ]),
          ['cache', 'database'],
        ],
        TUNED_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'A Cache sits in front of the Database. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'The Cache restarts empty and every miss hits the Database at once. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'stampede', survive: true },
        ...serving(0.85),
      },
      {
        goal: `Traffic is up 50% and the Cache restarts again. Keep Apdex above 0.85 with Burn at $${STAMPEDE_BURN.toFixed(2)}/s or less.`,
        users: STAMPEDE_USERS * 1.5,
        hold: 120,
        incident: { kind: 'stampede', survive: true },
        ...within(0.85, STAMPEDE_BURN),
      },
    ],
  },
  'slow-uploads': {
    id: 'slow-uploads',
    name: 'Slow Uploads',
    start: () =>
      board(
        2,
        5_000,
        ['php-fpm', 'load-balancing', 'background-jobs', 'queues', 'object-storage', 'percentiles'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 2,
              runtime: 'php_fpm',
              workers: 16,
            }),
          ),
          node('database', 'database', 880, 220, { size: 3 }),
          node('storage', 'storage', 880, 440),
        ],
        [
          ['users', 'lb'],
          ...[1, 2].flatMap((index): ReadonlyArray<readonly [string, string]> => [
            ['lb', `server${index}`],
            [`server${index}`, 'database'],
            [`server${index}`, 'storage'],
          ]),
        ],
        TUNED_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'Customers upload files through your App Servers. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'A campaign brings 60% more uploads. Keep Apdex above 0.9 with Burn at $6.00/s or less.',
        users: 8_000,
        hold: 120,
        ...within(0.9, 6),
      },
      {
        goal: 'One upload fails every time it is processed and keeps coming back. Keep the Queue under 500 tasks for 2 minutes.',
        hold: 120,
        incident: { kind: 'poison', survive: true },
        ...draining(0.9, 500),
      },
    ],
  },
  bots: {
    id: 'bots',
    name: 'Bots',
    start: () =>
      board(
        2,
        BOTS_USERS,
        ['php-fpm', 'load-balancing', 'waf', 'percentiles', 'full-text-search', 'object-storage'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'php_fpm',
              workers: 24,
            }),
          ),
          node('database', 'database', 880, 220, { size: 4 }),
          node('search', 'search', 880, 400),
          node('storage', 'storage', 880, 560),
        ],
        [
          ['users', 'lb'],
          ...[1, 2].flatMap((index): ReadonlyArray<readonly [string, string]> => [
            ['lb', `server${index}`],
            [`server${index}`, 'database'],
            [`server${index}`, 'search'],
            [`server${index}`, 'storage'],
          ]),
        ],
        TUNED_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'The search page is popular and traffic is growing. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'Scrapers find the site and half of all traffic is bots. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'bot-surge', survive: true },
        ...serving(0.9),
      },
      {
        goal: `The scrapers come back. Keep Apdex above 0.9 with Burn at $${BOTS_BURN.toFixed(2)}/s or less.`,
        hold: 120,
        incident: { kind: 'bot-surge', survive: true },
        ...within(0.9, BOTS_BURN),
      },
    ],
  },
  'zone-outage': {
    id: 'zone-outage',
    name: 'Zone Outage',
    start: () =>
      board(
        3,
        ZONE_USERS,
        [...SERIES_A_RESEARCH, 'lang-go'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 2,
              runtime: 'go',
            }),
          ),
          ...seriesAData(),
        ],
        [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
        TUNED_SERIES_A_MIX,
      ),
    objectives: [
      {
        goal: 'Everything runs in one cloud zone. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'The cloud provider loses the whole zone. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'zone', survive: true },
        ...serving(0.85),
      },
      {
        goal: `Traffic is up 50% and a zone fails again. Keep Apdex above 0.85 with Burn at $${ZONE_BURN.toFixed(2)}/s or less.`,
        users: ZONE_USERS * 1.5,
        hold: 120,
        incident: { kind: 'zone', survive: true },
        ...within(0.85, ZONE_BURN),
      },
    ],
  },
  'cold-start': {
    id: 'cold-start',
    name: 'Cold Start',
    start: () =>
      board(
        3,
        COLD_USERS,
        [...SERIES_A_RESEARCH, 'lang-java', 'autoscaling', 'containers'],
        [
          node('lb', 'lb', 360, 280),
          node('server1', 'server', 600, 280, { size: 3, runtime: 'tomcat' }),
          ...seriesAData(COLD_DATABASE),
        ],
        [['users', 'lb'], ...seriesALinks(['server1'])],
      ),
    objectives: [
      {
        goal: 'One Tomcat server handles all the traffic. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: `A TV mention sends a ${COLD_SPIKE}× spike. Keep Apdex above 0.85 for 2 minutes.`,
        hold: 120,
        incident: { kind: 'spike', survive: true, magnitude: COLD_SPIKE },
        ...serving(0.85),
      },
      {
        goal: `The spike is over but the extra servers still cost money. Keep Apdex above 0.9 with Burn at $${COLD_BURN.toFixed(2)}/s or less.`,
        users: COLD_USERS / 2,
        hold: 120,
        ...within(0.9, COLD_BURN),
      },
    ],
  },
  'stale-checkout': {
    id: 'stale-checkout',
    name: 'Stale Checkout',
    start: () =>
      board(
        3,
        STALE_USERS,
        [...SERIES_A_RESEARCH, 'lang-go', 'replication', 'ryw-routing'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 2,
              runtime: 'go',
            }),
          ),
          ...seriesAData(3),
          node('replica', 'replica', 1120, 220, { size: 3 }),
        ],
        [
          ['users', 'lb'],
          ...seriesALinks(['server1', 'server2']),
          ['server1', 'replica'],
          ['server2', 'replica'],
          ['database', 'replica'],
        ],
      ),
    objectives: [
      {
        goal: 'Customers read from a replica and write to the primary. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        apdex: 0.9,
        met: (_, ledger) => ledger.apdex >= 0.9,
      },
      {
        goal: 'A burst of writes leaves the replica seconds behind, and customers see old data right after paying. Keep every checkout correct for 2 minutes.',
        hold: 120,
        incident: { kind: 'repl-lag', survive: false },
        ...checkingOut(0.85),
      },
      {
        goal: 'Traffic is up 50% and the write burst comes back. Keep every checkout correct through it.',
        users: STALE_USERS * 1.5,
        hold: 120,
        incident: { kind: 'repl-lag', survive: true },
        ...checkingOut(0.85),
      },
    ],
  },
  'gc-pauses': {
    id: 'gc-pauses',
    name: 'GC Pauses',
    start: () =>
      board(
        4,
        GC_USERS,
        [...SERIES_B_RESEARCH, 'lang-java', 'zgc'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 1,
              family: 'compute',
              runtime: 'tomcat',
            }),
          ),
          node('database', 'database', 880, 220, { size: 4 }),
          ...seriesBData(true),
        ],
        seriesBLinks(['server1', 'server2'], true),
      ),
    objectives: [
      {
        goal: `Your Java API serves reads. Keep API reads under ${GC_P99} ms at the p99 for 90 seconds.`,
        hold: 90,
        ...steadyReads(GC_P99),
      },
      {
        goal: `The heap fills and the collector starts pausing requests. Keep API reads under ${GC_P99} ms at the p99 for 2 minutes.`,
        hold: 120,
        incident: { kind: 'gc-storm', survive: true },
        ...steadyReads(GC_P99),
      },
      {
        goal: `It fills again. Keep reads under ${GC_P99} ms at the p99 with Burn at $${GC_BURN.toFixed(2)}/s or less.`,
        hold: 120,
        incident: { kind: 'gc-storm', survive: true },
        ...steadyReads(GC_P99, GC_BURN),
      },
    ],
  },
  'retry-storm': {
    id: 'retry-storm',
    name: 'Retry Storm',
    start: () => {
      const game = board(
        4,
        STORM_USERS,
        [...SERIES_B_RESEARCH, 'timeouts', 'backoff-jitter', 'circuit-breakers', 'load-shedding'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'go',
            }),
          ),
          node('database', 'database', 880, 220, { size: 4 }),
          ...seriesBData(true),
        ],
        seriesBLinks(['server1', 'server2'], true),
      )
      return {
        ...game,
        links: game.links.map((entry) =>
          entry.to === 'database' && entry.from.startsWith('server')
            ? { ...entry, timeout: 1, retries: 'naive' as const }
            : entry,
        ),
      }
    },
    objectives: [
      {
        goal: 'Callers retry failed Database calls right away. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'The Database slows for 20 s and the retries keep it overloaded. Get errors back under 1% and hold for 2 minutes.',
        hold: 120,
        incident: { kind: 'retry-storm', survive: false },
        ...serving(0.85),
      },
      {
        goal: `It slows again. Get errors under 1% and hold with Burn at $${STORM_BURN.toFixed(2)}/s or less.`,
        hold: 120,
        incident: { kind: 'retry-storm', survive: false },
        ...within(0.85, STORM_BURN),
      },
    ],
  },
  'analytics-primary': {
    id: 'analytics-primary',
    name: 'Analytics on Primary',
    start: () =>
      board(
        4,
        ANALYTICS_USERS,
        SERIES_B_RESEARCH,
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'go',
            }),
          ),
          node('database', 'database', 880, 220, { size: 4 }),
          ...seriesBData(false),
        ],
        seriesBLinks(['server1', 'server2'], false),
      ),
    objectives: [
      {
        goal: 'Analysts query the same Database that serves customers. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'At quarter end a report scans every table. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'report-db', survive: true },
        ...serving(0.85),
      },
      {
        goal: `Traffic is up 50% on top of the reports. Keep Apdex above 0.9 with Burn at $${ANALYTICS_BURN.toFixed(2)}/s or less.`,
        users: ANALYTICS_USERS * 1.5,
        hold: 120,
        ...within(0.9, ANALYTICS_BURN),
      },
    ],
  },
  'far-away': {
    id: 'far-away',
    name: 'Far Away',
    start: () =>
      board(
        5,
        FAR_USERS,
        SERIES_C_RESEARCH,
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'go',
            }),
          ),
          node('wide', 'wide', 880, 220, { size: 2, n: 3, r: 2, w: 2 }),
          ...seriesCData(),
        ],
        seriesCLinks(['server1', 'server2'], 'wide'),
      ),
    objectives: [
      {
        goal: 'Everything runs in North America. Serve every request for 2 minutes.',
        hold: 120,
        ...answered(0.5),
      },
      {
        goal: `Half your users live outside North America. Get API reads under ${FAR_READ_MS} ms on average for 2 minutes.`,
        hold: 120,
        ...nearby(0.5, FAR_READ_MS),
      },
    ],
  },
  'missed-write': {
    id: 'missed-write',
    name: 'Missed Write',
    start: () =>
      board(
        5,
        MISSED_USERS,
        SERIES_C_RESEARCH,
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'go',
            }),
          ),
          node('wide', 'wide', 880, 220, { size: 2, n: 3, r: 1, w: 1 }),
          ...seriesCData(),
        ],
        seriesCLinks(['server1', 'server2'], 'wide'),
      ),
    objectives: [
      {
        goal: 'Users save a post and reload it. Every API read must see the latest write. Hold it for 2 minutes.',
        hold: 120,
        ...fresh,
      },
      {
        goal: 'A replica fails. Keep reads fresh and errors under 1% for 2 minutes.',
        hold: 120,
        incident: { kind: 'instance', only: 'wide', survive: true },
        ...fresh,
      },
    ],
  },
  'hot-key': {
    id: 'hot-key',
    name: 'Hot Key',
    start: () =>
      board(
        5,
        HOT_USERS,
        [...SERIES_C_RESEARCH, 'hybrid-fanout'],
        [
          node('lb', 'lb', 360, 280, { size: 5 }),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 7,
              runtime: 'go',
              replicas: 2,
            }),
          ),
          node('wide', 'wide', 880, 220, { size: 4, n: 3, r: 2, w: 2 }),
          ...seriesCData(4),
        ],
        seriesCLinks(['server1', 'server2'], 'wide'),
      ),
    objectives: [
      {
        goal: 'A social feed serves a million users. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        ...answered(0.9),
      },
      {
        goal: 'A celebrity posts and 30% of reads ask for one key. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'hot-key', survive: true },
        ...answered(0.85),
      },
    ],
  },
  'credential-stuffing': {
    id: 'credential-stuffing',
    name: 'Credential Stuffing',
    start: () =>
      board(
        2,
        STUFFING_USERS,
        ['php-fpm', 'load-balancing', 'waf', 'auth-provider', 'percentiles', 'object-storage'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'php_fpm',
              workers: 24,
            }),
          ),
          node('database', 'database', 880, 220, { size: 4 }),
          node('storage', 'storage', 880, 440),
        ],
        [
          ['users', 'lb'],
          ...[1, 2].flatMap((index): ReadonlyArray<readonly [string, string]> => [
            ['lb', `server${index}`],
            [`server${index}`, 'database'],
            [`server${index}`, 'storage'],
          ]),
        ],
        TUNED_SEED_MIX,
      ),
    objectives: [
      {
        goal: 'Users log in with a password on every visit. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'A leaked password list hits your login page: 20× the logins, each one a slow hash. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'stuffing', survive: true },
        ...serving(0.85),
      },
      {
        goal: `They come back. Keep Apdex above 0.85 with Burn at $${STUFFING_BURN.toFixed(2)}/s or less.`,
        hold: 120,
        incident: { kind: 'stuffing', survive: true },
        ...within(0.85, STUFFING_BURN),
      },
    ],
  },
}
