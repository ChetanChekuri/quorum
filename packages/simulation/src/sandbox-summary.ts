import type { ComponentId, IncidentId } from './catalog.ts'
import { GUIDED } from './sandbox.ts'
import { SANDBOX_IDS, type SandboxId } from './sandbox-ids.ts'

export type GuidedObjectiveSummary = Readonly<{
  goal: string
  users?: number
  incident?: Readonly<{ kind: IncidentId; only?: ComponentId }>
}>

export type GuidedSummary = Readonly<{
  id: SandboxId
  name: string
  objectives: ReadonlyArray<GuidedObjectiveSummary>
}>

/**
 * The name, goals, and forced Incidents of every guided Sandbox. The Simulation derives it from
 * the Sandboxes themselves, so the title screen, the wiki, and every translation read one list.
 */
export const GUIDED_SUMMARY: Record<SandboxId, GuidedSummary> = Object.fromEntries(
  SANDBOX_IDS.map((id) => {
    const guided = GUIDED[id]
    return [
      id,
      {
        id,
        name: guided.name,
        objectives: guided.objectives.map((objective) => ({
          goal: objective.goal,
          ...(objective.users === undefined ? {} : { users: objective.users }),
          ...(objective.incident === undefined
            ? {}
            : {
                incident: {
                  kind: objective.incident.kind,
                  ...(objective.incident.only === undefined
                    ? {}
                    : { only: objective.incident.only }),
                },
              }),
        })),
      },
    ]
  }),
) as unknown as Record<SandboxId, GuidedSummary>
