import { type SandboxId } from '../sandbox-ids.ts'
import * as Actions from '../actions.ts'
import { Result } from 'effect'
import { node } from '../company.ts'
import { TUNED_SEED_MIX } from '../catalog.ts'
import {
  SERIES_A_RESEARCH,
  board,
  seriesAData,
  seriesALinks,
  serving,
  checkingOut,
  within,
  type Condition,
  type GuidedSandbox,
} from '../sandbox-kit.ts'
import { activeIncident, type Game } from '../state.ts'

const ok = (action: Actions.Action): Game => {
  if (Result.isFailure(action)) throw new Error(JSON.stringify(action.failure))
  return action.success
}

const DEADLINE_USERS = 3_000
const PREMIERE_USERS = 8_000
const LAUNCH_USERS = 6_000
const LAUNCH_MIX = { page: 0.25, read: 0.25, write: 0.1, login: 0.03, rt: 0.1 } as const
const SALE_USERS = 7_000
const SALE_MIX = { page: 0.3, read: 0.3, write: 0.1, login: 0.03, search: 0.08, buy: 0.04 } as const
const BILL_USERS = 3_000
const BILL_BURN = 12
const RT_USERS = 6_000
const RT_MIX = { page: 0.25, read: 0.25, write: 0.1, login: 0.03, rt: 0.2 } as const
const LEAK_USERS = 6500
const PREMIERE_MIX = { page: 0.3, read: 0.3, write: 0.1, login: 0.03, media: 0.2 } as const

const SPOT_USERS = 3000
const PARTNER_USERS = 4_000
const PARTNER_MIX = { page: 0.3, read: 0.3, write: 0.1, login: 0.03, upload: 0.2 } as const
const SPOT_LOST_SHARE = 0.5

const WEB_KINDS = [
  'page',
  'read',
  'write',
  'login',
  'search',
  'upload',
  'bot',
  'media',
  'buy',
  'bid',
] as const

const routeRealtime = (game: Game): Game => {
  const split = ok(Actions.setLinkKinds(game, 'gw', 'hub', ['rt']))
  return ok(Actions.setLinkKinds(split, 'gw', 'lb', WEB_KINDS))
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
    return reclaiming && ledger.errorShare < SPOT_LOST_SHARE
  },
})

