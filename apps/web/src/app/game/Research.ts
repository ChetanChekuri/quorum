import type { View } from '@effect/ui'
import { Mount } from '@effect/ui'
import type { H } from '@effect/ui/html/Html'
import { css, cx } from '@quorum/styled-system/css'
import { Effect, Option, Queue, Stream } from 'effect'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleHelp,
  Coins,
  Lock,
  Pause,
  Search,
  TriangleAlert,
  X,
  Zap,
  type IconNode,
} from 'lucide'
import {
  GLOSSARY,
  COMPONENTS,
  LEVER_REFUND,
  MAX_LEVER_STEP,
  MAX_STUDIES,
  RESEARCH,
  isLeverKind,
  leverDh,
  leverGrowthTotal,
  researchList,
  type InsightPool,
  type LeverKind,
  type ResearchDef,
  type ResearchId,
  type ResearchTrack,
} from '@quorum/simulation/catalog'
import { mixOf } from '@quorum/simulation/features'
import { unsampledOf, type Ledger } from '@quorum/simulation/ledger'
import { has, missingPrerequisites, needs, researchReady } from '@quorum/simulation/lookups'
import type { Game, TeamKind } from '@quorum/simulation/state'
import {
  boostOf,
  capOf,
  limitingPool,
  studySeconds,
  studySpeed,
  studyStall,
  progressOf as studyProgressOf,
  type StudyStall,
} from '@quorum/simulation/studies'
import { currentStudy, studyList } from '@quorum/simulation/study-machine'
import { BY_RESEARCH } from '@quorum/simulation/term-links'
import { leverRefusal, leverRemoveRefusal } from '@quorum/simulation/work'
import { glossaryUrl } from '@/platform/analytics.ts'
import { compact, sharePercent } from '@quorum/ui/game/format'
import { POOL_ICONS, POOL_ORDER, poolColor, recipeOf } from '@quorum/ui/game/pools'
import { COMPONENT_ICONS } from '@quorum/ui/game/component-icons'
import { EYEBROW, FIGURE, FLOAT, toneText, type Tone } from '@quorum/ui/game/bits'
import { STACK_LOGOS } from '@quorum/ui/game/icons'
import { LOOKS, TRACK_GROUPS, TRACK_ICONS, colorOf } from '@quorum/ui/game/research-marks'
import { eraName } from '@quorum/ui/game/research-layouts'
import {
  areaOrder,
  areaTracks,
  chainEdges,
  chainOf,
  researchAreas,
  researchLinks,
  type Areas,
  type Link,
} from '@quorum/ui/game/research-areas'
import { isPhone } from '@/game/viewport.ts'
import { Message } from '../../game/message.ts'
import { ledgerOf, type Model } from '../../game/model.ts'
import {
  ResearchMessage,
  SHEET_DEFAULT_WIDTH_PX,
  SHEET_MAX_WIDTH_PX,
  SHEET_MIN_WIDTH_PX,
  SIDE_DEFAULT_WIDTH_PX,
  SIDE_MAX_WIDTH_PX,
  SIDE_MIN_WIDTH_PX,
  STUDY_QUEUE,
  queueIndex,
  speedFactorOf,
} from '../../game/research.ts'
import { stallNeedIn, stallReasonIn } from '../../i18n/format.ts'
import { copy, insightName, localeOf, localized, type Messages } from '../../i18n/messages.ts'
import { refusalIn } from '../../i18n/refusal.ts'
import { badge, type BadgeVariant } from '../ui/badge.ts'
import { buttonClass, type ButtonSize, type ButtonVariant } from '../ui/button-styles.ts'
import { icon } from '../ui/icon.ts'
import { groupBadge } from './inspector/shared.ts'

/* The view content and children these helpers pass around. */
type Content = View.Content<Message>
type Child = View.Input<Message>
type Label = View.Content<Message> | string | false | null | undefined

/* The button `@quorum/ui/primitives/button` drew, hand-written for Effect UI
   the same way Hud.ts writes it. */
const button = (
  h: H<Message>,
  config: Readonly<{
    onClick?: Message
    isDisabled?: boolean
    type?: 'button' | 'submit' | 'reset'
    variant?: ButtonVariant
    size?: ButtonSize
    className?: string
    key?: string
    attributes?: Readonly<Record<string, string | undefined>>
  }>,
  label: Label | ReadonlyArray<Label>,
): Content => {
  const root = config.key === undefined ? h.button : h.button.key(config.key)
  const base = root
    .attr('type', config.type ?? 'button')
    .attr('tabindex', '0')
    .attr('aria-disabled', config.isDisabled ? 'true' : undefined)
    .attr('data-disabled', config.isDisabled ? '' : undefined)
    .class(buttonClass(config.variant, config.size), config.className)
    .attr('data-slot', 'button')
    .attrs(config.attributes ?? {})
  const clickable =
    config.onClick !== undefined && config.isDisabled !== true
      ? base.on('click', () => config.onClick)
      : base
  const inputs: ReadonlyArray<View.Input<Message>> = Array.isArray(label) ? label : [label]
  return clickable.children(...inputs)
}

/* The meter `@quorum/ui/game/bits` drew, hand-written for Effect UI. */
const meter = (h: H<Message>, share: number, fill: string): Content =>
  h.div
    .class(
      css({
        height: '1.5',
        overflow: 'hidden',
        borderRadius: 'full',
        backgroundColor: 'well',
        boxShadow: 'well',
      }),
    )
    .children(
      h.div
        .class(
          cx(
            css({
              height: '100%',
              width: '100%',
              borderRadius: 'full',
              transitionProperty: 'transform',
              transitionDuration: 'slow',
              transitionTimingFunction: 'linear',
            }),
            fill,
          ),
        )
        .style({
          transform: `translateX(${(Math.max(0, Math.min(1, share)) - 1) * 100}%)`,
        })
        .children(),
    )

/* The Insight cost chip `@quorum/ui/game/bits` drew, hand-written for Effect UI. */
const insightChip = (
  h: H<Message>,
  pool: InsightPool,
  figure: string,
  grey: boolean,
  tone: Tone,
  name: string,
): Content =>
  h.span
    .attr('title', `${name} ${figure}`)
    .attr('aria-label', `${name} ${figure}`)
    .class(
      cx(
        FIGURE,
        css({
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.75',
          whiteSpace: 'nowrap',
        }),
      ),
    )
    .children(
      h.span
        .class(
          css({
            display: 'inline-flex',
          }),
        )
        .style({ color: grey ? 'var(--muted-foreground)' : poolColor(pool) })
        .children(
          icon(
            h,
            POOL_ICONS[pool],
            css({
              width: '3',
              height: '3',
              flexShrink: '0',
            }),
          ),
        ),
      h.span
        .attr('aria-hidden', 'true')
        .class(
          grey
            ? css({
                color: 'mutedForeground',
              })
            : tone === 'plain'
              ? ''
              : toneText(tone),
        )
        .children(figure),
    )

/* The research mark `@quorum/ui/game/research-marks` drew, hand-written for
   Effect UI on the ported group badge. */
const researchMark = (
  entry: ResearchDef,
  size: 'sm' | 'md' | 'lg',
  muted: boolean,
  h: H<Message>,
): Content => {
  const look = LOOKS[entry.id]
  const mark =
    'component' in look
      ? groupBadge(
          COMPONENTS[look.component].group,
          COMPONENT_ICONS[look.component],
          size === 'lg'
            ? css({
                width: '11',
                height: '11',
              })
            : size === 'md'
              ? css({
                  width: '8',
                  height: '8',
                })
              : css({
                  width: '7',
                  height: '7',
                }),
          h,
          muted,
        )
      : groupBadge(
          look.group,
          'glyph' in look
            ? look.glyph
            : { path: 'logo' in look ? STACK_LOGOS[look.logo].path : look.brand.path },
          size === 'lg'
            ? css({
                width: '11',
                height: '11',
              })
            : size === 'md'
              ? css({
                  width: '8',
                  height: '8',
                })
              : css({
                  width: '7',
                  height: '7',
                }),
          h,
          muted,
          colorOf(look),
        )
  return h.span
    .class(
      cx(
        css({
          display: 'grid',
          flexShrink: '0',
          placeItems: 'center',
        }),
        size === 'lg'
          ? css({
              width: '12',
              height: '12',
            })
          : css({
              width: '8',
              height: '8',
            }),
      ),
    )
    .children(mark)
}

const followUps = (id: ResearchId): ReadonlyArray<ResearchDef> =>
  researchList.filter((entry) => entry.requires.includes(id))

type State = 'owned' | 'buy' | 'saving' | 'locked'

const stateOf = (game: Game, entry: ResearchDef): State =>
  has(game, entry.id)
    ? 'owned'
    : studyList(game.studies).some((item) => item.id === entry.id)
      ? 'saving'
      : !researchReady(game, entry.id)
        ? 'locked'
        : 'buy'

const focusOf = (model: Model): ResearchDef => {
  const game = model.board.game
  if (model.board.research.focus) return RESEARCH[model.board.research.focus]
  const action = game.openActions.find((id) => !has(game, id))
  if (action) return RESEARCH[action]
  const ready = researchList
    .filter((entry) => researchReady(game, entry.id) && !has(game, entry.id))
    .toSorted((a, b) => a.cost - b.cost)
  return ready[0] ?? researchList[0] ?? RESEARCH.stripe
}

const duration = (t: Messages, game: Game, ledger: Ledger, entry: ResearchDef): string => {
  const seconds = studySeconds(entry.id) / studySpeed(game, ledger, entry.id)
  return seconds < 90 ? t.units.s(Math.round(seconds)) : t.units.min(Math.round(seconds / 60))
}

const pausedEffect = (t: Messages, kind: TeamKind): string | null => {
  switch (kind) {
    case 'sre':
      return t.team.pagerOff
    case 'data':
      return t.team.dataOff
    case 'platform':
      return t.team.platformOff
    case 'security':
      return t.team.securityOff
    default:
      return null
  }
}

const stepMeter = (step: number, h: H<Message>): Content =>
  h.span
    .class(
      css({
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.75',
      }),
    )
    .attr('aria-hidden', 'true')
    .attr('title', `${step} of ${MAX_LEVER_STEP}`)
    .children(
      ...Array.from({ length: MAX_LEVER_STEP }, (_, index) =>
        h.span
          .key(String(index))
          .class(
            cx(
              css({
                height: '1.5',
                width: '3',
                borderRadius: 'full',
              }),
              index < step
                ? css({
                    backgroundColor: 'color-mix(in oklab, var(--foreground) 70%, transparent)',
                  })
                : css({
                    backgroundColor: 'color-mix(in oklab, var(--foreground) 15%, transparent)',
                  }),
            ),
          )
          .children(),
      ),
    )

