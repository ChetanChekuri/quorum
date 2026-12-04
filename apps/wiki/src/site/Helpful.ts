import { Command, UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { Effect, Schema } from 'effect'
import { css } from '@quorum/styled-system/css'
import { langOf } from '../i18n/lang.ts'
import { Locale } from '../i18n/locale.ts'
import { captureFeedback } from '../platform/analytics.ts'

const HelpfulMessage = UiSchema.TaggedEnum({
  Answered: { helpful: Schema.Boolean },
  Sent: {},
})

const Send = Command.make(
  'SendFeedback',
  { args: { path: Schema.String, helpful: Schema.Boolean } },
  ({ path, helpful }) =>
    Effect.sync(() => {
      captureFeedback(path, helpful)
      return HelpfulMessage.Sent()
    }),
)

const BUTTON = css({
  borderRadius: 'md',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  paddingInline: '3',
  paddingBlock: '1',
  fontSize: 'type.12',
  _hover: { backgroundColor: 'muted' },
})

/** An anonymous yes or no on a page, sent to analytics so the team can see which pages fail readers. */
export const Helpful = Html.component({
  name: 'Helpful',
  props: Schema.Struct({ path: Schema.String, locale: Locale }),
  model: Schema.Struct({ answered: Schema.Boolean }),
  message: HelpfulMessage,
}).make({
  init: () => ({ answered: false }),
  update: {
    Answered: ($, { helpful }) =>
      $.evolve({ answered: true }).run(Send.make({ path: $.props.path, helpful })),
    Sent: ($) => $.model,
  },
  view: (h, model) => {
    const t = langOf(h.props.locale).t.article.helpful
    return h.div
      .class(
        css({
          marginBottom: '5',
          display: 'flex',
          alignItems: 'center',
          gap: '2',
          fontSize: 'type.13',
        }),
      )
      .children(
        model.answered
          ? h.span
              .attr('role', 'status')
              .class(css({ color: 'mutedForeground' }))
              .children(t.thanks)
          : h.span.children(
              h.span.class(css({ marginRight: '3' })).children(t.question),
              h.button
                .attr('type', 'button')
                .on('click', HelpfulMessage.Answered({ helpful: true }))
                .class(BUTTON)
                .children(t.yes),
              ' ',
              h.button
                .attr('type', 'button')
                .on('click', HelpfulMessage.Answered({ helpful: false }))
                .class(BUTTON)
                .children(t.no),
            ),
      )
  },
})
