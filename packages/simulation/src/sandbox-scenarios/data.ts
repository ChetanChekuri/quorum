import type { ResearchId } from '../catalog.ts'
import { node } from '../company.ts'
import { type SandboxId } from '../sandbox-ids.ts'
import {
  SERIES_A_RESEARCH,
  board,
  checkingOut,
  fresh,
  seriesAData,
  seriesALinks,
  serving,
  type Condition,
  type GuidedSandbox,
} from '../sandbox-kit.ts'

const LEDGER_USERS = 3_000

const PARTITION_USERS = 3_000
const CHAT_USERS = 3_000
const STALE_USERS = 6_000
const BLOAT_USERS = 9_000
const SHARD_USERS = 6_000

const ledgerBoard = (researched: ReadonlyArray<ResearchId>, users = LEDGER_USERS, serverSize = 2) =>
  board(
    3,
    users,
    [...SERIES_A_RESEARCH, 'lang-go', ...researched],
    [
      node('lb', 'lb', 360, 280),
      ...[0, 1].map((index) =>
        node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
          size: serverSize,
          runtime: 'go',
        }),
      ),
      ...seriesAData(3),
    ],
    [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
  )

const delivering: Condition = {
  watch: {
    label: 'Delivered messages',
    unit: 'share',
    value: (ledger) => ledger.kinds.rt?.success ?? 1,
  },
  met: (_, ledger) => (ledger.kinds.rt?.success ?? 1) >= 0.995 && ledger.errorShare < 0.01,
}

const keepsCustomers: Condition = {
  apdex: 0.9,
  met: (game, ledger) => serving(0.9).met(game, ledger) && game.users >= LEDGER_USERS * 0.95,
}

export const DATA: Partial<Record<SandboxId, GuidedSandbox>> = {
  'disk-full': {
    id: 'disk-full',
    name: 'Disk Full',
    start: () => ledgerBoard([]),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'Logs and write-ahead files fill the Database disk, and every write fails. Get checkouts working again and keep them working for 2 minutes.',
        hold: 120,
        incident: { kind: 'disk-full', survive: false },
        ...checkingOut(0.9),
      },
    ],
  },
  'migration-lock': {
    id: 'migration-lock',
    name: 'Migration Lock',
    start: () => ledgerBoard([]),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'A migration runs ALTER TABLE on the biggest table. It holds the lock while it copies the table, and every write queues behind it until it times out. Get checkouts working again and keep them working for 2 minutes.',
        hold: 120,
        incident: { kind: 'migration-lock', survive: false },
        ...checkingOut(0.9),
      },
    ],
  },
  'table-bloat': {
    id: 'table-bloat',
    name: 'Table Bloat',
    start: () => ledgerBoard(['caching'], BLOAT_USERS, 3),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: 'Heavy updates outrun VACUUM, and the table fills with dead rows. Every read and write costs the Database more CPU. Keep Apdex above 0.9 for 2 minutes.',
        hold: 120,
        incident: { kind: 'table-bloat', survive: true },
        ...serving(0.9),
      },
    ],
  },
  'hot-shard': {
    id: 'hot-shard',
    name: 'Hot Shard',
    start: () => ledgerBoard(['caching', 'replication', 'sharding'], SHARD_USERS, 3),
    objectives: [
      { goal: 'Keep Apdex above 0.9 for 90 seconds.', hold: 90, ...serving(0.9) },
      {
        goal: "The biggest tenant's key lands on one shard. Its reads and writes cost three times the CPU, and everything else on that shard waits behind it. Keep Apdex above 0.9 for 2 minutes.",
        hold: 120,
        incident: { kind: 'hot-shard', survive: true },
        ...serving(0.9),
      },
    ],
  },
  'accidental-delete': {
    id: 'accidental-delete',
    name: 'Accidental Delete',
    start: () => ledgerBoard(['pitr', 'restore-drills']),
    objectives: [
      {
        goal: 'The Database has no backup. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'An operator deletes a table, and every query that needs it fails. Get queries answering again without losing customers, and hold for 2 minutes.',
        hold: 120,
        incident: { kind: 'accidental-delete', survive: false },
        ...keepsCustomers,
      },
    ],
  },
  'stale-read': {
    id: 'stale-read',
    name: 'Stale Reads',
    start: () =>
      board(
        3,
        STALE_USERS,
        [...SERIES_A_RESEARCH, 'lang-go', 'caching', 'cache-strategies'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 3,
              runtime: 'go',
            }),
          ),
          node('cache', 'cache', 880, 100),
          ...seriesAData(3),
        ],
        [
          ['users', 'lb'],
          ...seriesALinks(['server1', 'server2']).filter(([, to]) => to !== 'database'),
          ['server1', 'cache'],
          ['server2', 'cache'],
          ['cache', 'database'],
        ],
      ),
    objectives: [
      {
        goal: 'A Cache sits in front of the Database. Keep every API read correct for 90 seconds.',
        hold: 90,
        ...fresh,
      },
      {
        goal: 'A write-heavy table outruns the Cache invalidation, and reads of the same rows come back old. Keep reads correct for 2 minutes.',
        hold: 120,
        incident: { kind: 'stale-read', survive: true },
        ...fresh,
      },
    ],
  },
  partition: {
    id: 'partition',
    name: 'Network Partition',
    start: () =>
      board(
        3,
        PARTITION_USERS,
        [...SERIES_A_RESEARCH, 'lang-go', 'multi-region'],
        [
          node('lb', 'lb', 360, 280),
          ...[0, 1].map((index) =>
            node(`server${index + 1}`, 'server', 600, 180 + index * 240, {
              size: 2,
              runtime: 'go',
            }),
          ),
          ...seriesAData(3).map((entry) =>
            entry.id === 'database' ? { ...entry, region: 'eu' as const } : entry,
          ),
        ],
        [['users', 'lb'], ...seriesALinks(['server1', 'server2'])],
      ),
    objectives: [
      {
        goal: 'The Database runs in Europe and the servers run in North America. Keep Apdex above 0.9 for 90 seconds.',
        hold: 90,
        ...serving(0.9),
      },
      {
        goal: 'The regions lose contact. Calls between them time out, and the writes of the old leader diverge. Get checkouts working again and keep them working for 2 minutes.',
        hold: 120,
        incident: { kind: 'partition', survive: false },
        ...checkingOut(0.9),
      },
    ],
  },
  'split-brain': {
    id: 'split-brain',
    name: 'Split Brain',
    start: () =>
      board(
        3,
        CHAT_USERS,
        [...SERIES_A_RESEARCH, 'lang-go', 'websockets', 'lang-elixir', 'distributed-erlang'],
        [
          node('lb', 'lb', 360, 280),
          node('server1', 'server', 600, 180, { size: 2, runtime: 'go' }),
          node('hub', 'ws', 600, 420, { size: 2, runtime: 'beam', clustering: true }),
          ...seriesAData(3),
        ],
        [['users', 'lb'], ['users', 'hub'], ...seriesALinks(['server1'])],
        { page: 0.3, read: 0.3, buy: 0.1, rt: 0.3 },
      ),
    objectives: [
      {
        goal: 'Realtime messages run through a clustered Erlang Realtime Hub. Deliver every message for 90 seconds.',
        hold: 90,
        ...delivering,
      },
      {
        goal: 'A network partition cuts the cluster in two. Each half keeps serving its own clients, and half of the messages never reach the other. Deliver every message again and keep it up for 2 minutes.',
        hold: 120,
        incident: { kind: 'split-brain', survive: false },
        ...delivering,
      },
    ],
  },
}