const leverRow = (
  game: Game,
  ledger: Ledger,
  pool: InsightPool,
  draw: number,
  blocked: boolean,
  h: H<Message>,
): Child => {
  if (game.fixedMix || !isLeverKind(pool)) return undefined
  const t = copy(h)
  const kind = pool as LeverKind
  const step = game.levers[kind] ?? 0
  const share = mixOf(game)[kind] ?? 0
  const next = step + 1
  const last = step >= MAX_LEVER_STEP
  const buildRefusal = leverRefusal(game, kind)
  const removeRefusal = leverRemoveRefusal(game, kind)
  if (!blocked && step <= 0 && buildRefusal !== null) return undefined
  const nextShare = last
    ? share
    : (mixOf({ ...game, levers: { ...game.levers, [kind]: next } })[kind] ?? 0)
  const growth = Math.round((1 - leverGrowthTotal(step)) * 100)
  const nextGrowth = Math.round((1 - leverGrowthTotal(next)) * 100)
  const name = t.catalog.pools[kind].label
  const title = blocked
    ? t.levers.titleLow(name)
    : step <= 0
      ? t.levers.titleRaise(name)
      : t.levers.titleFaster(name)
  const reason = blocked
    ? t.levers.low(name, compact(ledger.insight[pool]), compact(draw))
    : step <= 0
      ? t.levers.raise(name)
      : t.levers.faster(name, sharePercent(share))
  const buildable = !last && buildRefusal === null
  const note = last
    ? t.levers.cost(growth)
    : buildRefusal !== null
      ? refusalIn(t, buildRefusal)
      : t.levers.reaches(sharePercent(nextShare), nextGrowth)
  return h.div
    .key(`${pool}-lever`)
    .class(
      css({
        marginBlock: '1.5',
        borderRadius: 'lg',
        backgroundColor: 'well',
        paddingInline: '2.5',
        paddingBlock: '2',
        boxShadow: 'well',
      }),
    )
    .children(
      h.div
        .class(
          css({
            display: 'flex',
            alignItems: 'flex-start',
            gap: '2',
          }),
        )
        .children(
          h.p
            .class(
              cx(
                css({
                  minWidth: '0',
                  flex: '1 1 0%',
                  fontSize: 'type.12-5',
                  lineHeight: 'snug',
                  fontWeight: 'semibold',
                }),
                blocked
                  ? css({
                      color: 'warn',
                    })
                  : css({
                      color: 'foreground',
                    }),
              ),
            )
            .children(title),
          h.div
            .class(
              css({
                display: 'flex',
                flexShrink: '0',
                alignItems: 'center',
                gap: '1.5',
                whiteSpace: 'nowrap',
              }),
            )
            .children(
              stepMeter(step, h),
              h.span
                .class(
                  css({
                    fontSize: 'type.10-5',
                    color: 'mutedForeground',
                  }),
                )
                .children(t.levers.count(step, MAX_LEVER_STEP)),
            ),
        ),
      h.p
        .class(
          css({
            marginTop: '1.5',
            fontSize: 'type.12',
            lineHeight: 'snug',
            color: 'color-mix(in oklab, var(--foreground) 85%, transparent)',
          }),
        )
        .children(reason),
      h.p
        .class(
          cx(
            css({
              marginTop: '1',
              fontSize: 'type.11',
              lineHeight: 'snug',
            }),
            buildable || last
              ? css({
                  color: 'mutedForeground',
                })
              : css({
                  color: 'warn',
                }),
          ),
        )
        .children(note),
      h.div
        .class(
          css({
            marginTop: '2',
            display: 'flex',
            alignItems: 'center',
            gap: '1.5',
          }),
        )
        .children(
          last
            ? undefined
            : button(
                h,
                {
                  onClick: Message.ResearchChanged({
                    message: ResearchMessage.LeverBuilt({ kind }),
                  }),
                  isDisabled: buildRefusal !== null,
                  size: 'sm',
                  variant: 'outline',
                  className: css({
                    minWidth: '0',
                    flex: '1 1 0%',
                    fontSize: 'type.12',
                  }),
                  attributes: {
                    title:
                      buildRefusal === null
                        ? t.levers.buildStep(next, compact(leverDh(next)))
                        : refusalIn(t, buildRefusal),
                  },
                },
                game.sandbox
                  ? t.levers.setStep(next)
                  : t.levers.buildStep(next, compact(leverDh(next))),
              ),
          step <= 0
            ? undefined
            : button(
                h,
                {
                  onClick: Message.ResearchChanged({
                    message: ResearchMessage.LeverRemoved({ kind }),
                  }),
                  isDisabled: removeRefusal !== null,
                  size: 'sm',
                  variant: 'ghost',
                  className: css({
                    flexShrink: '0',
                    color: 'mutedForeground',
                  }),
                  attributes: {
                    'aria-label': t.levers.takeOff,
                    title:
                      removeRefusal === null
                        ? t.levers.remove(compact(leverDh(step) * LEVER_REFUND))
                        : refusalIn(t, removeRefusal),
                  },
                },
                t.levers.removeStep,
              ),
        ),
    )
}

const costRows = (game: Game, ledger: Ledger, entry: ResearchDef, h: H<Message>): Content => {
  const t = copy(h)

  const running = currentStudy(game.studies)?.id === entry.id
  const limit = running ? limitingPool(game) : null
  const stalled = running ? studyStall(game, ledger, entry.id) : null
  const speed = stalled ? 1 : studySpeed(game, ledger, entry.id)
  return h.section
    .key('cost')
    .class(
      css({
        borderBottomWidth: '1px',
        borderBottomStyle: 'solid',
        borderColor: 'hairline',
        paddingInline: '5',
        paddingBlock: '4',
        '&:last-child': {
          borderBottomWidth: '0px',
        },
      }),
    )
    .children(
      h.div
        .class(
          css({
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '3',
          }),
        )
        .children(
          h.span.class(EYEBROW).children(t.research.costLabel),
          h.span
            .class(
              css({
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '0.5',
              }),
            )
            .children(
              h.span
                .class(
                  css({
                    fontSize: 'type.11-5',
                    color: 'mutedForeground',
                  }),
                )
                .children(duration(t, game, ledger, entry)),
              speed > 1
                ? h.span
                    .class(
                      css({
                        fontSize: 'type.10-5',
                        color: 'ok',
                      }),
                    )
                    .attr('title', t.research.studySpeedTitle)
                    .children(t.research.speed(speedFactorOf(speed)))
                : undefined,
            ),
        ),
      h.div
        .class(
          cx(
            FIGURE,
            css({
              marginTop: '2',
              display: 'flex',
              flexDirection: 'column',
              '& > :not(:last-child)': {
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                borderColor: 'hairline',
              },
            }),
          ),
        )
        .children(
          ...recipeOf(entry.id, game.discounts).flatMap(([pool, cost]) => [
            h.div
              .key(pool)
              .class(
                css({
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3',
                  paddingBlock: '1.5',
                  fontSize: 'type.12',
                }),
              )
              .children(
                insightChip(h, pool, compact(cost), false, 'plain', insightName(t, pool)),
                h.span
                  .class(
                    cx(
                      css({
                        marginLeft: 'auto',
                      }),
                      game.pools[pool] < cost
                        ? css({
                            color: 'warn',
                          })
                        : css({
                            color: 'mutedForeground',
                          }),
                    ),
                  )
                  .children(t.research.held(compact(game.pools[pool]))),
                h.span
                  .class(
                    cx(
                      css({
                        width: '60px',
                        textAlign: 'right',
                      }),
                      ledger.insight[pool] > 0
                        ? css({
                            color: 'ok',
                          })
                        : css({
                            color: 'warn',
                          }),
                      pool === limit
                        ? css({
                            fontWeight: 'semibold',
                          })
                        : '',
                    ),
                  )
                  .children(t.research.s(ledger.insight[pool].toFixed(1))),
              ),
            leverRow(
              game,
              ledger,
              pool,
              cost / (studySeconds(entry.id) / studySpeed(game, ledger, entry.id)),
              pool === limit,
              h,
            ),
          ]),
        ),
    )
}

const gapOf = (
  t: Messages,
  stall: StudyStall,
): Readonly<{ share: number; label: string }> | null => {
  switch (stall._tag) {
    case 'Shape': {
      if (stall.shape === 'replica')
        return { share: stall.current, label: t.research.gapReplica(stall.current) }
      if (stall.shape === 'connections')
        return {
          share: stall.value > 0 ? stall.current / (stall.value + 1) : 0,
          label: t.research.gapConnections(stall.current, stall.value),
        }
      const share = stall.value > 0 ? stall.current / stall.value : 0
      return {
        share,
        label:
          stall.shape === 'backlog'
            ? t.research.gapSeconds(stall.current, stall.value)
            : t.research.gapShare(stall.current, stall.value),
      }
    }
    case 'Breadth':
      return {
        share: stall.target > 0 ? stall.current / stall.target : 0,
        label:
          stall.unit === 'regions'
            ? t.research.gapRegions(stall.current, stall.target)
            : t.research.gapComponents(stall.current, stall.target),
      }
    case 'Pool':
      return null
  }
}

const requirement = (
  t: Messages,
  stall: StudyStall,
  first: string | null,
  consequence: string | null,
  h: H<Message>,
): Content => {
  const gap = gapOf(t, stall)
  return h.section
    .class(
      css({
        flexShrink: '0',
        borderBottomWidth: '1px',
        borderBottomStyle: 'solid',
        borderColor: 'hairline',
        backgroundColor: 'warnSoft',
        paddingInline: '5',
        paddingBlock: '4',
      }),
    )
    .children(
      h.div
        .class(
          css({
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '3',
          }),
        )
        .children(
          h.span
            .class(
              css({
                fontFamily: 'mono',
                fontSize: 'type.10-5',
                fontWeight: 'medium',
                letterSpacing: 'eyebrow',
                color: 'warn',
                textTransform: 'uppercase',
              }),
            )
            .children(t.research.requirement),
          gap === null
            ? undefined
            : h.span
                .class(
                  cx(
                    FIGURE,
                    css({
                      fontSize: 'type.11-5',
                      fontWeight: 'semibold',
                      color: 'warn',
                    }),
                  ),
                )
                .children(gap.label),
        ),
      h.p
        .class(
          css({
            marginTop: '1.5',
            fontSize: 'type.12-5',
            lineHeight: 'snug',
            fontWeight: 'semibold',
            color: 'warn',
          }),
        )
        .children(
          first === null
            ? t.research.cannotRun(stallNeedIn(t, stall))
            : t.research.firstCannotRun(first, stallNeedIn(t, stall)),
        ),
      gap === null
        ? undefined
        : h.div
            .class(
              css({
                marginTop: '2.5',
              }),
            )
            .children(meter(h, gap.share, css({ backgroundColor: 'warn' }))),
      consequence === null
        ? undefined
        : h.p
            .class(
              css({
                marginTop: '2',
                fontSize: 'type.11-5',
                lineHeight: 'snug',
                color: 'warn',
                opacity: 0.8,
              }),
            )
            .children(consequence),
    )
}

const fullNotice = (max: number, t: Messages, h: H<Message>): Content =>
  h.div
    .class(
      css({
        display: 'flex',
        alignItems: 'flex-start',
        gap: '2',
        marginInline: '5',
        marginTop: '3',
        borderRadius: 'lg',
        backgroundColor: 'warnSoft',
        paddingInline: '2.5',
        paddingBlock: '2',
        fontSize: 'type.11-5',
        fontWeight: 'medium',
        lineHeight: 'snug',
        color: 'warn',
      }),
    )
    .children(
      icon(
        h,
        TriangleAlert,
        css({
          marginTop: '0.5',
          width: '3.5',
          height: '3.5',
          flexShrink: '0',
        }),
      ),
      h.span.children(t.research.queueFullHelp(max)),
    )

const linkSection = (
  label: string,
  entries: ReadonlyArray<ResearchDef>,
  game: Game,
  h: H<Message>,
): Child =>
  entries.length === 0
    ? undefined
    : h.section
        .class(
          css({
            borderBottomWidth: '1px',
            borderBottomStyle: 'solid',
            borderColor: 'hairline',
            paddingInline: '5',
            paddingBlock: '4',
            '&:last-child': {
              borderBottomWidth: '0px',
            },
          }),
        )
        .children(
          h.span.class(EYEBROW).children(label),
          h.div
            .class(
              css({
                marginInline: '-0.5rem',
                marginTop: '2',
                display: 'flex',
                flexDirection: 'column',
              }),
            )
            .children(entries.map((entry) => linkRow(game, entry, h))),
        )

const scaleOf = (model: Model): number => (model.prefs.text === 'large' ? 1.5 : 1)

type LazyView = Readonly<{ args: ReadonlyArray<unknown>; view: Content }>

/* The keyed lazy memo Dashboard.ts uses for views rebuilt from the same args. */
const keyedLazy = (): (<A extends ReadonlyArray<unknown>>(
  key: string,
  view: (...args: A) => Content,
  args: A,
) => Content) => {
  const kept = new Map<string, LazyView>()
  return (key, view, args) => {
    const last = kept.get(key)
    if (
      last !== undefined &&
      last.args.length === args.length &&
      last.args.every((value, index) => value === args[index])
    )
      return last.view
    const built = view(...args)
    kept.set(key, { args, view: built })
    return built
  }
}

const lazyNode = keyedLazy()
let keptMarks: Readonly<{
  layout: Areas
  key: string
  focus: ResearchId
  h: H<Message>
  view: Content
}> | null = null

const NONE: ReadonlySet<ResearchId> = new Set()
let lastFound: Readonly<{ t: Messages; words: string; ids: ReadonlySet<ResearchId> }> | null = null

/* The items a search finds: by name, by effect, or by track. */
const foundIn = (t: Messages, query: string): ReadonlySet<ResearchId> => {
  const words = query.trim().toLocaleLowerCase()
  if (words.length < 2) return NONE
  if (lastFound?.t === t && lastFound.words === words) return lastFound.ids
  const ids = new Set(
    researchList
      .filter((entry) => {
        const text = t.catalog.research[entry.id]
        return [text.name, text.blurb, t.catalog.researchTracks[entry.track].label].some((part) =>
          part.toLocaleLowerCase().includes(words),
        )
      })
      .map((entry) => entry.id),
  )
  lastFound = { t, words, ids }
  return ids
}

const isFar = (game: Game, entry: ResearchDef, state: State): boolean =>
  entry.era > game.stage + 1 && state === 'locked'

/* An item is its icon with its name under it. */
const NODE = css({
  position: 'absolute',
  zIndex: '3',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '0.5',
  borderRadius: 'lg',
  paddingInline: '1',
  paddingBlock: '2',
  textAlign: 'center',
})
const NODE_LIVE = css({
  cursor: 'pointer',
  _hover: { backgroundColor: 'color-mix(in oklab, var(--foreground) 4%, transparent)' },
  '&[data-lit]': {
    backgroundColor: 'color-mix(in oklab, var(--primary-strong) 7.000000000000001%, transparent)',
  },
  '&[aria-pressed="true"]': {
    backgroundColor: 'color-mix(in oklab, var(--foreground) 9%, transparent)',
  },
})
const FOUND = css({
  borderRadius: 'sm',
  backgroundColor: 'color-mix(in oklab, var(--warn) 22%, transparent)',
  boxShadow: '0 0 0 2px color-mix(in oklab, var(--warn) 22%, transparent)',
})
const ONE_LINE = css({
  minWidth: '0',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})
