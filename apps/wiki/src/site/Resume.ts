import type { View } from 'effect/ui'
import type { H } from 'effect/ui/html/Html'
import { ArrowRight } from 'lucide'
import { css } from '@quorum/styled-system/css'
import { langOf } from '../i18n/lang.ts'
import type { Locale } from '../i18n/locale.ts'
import { icon } from './icon.ts'
import { placeOf, resumeOf, stepsOf } from './paths.ts'

/** A returning reader's next unread step, from the path they read most recently. */
export const Resume = <Msg>(
  h: H<Msg>,
  locale: Locale,
  visited: ReadonlyArray<string>,
): View.Content<Msg> => {
  for (const path of [...visited].reverse()) {
    const place = placeOf<Msg>(locale, path)
    if (place === null) continue
    const next = resumeOf<Msg>(locale, place.path, visited)
    if (next === null) continue
    const l = langOf(locale)
    const steps = stepsOf<Msg>(locale, place.path)
    const done = steps.filter((step) => visited.includes(step.path)).length
    return h.a
      .attr('href', next.path)
      .class(
        css({
          marginBlock: '6',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '4',
          borderRadius: 'lg',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: 'border',
          paddingInline: '5',
          paddingBlock: '4',
          _hover: { backgroundColor: 'muted' },
        }),
      )
      .children(
        h.span.children(
          h.span
            .class(css({ display: 'block', fontSize: 'type.12', color: 'mutedForeground' }))
            .children(
              `${l.t.pathNav.resume} · ${l.t.paths[place.path.id].title} · ${l.t.pathNav.place(done, steps.length)}`,
            ),
          h.span
            .class(css({ display: 'block', fontSize: 'type.16', fontWeight: 'medium' }))
            .children(next.title),
        ),
        icon(h, ArrowRight, css({ width: '4', height: '4' })),
      )
  }
  return h.span.children()
}
