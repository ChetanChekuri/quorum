import { Router } from '@effect/ui'
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { Locator, TestHost } from '@effect/ui/testing'
import { Effect, Layer } from 'effect'
import { TestClock } from 'effect/testing'
import { expect, it, vi } from 'vitest'
import { copyIn } from '../i18n/messages.ts'
import { splashWords } from '../i18n/splash/index.ts'
import { App } from './App.ts'
import { AppRoute } from './routes.ts'

const saved = new Map<string, string>()
vi.mock('../game/storage.ts', async (original) => ({
  ...(await original<typeof import('../game/storage.ts')>()),
  readStored: (key: string) => saved.get(key) ?? null,
}))

const played: Array<string> = []
vi.mock('../game/sound.ts', async (original) => ({
  ...(await original<typeof import('../game/sound.ts')>()),
  play: (sound: string) => void played.push(sound),
}))

const testLayers = Layer.mergeAll(
  TestClock.layer(),
  Router.memory({ routes: AppRoute, url: '/' }),
).pipe(Layer.provideMerge(TestHost.layer()))

it('boots into the title and founds a company through the wizard', async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(App, { route: AppRoute.Title() })

        yield* play.click(HtmlLocator.role('button', { name: 'Clock in' }))
        expect(played).toEqual(['clockin'])
        yield* TestClock.adjust('900 millis')
        yield* play.expect(Locator.text('Start a company')).toExist()

        yield* play.click(HtmlLocator.role('button', { name: 'Start a company' }))
        yield* play.expect(Locator.text('Company name')).toExist()
        yield* play.type(HtmlLocator.label('Company name'), 'Acme')

        yield* play.click(Locator.attr('data-key', 'next'))
        yield* play.click(Locator.attr('data-key', 'e-commerce'))
        yield* play.click(Locator.attr('data-key', 'next'))

        yield* play.click(Locator.attr('data-key', 'chaos-monkey'))
        yield* play.expect(Locator.text('Chaos Monkey')).toExist()
        yield* play.expect(Locator.text('Found Acme')).toExist()

        expect(play.root.text()).toContain('E-commerce')
      }),
    ).pipe(Effect.provide(testLayers)),
  )
})

it('opens the title in the saved language', async () => {
  saved.set('quorum.prefs.v1', JSON.stringify({ locale: 'ja' }))
  try {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, { route: AppRoute.Title() })
          yield* play.click(HtmlLocator.role('button', { name: splashWords('ja').clockIn }))
          expect(played.at(-1)).toBe('clockin')
          yield* TestClock.adjust('900 millis')
          /* The title loads the locale's copy itself; wait for that import, then check the menu. */
          yield* Effect.promise(() =>
            vi.waitFor(() => expect(copyIn('ja')).not.toBe(copyIn('en')), { timeout: 4_000 }),
          )
          yield* play.expect(Locator.text('会社を始める')).toExist()
        }),
      ).pipe(Effect.provide(testLayers)),
    )
  } finally {
    saved.clear()
  }
})