const PIP = css({
  position: 'absolute',
  top: '-1',
  right: '-1',
  display: 'grid',
  width: '3.5',
  height: '3.5',
  placeItems: 'center',
  borderRadius: 'full',
  boxShadow: '0 0 0 2px var(--canvas)',
})
/* Fog of war: an item not researched yet shows a faded icon, clearer once it can be studied. A
   hovered or pressed item shows its icon whole. */
const FOG = css({
  transitionProperty: 'opacity',
  transitionDuration: 'fast',
  transitionTimingFunction: 'out',
  '[data-research]:hover &, [data-research][aria-pressed="true"] &, [data-research]:focus-visible &':
    { opacity: 1 },
})
const FOG_NEAR = css({ opacity: 0.55 })
const FOG_FAR = css({ opacity: 0.35 })

/* One item on the canvas: its icon, with its name under it. A Study lifts the fog from its icon,
   from the bottom up, as it runs. */
const nodeView = (
  entry: ResearchDef,
  left: number,
  top: number,
  width: number,
  state: State,
  far: boolean,
  focused: boolean,
  lit: boolean,
  found: boolean,
  dim: boolean,
  open: boolean,
  share: number,
  h: H<Message>,
): Content => {
  const t = copy(h)
  const grey = state === 'locked'
  const body: ReadonlyArray<Child> = [
    h.span.class(css({ position: 'relative', display: 'grid', flexShrink: '0' })).children(
      h.span
        .class(
          cx(
            css({ display: 'grid', gridArea: '1 / 1' }),
            state === 'owned' ? '' : cx(FOG, grey ? FOG_FAR : FOG_NEAR),
          ),
        )
        .children(researchMark(entry, 'md', grey || state === 'saving', h)),
      state === 'saving'
        ? h.span
            .attr('data-study-share', String(Math.round(share * 100)))
            .class(
              css({
                display: 'grid',
                gridArea: '1 / 1',
                transitionProperty: 'clip-path',
                transitionDuration: 'slow',
                transitionTimingFunction: 'linear',
              }),
            )
            .style({ clipPath: `inset(${Math.round((1 - share) * 100)}% 0 0 0)` })
            .children(researchMark(entry, 'md', false, h))
        : undefined,
      state === 'owned'
        ? h.span
            .attr('data-researched', '')
            .class(cx(PIP, css({ backgroundColor: 'ok', color: 'white' })))
            .children(icon(h, Check, css({ width: '2.5', height: '2.5', strokeWidth: '4' })))
        : open
          ? h.span
              .class(cx(PIP, css({ backgroundColor: 'canvas', color: 'warn' })))
              .children(icon(h, TriangleAlert, css({ width: '3', height: '3' })))
          : undefined,
    ),
    h.span
      .class(
        cx(
          css({
            maxWidth: '100%',
            fontSize: 'type.11-5',
            lineHeight: '1.25',
            fontWeight: 'medium',
            lineClamp: 2,
            overflowWrap: 'anywhere',
          }),
          grey ? css({ color: 'mutedForeground' }) : '',
          found ? FOUND : '',
        ),
      )
      .children(t.catalog.research[entry.id].name),
  ]
  const style = {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
  }
  const shape = cx(NODE, far || dim ? css({ opacity: 0.4 }) : '')
  return far
    ? h.div
        .key(entry.id)
        .attr('data-research', entry.id)
        .attr('aria-disabled', 'true')
        .style(style)
        .class(shape)
        .children(...body)
    : h.button
        .key(entry.id)
        .attr('type', 'button')
        .attr('data-research', entry.id)
        .attr('data-lit', lit ? '' : undefined)
        .attr('aria-pressed', focused ? 'true' : 'false')
        .on('click', () =>
          Message.ResearchChanged({
            message: focused
              ? ResearchMessage.Unfocused()
              : ResearchMessage.Focused({ id: entry.id }),
          }),
        )
        .on('dblclick', () =>
          Message.ResearchChanged({ message: ResearchMessage.Bought({ id: entry.id }) }),
        )
        .style(style)
        .class(cx(shape, NODE_LIVE))
        .children(...body)
}

const RAIL = css({ stroke: 'color-mix(in oklab, var(--foreground) 16%, transparent)' })
const RAIL_DONE = css({ stroke: 'color-mix(in oklab, var(--foreground) 45%, transparent)' })
const LIT = css({ stroke: 'primaryStrong' })
const LIT_FILL = css({ fill: 'primaryStrong', stroke: 'none' })

/* Every line on the canvas: the rails of each track, and the focused item's links on top. */
const marks = (
  layout: Areas,
  links: ReadonlyArray<Link>,
  lit: ReadonlySet<string>,
  owned: ReadonlySet<ResearchId>,
  h: H<Message>,
): Content =>
  h.svg
    .key('marks')
    .attr('aria-hidden', 'true')
    .attr('xmlns', 'http://www.w3.org/2000/svg')
    .class(
      css({
        pointerEvents: 'none',
        position: 'absolute',
        top: '0',
        left: '0',
        zIndex: '2',
        overflow: 'visible',
      }),
    )
    .attr('width', String(layout.width))
    .attr('height', String(layout.height))
    .attr('fill', 'none')
    .attr('stroke-linecap', 'round')
    .attr('stroke-linejoin', 'round')
    .children(
      ...layout.rails
        .toSorted((a, b) => Number(lit.has(a.key)) - Number(lit.has(b.key)))
        .map((rail) =>
          h.path
            .key(rail.key)
            .attr('d', rail.d)
            .attr('stroke-width', lit.has(rail.key) ? '2' : '1.5')
            .class(lit.has(rail.key) ? LIT : owned.has(rail.from) ? RAIL_DONE : RAIL)
            .children(),
        ),
      ...links.flatMap((link) => [
        h.path
          .key(`link-${link.key}`)
          .attr('d', link.d)
          .attr('stroke-width', '2')
          .class(LIT)
          .children(),
        h.path.key(`head-${link.key}`).attr('d', link.head).class(LIT_FILL).children(),
      ]),
    )

const progressOf = (game: Game, track: ResearchTrack) => {
  const entries = researchList.filter((entry) => entry.track === track)
  return {
    owned: entries.filter((entry) => has(game, entry.id)).length,
    ready: entries.filter((entry) => !has(game, entry.id) && researchReady(game, entry.id)).length,
    total: entries.length,
  }
}

/* The Era of each group of columns. */
const eraStrip = (game: Game, layout: Areas, h: H<Message>): Content =>
  h.div
    .key('eras')
    .style({ minWidth: `${layout.width}px` })
    .class(
      css({
        position: 'sticky',
        top: '0',
        zIndex: '10',
        height: '6',
        borderBottomWidth: '1px',
        borderBottomStyle: 'solid',
        borderColor: 'hairline',
        backgroundColor: 'canvas',
      }),
    )
    .children(
      ...layout.columns.map((column) =>
        h.span
          .key(`era-${column.x}`)
          .class(
            cx(
              ONE_LINE,
              css({
                position: 'absolute',
                top: '0',
                display: 'flex',
                height: '100%',
                alignItems: 'center',
                gap: '1',
                borderLeftWidth: '1px',
                borderLeftStyle: 'solid',
                borderColor: 'hairline',
                paddingLeft: '2',
                fontSize: 'type.10-5',
                color: 'mutedForeground',
              }),
              column.era === game.stage ? css({ fontWeight: 'medium', color: 'foreground' }) : '',
            ),
          )
          .style({ left: `${column.x}px`, width: `${column.w}px` })
          .children(
            copy(h).catalog.eras[column.era]?.name ?? eraName(column.era),
            column.era === game.stage
              ? h.span
                  .class(
                    css({
                      width: '1.5',
                      height: '1.5',
                      flexShrink: '0',
                      borderRadius: 'full',
                      backgroundColor: 'ok',
                    }),
                  )
                  .children()
              : undefined,
          ),
      ),
    )

const bands = (game: Game, layout: Areas, h: H<Message>): ReadonlyArray<Content> =>
  layout.columns.map((column) =>
    h.div
      .key(`band-${column.x}`)
      .class(
        cx(
          css({
            position: 'absolute',
            top: '0',
            borderLeftWidth: '1px',
            borderLeftStyle: 'solid',
            borderColor: 'hairline',
          }),
          column.era === game.stage
            ? css({ backgroundColor: 'color-mix(in oklab, var(--ok) 6%, transparent)' })
            : '',
        ),
      )
      .style({ left: `${column.x}px`, width: `${column.w}px`, height: `${layout.height}px` })
      .children(),
  )

const tree = (
  model: Model,
  focus: ResearchDef,
  track: ResearchTrack,
  found: ReadonlySet<ResearchId>,
  h: H<Message>,
): ReadonlyArray<Content> => {
  const game = model.board.game
  const input = { track, compact: isPhone(), scale: scaleOf(model) }
  const layout = researchAreas(input)
  /* With the sheet closed, no item is pressed and no chain is lit. */
  const open = model.board.research.sheetOpen
  const chain = open ? chainOf(focus.id) : new Set<ResearchId>()
  const studies = studyList(game.studies)
  const states = new Map<ResearchId, State>()
  for (const { entry } of layout.spots.values()) states.set(entry.id, stateOf(game, entry))
  const searching = found.size > 0
  const key = `${[...states.values()].join()}:${open}`
  if (
    keptMarks?.layout !== layout ||
    keptMarks.key !== key ||
    keptMarks.focus !== focus.id ||
    keptMarks.h !== h
  )
    keptMarks = {
      layout,
      key,
      focus: focus.id,
      h,
      view: marks(
        layout,
        researchLinks(input, focus.id),
        open ? chainEdges(focus.id) : new Set<string>(),
        new Set([...states].filter(([, state]) => state === 'owned').map(([id]) => id)),
        h,
      ),
    }
  const body = h.div
    .key('tree')
    .attr('data-track', track)
    .attr('data-height', String(layout.height))
    .class(css({ position: 'relative' }))
    .style({ minWidth: `${layout.width}px`, height: `${layout.height}px` })
    .children(
      ...bands(game, layout, h),
      keptMarks.view,
      ...[...layout.spots.values()].map((spot) => {
        const entry = spot.entry
        const state = states.get(entry.id) ?? 'locked'
        return lazyNode(entry.id, nodeView, [
          entry,
          spot.x - layout.cell.w / 2 + 6,
          spot.y - layout.icon / 2 - 8,
          layout.cell.w - 12,
          state,
          isFar(game, entry, state),
          open && entry.id === focus.id,
          chain.has(entry.id),
          found.has(entry.id),
          searching && !found.has(entry.id),
          state !== 'owned' && game.openActions.includes(entry.id),
          state === 'saving'
            ? Math.min(1, studyProgressOf(studies.find((item) => item.id === entry.id)))
            : 0,
          h,
        ])
      }),
    )
  return [eraStrip(game, layout, h), body]
}

/* A pressed mouse drags a scrolling box, as it drags the board. A trackpad's press and drag is a
   mouse too. Touch scrolls the box on its own. */
const dragScroll = (view: HTMLElement, signal: AbortSignal): void => {
  const on = { signal }
  let start: { id: number; x: number; y: number; left: number; top: number } | null = null
  let dragged = false
  const release = () => {
    start = null
    view.style.removeProperty('cursor')
    view.style.removeProperty('user-select')
  }
  view.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      start = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: view.scrollLeft,
        top: view.scrollTop,
      }
      dragged = false
    },
    on,
  )
  view.addEventListener(
    'pointermove',
    (event) => {
      if (!start || start.id !== event.pointerId) return
      if ((event.buttons & 1) === 0) return release()
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (!dragged && Math.hypot(dx, dy) < 5) return
      if (!dragged) {
        dragged = true
        view.setPointerCapture(event.pointerId)
        view.style.setProperty('cursor', 'grabbing')
        view.style.setProperty('user-select', 'none')
      }
      event.preventDefault()
      view.scrollLeft = start.left - dx
      view.scrollTop = start.top - dy
    },
    on,
  )
  const end = (event: PointerEvent) => {
    if (start?.id === event.pointerId) release()
  }
  view.addEventListener('pointerup', end, on)
  view.addEventListener('pointercancel', end, on)
  /* The click that ends a drag does not pick the item under the pointer. */
  view.addEventListener(
    'click',
    (event) => {
      if (!dragged || event.detail === 0) return
      event.preventDefault()
      event.stopPropagation()
      dragged = false
    },
    { capture: true, signal },
  )
  view.addEventListener('dragstart', (event) => event.preventDefault(), on)
}

