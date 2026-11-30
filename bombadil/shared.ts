// Properties and actions both specifications share: pointer gestures on the Pixi boards,
// keys, viewport sizes, and layout and accessibility invariants.
import { always, extract } from '@antithesishq/bombadil'
import {
  actions,
  getFingerprint,
  registerCustomAction,
  type ActionTemplate,
} from '@antithesishq/bombadil/browser'

/** Every canvas, and every board host, that has a visible box inside the viewport. */
const surfaces = extract((state) => {
  const { document, window } = state
  const hosts = document.querySelectorAll('canvas, [role="application"]')
  return Array.from(hosts).flatMap((element) => {
    const rect = element.getBoundingClientRect()
    const left = Math.max(0, rect.left)
    const top = Math.max(0, rect.top)
    const right = Math.min(window.innerWidth, rect.right)
    const bottom = Math.min(window.innerHeight, rect.bottom)
    if (right - left < 24 || bottom - top < 24) return []
    return [{ fingerprint: getFingerprint(element), left, top, right, bottom }]
  })
})

/** Taps, double taps, and drags at random points on a visible board. */
export const boardGestures = actions(() =>
  surfaces.current.flatMap(({ fingerprint, left, top, right, bottom }): ActionTemplate[] => {
    const x: [number, number] = [Math.ceil(left + 4), Math.floor(right - 4)]
    const y: [number, number] = [Math.ceil(top + 4), Math.floor(bottom - 4)]
    return [
      { Click: { fingerprint, point: { x, y } } },
      { DoubleClick: { fingerprint, point: { x, y } } },
      { MouseDrag: { from: { x, y }, to: { x, y }, steps: [2, 12], delayMillis: [0, 30] } },
      { MouseDrag: { from: { x, y }, to: { x, y }, steps: [2, 12], delayMillis: [0, 30] } },
      { ScrollDown: { origin: { x: (left + right) / 2, y: (top + bottom) / 2 }, distance: 120 } },
      { ScrollUp: { origin: { x: (left + right) / 2, y: (top + bottom) / 2 }, distance: 120 } },
    ]
  }),
)

const offscreenBoards = extract((state) => {
  const { document, window } = state
  return Array.from(document.querySelectorAll('canvas')).flatMap((canvas, index) => {
    const rect = canvas.getBoundingClientRect()
    const visible = rect.bottom > 24 && rect.top < window.innerHeight - 24
    return visible || rect.width === 0 ? [] : [index]
  })
})

const showBoard = registerCustomAction('showBoard', async (document, _window, index: number) => {
  document.querySelectorAll('canvas')[index]?.scrollIntoView({ block: 'center' })
})

/** Scrolls a board that is below or above the fold into view, so gestures can reach it. */
export const revealBoards = actions(() => offscreenBoards.current.map((index) => showBoard(index)))

// Key codes: Tab, Enter, Escape, Space, arrows, Delete, Backspace, and a few letter shortcuts.
const KEYS = [9, 13, 27, 32, 37, 38, 39, 40, 46, 8, 65, 67, 68, 70, 82, 86, 90, 191]

export const keys = actions(() => KEYS.map((code): ActionTemplate => ({ PressKey: { code } })))

/** Phone, tablet, and desktop sizes, so layout is checked at every width players use. */
export const viewports = actions((): ActionTemplate[] => [
  { SetViewport: { width: [320, 480], height: [560, 900] } },
  { SetViewport: { width: [700, 1100], height: [600, 1000] } },
  { SetViewport: { width: [1200, 1680], height: [700, 1050] } },
])

const overflow = extract((state) => {
  const { document, window } = state
  const page = document.scrollingElement ?? document.documentElement
  return page.scrollWidth - window.innerWidth
})

/** The page never scrolls sideways: content fits the viewport at every width. */
export const noHorizontalOverflow = always(() => overflow.current <= 1)

const brokenText = extract((state) => {
  const text = state.document.body?.innerText ?? ''
  return Array.from(
    text.matchAll(/.{0,40}(?:\bNaN\b|\bundefined\b|\[object \w+\]|-?Infinity\b).{0,40}/g),
    (match) => match[0],
  )
})

/** No number or value renders as NaN, undefined, Infinity, or [object Object]. */
export const noBrokenText = always(() => brokenText.current.length === 0)

const unnamedControls = extract((state) => {
  const { document } = state
  const controls = document.querySelectorAll('button, a[href], [role="button"], input, select')
  return Array.from(controls)
    .filter((element) => {
      if (!(element instanceof HTMLElement) || element.offsetParent === null) return false
      if (element.closest('[aria-hidden="true"], [inert]')) return false
      if (element instanceof HTMLInputElement && element.type === 'hidden') return false
      const labelled = element.getAttribute('aria-labelledby')
      const named =
        (element.getAttribute('aria-label') ?? '').trim() !== '' ||
        (element.getAttribute('title') ?? '').trim() !== '' ||
        (element.textContent ?? '').trim() !== '' ||
        (labelled !== null && (document.getElementById(labelled)?.textContent ?? '').trim()) ||
        ('labels' in element &&
          Array.from((element as HTMLInputElement).labels ?? []).some(
            (label) => (label.textContent ?? '').trim() !== '',
          )) ||
        element.querySelector('img[alt]:not([alt=""]), svg[aria-label], [aria-label]') !== null
      return !named
    })
    .map((element) => element.outerHTML.slice(0, 160))
})

/** Every visible control has an accessible name a screen reader can announce. */
export const controlsHaveNames = always(() => unnamedControls.current.length === 0)
