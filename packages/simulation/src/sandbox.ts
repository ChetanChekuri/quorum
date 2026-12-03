import { Schema } from 'effect'
import { link, node } from './company.ts'
import { forceIncident } from './director.ts'
import { SANDBOXES } from './generated/sandboxes.ts'

export { SANDBOX_RESEARCH } from './generated/sandboxes.ts'
import type { Ledger } from './ledger.ts'
import { RESEARCH_IDS } from './catalog.ts'
import { type SandboxId } from './sandbox-ids.ts'
import type { Game } from './state.ts'
import { activeIncident } from './state.ts'
import { updateIncident } from './incident-machine.ts'

export * from './sandbox-kit.ts'
import {
  board,
  conditionOf,
  INCIDENT_AFTER_SIM_SECONDS,
  type GuidedSandbox,
  type Objective,
  type SandboxDef,
  type SandboxObjectiveDef,
} from './sandbox-kit.ts'

const gameOf = (def: SandboxDef): Game => {
  const game = board(
    def.era,
    def.users,
    def.research,
    def.nodes.map((entry) => node(entry.id, entry.type, entry.x, entry.y, entry.fields)),
    [],
    def.mix,
  )
  return {
    ...game,
    links: def.links.map((entry) => ({ ...link(entry.from, entry.to), ...entry.fields })),
    ...(def.cash === undefined ? {} : { cash: def.cash }),
  }
}

const objectiveOf = (def: SandboxObjectiveDef): Objective => ({
  goal: def.goal,
  hold: def.hold,
  ...(def.users === undefined ? {} : { users: def.users }),
  ...(def.incident === undefined ? {} : { incident: def.incident }),
  ...conditionOf(def.condition),
})

export const GUIDED = Object.fromEntries(
  SANDBOXES.map((def) => [
    def.id,
    {
      id: def.id,
      name: def.name,
      start: () => gameOf(def),
      objectives: def.objectives.map(objectiveOf),
    },
  ]),
) as unknown as Record<SandboxId, GuidedSandbox>
export const freeSandbox = (): Game =>
  board(
    1,
    1_000,
    RESEARCH_IDS,
    [
      node('server', 'server', 440, 280, { runtime: 'php_fpm', workers: 16, size: 2 }),
      node('database', 'database', 760, 280),
    ],
    [
      ['users', 'server'],
      ['server', 'database'],
    ],
    undefined,
    false,
  )

export const sandboxOf = (game: Game): Game => ({
  ...freeSandbox(),
  stage: game.stage,
  users: Math.round(game.users),
  nodes: game.nodes.map((entry) => ({ ...entry, down: 0, warm: 1, leak: 0 })),
  links: game.links,
  nextId: game.nextId,
})

export const Progress = Schema.Struct({
  objective: Schema.Finite,
  held: Schema.Finite,
  fired: Schema.Boolean,
})
export type Progress = typeof Progress.Type

export const START: Progress = { objective: 0, held: 0, fired: false }

export const passedAll = (sandbox: GuidedSandbox, progress: Progress): boolean =>
  progress.objective >= sandbox.objectives.length

export type Advance = Readonly<{
  game: Game
  progress: Progress
  advanced: boolean
}>

export const advanceSandbox = (
  sandbox: GuidedSandbox,
  progress: Progress,
  game: Game,
  ledger: Ledger,
  seconds: number,
): Advance => {
  const objective = sandbox.objectives[progress.objective]
  if (!objective) return { game, progress, advanced: false }
  const held = objective.met(game, ledger) ? progress.held + seconds : 0
  let fired =
    progress.fired &&
    !(
      objective.incident?.survive &&
      activeIncident(game) === null &&
      (held === 0 || progress.held === 0)
    )
  let next = game
  if (objective.incident && !fired && held >= INCIDENT_AFTER_SIM_SECONDS) {
    const started = forceIncident(game, ledger, objective.incident.kind, objective.incident.only)
    if (started) {
      const magnitude = objective.incident.magnitude
      const active = activeIncident(started)
      next =
        magnitude === undefined || active === null
          ? started
          : { ...started, incident: updateIncident(started.incident, { magnitude }) }
      fired = true
    }
  }
  const done = held >= objective.hold && (!objective.incident || fired)
  if (!done) return { game: next, progress: { ...progress, held, fired }, advanced: false }
  const index = progress.objective + 1
  const users = sandbox.objectives[index]?.users
  return {
    game: users === undefined ? next : { ...next, users },
    progress: { objective: index, held: 0, fired: false },
    advanced: true,
  }
}