const attachTree = (host: HTMLElement): (() => void) => {
  const view = host.querySelector<HTMLElement>('[data-research-scroll]')
  if (!view) return () => {}
  const STRIP = 24
  const content = view.firstElementChild instanceof HTMLElement ? view.firstElementChild : null
  /* The tree fits the height of the view: a tall track shrinks to it instead of scrolling down,
     and no track grows past its own size. A phone scrolls instead, under its sheet. */
  const fit = () => {
    if (!content) return
    const height = Number(view.querySelector('[data-track]')?.getAttribute('data-height') ?? 0)
    const zoom = isPhone() || height <= 0 ? 1 : Math.min(1, view.clientHeight / (STRIP + height))
    content.style.setProperty('zoom', String(Math.floor(zoom * 1000) / 1000))
  }
  fit()
  const resize = new ResizeObserver(fit)
  resize.observe(view)
  const show = (target: Element, behavior: ScrollBehavior) => {
    const box = target.getBoundingClientRect()
    const frame = view.getBoundingClientRect()
    /* The part of the view an item can sit in: under the Era strip, and above a phone's sheet. */
    const sheet = isPhone()
      ? host.parentElement?.querySelector('aside')?.getBoundingClientRect().top
      : undefined
    const top = frame.top + STRIP * Number(content?.style.getPropertyValue('zoom') || 1)
    const bottom = Math.min(frame.bottom, sheet ?? frame.bottom)
    if (
      box.left > frame.left + 8 &&
      box.right < frame.right - 8 &&
      box.top > top + 8 &&
      box.bottom < bottom - 8
    )
      return
    view.scrollTo({
      left: view.scrollLeft + (box.left + box.right) / 2 - (frame.left + frame.right) / 2,
      top: view.scrollTop + (box.top + box.bottom) / 2 - (top + bottom) / 2,
      behavior,
    })
  }
  const pressed = () => view.querySelector('[data-research][aria-pressed="true"]')
  const shown = () => view.querySelector('[data-track]')?.getAttribute('data-track') ?? null
  let seen = pressed()?.getAttribute('data-research') ?? null
  let track = shown()
  /* A phone's row of tracks is wider than the view, so the shown track comes into it. */
  const showTab = (behavior: ScrollBehavior) =>
    host
      .querySelector('[data-jump][aria-current]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior })
  showTab('instant')
  const first = pressed()
  if (first) show(first, 'instant')
  /* Follow the focus when it moves to another item. Another track starts at its first column,
     unless it holds the focus. */
  const watch = new MutationObserver(() => {
    fit()
    const now = pressed()
    const id = now?.getAttribute('data-research') ?? null
    const moved = shown() !== track
    if (id === seen && !moved) return
    seen = id
    track = shown()
    if (moved) showTab('smooth')
    if (now) show(now, moved ? 'instant' : 'smooth')
    else if (moved) view.scrollTo({ left: 0, top: 0 })
  })
  watch.observe(view, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['aria-pressed', 'data-track', 'data-height'],
  })
  const events = new AbortController()
  dragScroll(view, events.signal)
  /* A track grows sideways and fits the window's height, so a vertical wheel moves the tree
     sideways. */
  view.addEventListener(
    'wheel',
    (event) => {
      if (isPhone() || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      event.preventDefault()
      view.scrollLeft +=
        event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY
    },
    { passive: false, signal: events.signal },
  )
  /* A narrow window lays the tracks out in a row, and a mouse drags that row too. */
  const tracks = host.querySelector<HTMLElement>('[role="navigation"]')
  if (tracks) dragScroll(tracks, events.signal)
  return () => {
    watch.disconnect()
    resize.disconnect()
    events.abort()
  }
}

/* The listeners live as long as the pane does, so this is a stream that never ends. */
const ResearchTree = Mount.makeStream('ResearchTree', {}, (element: HTMLElement) =>
  Stream.callback<Message>(() =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* Effect.acquireRelease(
          Effect.sync(() => attachTree(element)),
          (dispose) => Effect.sync(dispose),
        )
        return yield* Effect.never
      }),
    ),
  ),
)

/* On a phone the panel takes a history entry while it is open, so the system back gesture closes
   it instead of leaving the Company. Closing it any other way drops that entry again. */
const PanelBack = Mount.makeStream('PanelBack', {}, () =>
  Stream.callback<Message>((queue) =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            if (!isPhone()) return () => {}
            let popped = false
            const onPop = () => {
              popped = true
              Queue.offerUnsafe(queue, Message.PanelClosed())
            }
            window.history.pushState({ ...window.history.state, quorumPanel: 'research' }, '')
            window.addEventListener('popstate', onPop, { once: true })
            return () => {
              window.removeEventListener('popstate', onPop)
              if (!popped && window.history.state?.quorumPanel === 'research') window.history.back()
            }
          }),
          (dispose) => Effect.sync(dispose),
        )
        return yield* Effect.never
      }),
    ),
  ),
)

/* The list of tracks: a column beside the tree, or a row above it on a phone. A track shows its
   name, how much of it is researched, and how much is ready. A dot marks a track that holds part
   of the focused item's chain, and a search shows how many items it found in each track. */
const trackList = (
  model: Model,
  focus: ResearchDef,
  shown: ResearchTrack,
  found: ReadonlySet<ResearchId>,
  h: H<Message>,
): Content => {
  const t = copy(h)
  const game = model.board.game
  const linked = new Set(
    model.board.research.sheetOpen ? [...chainOf(focus.id)].map((id) => RESEARCH[id].track) : [],
  )
  return h.div
    .key('tracks')
    .attr('role', 'navigation')
    .attr('aria-label', t.research.tracks)
    .class(
      css({
        display: 'flex',
        minHeight: '0',
        flex: '1 1 0%',
        flexDirection: 'column',
        gap: '1',
        overflowY: 'auto',
        paddingInline: '3',
        paddingBottom: '4',
        scrollbarWidth: 'thin',
        _compact: {
          flex: 'none',
          flexDirection: 'row',
          gap: '1',
          overflowX: 'auto',
          paddingBottom: '2',
        },
      }),
    )
    .children(
      ...areaTracks.map((track) => {
        const { owned, ready, total } = progressOf(game, track)
        const hits = areaOrder.filter((id) => found.has(id) && RESEARCH[id].track === track).length
        const on = shown === track
        const done = owned === total
        const searching = found.size > 0
        /* A search counts what it found; otherwise the pill counts what the player can study now. */
        const tag = searching
          ? hits > 0
            ? t.research.found(hits)
            : undefined
          : ready > 0 && !done
            ? t.research.ready(ready)
            : undefined
        /* The hint names the next item the player can study in this track. */
        const next = areaOrder.find(
          (id) => RESEARCH[id].track === track && !has(game, id) && researchReady(game, id),
        )
        const group = TRACK_GROUPS[track]
        return h.button
          .key(track)
          .attr('type', 'button')
          .attr('data-jump', track)
          .attr('aria-current', on ? 'true' : undefined)
          .on('click', () =>
            Message.ResearchChanged({ message: ResearchMessage.TrackPicked({ track }) }),
          )
          .class(
            cx(
              /* The tracks share the column's height, so a short window shrinks them instead of
                 scrolling. */
              css({
                display: 'flex',
                flex: '1 1 0%',
                minHeight: '9',
                maxHeight: '12',
                cursor: 'pointer',
                alignItems: 'center',
                gap: '3',
                borderRadius: 'lg',
                paddingInline: '2.5',
                textAlign: 'left',
                _hover: {
                  backgroundColor: 'color-mix(in oklab, var(--foreground) 5%, transparent)',
                },
                _compact: { flex: 'none', height: '11', maxHeight: 'none', width: '48' },
              }),
              on ? css({ backgroundColor: 'well', boxShadow: 'well' }) : '',
            ),
          )
          .children(
            /* The track's badge has its build group's shape and colour. */
            h.span
              .class(
                css({
                  position: 'relative',
                  display: 'grid',
                  width: '7',
                  height: '7',
                  flexShrink: '0',
                }),
              )
              .children(
                groupBadge(group, TRACK_ICONS[track], css({ width: '7', height: '7' }), h),
                done
                  ? h.span
                      .class(cx(PIP, css({ backgroundColor: 'ok', color: 'white' })))
                      .children(
                        icon(h, Check, css({ width: '2.5', height: '2.5', strokeWidth: '4' })),
                      )
                  : linked.has(track) && !on
                    ? h.span
                        .attr('data-linked', '')
                        .class(
                          css({
                            position: 'absolute',
                            top: '-0.5',
                            right: '-0.5',
                            width: '2',
                            height: '2',
                            borderRadius: 'full',
                            backgroundColor: 'primaryStrong',
                            boxShadow: '0 0 0 2px var(--card)',
                          }),
                        )
                        .children()
                    : undefined,
              ),
            h.span
              .class(
                css({
                  display: 'flex',
                  minWidth: '0',
                  flex: '1 1 0%',
                  flexDirection: 'column',
                  gap: '0.5',
                }),
              )
              .children(
                h.span.class(css({ display: 'flex', alignItems: 'baseline', gap: '2' })).children(
                  h.span
                    .class(
                      cx(
                        ONE_LINE,
                        css({
                          minWidth: '0',
                          flex: '1 1 0%',
                          fontSize: 'type.12-5',
                          fontWeight: 'medium',
                        }),
                      ),
                    )
                    .children(t.catalog.researchTracks[track].label),
                  h.span
                    .class(
                      cx(
                        FIGURE,
                        css({ flexShrink: '0', fontSize: 'type.10-5', color: 'mutedForeground' }),
                      ),
                    )
                    .children(`${owned}/${total}`),
                ),
                searching
                  ? hits > 0
                    ? h.span
                        .class(
                          cx(
                            FOUND,
                            css({
                              alignSelf: 'flex-start',
                              fontSize: 'type.10-5',
                              paddingInline: '1',
                            }),
                          ),
                        )
                        .children(t.research.found(hits))
                    : undefined
                  : next !== undefined
                    ? h.span
                        .attr('title', tag)
                        .class(
                          css({
                            display: 'flex',
                            minWidth: '0',
                            alignItems: 'center',
                            gap: '1',
                            fontSize: 'type.10-5',
                            color: 'mutedForeground',
                            _compact: { display: 'none' },
                          }),
                        )
                        .children(
                          h.span
                            .class(
                              css({
                                display: 'grid',
                                width: '3.5',
                                height: '3.5',
                                flexShrink: '0',
                                '& > span': { width: '3.5', height: '3.5' },
                                '& svg': { width: '3.5', height: '3.5' },
                              }),
                            )
                            .children(researchMark(RESEARCH[next], 'sm', false, h)),
                          h.span.class(ONE_LINE).children(t.catalog.research[next].name),
                          ready > 1
                            ? h.span
                                .class(css({ flexShrink: '0', opacity: 0.7 }))
                                .children(`+${ready - 1}`)
                            : undefined,
                        )
                    : undefined,
              ),
          )
      }),
    )
}

const searchBox = (
  model: Model,
  focus: ResearchDef,
  found: ReadonlySet<ResearchId>,
  h: H<Message>,
): Content => {
  const t = copy(h)
  const game = model.board.game
  const query = model.board.research.query
  const hits = areaOrder.filter(
    (id) => found.has(id) && !isFar(game, RESEARCH[id], stateOf(game, RESEARCH[id])),
  )
  const next = hits[(hits.indexOf(focus.id) + 1) % Math.max(1, hits.length)]
  return h.label
    .key('search')
    .class(
      css({
        display: 'flex',
        height: '8',
        minWidth: '0',
        flexShrink: '0',
        alignItems: 'center',
        _compact: { flex: '1 1 0%' },
        gap: '1.5',
        borderRadius: 'lg',
        backgroundColor: 'well',
        paddingInline: '2',
        boxShadow: 'well',
      }),
    )
    .children(
      icon(
        h,
        Search,
        css({ width: '3.5', height: '3.5', flexShrink: '0', color: 'mutedForeground' }),
      ),
      h.input
        .attr('type', 'text')
        .value(query)
        .attr('placeholder', t.research.search)
        .attr('aria-label', t.research.search)
        .attr('autocomplete', 'off')
        .attr('spellcheck', 'false')
        .class(
          css({
            height: '100%',
            minWidth: '0',
            flex: '1 1 0%',
            backgroundColor: 'transparent',
            fontSize: 'type.12-5',
            color: 'foreground',
            outlineStyle: 'none',
            '&::placeholder': { color: 'mutedForeground' },
          }),
        )
        .on('input', ({ value }) =>
          Message.ResearchChanged({ message: ResearchMessage.Searched({ query: value }) }),
        )
        .on(
          'keydown',
          (payload) => {
            if (payload.key === 'Enter' && next)
              return Message.ResearchChanged({ message: ResearchMessage.Focused({ id: next }) })
            if (payload.key === 'Escape' && query !== '')
              return Message.ResearchChanged({ message: ResearchMessage.Searched({ query: '' }) })
            return undefined
          },
          { preventDefault: true },
        ),
      query.trim().length >= 2
        ? h.span
            .class(
              cx(FIGURE, css({ flexShrink: '0', fontSize: 'type.10-5', color: 'mutedForeground' })),
            )
            .children(t.research.found(found.size))
        : undefined,
    )
}

