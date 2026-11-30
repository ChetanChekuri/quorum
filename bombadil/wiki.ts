// Bombadil specification for the wiki: every page, with extra weight on the Component cards,
// the Design boards, and the practice boards.
import { always, eventually, extract, now } from '@antithesishq/bombadil'
import { actions, registerCustomAction, weighted } from '@antithesishq/bombadil/browser'
import { clicks, inputs, navigation, scroll } from '@antithesishq/bombadil/browser/defaults/actions'
import sitemap from '../apps/wiki/dist/site/sitemap.xml' with { type: 'text' }
import { boardGestures, keys, revealBoards, viewports } from './shared.ts'

export * from '@antithesishq/bombadil/browser/defaults/properties'
export { controlsHaveNames, noBrokenText, noHorizontalOverflow } from './shared.ts'

const PAGES = Array.from(sitemap.matchAll(/<loc>https:\/\/[^/]+(\/[^<]*)<\/loc>/g), (m) => m[1]!)
const BOARDS = ['/play/place-components', '/play/wire-nodes', '/play/move-and-select']
const CARDS = PAGES.filter((path) => /^\/components\/[^/]+$/.test(path))
const DESIGNS = PAGES.filter((path) => path.startsWith('/patterns/'))

const visit = registerCustomAction('visit', async (_document, window, path: string) => {
  window.location.assign(path)
})

const visits = (paths: ReadonlyArray<string>) => actions(() => paths.map((path) => visit(path)))

/** Jumps straight to a page, most often to one with cards or boards on it. */
const jumps = weighted([
  [2, visits(BOARDS)],
  [2, visits(CARDS)],
  [1, visits(DESIGNS)],
  [1, visits(PAGES)],
])

export const wikiActions = weighted([
  [30, clicks],
  [10, inputs],
  [10, scroll],
  [5, navigation],
  [30, boardGestures],
  [10, keys],
  [4, viewports],
  [6, jumps],
  [10, revealBoards],
])

const ISLANDS =
  '[role="img"][data-lazy-island], [data-lazy-island] > [role="img"], [role="application"]'

/** Islands (cards, Design boards, practice boards) whose canvas has not drawn yet. */
const undrawn = extract((state) =>
  Array.from(state.document.querySelectorAll(ISLANDS))
    .filter((island) => island.querySelector('canvas') === null)
    .map((island) => island.getAttribute('aria-label') ?? ''),
)

const page = extract((state) => state.window.location.pathname)

/** Every card and board on a page draws its canvas within a few seconds of the page opening. */
export const islandsDraw = always(() => {
  const opened = page.current
  return now(() => undrawn.current.length === 0).or(
    eventually(() => undrawn.current.length === 0 || page.current !== opened).within(10, 'seconds'),
  )
})

const practiceCash = extract((state) =>
  Array.from(state.document.querySelectorAll('section[aria-label] span'))
    .map((span) => span.textContent ?? '')
    .filter((text) => /\$/.test(text) && /-\s*\$|\$\s*-/.test(text)),
)

/** A practice board never spends more Cash than it has. */
export const practiceCashNeverNegative = always(() => practiceCash.current.length === 0)

const notFound = extract((state) => state.document.title.toLowerCase().includes('not found'))

/** No link leads to the not-found page. */
export const noNotFoundPage = always(() => !notFound.current)
