import { expect, test } from 'vitest'
import { INCIDENT_IDS } from './catalog.ts'
import { GUIDED } from './sandbox.ts'
import { SANDBOX_IDS, SANDBOX_THEMES } from './sandbox-ids.ts'
import { GUIDED_SUMMARY } from './sandbox-summary.ts'

test('the guided summary matches every sandbox the simulation runs', () => {
  for (const id of SANDBOX_IDS) {
    const guided = GUIDED[id]
    const summary = GUIDED_SUMMARY[id]
    expect(summary.name, id).toBe(guided.name)
    expect(
      summary.objectives.map((objective) => ({
        goal: objective.goal,
        users: objective.users,
        incident:
          objective.incident === undefined
            ? null
            : { kind: objective.incident.kind, only: objective.incident.only },
      })),
      id,
    ).toEqual(
      guided.objectives.map((objective) => ({
        goal: objective.goal,
        users: objective.users,
        incident:
          objective.incident === undefined
            ? null
            : { kind: objective.incident.kind, only: objective.incident.only },
      })),
    )
  }
})

test('every incident has a guided Sandbox that fires it or is named for it', () => {
  const covered = new Set<string>(
    SANDBOX_IDS.flatMap((id) => [
      id,
      ...GUIDED[id].objectives.flatMap((objective) => objective.incident?.kind ?? []),
    ]),
  )
  expect(INCIDENT_IDS.filter((kind) => !covered.has(kind))).toEqual([])
})

test('every guided Sandbox sits in exactly one theme', () => {
  const listed = SANDBOX_THEMES.flatMap((theme) => theme.sandboxes)
  expect([...listed].toSorted()).toEqual([...SANDBOX_IDS].toSorted())
})
