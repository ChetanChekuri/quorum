// Bombadil specification for the game: the title menus, the board, every Sandbox and Challenge,
// and importing save files that are not saves.
import { always, eventually, extract, now } from '@antithesishq/bombadil'
import { actions, registerCustomAction, weighted } from '@antithesishq/bombadil/browser'
import { clicks, inputs, navigation, scroll } from '@antithesishq/bombadil/browser/defaults/actions'
import { MENU_PAGES } from '../apps/web/src/game/menu-pages.ts'
import { boardGestures, keys, revealBoards, viewports } from './shared.ts'

export * from '@antithesishq/bombadil/browser/defaults/properties'
export { controlsHaveNames, noBrokenText, noHorizontalOverflow } from './shared.ts'

// Guided Sandboxes and Challenges are reached through their menus: Bombadil's bundler follows
// every import of the Simulation's files, even type-only ones, and cannot load the Simulation.
const ROUTES = ['/', '/company', ...MENU_PAGES.map((page) => `/${page}`), '/sandbox/free']

const visit = registerCustomAction('visit', async (_document, window, path: string) => {
  window.location.assign(path)
})

const visits = actions(() => ROUTES.map((path) => visit(path)))

/* Headless Chrome never shows the file dialog, so an import is one step here: press the
   import button, then hand its picker a file, the way a player picks one in the dialog. */
const importFile = registerCustomAction(
  'importFile',
  async (document, window, name: string, content: string) => {
    const button = Array.from(document.querySelectorAll('button')).find(
      (element) => /import/i.test(element.textContent ?? '') && element.offsetParent !== null,
    )
    if (button === undefined) return
    button.click()
    await new Promise((resolve) => window.setTimeout(resolve, 100))
    const inputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]')
    const input = inputs[inputs.length - 1]
    if (input === undefined) return
    const files = new window.DataTransfer()
    files.items.add(new window.File([content], name, { type: 'text/plain' }))
    input.files = files.files
    input.dispatchEvent(new window.Event('change'))
  },
)

const importButton = extract((state) =>
  Array.from(state.document.querySelectorAll('button')).some(
    (element) => /import/i.test(element.textContent ?? '') && element.offsetParent !== null,
  ),
)

/** Feeds the save importer files that are not saves. */
const imports = actions(() =>
  importButton.current
    ? [
        importFile('empty.txt', ''),
        importFile('not-a-save.json', '{"hello":"world","game":{"nodes":[{"id":null}]}}'),
        importFile(
          'truncated.txt',
          'quorum:1:eJyrVkrOzytJzSsJqSxILVKyUlIqSy0qzszPU7IyNTPWUcrJzEstKrayMjU',
        ),
        importFile('binary.txt', '\u0000\u00ff\u0013PK\u0003\u0004\ufffd'),
      ]
    : [],
)

export const gameActions = weighted([
  [30, clicks],
  [10, inputs],
  [5, scroll],
  [5, navigation],
  [30, boardGestures],
  [15, keys],
  [3, viewports],
  [4, visits],
  [20, imports],
  [10, revealBoards],
])

const boardFailed = extract(
  (state) => state.document.querySelector('[data-board-unavailable]')?.textContent ?? null,
)

/** The board never shows its "failed to start" notice in a browser that has WebGL. */
export const boardStarts = always(() => boardFailed.current === null)

const imported = extract((state) => {
  const action = state.lastAction
  return (
    typeof action === 'object' &&
    action !== null &&
    'Custom' in action &&
    action.Custom.name === 'importFile'
  )
})

const notices = extract((state) =>
  Array.from(state.document.querySelectorAll('[role="status"]'))
    .filter((el) => el.closest('[aria-hidden="true"], [inert]') === null)
    .map((el) => el.textContent?.trim() ?? ''),
)
const notice = notices.map((all) => all.find((text) => text !== '') ?? '')

const page = extract((state) => state.window.location.pathname)

/** No file the fuzzer imports is a save, so every import says why it failed, unless the player
    leaves the page first. */
export const importFailuresShown = always(() => {
  const from = page.current
  return now(() => imported.current).implies(
    eventually(() => notice.current !== '' || page.current !== from).within(5, 'seconds'),
  )
})

/** A notice is announced once, not once per column of the menu tree. */
export const noticesShownOnce = always(
  () => new Set(notices.current).size === notices.current.length,
)

const stuckFilePicker = extract(
  (state) => state.document.querySelectorAll('input[type="file"]').length,
)

/** The importer never leaves more than one file input behind. */
export const filePickersCleanedUp = always(() => stuckFilePicker.current <= 1)