const linkRow = (game: Game, entry: ResearchDef, h: H<Message>): Content => {
  const t = copy(h)
  const far = entry.era > game.stage + 1 && !has(game, entry.id)
  const inner = [
    researchMark(entry, 'sm', stateOf(game, entry) === 'locked', h),
    h.span
      .class(
        css({
          minWidth: '0',
          flex: '1 1 0%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }),
      )
      .children(t.catalog.research[entry.id].name),
    has(game, entry.id)
      ? icon(
          h,
          Check,
          css({
            width: '3.5',
            height: '3.5',
            color: 'ok',
          }),
        )
      : icon(
          h,
          Lock,
          css({
            width: '3',
            height: '3',
            color: 'mutedForeground',
          }),
        ),
  ]
  return far
    ? h.div
        .key(entry.id)
        .attr('aria-disabled', 'true')
        .class(
          css({
            display: 'flex',
            width: '100%',
            alignItems: 'center',
            gap: '2.5',
            paddingInline: '2',
            paddingBlock: '1.5',
          }),
        )
        .children(inner)
    : h.button
        .key(entry.id)
        .attr('type', 'button')
        .on('click', () =>
          Message.ResearchChanged({ message: ResearchMessage.Focused({ id: entry.id }) }),
        )
        .class(
          css({
            display: 'flex',
            width: '100%',
            alignItems: 'center',
            gap: '2.5',
            borderRadius: 'lg',
            paddingInline: '2',
            paddingBlock: '1.5',
            textAlign: 'left',
            fontSize: 'type.12-5',
            _hover: {
              backgroundColor: 'color-mix(in oklab, var(--foreground) 5%, transparent)',
            },
          }),
        )
        .children(inner)
}

const terms = (entry: ResearchDef, h: H<Message>): Child => {
  const t = copy(h)

  const entries = (BY_RESEARCH[entry.id] ?? []).flatMap((id) =>
    GLOSSARY.filter((term) => term.id === id),
  )
  return entries.length > 0
    ? h.div
        .class(
          css({
            display: 'flex',
            flexWrap: 'wrap',
            gap: '1.5',
          }),
        )
        .children(
          ...entries.map((term) =>
            h.a
              .key(term.id)
              .attr('href', glossaryUrl(term.id, localeOf(h)))
              .attr('target', '_blank')
              .attr('rel', 'noreferrer noopener')
              .attr('title', t.research.glossary(t.catalog.glossary[term.id]?.term ?? term.term))
              .class(
                css({
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1',
                  borderRadius: 'md',
                  backgroundColor: 'nested',
                  paddingInline: '1.5',
                  paddingBlock: '0.5',
                  fontSize: 'type.11-5',
                  color: 'mutedForeground',
                  _hover: {
                    color: 'foreground',
                  },
                }),
              )
              .children(
                icon(
                  h,
                  CircleHelp,
                  css({
                    width: '3',
                    height: '3',
                    flexShrink: '0',
                  }),
                ),
                t.catalog.glossary[term.id]?.term ?? term.term,
              ),
          ),
        )
    : undefined
}

const queueSlide = (index: number, from: number, to: number): number => {
  if (index === from) return to - from
  const without = index > from ? index - 1 : index
  return (without < to ? without : without + 1) - index
}

const queueButton = (
  label: string,
  glyph: IconNode,
  message: Message,
  enabled: boolean,
  h: H<Message>,
): Content =>
  button(
    h,
    {
      onClick: message,
      isDisabled: !enabled,
      variant: 'ghost',
      size: 'icon-xs',
      className: css({
        color: 'mutedForeground',
      }),
      attributes: { 'aria-label': label, title: label },
    },
    icon(
      h,
      glyph,
      css({
        width: '3.5',
        height: '3.5',
      }),
    ),
  )

/* The study queue's drag-and-drop state and messages. */
type DragModel = Model['board']['research']['drag']
type DragMessage = Parameters<typeof ResearchMessage.DragChanged>[0]['message']

const dragChanged = (message: DragMessage): Message =>
  Message.ResearchChanged({ message: ResearchMessage.DragChanged({ message }) })

const dragIsActive = (drag: DragModel): boolean =>
  drag.dragState._tag === 'Dragging' || drag.dragState._tag === 'KeyboardDragging'

const dragItemId = (drag: DragModel): Option.Option<string> => {
  const state = drag.dragState
  switch (state._tag) {
    case 'Pending':
    case 'Dragging':
    case 'KeyboardDragging':
      return Option.some(state.itemId)
    default:
      return Option.none()
  }
}

const dragDropTarget = (
  drag: DragModel,
): Option.Option<Readonly<{ containerId: string; index: number }>> => {
  const state = drag.dragState
  switch (state._tag) {
    case 'Dragging':
      return state.maybeDropTarget
    case 'KeyboardDragging':
      return Option.some({ containerId: state.targetContainerId, index: state.targetIndex })
    default:
      return Option.none()
  }
}

const dragGhostStyle = (drag: DragModel): Option.Option<Readonly<Record<string, string>>> => {
  const state = drag.dragState
  return state._tag === 'Dragging'
    ? Option.some({
        position: 'fixed',
        top: '0',
        left: '0',
        transform: `translate3d(${state.current.clientX}px, ${state.current.clientY}px, 0)`,
        'pointer-events': 'none',
        'z-index': '9999',
      })
    : Option.none()
}

const DRAG_BUTTON_LEFT = 0

const dropTargetAt = (
  clientX: number,
  clientY: number,
): Option.Option<Readonly<{ containerId: string; index: number }>> => {
  const container = document
    .elementsFromPoint(clientX, clientY)
    .find((element) => element.hasAttribute('data-droppable-id'))
  if (container === undefined) return Option.none()
  const containerId = container.getAttribute('data-droppable-id')
  if (!containerId) return Option.none()
  const sortable = [...container.querySelectorAll('[data-sortable-id]')]
  const found = sortable.findIndex((item) => {
    const rect = item.getBoundingClientRect()
    return clientY < rect.top + rect.height / 2
  })
  return Option.some({ containerId, index: found === -1 ? sortable.length : found })
}

/* The pointer and keyboard wiring for the sortable study queue. */
const attachDrag = (host: HTMLElement, offer: (message: DragMessage) => void): (() => void) => {
  const events = new AbortController()
  const containerId = host.getAttribute('data-droppable-id') ?? STUDY_QUEUE
  let pointer: number | null = null
  let keyboard = false
  let keyboardIndex = 0
  const handles = () => [...host.querySelectorAll<HTMLElement>('[data-sortable-id]')]
  const handleOf = (target: EventTarget | null): HTMLElement | null => {
    const element = target instanceof Element ? target : null
    const handle = element?.closest<HTMLElement>('[data-sortable-id]') ?? null
    return handle !== null && host.contains(handle) ? handle : null
  }
  const down = (event: PointerEvent) => {
    if (event.button !== DRAG_BUTTON_LEFT) return
    const handle = handleOf(event.target)
    if (handle === null) return
    const itemId = handle.dataset['sortableId']
    if (itemId === undefined) return
    pointer = event.pointerId
    offer({
      _tag: 'PressedDraggable',
      itemId,
      containerId,
      index: handles().indexOf(handle),
      screenX: event.clientX,
      screenY: event.clientY,
    })
  }
  const move = (event: PointerEvent) => {
    if (pointer === null || pointer !== event.pointerId) return
    offer({
      _tag: 'MovedPointer',
      screenX: event.clientX,
      screenY: event.clientY,
      clientX: event.clientX,
      clientY: event.clientY,
      maybeDropTarget: dropTargetAt(event.clientX, event.clientY),
    })
  }
  const up = (event: PointerEvent) => {
    if (pointer === null || pointer !== event.pointerId) return
    pointer = null
    offer({ _tag: 'ReleasedPointer' })
  }
  const cancel = (event: PointerEvent) => {
    if (pointer === null || pointer !== event.pointerId) return
    pointer = null
    offer({ _tag: 'CancelledDrag' })
  }
  const key = (event: KeyboardEvent) => {
    if (keyboard) {
      if (event.key === 'Escape') {
        keyboard = false
        offer({ _tag: 'CancelledDrag' })
      } else if (event.key === 'Tab') {
        return
      } else if (event.key === ' ' || event.key === 'Enter') {
        keyboard = false
        offer({ _tag: 'ConfirmedKeyboardDrop' })
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        keyboardIndex =
          event.key === 'ArrowDown'
            ? Math.min(handles().length, keyboardIndex + 1)
            : Math.max(0, keyboardIndex - 1)
        offer({
          _tag: 'CompletedResolveKeyboardMove',
          targetContainerId: containerId,
          targetIndex: keyboardIndex,
        })
      }
      event.preventDefault()
      return
    }
    if (pointer !== null) {
      if (event.key !== 'Escape') return
      pointer = null
      offer({ _tag: 'CancelledDrag' })
      return
    }
    if (event.key !== ' ' && event.key !== 'Enter') return
    const handle = handleOf(event.target)
    if (handle === null) return
    const itemId = handle.dataset['sortableId']
    if (itemId === undefined) return
    keyboard = true
    keyboardIndex = handles().indexOf(handle)
    offer({
      _tag: 'ActivatedKeyboardDrag',
      itemId,
      containerId,
      index: keyboardIndex,
    })
    event.preventDefault()
  }
  host.addEventListener('pointerdown', down, { signal: events.signal })
  document.addEventListener('pointermove', move, { signal: events.signal })
  document.addEventListener('pointerup', up, { signal: events.signal })
  document.addEventListener('pointercancel', cancel, { signal: events.signal })
  document.addEventListener('keydown', key, { signal: events.signal })
  return () => events.abort()
}

const ResearchDrag = Mount.makeStream('ResearchDrag', {}, (element: HTMLElement) =>
  Stream.callback<Message>((queue) =>
    Effect.scoped(
      Effect.gen(function* () {
        const offer = (message: DragMessage) => Queue.offerUnsafe(queue, dragChanged(message))
        yield* Effect.acquireRelease(
          Effect.sync(() => attachDrag(element, offer)),
          (dispose) => Effect.sync(dispose),
        )
        return yield* Effect.never
      }),
    ),
  ),
)

/* The Study queue. A wide window shows it in the left column, under the tracks, so it stays when
   the detail sheet closes. A phone has no column, so its sheet shows it. */
const queuePanel = (model: Model, focus: ResearchId | null, h: H<Message>): Child => {
  const t = copy(h)

  const game = model.board.game
  const studies = studyList(game.studies)
  const ledger = ledgerOf(model)
  const head = studies[0]
  const speed = head && studyStall(game, ledger, head.id) ? 1 : studySpeed(game, ledger)
  const booster = game.researchTeam
    ? game.teams.find((entry) => entry.id === game.researchTeam)
    : undefined
  const boosting = booster && head && boostOf(game, ledger, head.id) > 0 ? booster : null
  const paused = boosting ? pausedEffect(t, boosting.kind) : null
  const drag = model.board.research.drag
  const dragging = dragIsActive(drag)
  const draggedId = dragItemId(drag)
  const from = Option.match(draggedId, {
    onNone: () => -1,
    onSome: (id) => studies.findIndex((item) => item.id === id),
  })
  const landing =
    from < 0
      ? null
      : Option.match(dragDropTarget(drag), {
          onNone: () => null,
          onSome: ({ containerId, index }) =>
            containerId !== STUDY_QUEUE
              ? null
              : Math.min(studies.length - 1, queueIndex(from, index)),
        })
  const overQueue = landing !== null
  if (studies.length === 0) return undefined
  return h.section
    .key('queue')
    .attr('data-research-drag-active', dragging ? '' : undefined)
    .class(
      css({
        display: 'flex',
        maxHeight: '50%',
        flexShrink: '0',
        flexDirection: 'column',
        borderTopWidth: '1px',
        borderTopStyle: 'solid',
        borderColor: 'hairline',
        _compact: {
          maxHeight: 'none',
          borderTopWidth: '0',
          borderBottomWidth: '1px',
          borderBottomStyle: 'solid',
        },
      }),
    )
    .on(
      'keydown',
      (key) => (key.key === 'Escape' && !dragging ? Message.PanelClosed() : undefined),
      { preventDefault: true },
    )
    .children(
      h.div
        .class(
          css({
            display: 'flex',
            flexShrink: '0',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            columnGap: '3',
            rowGap: '1',
            paddingInline: '3',
            paddingTop: '2',
            paddingBottom: '1.5',
            _compact: { paddingInline: '5', paddingTop: '4' },
          }),
        )
        .children(
          h.span
            .class(
              cx(
                EYEBROW,
                css({
                  display: 'flex',
                  flexShrink: '0',
                  alignItems: 'baseline',
                  gap: '2',
                  whiteSpace: 'nowrap',
                }),
              ),
            )
            .children(
              h.span.children(t.research.studyQueue),
              h.span
                .class(
                  css({
                    fontSize: 'type.10-5',
                    color: studies.length >= MAX_STUDIES ? 'danger' : 'mutedForeground',
                  }),
                )
                .children(t.research.queueCount(studies.length, MAX_STUDIES)),
            ),
          h.span
            .class(
              css({
                display: 'flex',
                flex: '1 1 auto',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '3',
                whiteSpace: 'nowrap',
              }),
            )
            .children(
              h.button
                .attr('type', 'button')
                .attr('title', paused ?? t.research.boostHelp)
                .on('click', () => Message.PanelOpened({ panel: 'team' }))
                .class(
                  cx(
                    css({
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '1',
                      borderRadius: 'md',
                      paddingInline: '1.5',
                      paddingBlock: '0.5',
                      fontSize: 'type.10-5',
                      whiteSpace: 'nowrap',
                      _hover: {
                        backgroundColor: 'color-mix(in oklab, var(--foreground) 5%, transparent)',
                      },
                    }),
                    boosting
                      ? css({
                          color: 'ok',
                        })
                      : css({
                          color: 'mutedForeground',
                        }),
                  ),
                )
                .children(
                  icon(
                    h,
                    Zap,
                    css({
                      width: '3',
                      height: '3',
                      flexShrink: '0',
                    }),
                  ),
                  h.span.children(
                    boosting
                      ? t.research.boostedBy(
                          boosting.id === game.teams[0]?.id ? t.team.coreTeam : boosting.name,
                        )
                      : t.research.assignTeam,
                  ),
                  ...(paused
                    ? [
                        icon(
                          h,
                          Pause,
                          css({
                            width: '3',
                            height: '3',
                            flexShrink: '0',
                            color: 'warn',
                          }),
                        ),
                      ]
                    : []),
                ),
              ...(speed > 1
                ? [
                    h.span
                      .class(
                        cx(
                          FIGURE,
                          css({
                            fontSize: 'type.11',
                            color: 'ok',
                          }),
                        ),
                      )
                      .attr('title', t.research.studySpeedTitle)
                      .children(t.research.speed(speedFactorOf(speed))),
                  ]
                : []),
            ),
        ),
      h.div
        .attr('data-droppable-id', STUDY_QUEUE)
        .attr('role', 'listbox')
        .attr('aria-label', t.research.studyQueue)
        .onMount(ResearchDrag({}))
        .class(
          cx(
            css({
              display: 'flex',
              minHeight: '0',
              flex: '1 1 0%',
              flexDirection: 'column',
              gap: '0',
              overflow: 'auto',
              paddingInline: '2',
              paddingBottom: '2',
              scrollbarWidth: 'thin',
              _compact: { flex: 'none', overflow: 'visible' },
            }),
            overQueue &&
              css({
                boxShadow: 'selectedHalo',
              }),
          ),
        )
        .children(
          ...studies.map((item, index) => {
            const entry = localized(RESEARCH[item.id], t.catalog.research[item.id])
            const stall = studyStall(game, ledger, item.id)
            const isDragged = Option.exists(draggedId, (id) => id === item.id)
            const slide = landing === null ? 0 : queueSlide(index, from, landing)
            const slot = isDragged && landing !== null
            const keyboard = drag.dragState._tag === 'KeyboardDragging'
            return h.div
              .key(item.id)
              .style(slide === 0 ? {} : { translate: `0 calc(${slide} * 100%)` })
              .class(
                cx(
                  css({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1',
                    borderRadius: 'lg',
                    paddingLeft: '1',
                  }),
                  dragging &&
                    !keyboard &&
                    css({
                      transitionProperty: 'translate',
                      transitionDuration: 'fast',
                      transitionTimingFunction: 'out',
                    }),
                  slot &&
                    css({
                      pointerEvents: 'none',
                      backgroundColor: 'color-mix(in oklab, var(--primary) 5%, transparent)',
                      boxShadow:
                        'inset 0 0 0 1px color-mix(in oklab, var(--primary) 30%, transparent)',
                    }),
                  !slot &&
                    item.id === focus &&
                    css({
                      backgroundColor: 'nested',
                    }),
                  isDragged &&
                    landing === null &&
                    css({
                      opacity: 0.45,
                    }),
                  slot &&
                    !keyboard &&
                    css({
                      '&>*:not(:first-child)': {
                        visibility: 'hidden',
                      },
                      '&>*:first-child': {
                        opacity: 0.4,
                      },
                    }),
                ),
              )
              .children(
                h.span
                  .attr('data-draggable-id', item.id)
                  .attr('data-sortable-id', item.id)
                  .attr('role', 'option')
                  .attr('aria-roledescription', 'draggable')
                  .attr('tabindex', '0')
                  .attr('aria-label', t.research.reorder(entry.name))
                  .attr('title', t.research.dragToReorder)
                  .style({
                    touchAction: 'none',
                    userSelect: 'none',
                    webkitUserSelect: 'none',
                  })
                  .class(
                    css({
                      display: 'grid',
                      cursor: 'grab',
                      touchAction: 'none',
                      alignSelf: 'stretch',
                      placeItems: 'center',
                      borderRadius: 'md',
                      paddingInline: '0.5',
                      _active: {
                        cursor: 'grabbing',
                      },
                      _focusVisible: {
                        outlineWidth: '2px',
                        outlineStyle: 'solid',
                        outlineColor: 'primary',
                      },
                    }),
                  )
                  .children(researchMark(entry, 'sm', false, h)),
                h.button
                  .attr('type', 'button')
                  .on('click', () =>
                    Message.ResearchChanged({
                      message: ResearchMessage.Focused({ id: item.id }),
                    }),
                  )
                  .class(
                    css({
                      display: 'flex',
                      minWidth: '0',
                      flex: '1 1 0%',
                      alignItems: 'center',
                      gap: '2',
                      borderRadius: 'md',
                      paddingBlock: '1',
                      textAlign: 'left',
                      fontSize: 'type.12-5',
                      _hover: {
                        color: 'foreground',
                      },
                    }),
                  )
                  .children(
                    h.span
                      .class(
                        css({
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontWeight: 'medium',
                        }),
                      )
                      .children(t.catalog.research[entry.id].name),
                    h.span
                      .attr('title', stall ? stallReasonIn(t, stall) : undefined)
                      .class(
                        cx(
                          FIGURE,
                          css({
                            marginLeft: 'auto',
                            display: 'flex',
                            flexShrink: '0',
                            alignItems: 'center',
                            gap: '1',
                            fontSize: 'type.11-5',
                          }),
                          stall
                            ? css({
                                color: 'warn',
                              })
                            : css({
                                color: 'mutedForeground',
                              }),
                        ),
                      )
                      .children(
                        stall
                          ? icon(
                              h,
                              TriangleAlert,
                              css({
                                width: '3',
                                height: '3',
                              }),
                            )
                          : undefined,
                        stall
                          ? t.research.cannotRunShort
                          : `${Math.floor(Math.min(1, studyProgressOf(item)) * 100)}%`,
                      ),
                  ),
                queueButton(
                  t.research.moveUp,
                  ArrowUp,
                  Message.ResearchChanged({
                    message: ResearchMessage.StudyMoved({ id: item.id, direction: -1 }),
                  }),
                  index > 0 && !needs(item.id, studies[index - 1]?.id ?? item.id),
                  h,
                ),
                queueButton(
                  t.research.moveDown,
                  ArrowDown,
                  Message.ResearchChanged({
                    message: ResearchMessage.StudyMoved({ id: item.id, direction: 1 }),
                  }),
                  index < studies.length - 1 && !needs(studies[index + 1]?.id ?? item.id, item.id),
                  h,
                ),
                queueButton(
                  t.research.cancel,
                  X,
                  Message.ResearchChanged({
                    message: ResearchMessage.StudyCancelled({ id: item.id }),
                  }),
                  true,
                  h,
                ),
              )
          }),
          Option.match(dragGhostStyle(drag), {
            onNone: () => undefined,
            onSome: (style) =>
              Option.match(draggedId, {
                onNone: () => undefined,
                onSome: (id) => {
                  const entry = localized(
                    RESEARCH[id as ResearchId],
                    t.catalog.research[id as ResearchId],
                  )
                  return h.div
                    .attr('aria-hidden', 'true')
                    .style(style)
                    .class(
                      cx(
                        FLOAT,
                        css({
                          pointerEvents: 'none',
                          zIndex: '50',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '2',
                          paddingInline: '3',
                          paddingBlock: '2',
                          fontSize: 'type.12-5',
                          fontWeight: 'medium',
                        }),
                      ),
                    )
                    .children(
                      researchMark(entry, 'sm', false, h),
                      t.catalog.research[entry.id].name,
                    )
                },
              }),
          }),
        ),
    )
}

const TREE_MIN = 420

const sheetBounds = (panel: number): Readonly<{ min: number; max: number }> => ({
  min: SHEET_MIN_WIDTH_PX,
  max: Math.max(SHEET_MIN_WIDTH_PX, Math.min(SHEET_MAX_WIDTH_PX, panel - TREE_MIN)),
})

const sideBounds = (panel: number): Readonly<{ min: number; max: number }> => ({
  min: SIDE_MIN_WIDTH_PX,
  max: Math.max(SIDE_MIN_WIDTH_PX, Math.min(SIDE_MAX_WIDTH_PX, panel - TREE_MIN)),
})

type Resizer = Readonly<{
  /* The edge of the pane that holds the handle. Dragging the left edge left widens the pane. */
  edge: 'left' | 'right'
  bounds: (panel: number) => Readonly<{ min: number; max: number }>
  initial: number
}>

const attachResize = (
  host: HTMLElement,
  offer: (width: number) => void,
  { edge, bounds, initial }: Resizer,
): (() => void) => {
  const pane = host.parentElement
  if (!pane) return () => {}
  const events = new AbortController()
  /* How far the width grows for each pixel the pointer moves right. */
  const grow = edge === 'left' ? -1 : 1
  const clamp = (width: number, panel: number): number => {
    const { min, max } = bounds(panel)
    return Math.round(Math.max(min, Math.min(max, width)))
  }
  let start: { id: number; x: number; width: number; panel: number } | null = null
  const panelWidth = () => pane.parentElement?.clientWidth ?? window.innerWidth
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    host.setPointerCapture(event.pointerId)
    start = {
      id: event.pointerId,
      x: event.clientX,
      width: pane.offsetWidth,
      panel: panelWidth(),
    }
    host.dataset['resizing'] = ''
  }
  const move = (event: PointerEvent) => {
    if (!start || start.id !== event.pointerId) return
    offer(clamp(start.width + grow * (event.clientX - start.x), start.panel))
  }
  const up = (event: PointerEvent) => {
    if (!start || start.id !== event.pointerId) return
    start = null
    delete host.dataset['resizing']
    if (host.hasPointerCapture(event.pointerId)) host.releasePointerCapture(event.pointerId)
  }
  const key = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 64 : 16
    const panel = panelWidth()
    const width = pane.offsetWidth
    switch (event.key) {
      case 'ArrowLeft':
        offer(clamp(width - grow * step, panel))
        break
      case 'ArrowRight':
        offer(clamp(width + grow * step, panel))
        break
      case 'Home':
        offer(bounds(panel).max)
        break
      case 'End':
        offer(bounds(panel).min)
        break
      default:
        return
    }
    event.preventDefault()
  }
  host.addEventListener('pointerdown', down, { signal: events.signal })
  host.addEventListener('pointermove', move, { signal: events.signal })
  host.addEventListener('pointerup', up, { signal: events.signal })
  host.addEventListener('pointercancel', up, { signal: events.signal })
  host.addEventListener('dblclick', () => offer(clamp(initial, panelWidth())), {
    signal: events.signal,
  })
  host.addEventListener('keydown', key, { signal: events.signal })
  return () => events.abort()
}

