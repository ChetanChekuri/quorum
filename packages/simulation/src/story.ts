import { Schema } from 'effect'
import { CALENDAR_START, COMPONENT_IDS, COMPONENTS, type ComponentId } from './catalog.ts'
import { calendarMinute } from './calendar.ts'
import type { Ledger } from './ledger.ts'
import { isDown } from './lookups.ts'
import {
  ComponentId as ComponentIdSchema,
  StoryHour,
  StoryIncident,
  type Game,
  type Sample,
  type Story,
} from './state.ts'

/* The Company story: what the game remembers about a Company so the player can look back on it
   at a shutdown or an Exit. It only records; nothing in the Simulation reads it. */

const HOUR = 60

const hourStart = (time: number): number =>
  Math.floor(calendarMinute(time) / HOUR) * HOUR - CALENDAR_START

type Hour = Story['hour']

const closed = (hour: Hour): StoryHour | null =>
  hour.seconds > 0 && hour.demand > 0
    ? {
        at: hour.at,
        stage: hour.stage,
        revenue: hour.revenue,
        apdex: hour.apdex / hour.seconds,
        users: hour.users,
      }
    : null

const better = (best: StoryHour | null, hour: StoryHour | null): StoryHour | null =>
  hour !== null && hour.revenue > 0 && (best === null || hour.revenue > best.revenue) ? hour : best

const worse = (worst: StoryHour | null, hour: StoryHour | null): StoryHour | null =>
  hour !== null && (worst === null || hour.apdex < worst.apdex) ? hour : worst

const hottest = (game: Game, ledger: Ledger): readonly [ComponentId, number] | null => {
  let found: readonly [ComponentId, number] | null = null
  for (const node of game.nodes) {
    if (!COMPONENTS[node.type].limiting || isDown(node)) continue
    const utilization = ledger.nodes[node.id]?.utilization ?? 0
    if (utilization > 0 && (found === null || utilization > found[1]))
      found = [node.type, utilization]
  }
  return found
}

/* Folds one step into the story. `before` is the Game the step started from and `after` the
   Game it produced; `sample` is the step's Dashboard sample. */
export const advanceStory = (before: Game, after: Game, ledger: Ledger, sample: Sample): Game => {
  if (after.sandbox) return after
  let story = after.story
  const last = story.eras.at(-1)
  if (last === undefined || last.stage !== after.stage)
    story = {
      ...story,
      seen: last === undefined ? before.postmortemSeq : story.seen,
      eras: [
        ...story.eras,
        { stage: after.stage, from: Math.min(after.stageAt, after.time), incidents: 0, heat: {} },
      ],
    }
  if (after.postmortemSeq > story.seen) {
    const ended = after.postmortems.filter((postmortem) => postmortem.id > story.seen)
    let incident = story.incident
    for (const postmortem of ended) {
      if (
        incident === null ||
        postmortem.lostUsers > incident.lostUsers ||
        (postmortem.lostUsers === incident.lostUsers &&
          postmortem.lostRevenue > incident.lostRevenue)
      )
        incident = {
          kind: postmortem.kind,
          stage: after.stage,
          endedAt: postmortem.endedAt,
          duration: postmortem.duration,
          lostUsers: postmortem.lostUsers,
          lostRevenue: postmortem.lostRevenue,
        }
    }
    const count = after.postmortemSeq - story.seen
    story = {
      ...story,
      seen: after.postmortemSeq,
      incident,
      eras: story.eras.map((era, index) =>
        index === story.eras.length - 1 ? { ...era, incidents: era.incidents + count } : era,
      ),
    }
  }
  const crossed = Math.floor(after.time) - Math.floor(before.time)
  if (crossed > 0) {
    const hot = hottest(before, ledger)
    const at = hourStart(before.time)
    const open = story.hour.seconds > 0 && story.hour.at !== at ? closed(story.hour) : null
    const hour: Hour =
      story.hour.seconds > 0 && story.hour.at === at
        ? story.hour
        : { at, stage: before.stage, seconds: 0, revenue: 0, apdex: 0, demand: 0, users: 0 }
    story = {
      ...story,
      best: better(story.best, open),
      worst: worse(story.worst, open),
      hour: {
        ...hour,
        seconds: hour.seconds + crossed,
        revenue: hour.revenue + sample.revenue * crossed,
        apdex: hour.apdex + sample.apdex * crossed,
        demand: hour.demand + sample.demand * crossed,
        users: Math.max(hour.users, sample.users),
      },
      eras:
        hot === null
          ? story.eras
          : story.eras.map((era, index) =>
              index === story.eras.length - 1
                ? {
                    ...era,
                    heat: { ...era.heat, [hot[0]]: (era.heat[hot[0]] ?? 0) + hot[1] * crossed },
                  }
                : era,
            ),
    }
  }
  if (before.bridge._tag === 'Offered' && after.bridge._tag === 'Taken')
    story = { ...story, outOfCashAt: after.time }
  return story === after.story ? after : { ...after, story }
}

/* The step that ran the Company out of Cash: the bridge expired and Nodes shut down. */
export const ranOutOfCash = (before: Game, after: Game): boolean =>
  before.story.outOfCashAt === null && after.story.outOfCashAt !== null

export const StoryEra = Schema.Struct({
  stage: Schema.Finite,
  from: Schema.Finite,
  until: Schema.Finite,
  incidents: Schema.Finite,
  bottleneck: Schema.NullOr(ComponentIdSchema),
})
export type StoryEra = typeof StoryEra.Type

export const CompanyStory = Schema.Struct({
  incidents: Schema.Finite,
  runbooks: Schema.Finite,
  eras: Schema.Array(StoryEra),
  best: Schema.NullOr(StoryHour),
  worst: Schema.NullOr(StoryHour),
  incident: Schema.NullOr(StoryIncident),
  outOfCashAt: Schema.NullOr(Schema.Finite),
  equity: Schema.Finite,
  bridge: Schema.Literals(['none', 'taken', 'expired']),
  research: Schema.Finite,
  engineers: Schema.Finite,
  services: Schema.Finite,
  features: Schema.Finite,
})
export type CompanyStory = typeof CompanyStory.Type

const bottleneckOf = (heat: Readonly<Record<string, number>>): ComponentId | null => {
  let found: ComponentId | null = null
  for (const id of COMPONENT_IDS) {
    const value = heat[id] ?? 0
    if (value > 0 && (found === null || value > (heat[found] ?? 0))) found = id
  }
  return found
}

/* The story as the player reads it, from the Game as it is now. */
export const storyOf = (game: Game): CompanyStory => {
  const { story } = game
  const open = closed(story.hour)
  return {
    incidents: game.postmortemSeq,
    runbooks: game.runbooks.length,
    eras: story.eras.map((era, index) => ({
      stage: era.stage,
      from: era.from,
      until: story.eras[index + 1]?.from ?? game.time,
      incidents: era.incidents,
      bottleneck: bottleneckOf(era.heat),
    })),
    best: better(story.best, open),
    worst: worse(story.worst, open),
    incident: story.incident,
    outOfCashAt: story.outOfCashAt,
    equity: game.equity,
    bridge:
      game.bridge._tag !== 'Taken' ? 'none' : story.outOfCashAt === null ? 'taken' : 'expired',
    research: game.researched.length,
    engineers: game.engineers.length,
    services: game.services.length,
    features: Object.values(game.features).filter((phase) => phase._tag === 'Live').length,
  }
}
