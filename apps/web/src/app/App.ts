import { Command, Component, Head, Router, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Option, Schema } from 'effect'
import { parsePrefs } from '../game/prefs-schema.ts'
import { play, setMuted, setVolume } from '../game/sound.ts'
import { PREFS_KEY, readStored } from '../game/storage.ts'
import { Locale } from '../i18n/index.ts'
import { AppRoute } from './routes.ts'
import { Boot } from './boot.ts'
import { splash } from './title/Splash.ts'
import { loadPrefs } from '../game/prefs-store.ts'

/* The splash needs neither page. Both load in their own chunks while the
   player reads the badge, so the splash paints without them. */
const TitlePage = Component.lazy('TitlePage', () =>
  import('./title/TitlePage.ts').then((module) => module.TitlePage),
)
const CompanyPage = Component.lazy('CompanyPage', () =>
  import('./game/CompanyPage.ts').then((module) => module.CompanyPage),
)

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ClockedIn: {},
  TitleRevealed: {},
})
export type AppMessage = typeof AppMessage.Type

/* The splash needs no Solver, so the game installs it after the first paint. A Node
   host installs it before tests run, and there is nothing left to fetch there. */
const installSolver = Effect.promise(async () => {
  if (typeof window === 'undefined') return
  const { solverReady } = await import('@quorum/simulation/host/browser')
  await solverReady
})

const PreloadPages = Command.make('PreloadPages', {}, () =>
  installSolver.pipe(
    Effect.andThen(Effect.promise(() => Promise.all([TitlePage.preload(), CompanyPage.preload()]))),
    Effect.as(Component.noop),
  ),
)

/* The splash holds the menu back for one beat after the badge goes in. */
export const RevealTitle = Command.make('RevealTitle', {}, () =>
  Effect.sleep('900 millis').pipe(Effect.as(AppMessage.TitleRevealed())),
)

/* The title page applies the saved sound settings, but it has not loaded yet,
   so the clock-in reads them itself. */
const PlayClockIn = Command.make('PlayClockIn', {}, () =>
  Effect.sync(() => {
    const stored = readStored(PREFS_KEY)
    const prefs = stored === null ? Option.none() : parsePrefs(stored)
    if (Option.isSome(prefs)) {
      setMuted(prefs.value.muted)
      setVolume(prefs.value.volume)
    }
    play('clockin')
    return Component.noop
  }),
)

const AppModel = Schema.Struct({
  route: AppRoute,
  boot: Boot,
  locale: Locale,
})
type AppModel = typeof AppModel.Type

const App = Html.component({
  name: 'App',
  props: Schema.Struct({ route: AppRoute }),
  model: AppModel,
  message: AppMessage,
}).make({
  init: ($) =>
    $.set({
      route: $.props.route,
      boot: { _tag: 'Shut' },
      locale: loadPrefs().locale,
    }).run(PreloadPages.make()),

  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route }),

    ClockedIn: ($) => {
      if ($.model.boot._tag !== 'Shut') return $.model
      return $.set({ ...$.model, boot: { _tag: 'Clocking' } }).run(
        PlayClockIn.make(),
        RevealTitle.make(),
      )
    },

    TitleRevealed: ($) => $.evolve({ boot: { _tag: 'Ready' } }),
  },

  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
  ],

  head: () => [Head.title('Quorum')],

  view: (h, model) => {
    if (model.boot._tag !== 'Ready')
      return splash(h, {
        clocking: model.boot._tag === 'Clocking',
        locale: model.locale,
        onClockIn: AppMessage.ClockedIn,
      })
    /* A page whose chunk has not arrived yet shows the boot screen from index.html. */
    const loading = () =>
      h.div
        .class('boot')
        .children(
          h.span.class('boot-word').children('quorum'),
          h.span.class('boot-bar').attr('aria-hidden', 'true').children(),
          h.span.class('boot-note').attr('role', 'status').children('Loading'),
        )
    if (
      model.route._tag === 'Company' ||
      model.route._tag === 'Sandbox' ||
      model.route._tag === 'Challenge' ||
      model.route._tag === 'Room'
    )
      return CompanyPage(h, {
        key:
          model.route._tag === 'Sandbox'
            ? `sandbox-${model.route.params.sandbox}`
            : model.route._tag === 'Challenge'
              ? `challenge-${model.route.params.challenge}`
              : model.route._tag === 'Room'
                ? `room-${model.route.params.room}`
                : 'company',
        props: { route: model.route },
        fallback: loading,
      })
    const menu = model.route._tag === 'Menu' ? model.route.params.menu : 'main'
    return TitlePage(h, { key: 'title', props: { menu }, fallback: loading })
  },
})

export { App }