const resizeStream = (
  name: string,
  resizer: Resizer,
  message: (width: number) => ResearchMessage,
) =>
  Mount.makeStream(name, {}, (element: HTMLElement) =>
    Stream.callback<Message>((queue) =>
      Effect.scoped(
        Effect.gen(function* () {
          const offer = (width: number) =>
            Queue.offerUnsafe(queue, Message.ResearchChanged({ message: message(width) }))
          yield* Effect.acquireRelease(
            Effect.sync(() => attachResize(element, offer, resizer)),
            (dispose) => Effect.sync(dispose),
          )
          return yield* Effect.never
        }),
      ),
    ),
  )

const ResearchResize = resizeStream(
  'ResearchResize',
  { edge: 'left', bounds: sheetBounds, initial: SHEET_DEFAULT_WIDTH_PX },
  (width) => ResearchMessage.SheetResized({ width }),
)

const SideResize = resizeStream(
  'SideResize',
  { edge: 'right', bounds: sideBounds, initial: SIDE_DEFAULT_WIDTH_PX },
  (width) => ResearchMessage.SideResized({ width }),
)

const detail = (model: Model, entry: ResearchDef, h: H<Message>): Content => {
  const t = copy(h)

  const game = model.board.game
  const studies = studyList(game.studies)
  const queued = studies.findIndex((item) => item.id === entry.id)
  const state = stateOf(game, entry)
  const open = state !== 'owned' && game.openActions.includes(entry.id)
  const track = t.catalog.researchTracks[entry.track].label
  const chain = state === 'locked' ? missingPrerequisites(game, entry.id) : []
  const era = Math.max(entry.era, ...chain.map((id) => RESEARCH[id].era))
  const ledger = ledgerOf(model)
  const stalled =
    state === 'owned' || era > game.stage
      ? undefined
      : [...chain, entry.id]
          .map((id) => ({ id, stall: studyStall(game, ledger, id) }))
          .find((item) => item.stall !== null)
  const queueable = era <= game.stage && chain.length > 0
  const adds = (state === 'buy' || queueable) && queued < 0
  const fresh = [...chain, entry.id].filter((id) => !studies.some((item) => item.id === id)).length
  const full = adds && studies.length + fresh > MAX_STUDIES
  const label =
    state === 'owned'
      ? t.research.researched
      : full
        ? t.research.queueFull
        : state === 'buy'
          ? stalled?.stall
            ? t.research.queueStudy(duration(t, game, ledger, entry))
            : t.research.startStudy(duration(t, game, ledger, entry))
          : era > game.stage
            ? t.research.opensIn(t.catalog.eras[era]?.name ?? eraName(era))
            : chain.length > 2
              ? t.research.studyAfterCount(chain.length)
              : chain.length > 0
                ? t.research.studyAfter(chain.map((id) => t.catalog.research[id].name))
                : queued > 0
                  ? t.research.studyNow
                  : stalled?.stall
                    ? t.research.queued
                    : t.research.studying(
                        Math.floor(studyProgressOf(currentStudy(game.studies)) * 100),
                      )
  const first = stalled && stalled.id !== entry.id ? t.catalog.research[stalled.id].name : null
  const consequence = full
    ? t.research.queueFullHelp(MAX_STUDIES)
    : first === null
      ? queued === 0
        ? t.research.atTheFront
        : queued > 0
          ? t.research.everyStudyBehindItWaits
          : t.research.queueToStart
      : null
  const follow = followUps(entry.id)
  const status: Readonly<{ label: string; tone: BadgeVariant }> | null = full
    ? null
    : state === 'owned'
      ? { label: t.research.researched, tone: 'ok' }
      : stalled?.stall
        ? { label: t.research.cannotRunShort, tone: 'warn' }
        : state === 'saving'
          ? queued === 0
            ? { label: t.research.studyingShort, tone: 'default' }
            : { label: t.research.queued, tone: 'secondary' }
          : state === 'locked' || era > game.stage
            ? { label: t.research.locked, tone: 'outline' }
            : { label: t.research.available, tone: 'secondary' }
  const expanded = model.board.research.detailOpen
  return (
    h.aside
      .key('detail')
      /* Its own width, so a closing sheet keeps it while it slides out. */
      .style({ '--detail-w': `${model.board.research.sheetWidth}px` })
      .attr('data-exit', 'gesture')
      .attr('data-peek', expanded ? undefined : '')
      .class(
        cx(
          css({
            position: 'absolute',
            insetBlock: '0',
            right: '0',
            zIndex: '20',
            display: 'flex',
            width: 'var(--detail-w)',
            flexDirection: 'column',
            overflow: 'hidden',
            borderLeftWidth: '1px',
            borderLeftStyle: 'solid',
            borderColor: 'hairline',
            backgroundColor: 'card',
            _compact: {
              insetInline: '0',
              top: 'auto',
              bottom: '0',
              maxHeight: '85%',
              /* One scroll region for the sheet; its controls stay pinned at the bottom. */
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              width: 'auto',
              borderTopLeftRadius: '2xl',
              borderTopRightRadius: '2xl',
              borderTopWidth: '1px',
              borderTopStyle: 'solid',
              borderLeftWidth: '0px',
              paddingBottom: 'env(safe-area-inset-bottom)',
              boxShadow: 'float',
              /* A phone's sheet starts as its header and its button, so the tree keeps the screen. */
              '&[data-peek] > :not([data-detail-keep])': { display: 'none' },
            },
          }),
          'enter-panel',
          'sheet',
        ),
      )
      .children(
        h.button
          .key('handle')
          .attr('type', 'button')
          .attr('data-detail-keep', '')
          .attr('aria-expanded', expanded ? 'true' : 'false')
          .attr('aria-label', expanded ? t.research.hideDetail : t.research.showDetail)
          .on('click', () => Message.ResearchChanged({ message: ResearchMessage.DetailToggled() }))
          .class(
            css({
              display: 'none',
              flexShrink: '0',
              cursor: 'pointer',
              justifyContent: 'center',
              paddingTop: '2.5',
              paddingBottom: '1.5',
              _compact: {
                display: 'flex',
              },
            }),
          )
          .children(
            h.span
              .class(
                css({
                  height: '1',
                  width: '10',
                  borderRadius: 'full',
                  backgroundColor: 'color-mix(in oklab, var(--foreground) 15%, transparent)',
                }),
              )
              .children(),
          ),
        h.div
          .key('resize')
          .attr('role', 'separator')
          .attr('aria-orientation', 'vertical')
          .attr('aria-label', t.research.resizePane)
          .attr('title', t.research.resizePane)
          .attr('aria-valuemin', String(SHEET_MIN_WIDTH_PX))
          .attr('aria-valuemax', String(SHEET_MAX_WIDTH_PX))
          .attr('aria-valuenow', String(Math.round(model.board.research.sheetWidth)))
          .attr('tabindex', '0')
          .onMount(ResearchResize({}))
          .class(
            cx(
              css({
                position: 'absolute',
                insetBlock: '0',
                left: '0',
                zIndex: '10',
                width: '2',
                cursor: 'col-resize',
                touchAction: 'none',
                _focusVisible: {
                  outlineWidth: '2px',
                  outlineStyle: 'solid',
                  outlineColor: 'primary',
                },
                _compact: {
                  display: 'none',
                },
              }),
              'group',
            ),
          )
          .children(
            h.span
              .class(
                css({
                  pointerEvents: 'none',
                  position: 'absolute',
                  insetBlock: '0',
                  left: '0',
                  width: '0.5',
                  backgroundColor: 'transparent',
                  transitionProperty:
                    'color, background-color, border-color, text-decoration-color, fill, stroke',
                  transitionDuration: 'fast',
                  transitionTimingFunction: 'out',
                  '.group:hover &': {
                    backgroundColor: 'color-mix(in oklab, var(--foreground) 20%, transparent)',
                  },
                  '.group[data-resizing] &': {
                    backgroundColor: 'primaryStrong',
                  },
                }),
              )
              .children(),
          ),
        h.div
          .attr('data-detail-keep', '')
          .class(
            css({
              display: 'flex',
              flexShrink: '0',
              alignItems: 'flex-start',
              gap: '3',
              borderBottomWidth: '1px',
              borderBottomStyle: 'solid',
              borderColor: 'hairline',
              paddingInline: '5',
              paddingBlock: '4',
              _compact: { paddingBlock: '2' },
            }),
          )
          .children(
            researchMark(entry, 'lg', state === 'locked', h),
            h.div
              .class(
                css({
                  display: 'flex',
                  minWidth: '0',
                  flex: '1 1 0%',
                  flexDirection: 'column',
                  gap: '1',
                }),
              )
              .children(
                h.div
                  .class(
                    css({
                      display: 'flex',
                      minWidth: '0',
                      alignItems: 'center',
                      gap: '2',
                    }),
                  )
                  .children(
                    h.span
                      .class(
                        css({
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontSize: 'type.17',
                          lineHeight: 'tight',
                          fontWeight: 'semibold',
                          letterSpacing: 'tight',
                        }),
                      )
                      .children(t.catalog.research[entry.id].name),
                    ...(status === null
                      ? []
                      : [
                          badge(
                            h,
                            {
                              variant: status.tone,
                              className: css({
                                flexShrink: '0',
                              }),
                            },
                            [status.label],
                          ),
                        ]),
                  ),
                h.span
                  .class(EYEBROW)
                  .children(`${track} · ${t.catalog.eras[entry.era]?.name ?? eraName(entry.era)}`),
              ),
            button(
              h,
              {
                onClick: Message.ResearchChanged({ message: ResearchMessage.Unfocused() }),
                variant: 'ghost',
                size: 'icon-sm',
                className: css({
                  flexShrink: '0',
                  color: 'mutedForeground',
                }),
                attributes: { 'aria-label': t.research.hideDetail, title: t.research.hideDetail },
              },
              icon(
                h,
                X,
                css({
                  width: '4',
                  height: '4',
                }),
              ),
            ),
          ),
        stalled?.stall
          ? requirement(t, stalled.stall, first, consequence, h)
          : full
            ? fullNotice(MAX_STUDIES, t, h)
            : undefined,
        isPhone() ? queuePanel(model, entry.id, h) : undefined,
        h.div
          .key(entry.id)
          .class(
            cx(
              css({
                minHeight: '0',
                flex: '1 1 0%',
                overflow: 'auto',
                scrollbarWidth: 'thin',
                _compact: { flex: 'none', overflow: 'visible' },
              }),
              'enter-pop',
            ),
          )
          .children(
            h.section
              .class(
                css({
                  borderBottomWidth: '1px',
                  borderBottomStyle: 'solid',
                  borderColor: 'hairline',
                  paddingInline: '5',
                  paddingBlock: '4',
                  '&:last-child': {
                    borderBottomWidth: '0px',
                  },
                }),
              )
              .children(
                h.p
                  .class(
                    css({
                      fontSize: 'type.13',
                      lineHeight: 'relaxed',
                      color: 'color-mix(in oklab, var(--foreground) 85%, transparent)',
                    }),
                  )
                  .children(
                    state === 'owned'
                      ? t.catalog.research[entry.id].blurb
                      : `${t.catalog.research[entry.id].blurb} ${t.catalog.research[entry.id].advice}`,
                  ),
                h.div
                  .class(
                    css({
                      marginTop: '3',
                    }),
                  )
                  .children(terms(entry, h)),
              ),
            open
              ? h.section
                  .class(
                    css({
                      borderBottomWidth: '1px',
                      borderBottomStyle: 'solid',
                      borderColor: 'hairline',
                      paddingInline: '5',
                      paddingBlock: '4',
                      '&:last-child': {
                        borderBottomWidth: '0px',
                      },
                    }),
                  )
                  .children(
                    h.div
                      .class(
                        css({
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '2',
                          fontSize: 'type.12',
                          lineHeight: 'snug',
                          color: 'warn',
                        }),
                      )
                      .children(
                        icon(
                          h,
                          TriangleAlert,
                          css({
                            marginTop: '1px',
                            width: '3.5',
                            height: '3.5',
                            flexShrink: '0',
                          }),
                        ),
                        t.research.openActionItemTheIncidentIt,
                      ),
                  )
              : undefined,
            state === 'owned' ? undefined : costRows(game, ledger, entry, h),
            linkSection(
              t.research.requires,
              entry.requires.map((id) => RESEARCH[id]),
              game,
              h,
            ),
            linkSection(t.research.leadsTo, follow, game, h),
          ),
        h.div
          .attr('data-detail-keep', '')
          .class(
            css({
              display: 'flex',
              flexShrink: '0',
              gap: '2',
              borderTopWidth: '1px',
              borderTopStyle: 'solid',
              borderColor: 'hairline',
              padding: '3',
              _compact: { position: 'sticky', bottom: '0', zIndex: '5', backgroundColor: 'card' },
            }),
          )
          .children(
            button(
              h,
              {
                onClick: Message.ResearchChanged({
                  message:
                    queued > 0
                      ? ResearchMessage.StudyPrioritized({ id: entry.id })
                      : ResearchMessage.Bought({ id: entry.id }),
                }),
                isDisabled:
                  full || !(state === 'buy' || queueable || (state === 'saving' && queued > 0)),
                size: 'lg',
                variant: full
                  ? 'outline'
                  : state === 'buy' || queueable || queued > 0
                    ? 'default'
                    : 'outline',
                className: cx(
                  FIGURE,
                  css({
                    minWidth: '0',
                    flex: '1 1 0%',
                  }),
                ),
              },
              [
                state === 'owned'
                  ? icon(
                      h,
                      Check,
                      css({
                        width: '4',
                        height: '4',
                        color: 'ok',
                      }),
                    )
                  : undefined,
                label,
              ],
            ),
            queued >= 0
              ? button(
                  h,
                  {
                    onClick: Message.ResearchChanged({
                      message: ResearchMessage.StudyCancelled({ id: entry.id }),
                    }),
                    size: 'lg',
                    variant: 'outline',
                  },
                  [t.research.cancel],
                )
              : undefined,
          ),
      )
  )
}

