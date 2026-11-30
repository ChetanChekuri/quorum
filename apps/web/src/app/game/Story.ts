import type { View } from '@effect/ui'
import type { H } from '@effect/ui/html/Html'
import { css, cx } from '@quorum/styled-system/css'
import { clockOf } from '@quorum/simulation/calendar'
import type { CompanyStory } from '@quorum/simulation/story'
import type { StoryHour } from '@quorum/simulation/state'
import { EYEBROW, FIGURE, NESTED } from '@quorum/ui/game/bits'
import { clock, compact, money } from '@quorum/ui/game/format'
import { copy, type Messages } from '@/i18n/messages.ts'
import type { Message } from '@/game/message.ts'

type Content = View.Content<Message>

const ROW = css({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '3',
  paddingInline: '4',
  paddingBlock: '2.5',
  fontSize: 'type.12-5',
})

/* One grid for the whole table, so the number columns fit their widest cell in every row. */
const TABLE = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto auto minmax(0, 1fr)',
  columnGap: '3',
})

const GRID = css({
  display: 'grid',
  gridColumn: '1 / -1',
  gridTemplateColumns: 'subgrid',
  paddingInline: '4',
  paddingBlock: '2.5',
  fontSize: 'type.12-5',
  '& > :not(:first-child)': { textAlign: 'right' },
})

const section = (h: H<Message>, label: string, body: Content): Content =>
  h.div
    .class(css({ display: 'flex', width: '100%', flexDirection: 'column', gap: '2' }))
    .children(h.span.class(EYEBROW).children(label), body)

const facts = (h: H<Message>, rows: ReadonlyArray<readonly [string, string]>): Content =>
  h.div.class(cx(NESTED, css({ display: 'flex', flexDirection: 'column' }))).children(
    ...rows.map(([label, value]) =>
      h.div
        .key(label)
        .class(ROW)
        .children(
          h.span.class(css({ color: 'mutedForeground' })).children(label),
          h.span.class(FIGURE).children(value),
        ),
    ),
  )

const when = (t: Messages, time: number): string => {
  const { day, hour, minute } = clockOf(time)
  return t.dashboard.dayAt(
    day,
    `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  )
}

const hourText = (
  t: Messages,
  hour: StoryHour | null,
  text: (t: Messages, hour: StoryHour) => string,
): string => (hour === null ? t.story.none : text(t, hour))

/* What a Company went through, for a shutdown and for an Exit. */
export const storySection = (h: H<Message>, story: CompanyStory): Content => {
  const t = copy(h)
  const muted = css({ color: 'mutedForeground' })
  return h.div
    .class(css({ display: 'flex', width: '100%', flexDirection: 'column', gap: '4' }))
    .children(
      section(
        h,
        t.story.eras,
        h.div.class(cx(NESTED, TABLE)).children(
          h.div
            .class(cx(GRID, EYEBROW))
            .children(
              h.span.children(t.legacy.era),
              h.span.children(t.story.lasted),
              h.span.children(t.story.incidents),
              h.span.children(t.story.bottleneck),
            ),
          ...story.eras.map((era) =>
            h.div
              .key(`era-${era.stage}-${era.from}`)
              .class(GRID)
              .children(
                h.span.children(t.catalog.eras[era.stage]?.name ?? ''),
                h.span.class(cx(FIGURE, muted)).children(clock(era.until - era.from)),
                h.span.class(FIGURE).children(String(era.incidents)),
                h.span.children(
                  era.bottleneck === null
                    ? t.story.none
                    : t.catalog.components[era.bottleneck].name,
                ),
              ),
          ),
        ),
      ),
      section(
        h,
        t.story.moments,
        facts(h, [
          [t.story.incidentsSurvived, String(story.incidents)],
          [
            t.story.bestHour,
            hourText(t, story.best, (t, hour) =>
              t.story.earned(when(t, hour.at), money(hour.revenue)),
            ),
          ],
          [
            t.story.worstHour,
            hourText(t, story.worst, (t, hour) =>
              t.story.apdex(when(t, hour.at), hour.apdex.toFixed(2)),
            ),
          ],
          [
            t.story.worstIncident,
            story.incident === null
              ? t.story.none
              : t.story.usersLost(
                  t.catalog.incidents[story.incident.kind].name,
                  compact(story.incident.lostUsers),
                ),
          ],
          ...(story.outOfCashAt === null
            ? []
            : [[t.story.ranOutOfCash, when(t, story.outOfCashAt)] as const]),
        ]),
      ),
      section(
        h,
        t.story.decisions,
        facts(h, [
          [t.story.equityKept, `${Math.round(story.equity * 100)}%`],
          ...(story.bridge === 'none'
            ? []
            : [
                [
                  t.story.bridge,
                  story.bridge === 'taken' ? t.story.bridgeTaken : t.story.bridgeExpired,
                ] as const,
              ]),
          [t.story.research, String(story.research)],
          [t.story.engineers, String(story.engineers)],
          [t.story.services, String(story.services)],
          [t.story.features, String(story.features)],
          [t.story.runbooks, String(story.runbooks)],
        ]),
      ),
    )
}
