import { type SandboxId } from '../sandbox-ids.ts'
import { node } from '../company.ts'
import { SWITCH_PROVIDER_PRICE, TUNED_SERIES_A_MIX } from '../catalog.ts'
import { drillPassed } from '../drill-machine.ts'
import { activeIncident } from '../state.ts'
import { quarterSeconds } from '../team.ts'
import {
  SERIES_A_RESEARCH,
  SERIES_C_RESEARCH,
  board,
  checkingOut,
  seriesAData,
  seriesALinks,
  serving,
  type Condition,
  type GuidedSandbox,
} from '../sandbox-kit.ts'
import type { Game } from '../state.ts'

const PAY_USERS = 8_000
const AI_USERS = 2_000
const AI_MIX = { ai: 0.4, page: 0.3, read: 0.25, login: 0.05 }
const REGION_USERS = 8_000
const REGION_MIX = { page: 0.3, read: 0.4, write: 0.2, buy: 0.1 }
const BACK_SECONDS = 40

const backWithin = (seconds: number): Condition => ({
  apdex: 0.85,
  watch: { label: 'Reachable', unit: 'share', value: (ledger) => 1 - ledger.errorShare },
  met: (game, ledger) => {
    if (serving(0.85).met(game, ledger)) return true
    const incident = activeIncident(game)
    return incident !== null && game.time - incident.startedAt < seconds
  },
})

const drilled: Condition = {
  met: (game) => drillPassed(game.drill),
}

const paymentBoard = (research: ReadonlyArray<'timeouts' | 'backoff-jitter'>): Game =>
  board(
    3,
    PAY_USERS,
    [...SERIES_A_RESEARCH, 'lang-go', ...research],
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
  )

const gpuBoard = (): Game =>
  board(
    4,
    AI_USERS,
    ['load-balancing', 'lang-go', 'model-serving', 'hosted-models'],
    [
      node('lb', 'lb', 360, 280),
      ...[0, 1].map((index) =>
        node(`server${index + 1}`, 'server', 600, 180 + index * 200, {
          size: 3,
          runtime: 'go',
        }),
      ),
      node('database', 'database', 880, 280, { size: 3 }),
      node('gpu1', 'gpu', 1_200, 100, { size: 4, gpu: 'a100' }),
    ],
    [
      ['users', 'lb'],
      ...['server1', 'server2'].flatMap((id): ReadonlyArray<readonly [string, string]> => [
        ['lb', id],
        [id, 'database'],
        [id, 'gpu1'],
      ]),
    ],
    AI_MIX,
  )

const clusterBoard = (): Game =>
  board(
    3,
    PAY_USERS,
    [...SERIES_A_RESEARCH, 'lang-go', 'containers'],
    [
      node('lb', 'lb', 360, 280),
      ...[0, 1, 2].map((index) =>
        node(`server${index + 1}`, 'server', 600, 100 + index * 200, {
          size: 2,
          runtime: 'go',
        }),
      ),
      node('k8s', 'cluster', 600, 700, { upgradedAt: -3 * quarterSeconds() }),
      ...seriesAData(),
    ],
    [
      ['users', 'lb'],
      ...seriesALinks(['server1', 'server2', 'server3']),
      ['server1', 'k8s'],
      ['server2', 'k8s'],
      ['server3', 'k8s'],
    ],
    TUNED_SERIES_A_MIX,
  )

const regionBoard = (): Game =>
  board(
    5,
    REGION_USERS,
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
    REGION_MIX,
  )