const poolCell = (
  game: Game,
  ledger: Ledger,
  pool: InsightPool,
  blocked: boolean,
  h: H<Message>,
): Content => {
  const t = copy(h)
  const held = game.pools[pool]
  const cap = capOf(game, ledger, pool)
  const share = cap > 0 ? Math.min(1, held / cap) : 0
  return h.div
    .key(pool)
    .attr('data-pool', pool)
    .attr('title', `${insightName(t, pool)} ${t.research.outOf(compact(held), compact(cap))}`)
    .class(
      cx(
        css({
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          gap: '1.5',
          borderRadius: 'md',
          paddingInline: '1.5',
          paddingTop: '1',
          paddingBottom: '2',
        }),
        blocked && css({ backgroundColor: 'warnSoft', boxShadow: 'warnLineStrong' }),
      ),
    )
    .children(
      h.span
        .class(css({ display: 'inline-flex' }))
        .style({ color: poolColor(pool) })
        .children(icon(h, POOL_ICONS[pool], css({ width: '3.5', height: '3.5', flexShrink: '0' }))),
      h.span
        .class(
          css({
            minWidth: '0',
            flex: '1 1 0%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontSize: 'type.11-5',
            color: 'mutedForeground',
          }),
        )
        .children(t.catalog.pools[pool].label),
      h.span
        .class(
          cx(
            FIGURE,
            css({ fontSize: 'type.11-5' }),
            blocked && css({ fontWeight: 'semibold', color: 'danger' }),
          ),
        )
        .children(compact(held)),
      h.span
        .class(
          css({
            position: 'absolute',
            insetInline: '1.5',
            bottom: '1',
            height: '2px',
            overflow: 'hidden',
            borderRadius: 'full',
            backgroundColor: 'color-mix(in oklab, var(--foreground) 10%, transparent)',
          }),
        )
        .children(
          h.span
            .class(
              cx(
                css({ display: 'block', height: '100%', borderRadius: 'full' }),
                blocked
                  ? css({ backgroundColor: 'danger' })
                  : css({
                      backgroundColor: 'color-mix(in oklab, var(--foreground) 40%, transparent)',
                    }),
              ),
            )
            .style({ width: `${share * 100}%` })
            .children(),
        ),
    )
}

