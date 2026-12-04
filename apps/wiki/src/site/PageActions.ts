import { Command, UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { Effect, Schema } from 'effect'
import { Check, ClipboardCopy, ExternalLink, FileText } from 'lucide'
import { css } from '@quorum/styled-system/css'
import { langOf } from '../i18n/lang.ts'
import { Locale } from '../i18n/locale.ts'
import { WIKI_ORIGIN } from '../site.ts'
import { icon } from './icon.ts'

export const PageActionsMessage = UiSchema.TaggedEnum({
  Copy: {},
  Copied: {},
  Failed: {},
  Settled: {},
})

const CopyMarkdown = Command.make('CopyMarkdown', { args: { href: Schema.String } }, ({ href }) =>
  Effect.tryPromise(async () => {
    const response = await fetch(href)
    if (!response.ok) throw new Error(String(response.status))
    await navigator.clipboard.writeText(await response.text())
  }).pipe(
    Effect.as(PageActionsMessage.Copied()),
    Effect.orElseSucceed(() => PageActionsMessage.Failed()),
  ),
)

const ResetLabel = Command.make('ResetLabel', {}, () =>
  Effect.promise(() => new Promise<void>((resolve) => setTimeout(resolve, 2000))).pipe(
    Effect.as(PageActionsMessage.Settled()),
  ),
)

const ACTION = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  borderRadius: 'md',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  paddingInline: '2.5',
  paddingBlock: '1',
  fontSize: 'type.12',
  color: 'mutedForeground',
  _hover: { backgroundColor: 'muted', color: 'foreground' },
})

const ICON = css({ width: '3.5', height: '3.5' })

export const markdownHref = (path: string): string => `${path}.md`

export const PageActions = Html.component({
  name: 'PageActions',
  props: Schema.Struct({ path: Schema.String, locale: Locale }),
  model: Schema.Struct({ state: Schema.Literals(['idle', 'copied', 'failed']) }),
  message: PageActionsMessage,
}).make({
  init: () => ({ state: 'idle' as const }),
  update: {
    Copy: ($) => $.run(CopyMarkdown.make({ href: markdownHref($.props.path) })),
    Copied: ($) => $.evolve({ state: 'copied' as const }).run(ResetLabel.make({})),
    Failed: ($) => $.evolve({ state: 'failed' as const }).run(ResetLabel.make({})),
    Settled: ($) => $.evolve({ state: 'idle' as const }),
  },
  view: (h, model) => {
    const t = langOf(h.props.locale).t.article.actions
    const href = markdownHref(h.props.path)
    const prompt = encodeURIComponent(t.prompt(`${WIKI_ORIGIN}${href}`))
    return h.div
      .attr('role', 'group')
      .attr('aria-label', t.label)
      .attr('aria-live', 'polite')
      .class(css({ marginTop: '4', display: 'flex', flexWrap: 'wrap', gap: '2' }))
      .children(
        h.button
          .attr('type', 'button')
          .on('click', PageActionsMessage.Copy())
          .class(ACTION)
          .children(
            icon(h, model.state === 'copied' ? Check : ClipboardCopy, ICON),
            model.state === 'copied' ? t.copied : model.state === 'failed' ? t.failed : t.copy,
          ),
        h.a
          .attr('href', href)
          .class(ACTION)
          .children(icon(h, FileText, ICON), t.markdown),
        h.a
          .attr('href', `https://claude.ai/new?q=${prompt}`)
          .attr('target', '_blank')
          .attr('rel', 'noopener noreferrer')
          .class(ACTION)
          .children(icon(h, ExternalLink, ICON), t.claude),
        h.a
          .attr('href', `https://chatgpt.com/?q=${prompt}`)
          .attr('target', '_blank')
          .attr('rel', 'noopener noreferrer')
          .class(ACTION)
          .children(icon(h, ExternalLink, ICON), t.chatgpt),
      )
  },
})
