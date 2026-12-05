import { Router } from 'effect/ui'
import { BrowserHost, BrowserRouter } from 'effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './app/App.ts'
import { AppRoute } from './app/routes.ts'
import { startMotion } from './game/motion.ts'
import { muteSentry, startSentry } from './platform/sentry.ts'
import './styles.css'

startSentry()

const root = document.documentElement
addEventListener('keydown', () => (root.dataset['input'] = 'keyboard'), true)
addEventListener('pointerdown', () => (root.dataset['input'] = 'pointer'), true)

/* A deploy replaces the hashed chunks, so a page loaded before it can fail to import the
   title, the game, or the board's renderer. Reload to fetch the new ones, once per build:
   this chunk's own hashed URL names the build, so a later deploy reloads again and a broken
   one does not loop. The error is the old build's, so it is not reported. */
addEventListener('vite:preloadError', () => {
  if (sessionStorage.getItem('quorum-chunk-reload') === import.meta.url) return
  sessionStorage.setItem('quorum-chunk-reload', import.meta.url)
  muteSentry()
  location.reload()
})

const container = document.getElementById('root')!
container.replaceChildren()

const Main = BrowserHost.mount(App, Router.props(AppRoute), container).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute })),
)

Layer.launch(Main).pipe(Effect.runFork)

startMotion(document.body)