/* The pool the running Study waits on, and whether the Study is short of it. */
const shortPool = (game: Game) => {
  const running = currentStudy(game.studies)
  const limit = running ? limitingPool(game) : null
  const need =
    running && limit
      ? (recipeOf(running.id, game.discounts).find(([pool]) => pool === limit)?.[1] ?? 0)
      : 0
  return { limit, blocked: limit !== null && need > game.pools[limit] }
}

/* The button that shows the Insight pools. A dot marks it while the running Study is short of a
   pool. */
/* Phones only: the keyboard's Esc is the way out everywhere else. */
const closeButton = (h: H<Message>): Content => {
  const t = copy(h)
  return h.button
    .key('research-close')
    .attr('type', 'button')
    .attr('data-research-close', '')
    .attr('aria-label', t.hud.close)
    .attr('title', t.hud.close)
    .on('click', () => Message.PanelClosed())
    .class(
      cx(
        css({
          display: 'none',
          flexShrink: '0',
          cursor: 'pointer',
          alignItems: 'center',
          justifyContent: 'center',
          width: '8',
          height: '8',
          borderRadius: 'md',
          color: 'mutedForeground',
          _compact: { display: 'inline-flex' },
        }),
        'press',
      ),
    )
    .children(icon(h, X, css({ width: '4', height: '4' })))
}

const poolsButton = (model: Model, h: H<Message>): Content => {
  const t = copy(h)
  const open = model.board.research.poolsOpen
  const { blocked } = shortPool(model.board.game)
  return h.button
    .key('pools-toggle')
    .attr('type', 'button')
    .attr('data-pools-toggle', '')
    .attr('aria-expanded', open ? 'true' : 'false')
    .attr('title', t.research.pools)
    .on('click', () => Message.ResearchChanged({ message: ResearchMessage.PoolsToggled() }))
    .class(
      cx(
        css({
          position: 'relative',
          display: 'inline-flex',
          flexShrink: '0',
          cursor: 'pointer',
          alignItems: 'center',
          gap: '1.5',
          borderRadius: 'md',
          paddingInline: '2',
          paddingBlock: '1',
          fontSize: 'type.12',
          color: 'mutedForeground',
          _hover: {
            backgroundColor: 'color-mix(in oklab, var(--foreground) 5%, transparent)',
            color: 'foreground',
          },
          _compact: { display: 'none' },
        }),
        open && css({ backgroundColor: 'well', boxShadow: 'well', color: 'foreground' }),
        'press',
      ),
    )
    .children(
      icon(h, Coins, css({ width: '3.5', height: '3.5' })),
      t.hud.pools,
      blocked
        ? h.span
            .attr('data-pools-short', '')
            .class(
              css({
                position: 'absolute',
                top: '0.5',
                right: '0.5',
                width: '1.5',
                height: '1.5',
                borderRadius: 'full',
                backgroundColor: 'danger',
              }),
            )
            .children()
        : undefined,
    )
}

/* A press outside the pools popup closes it. The Pools button toggles it on its own. */
const PoolsDismiss = Mount.makeStream('PoolsDismiss', {}, (element: HTMLElement) =>
  Stream.callback<Message>((queue) =>
    Effect.scoped(
      Effect.gen(function* () {
        const down = (event: PointerEvent) => {
          const target = event.target
          if (!(target instanceof Node) || element.contains(target)) return
          if (target instanceof Element && target.closest('[data-pools-toggle]')) return
          Queue.offerUnsafe(
            queue,
            Message.ResearchChanged({ message: ResearchMessage.PoolsToggled() }),
          )
        }
        yield* Effect.acquireRelease(
          Effect.sync(() => document.addEventListener('pointerdown', down, true)),
          () => Effect.sync(() => document.removeEventListener('pointerdown', down, true)),
        )
        return yield* Effect.never
      }),
    ),
  ),
)

/* The Insight pools the player holds, in a popover beside the left column, clear of the tracks. The pool the
   running Study waits on is marked, held or not. */
const poolList = (model: Model, h: H<Message>): Content => {
  const game = model.board.game
  const ledger = ledgerOf(model)
  const { limit, blocked } = shortPool(game)
  return h.div
    .key('pools')
    .onMount(PoolsDismiss({}))
    .attr('role', 'group')
    .attr('aria-label', copy(h).research.pools)
    .attr('data-exit', 'gesture')
    .style({ '--transform-origin': 'top left' })
    .class(
      cx(
        FLOAT,
        css({
          position: 'absolute',
          top: '3',
          left: 'calc(100% + 0.5rem)',
          width: '72',
          zIndex: '30',
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          columnGap: '1',
          rowGap: '0.5',
          padding: '2',
          _compact: { display: 'none' },
        }),
        'enter-pop',
      ),
    )
    .children(
      ...POOL_ORDER.filter((pool) => pool === limit || game.pools[pool] >= 1).map((pool) =>
        poolCell(game, ledger, pool, pool === limit && blocked, h),
      ),
    )
}

export const researchPanel = (
  h: H<Message>,
  model: Model,
): View.Content<Message> | View.Input<Message> => {
  if (model.panel !== 'research') return undefined
  const t = copy(h)

  const focus = focusOf(model)
  const track = model.board.research.track ?? focus.track
  const found = foundIn(t, model.board.research.query)
  const unsampled = unsampledOf(ledgerOf(model))
  const open = model.board.research.sheetOpen
  return h.div
    .key('research')
    .onMount(PanelBack({}))
    .attr('data-research-panel', '')
    .attr('data-exit', 'gesture')
    .style({
      '--sheet-w': open ? `${model.board.research.sheetWidth}px` : '0px',
      '--side-w': `${model.board.research.sideWidth}px`,
    })
    .class(
      cx(
        css({
          position: 'absolute',
          inset: '0',
          zIndex: '30',
          backgroundColor: 'canvas',
        }),
        'enter-backdrop',
      ),
    )
    .children(
      h.div
        .key('tree-pane')
        .onMount(ResearchTree({}))
        .class(
          css({
            position: 'absolute',
            insetBlock: '0',
            left: '0',
            right: 'var(--sheet-w)',
            display: 'flex',
            transition: 'right 320ms var(--ease-drawer)',
            '[data-research-panel]:has([data-resizing]) &': { transition: 'none' },
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            _compact: {
              right: '0',
              flexDirection: 'column',
            },
          }),
        )
        .children(
          h.div
            .key('side')
            .class(
              css({
                position: 'relative',
                display: 'flex',
                width: 'var(--side-w)',
                flexShrink: '0',
                flexDirection: 'column',
                backgroundColor: 'card',
                borderRightWidth: '1px',
                borderRightStyle: 'solid',
                borderColor: 'hairline',
                _compact: { width: 'auto', borderRightWidth: '0' },
              }),
            )
            .children(
              h.div
                .class(
                  css({
                    display: 'flex',
                    flexShrink: '0',
                    flexDirection: 'column',
                    gap: '3',
                    paddingInline: '4',
                    paddingTop: '5',
                    paddingBottom: '4',
                    _compact: {
                      height: '11',
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingBlock: '0',
                    },
                  }),
                )
                .children(
                  h.div
                    .class(
                      css({
                        display: 'flex',
                        flexShrink: '0',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '2',
                      }),
                    )
                    .children(
                      h.span
                        .class(
                          css({
                            flexShrink: '0',
                            fontSize: 'type.15',
                            fontWeight: 'semibold',
                            letterSpacing: 'tight',
                          }),
                        )
                        .children(t.research.research),
                      closeButton(h),
                      poolsButton(model, h),
                    ),
                  searchBox(model, focus, found, h),
                  unsampled.share >= 0.01
                    ? h.span
                        .class(
                          css({
                            display: 'flex',
                            flexShrink: '0',
                            alignItems: 'center',
                            gap: '1',
                            fontSize: 'type.11-5',
                            color: 'warn',
                          }),
                        )
                        .attr('title', t.hud.unsampledHint)
                        .children(
                          icon(h, TriangleAlert, css({ width: '3', height: '3' })),
                          t.hud.unsampled(Math.round(unsampled.share * 100)),
                        )
                    : undefined,
                ),
              trackList(model, focus, track, found, h),
              isPhone() ? undefined : queuePanel(model, open ? focus.id : null, h),
              model.board.research.poolsOpen ? poolList(model, h) : undefined,
              h.div
                .key('side-resize')
                .attr('role', 'separator')
                .attr('aria-orientation', 'vertical')
                .attr('aria-label', t.research.resizePane)
                .attr('title', t.research.resizePane)
                .attr('aria-valuemin', String(SIDE_MIN_WIDTH_PX))
                .attr('aria-valuemax', String(SIDE_MAX_WIDTH_PX))
                .attr('aria-valuenow', String(Math.round(model.board.research.sideWidth)))
                .attr('tabindex', '0')
                .onMount(SideResize({}))
                .class(
                  cx(
                    css({
                      position: 'absolute',
                      insetBlock: '0',
                      right: '-1',
                      zIndex: '10',
                      width: '2',
                      cursor: 'col-resize',
                      touchAction: 'none',
                      _focusVisible: {
                        outlineWidth: '2px',
                        outlineStyle: 'solid',
                        outlineColor: 'primary',
                      },
                      _compact: { display: 'none' },
                    }),
                    'group',
                  ),
                )
                .children(
                  h.span
                    .class(
                      css({
                        pointerEvents: 'none',
                        position: 'absolute',
                        insetBlock: '0',
                        left: '0.5',
                        width: '0.5',
                        backgroundColor: 'transparent',
                        transitionProperty: 'background-color',
                        transitionDuration: 'fast',
                        transitionTimingFunction: 'out',
                        '.group:hover &': {
                          backgroundColor:
                            'color-mix(in oklab, var(--foreground) 20%, transparent)',
                        },
                        '.group[data-resizing] &': { backgroundColor: 'primaryStrong' },
                      }),
                    )
                    .children(),
                ),
            ),
          h.div
            .class(
              css({
                position: 'relative',
                minWidth: '0',
                minHeight: '0',
                flex: '1 1 0%',
              }),
            )
            .children(
              h.div
                .key('scroll')
                .attr('data-research-scroll', '')
                .class(
                  css({
                    position: 'absolute',
                    inset: '0',
                    cursor: 'grab',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    scrollbarWidth: 'thin',
                    _compact: {
                      overflowY: 'auto',
                      borderTopWidth: '1px',
                      borderTopStyle: 'solid',
                      borderColor: 'hairline',
                    },
                  }),
                )
                .children(
                  h.div
                    .class(
                      css({
                        width: 'max-content',
                        minWidth: '100%',
                        _compact: {
                          paddingBottom: '68vh',
                        },
                      }),
                    )
                    .children(...tree(model, focus, track, found, h)),
                ),
            ),
        ),
      open ? detail(model, focus, h) : undefined,
    )
}