export const PLATFORM: Partial<Record<SandboxId, GuidedSandbox>> = {
  'psp-outage': {
    id: 'psp-outage',
    name: 'Payment Outage',
    start: () => ({ ...paymentBoard([]), cash: SWITCH_PROVIDER_PRICE }),
    objectives: [
      { goal: 'Keep every checkout working for 90 seconds.', hold: 90, ...checkingOut(0.85) },
      {
        goal: 'The Payment Provider went down, and every checkout failed. Keep checkouts working through it.',
        hold: 120,
        incident: { kind: 'psp-outage', survive: true },
        ...checkingOut(0.85),
      },
    ],
  },
  'double-charge': {
    id: 'double-charge',
    name: 'Double Charge',
    start: () => {
      const game = paymentBoard(['timeouts', 'backoff-jitter'])
      return {
        ...game,
        links: game.links.map((entry) =>
          entry.to === 'psp' ? { ...entry, timeout: 1, retries: 'naive' as const } : entry,
        ),
      }
    },
    objectives: [
      { goal: 'Keep every checkout correct for 90 seconds.', hold: 90, ...checkingOut(0.85) },
      {
        goal: 'The Payment Provider slowed. Charges timed out and were retried, and some charged twice. Keep every checkout charged once through it.',
        hold: 120,
        incident: { kind: 'double-charge', survive: true },
        ...checkingOut(0.85),
      },
    ],
  },
  'gpu-shortage': {
    id: 'gpu-shortage',
    name: 'GPU Shortage',
    start: gpuBoard,
    objectives: [
      { goal: 'Serve every AI prompt for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'The provider reclaimed a GPU Node. There is no GPU capacity this month. Serve every AI prompt for 2 minutes.',
        hold: 120,
        incident: { kind: 'gpu-shortage', survive: true },
        ...serving(0.9),
      },
    ],
  },
  'cluster-upgrade': {
    id: 'cluster-upgrade',
    name: 'Forced Upgrade',
    start: clusterBoard,
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: `The cloud provider will upgrade a Kubernetes Cluster off a version it no longer supports, and the Pods that use removed APIs will crash-loop. Be serving again within ${BACK_SECONDS} seconds.`,
        hold: 60,
        incident: { kind: 'cluster-upgrade', survive: true },
        ...backWithin(BACK_SECONDS),
      },
    ],
  },
  region: {
    id: 'region',
    name: 'Region Outage',
    start: regionBoard,
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A whole region failed, and its board went grey. Keep Apdex above 0.85 for 2 minutes.',
        hold: 120,
        incident: { kind: 'region', survive: true },
        ...serving(0.85),
      },
    ],
  },
  bgp: {
    id: 'bgp',
    name: 'Gone From the Internet',
    start: paymentBoard.bind(null, []),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: `A routing change withdrew the company from the internet, and no region was reachable. Be reachable again within ${BACK_SECONDS} seconds.`,
        hold: 60,
        incident: { kind: 'bgp', survive: true },
        ...backWithin(BACK_SECONDS),
      },
    ],
  },
  'dr-drill': {
    id: 'dr-drill',
    name: 'DR Drill',
    start: regionBoard,
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 2 minutes.', hold: 120, ...serving(0.9) },
      {
        goal: 'Run a DR drill: a scripted failure of the home region. Serve every kind from another region within the hour, without losing writes.',
        hold: 10,
        ...drilled,
      },
    ],
  },
  'leap-second': {
    id: 'leap-second',
    name: 'Leap Second',
    start: paymentBoard.bind(null, []),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: `A leap second repeated a second of the clock. Timers fired twice, leases expired early, and requests across the region timed out. Be serving again within ${BACK_SECONDS} seconds.`,
        hold: 60,
        incident: { kind: 'leap-second', survive: true },
        ...backWithin(BACK_SECONDS),
      },
    ],
  },
  'operator-typo': {
    id: 'operator-typo',
    name: 'Operator Typo',
    start: paymentBoard.bind(null, []),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: `A command meant to remove one Node matched the whole Component, and most of its Nodes went with it. Be serving again within ${BACK_SECONDS} seconds.`,
        hold: 60,
        incident: { kind: 'operator-typo', survive: true },
        ...backWithin(BACK_SECONDS),
      },
    ],
  },
}
