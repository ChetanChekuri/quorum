import { HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { afterEach, beforeAll, it, vi } from 'vitest'
import { PREFS_KEY } from '../game/storage.ts'
import { copyIn, loadLocale } from '../i18n/messages.ts'
import { App } from './App.ts'
import { AppRoute } from './routes.ts'

beforeAll(() => loadLocale('fr'))

afterEach(() => {
  vi.unstubAllGlobals()
})

it('greets on the splash in the saved language', () => {
  const saved = JSON.stringify({ locale: 'fr' })
  vi.stubGlobal('window', {
    localStorage: { getItem: (key: string) => (key === PREFS_KEY ? saved : null) },
  })
  HtmlScene.start(App, { route: AppRoute.Title() })
    .expect(Locator.text(copyIn('fr').title.insertBadge))
    .toExist()
})
