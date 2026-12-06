// Plays the real `queueFeature`, `setRollout`, `removeFeature`, `rollback`, `forceIncident` and
// 30-second `step`s on the first Features of the catalog, and checks every run against the
// `played` model of verification/feature.spock. A Step's events become the model's actions in the
// order the Step raised them, then each Feature whose adoption or rollout moved adds `adopt` or
// `propagate`; the last line of a Step carries what the code holds.
import { Result } from 'effect'
import { expect, test } from 'vitest'
import type { Action } from '../src/action-kit.ts'
import { place } from '../src/actions.ts'
import { FEATURE_IDS, ROLLOUT_STEPS, type FeatureId } from '../src/catalog.ts'
import { preseedGame } from '../src/company.ts'
import { setRollout } from '../src/components/ff.rule.ts'
import { forceIncident } from '../src/director.ts'
import type { StepEvent } from '../src/events.ts'
import { adoptionOf, rolloutOf, targetRolloutOf } from '../src/feature-machine.ts'
import { nextRandom } from '../src/random.ts'
import { solveFlow } from '../src/solve.ts'
import { activeIncident, type Game } from '../src/state.ts'
import { step } from '../src/step.ts'
import { queueFeature, removeFeature, rollback, setAutopilot } from '../src/work.ts'
import { traceRefusal, type TraceLine } from './spock.ts'

const STEP = 30

// The played model's `F`, in this order.
const PLAYED = FEATURE_IDS.slice(0, 2)
const TOP = ROLLOUT_STEPS.length - 1

const atom = (id: string): string => `f_${id.replaceAll('-', '_')}`

const accepted = (action: Action): Game | null => (Result.isSuccess(action) ? action.success : null)

type Seen = Readonly<{ phase: string; target: number; rollout: number | null; adopted: boolean }>

const featureOf = (game: Game, id: FeatureId): Seen => {
  const phase = game.features[id]
  if (phase === undefined) return { phase: 'Absent', target: TOP, rollout: TOP, adopted: false }
  if (phase._tag === 'Awaiting')
    return { phase: 'Awaiting', target: TOP, rollout: TOP, adopted: false }
  const steps = ROLLOUT_STEPS as ReadonlyArray<number>
  const at = steps.indexOf(rolloutOf(phase))
  return {
    phase: 'Live',
    target: steps.indexOf(targetRolloutOf(phase)),
    rollout: at < 0 ? null : at,
    adopted: adoptionOf(phase) > 0,
  }
}

const observe = (game: Game): Record<string, unknown> => {
  const seen = PLAYED.map((id) => [atom(id), featureOf(game, id)] as const)
  const incident = activeIncident(game)
  return {
    phase: seen.map(([f, s]) => [f, s.phase]),
    target: seen.map(([f, s]) => [f, s.target]),
    rollout: seen.map(([f, s]) => [f, s.rollout]),
    adopted: seen.map(([f, s]) => [f, s.adopted]),
    last: game.services[0]!.lastDeploy.map(atom),
    incident:
      incident === null
        ? 'Quiet'
        : incident.kind === 'bad-deploy'
          ? incident.rollingBack
            ? 'RollingBack'
            : 'Bad'
          : 'Other',
  }
}

const actionsOf = (events: ReadonlyArray<StepEvent>): Array<TraceLine> =>
  events.flatMap((event): Array<TraceLine> => {
    switch (event._tag) {
      case 'IncidentResolved':
        return [{ action: 'resolve', args: [] }]
      case 'WorkFinished':
        return event.item.kind === 'feature'
          ? [{ action: 'build', args: [atom(event.item.ref)] }]
          : []
      case 'Deployed':
        return [{ action: 'deploy', args: [event.bad] }]
      // A bad deploy's incident is part of its `deploy`.
      case 'IncidentStarted':
        return event.incident.kind === 'bad-deploy' ? [] : [{ action: 'start_other', args: [] }]
      default:
        return []
    }
  })

// A Feature deployed in the Step starts from no adoption, even when a rollback in the same Step
// took it from Live.
const moved = (before: Game, after: Game, deployed: ReadonlySet<FeatureId>): Array<TraceLine> =>
  PLAYED.flatMap((id): Array<TraceLine> => {
    const was = featureOf(before, id)
    const now = featureOf(after, id)
    if (now.phase !== 'Live') return []
    const fresh = was.phase !== 'Live' || deployed.has(id)
    return [
      ...((fresh || !was.adopted) && now.adopted ? [{ action: 'adopt', args: [atom(id)] }] : []),
      ...(!fresh && was.rollout !== was.target && now.rollout === now.target
        ? [{ action: 'propagate', args: [atom(id)] }]
        : []),
    ]
  })

const setup = (seed: number): Game => {
  const base = setAutopilot(preseedGame(seed), false)
  const game: Game = {
    ...base,
    cash: 10_000_000,
    researched: [...base.researched, 'feature-flags', 'ci'],
    // A bad deploy now and then, so rollbacks happen.
    services: base.services.map((service) => ({ ...service, debt: 0.6 })),
  }
  return accepted(place(game, 'ff', 440, 800))!
}

const play = (seed: number, seen: Set<string>): Array<TraceLine> => {
  let game = setup(seed)
  const flags = game.nodes.find((node) => node.type === 'ff')!.id
  const lines: Array<TraceLine> = [{ state: observe(game) }]
  let random = seed
  const roll = (n: number): number => {
    const [value, next] = nextRandom(random)
    random = next
    return Math.floor(value * n)
  }
  const log = (next: Game | null, action: string, args: ReadonlyArray<unknown>) => {
    if (next === null) return
    game = next
    seen.add(action)
    lines.push({ action, args, state: observe(game) })
  }
  for (let at = 0; at < 150; at++) {
    const id = PLAYED[roll(PLAYED.length)]!
    const pick = roll(16)
    if (pick < 3) {
      const queued = accepted(queueFeature(game, id))
      if (queued) game = queued
    } else if (pick < 5) {
      const level = roll(ROLLOUT_STEPS.length)
      log(accepted(setRollout(game, flags, id, ROLLOUT_STEPS[level]!)), 'set_rollout', [
        atom(id),
        level,
      ])
    } else if (pick === 5) log(accepted(removeFeature(game, id)), 'remove', [atom(id)])
    else if (pick === 6) log(accepted(rollback(game)), 'roll_back', [])
    else if (pick === 7) log(forceIncident(game, solveFlow(game), 'instance'), 'start_other', [])
    else {
      const before = game
      const result = step(game, STEP)
      game = result.game
      const deployed = new Set(
        result.events.flatMap((event) => (event._tag === 'Deployed' ? event.features : [])),
      )
      const actions = [...actionsOf(result.events), ...moved(before, game, deployed)]
      for (const line of actions) seen.add(line.action!)
      if (actions.length === 0) lines.push({ state: observe(game) })
      else {
        lines.push(...actions.slice(0, -1))
        lines.push({ ...actions.at(-1)!, state: observe(game) })
      }
    }
  }
  return lines
}

test('Features ship, roll out and roll back as the feature model says', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 24; seed++)
    expect(traceRefusal('feature.spock', 'played', play(seed, seen))).toBeNull()
  expect([...seen].sort()).toEqual(
    [
      'adopt',
      'build',
      'deploy',
      'propagate',
      'remove',
      'resolve',
      'roll_back',
      'set_rollout',
      'start_other',
    ].sort(),
  )
})