export const CAPACITY: Partial<Record<SandboxId, GuidedSandbox>> = {
  mtu: {
    id: 'mtu',
    name: 'MTU Mismatch',
    start: () =>
      board(
        3,
        PARTNER_USERS,
        [...SERIES_A_RESEARCH, 'timeouts'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, { size: 2 }),
          ),
          ...seriesAData(4),
        ],
        [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
        PARTNER_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A partner network uses a smaller packet size, and uploads larger than its MTU time out on the way in. Get errors under 1% and keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'mtu', survive: false },
        ...serving(0.9),
      },
    ],
  },
  'deadline-day': {
    id: 'deadline-day',
    name: 'Deadline Day',
    start: () =>
      board(
        3,
        DEADLINE_USERS,
        [...SERIES_A_RESEARCH, 'autoscaling', 'load-shedding'],
        [
          node('lb', 'lb', 360, 280),
          node('server1', 'server', 600, 280, { size: 2 }),
          ...seriesAData(5),
        ],
        [['users', 'lb'], ...seriesALinks(['server1'])],
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'The deadline lands. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'deadline-day', survive: true },
        ...serving(0.85),
      },
      {
        goal: 'Quiet again. Keep Apdex above 0.9 with Burn at $12.50/s or less.',
        users: 1_500,
        hold: 90,
        ...within(0.9, 12.5),
      },
    ],
  },
  'premiere-spike': {
    id: 'premiere-spike',
    name: 'Premiere Spike',
    start: () =>
      board(
        3,
        PREMIERE_USERS,
        [...SERIES_A_RESEARCH, 'cdn', 'tiered-caching', 'load-shedding'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, { size: 2 }),
          ),
          ...seriesAData(4),
        ],
        [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
        PREMIERE_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A premiere drops. Keep Apdex above 0.85 with Burn at $11/s or less for 2 minutes.',
        hold: 120,
        incident: { kind: 'premiere-spike', survive: true },
        ...within(0.85, 11),
      },
    ],
  },
  'launch-day': {
    id: 'launch-day',
    name: 'Launch Day',
    start: () =>
      routeRealtime(
        board(
          3,
          LAUNCH_USERS,
          [...SERIES_A_RESEARCH, 'api-gateway', 'websockets', 'lang-java', 'lang-go'],
          [
            node('gw', 'gw', 200, 280),
            node('lb', 'lb', 360, 280),
            node('server1', 'server', 600, 180, { size: 2 }),
            node('hub', 'ws', 600, 400, { runtime: 'tomcat' }),
            ...seriesAData(4),
          ],
          [['users', 'gw'], ['gw', 'lb'], ['gw', 'hub'], ...seriesALinks(['server1'])],
          LAUNCH_MIX,
        ),
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'The game launches. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'launch-day', survive: true },
        ...serving(0.85),
      },
    ],
  },
  'flash-sale': {
    id: 'flash-sale',
    name: 'Flash Sale',
    start: () =>
      board(
        3,
        SALE_USERS,
        [...SERIES_A_RESEARCH, 'autoscaling'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, { size: 2 }),
          ),
          ...seriesAData(5),
        ],
        [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
        SALE_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...checkingOut(0.9) },
      {
        goal: 'A flash sale starts. Keep checkouts succeeding for 2 minutes.',
        hold: 120,
        incident: { kind: 'flash-sale', survive: true },
        ...checkingOut(0.85),
      },
      {
        goal: 'The sale is over. Keep Apdex above 0.9 with Burn at $17/s or less.',
        users: SALE_USERS / 2,
        hold: 120,
        ...within(0.9, 17),
      },
    ],
  },
  'runaway-bill': {
    id: 'runaway-bill',
    name: 'Runaway Bill',
    start: () =>
      board(
        3,
        BILL_USERS,
        [...SERIES_A_RESEARCH, 'autoscaling', 'containers'],
        [
          node('lb', 'lb', 360, 280),
          node('server1', 'server', 600, 280, { size: 2 }),
          node('scaler', 'autoscaler', 600, 80, { minCopies: 1, maxCopies: 0 }),
          node('cluster', 'cluster', 800, 80),
          ...seriesAData(4),
        ],
        [
          ['users', 'lb'],
          ...seriesALinks(['server1']),
          ['server1', 'scaler'],
          ['server1', 'cluster'],
        ],
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'The Autoscaler will grow with nothing to serve. Keep Apdex above 0.9 with Burn at $12/s or less for 7 minutes.',
        hold: 420,
        incident: { kind: 'runaway-bill', survive: true },
        ...within(0.9, BILL_BURN),
      },
    ],
  },
  reconnect: {
    id: 'reconnect',
    name: 'Reconnect Storm',
    start: () =>
      routeRealtime(
        board(
          3,
          RT_USERS,
          [...SERIES_A_RESEARCH, 'api-gateway', 'websockets', 'lang-elixir', 'backoff-jitter'],
          [
            node('gw', 'gw', 200, 280),
            node('lb', 'lb', 360, 280),
            node('server1', 'server', 600, 180, { size: 2 }),
            node('hub', 'ws', 600, 400, { runtime: 'beam' }),
            ...seriesAData(4),
          ],
          [['users', 'gw'], ['gw', 'lb'], ['gw', 'hub'], ...seriesALinks(['server1'])],
          RT_MIX,
        ),
      ),
    objectives: [
      { goal: 'Keep every realtime message flowing for 90 seconds.', hold: 90, ...connected(0.9) },
      {
        goal: 'The Realtime Hub will restart. Keep realtime messages above 99% for 2 minutes.',
        hold: 120,
        incident: { kind: 'reconnect', survive: true },
        ...connected(0.9),
      },
    ],
  },
  leak: {
    id: 'leak',
    name: 'Memory Leak',
    start: () =>
      board(
        3,
        LEAK_USERS,
        [...SERIES_A_RESEARCH, 'lang-node', 'php-fpm'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 2,
              runtime: 'node',
            }),
          ),
          ...seriesAData(4),
        ],
        [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A process will leak memory until the kernel kills it. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'leak', survive: true },
        ...serving(0.9),
      },
    ],
  },
  'spot-reclaim': {
    id: 'spot-reclaim',
    name: 'Spot Reclaim',
    start: () =>
      board(
        3,
        SPOT_USERS,
        [...SERIES_A_RESEARCH, 'autoscaling', 'spot-instances'],
        [
          node('lb', 'lb', 360, 280),
          node('server1', 'server', 600, 280, { size: 2, pricing: 'spot' }),
          ...seriesAData(4),
        ],
        [['users', 'lb'], ...seriesALinks(['server1'])],
        TUNED_SEED_MIX,
      ),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'Your only server runs on Spot, the cheap capacity a provider can take back. It will reclaim the Node after a 10-second warning. Keep at least half of the requests answered while it goes, and Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'spot-reclaim', survive: true },
        ...keptMost(0.85),
      },
    ],
  },
}
