import { COMPONENTS } from '@quorum/simulation/catalog'
import { eraOf, insightTotal } from '@quorum/simulation/lookups'
import type { Ledger } from '@quorum/simulation/ledger'
import { bottleneckOf, clockOf } from '@quorum/simulation/solve'
import { activeIncident, type Game, type GameNode } from '@quorum/simulation/state'
import { clockPaused, currentFile, type Model } from './model.ts'
import type { LogEntry } from './playlog.ts'

const round = (value: number, digits = 2): number => {
  const scale = 10 ** digits
  return Math.round(value * scale) / scale
}

export const line = (t: number, type: string, data: unknown): LogEntry => ({
  t,
  type,
  data: JSON.stringify(data),
})

export const companyStarted = (game: Game, first: boolean): LogEntry =>
  line(game.time, 'CompanyStarted', {
    stage: game.stage,
    seed: game.seed,
    venture: game.founding.venture,
    mutators: game.founding.mutators,
    first,
    viewport: typeof window === 'undefined' ? null : [window.innerWidth, window.innerHeight],
    agent: typeof navigator === 'undefined' ? null : navigator.userAgent,
  })

const SETTINGS = ['size', 'family', 'runtime', 'framework', 'workers', 'sample', 'localDb'] as const

export const diffOf = (before: Game, after: Game): Record<string, unknown> => {
  if (before === after) return {}
  const ids = new Set(before.nodes.map((node) => node.id))
  const afterIds = new Set(after.nodes.map((node) => node.id))
  const key = (link: { from: string; to: string }) => `${link.from}>${link.to}`
  const beforeLinks = new Set(before.links.map(key))
  const afterLinks = new Set(after.links.map(key))
  const changed: Array<Record<string, unknown>> = []
  for (const node of after.nodes) {
    const old = before.nodes.find((entry) => entry.id === node.id)
    if (!old) continue
    for (const field of SETTINGS) {
      if (old[field] !== node[field])
        changed.push({ id: node.id, type: node.type, field, from: old[field], to: node[field] })
    }
    if (old.life._tag !== 'Stopped' && node.life._tag === 'Stopped')
      changed.push({ id: node.id, type: node.type, field: 'failed' })
  }
  const diff: Record<string, unknown> = {
    cash: round(after.cash - before.cash),
    insight: round(insightTotal(after.pools) - insightTotal(before.pools)),
    added: after.nodes
      .filter((node) => !ids.has(node.id))
      .map((node) => ({
        id: node.id,
        type: node.type,
        size: node.size,
        region: node.region,
      })),
    removed: before.nodes
      .filter((node) => !afterIds.has(node.id))
      .map((node) => ({ id: node.id, type: node.type })),
    linked: after.links.filter((link) => !beforeLinks.has(key(link))).map(key),
    unlinked: before.links.filter((link) => !afterLinks.has(key(link))).map(key),
    researched: after.researched.filter((id) => !before.researched.includes(id)),
    changed,
    stage: after.stage !== before.stage ? after.stage : undefined,
  }
  return Object.fromEntries(
    Object.entries(diff).filter(([, value]) =>
      Array.isArray(value) ? value.length > 0 : value !== undefined && value !== 0,
    ),
  )
}

const nodeBrief = (node: GameNode, ledger: Ledger) => {
  const entry = ledger.nodes[node.id]
  return {
    id: node.id,
    type: node.type,
    size: node.size,
    util: round(entry?.utilization ?? 0),
    limit: entry?.limit ?? 'none',
    status: entry?.status ?? 'idle',
  }
}

export const contextOf = (model: Model, ledger: Ledger): Record<string, unknown> => ({
  users: Math.round(model.board.game.users),
  cash: round(model.board.game.cash),
  insight: round(insightTotal(model.board.game.pools), 1),
  stage: model.board.game.stage,
  revenue: round(ledger.revenue),
  apdex: round(ledger.apdex, 3),
  errors: round(ledger.errorShare, 4),
  bottleneck: bottleneckOf(model.board.game),
  panel: model.panel,
  speed: model.board.clock.speed,
  selected: model.board.game.nodes.find((node) => node.id === model.board.selected)?.type ?? null,
})

export const eraReachedOf = (model: Model, ledger: Ledger): Record<string, unknown> => {
  const game = model.board.game
  const file = currentFile(model)
  const counts = new Map<string, number>()
  for (const node of game.nodes) counts.set(node.type, (counts.get(node.type) ?? 0) + 1)
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  return {
    era: game.stage,
    era_name: eraOf(game).name,
    users: Math.round(game.users),
    cash: round(game.cash),
    revenue: round(ledger.revenue),
    burn: round(ledger.burn),
    apdex: round(ledger.apdex, 3),
    error_share: round(ledger.errorShare, 4),
    sim_seconds: Math.round(game.time),
    real_seconds_since_founded:
      file === null ? null : Math.round((Date.now() - file.createdAt) / 1_000),
    node_count: game.nodes.length,
    link_count: game.links.length,
    research_count: game.researched.length,
    team_size: game.engineers.length,
    region_count: new Set(game.nodes.map((node) => node.region)).size,
    incidents_survived: game.postmortems.length,
    top_component: top?.[0] ?? null,
  }
}

export const sampleOf = (model: Model, ledger: Ledger): Record<string, unknown> => {
  const clock = clockOf(model.board.game.time)
  return {
    clock: `${clock.day} ${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`,
    stage: model.board.game.stage,
    users: Math.round(model.board.game.users),
    market: Math.round(ledger.market),
    cash: round(model.board.game.cash),
    pending: round(model.board.game.pending),
    spilled: round(model.board.game.spilled),
    revenue: round(ledger.revenue),
    burn: round(ledger.burn),
    demand: round(ledger.demand),
    served: round(ledger.served),
    apdex: round(ledger.apdex, 3),
    apdexHour: round(model.board.game.apdex, 3),
    errors: round(ledger.errorShare, 4),
    errorCauses: Object.fromEntries(
      Object.entries(ledger.errors).map(([cause, rate]) => [cause, round(rate)]),
    ),
    latency: round(ledger.latency, 1),
    p50: round(ledger.p50, 1),
    p95: round(ledger.p95, 1),
    p99: round(ledger.p99, 1),
    insight: round(insightTotal(model.board.game.pools), 1),
    insightRate: round(insightTotal(ledger.insight), 2),
    bottleneck: bottleneckOf(model.board.game),
    incident: activeIncident(model.board.game)?.kind ?? null,
    nodes: model.board.game.nodes
      .filter((node) => !COMPONENTS[node.type].fixed)
      .map((node) => nodeBrief(node, ledger)),
    speed: model.board.clock.speed,
    paused: clockPaused(model),
    panel: model.panel,
    settling: model.board.change._tag === 'Settling',
  }
}
