import { Router } from 'effect/ui'
import { BrowserHost, BrowserRouter } from 'effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './app/App.ts'
import { AppRoute } from './app/routes.ts'
import { startMotion } from './game/motion.ts'
import { startSentry } from './platform/sentry.ts'
import './styles.css'

startSentry()

const root = document.documentElement
addEventListener('keydown', () => (root.dataset['input'] = 'keyboard'), true)
addEventListener('pointerdown', () => (root.dataset['input'] = 'pointer'), true)

/* A deploy replaces the hashed chunks, so a page loaded before it can fail to import the
   title or the game. Reload once to fetch the new ones. */
addEventListener('vite:preloadError', () => {
  if (sessionStorage.getItem('quorum-chunk-reload') !== null) return
  sessionStorage.setItem('quorum-chunk-reload', '1')
  location.reload()
})

const container = document.getElementById('root')!
container.replaceChildren()

const Main = BrowserHost.mount(App, Router.props(AppRoute), container).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute })),
)

Layer.launch(Main).pipe(Effect.runFork)

startMotion(document.body)
