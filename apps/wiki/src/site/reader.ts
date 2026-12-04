import { langOf } from '../i18n/lang.ts'
import { localeOfPath, stripLocale } from '../i18n/locale.ts'
import { indexUrl } from '../search.ts'

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/** Opens search: focuses the field, or on a narrow screen first presses the icon that reveals it. */
export const openSearch = (): void => {
  const input = document.getElementById('search')
  if (!(input instanceof HTMLInputElement)) return
  if (input.offsetParent === null) {
    const toggle = input.closest('div')?.previousElementSibling
    if (toggle instanceof HTMLButtonElement) toggle.click()
  }
  requestAnimationFrame(() => input.focus())
}

const hotkeys = (): void => {
  document.addEventListener('keydown', (event) => {
    const slash = event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey
    const palette = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)
    if (!(slash && !typing(event.target)) && !palette) return
    event.preventDefault()
    openSearch()
  })
}

/** A thin line at the top of the window that fills as the reader scrolls through an article. */
const progressLine = (): void => {
  const line = document.createElement('div')
  line.setAttribute('aria-hidden', 'true')
  line.style.cssText =
    'position:fixed;top:0;left:0;height:2px;width:100%;z-index:60;transform-origin:left;transform:scaleX(0);background:var(--foreground);opacity:.55;pointer-events:none'
  document.body.append(line)
  const update = (): void => {
    const article = document.querySelector('main[data-kind]')
    const room = document.documentElement.scrollHeight - innerHeight
    const share = article === null || room <= 0 ? 0 : Math.min(1, Math.max(0, scrollY / room))
    line.style.transform = `scaleX(${share})`
  }
  addEventListener('scroll', update, { passive: true })
  addEventListener('resize', update, { passive: true })
  update()
}

type Preview = Readonly<{ title: string; summary: string }>

const previews = new Map<string, Promise<ReadonlyMap<string, Preview>>>()

const previewsFor = (
  locale: ReturnType<typeof localeOfPath>,
): Promise<ReadonlyMap<string, Preview>> => {
  const known = previews.get(locale)
  if (known !== undefined) return known
  const loaded = fetch(indexUrl(locale))
    .then(
      (response) =>
        response.json() as Promise<{ storedFields?: Record<string, Preview & { path: string }> }>,
    )
    .then(
      (index) =>
        new Map(Object.values(index.storedFields ?? {}).map((field) => [field.path, field])),
    )
    .catch(() => new Map<string, Preview>())
  previews.set(locale, loaded)
  return loaded
}

/** A card with a page's title and summary beside any link to a wiki page, after a short hover or on focus. */
const linkPreviews = (): void => {
  const card = document.createElement('div')
  card.setAttribute('role', 'tooltip')
  card.style.cssText =
    'position:fixed;z-index:70;display:none;max-width:20rem;padding:.625rem .75rem;border:1px solid var(--border);border-radius:.5rem;background:var(--background);box-shadow:0 8px 24px rgb(0 0 0/.12);pointer-events:none;font-size:.8125rem;line-height:1.4'
  document.body.append(card)
  let timer = 0
  let shown: HTMLAnchorElement | null = null

  const hide = (): void => {
    clearTimeout(timer)
    shown = null
    card.style.display = 'none'
  }

  const show = async (link: HTMLAnchorElement): Promise<void> => {
    const url = new URL(link.href, location.href)
    if (url.origin !== location.origin || url.pathname === location.pathname) return
    const path = stripLocale(url.pathname).replace(/(.)\/$/, '$1')
    const found = (await previewsFor(localeOfPath(url.pathname))).get(path)
    if (found === undefined || shown !== link) return
    const title = document.createElement('div')
    title.style.fontWeight = '600'
    title.textContent = found.title
    const summary = document.createElement('div')
    summary.style.cssText =
      'display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;margin-top:.25rem;color:var(--muted-foreground, color-mix(in oklab, var(--foreground) 65%, transparent))'
    summary.textContent = found.summary
    card.replaceChildren(title, summary)
    card.style.display = 'block'
    const box = link.getBoundingClientRect()
    const width = card.offsetWidth
    card.style.left = `${Math.max(8, Math.min(box.left, innerWidth - width - 8))}px`
    const below = box.bottom + 8
    card.style.top = `${below + card.offsetHeight > innerHeight ? box.top - card.offsetHeight - 8 : below}px`
  }

  const open = (target: EventTarget | null, delay: number): void => {
    const link = target instanceof Element ? target.closest('main a[href]') : null
    if (!(link instanceof HTMLAnchorElement) || link === shown) return
    hide()
    shown = link
    timer = window.setTimeout(() => void show(link), delay)
  }

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'mouse') open(event.target, 350)
  })
  document.addEventListener('pointerout', (event) => {
    if (shown !== null && !shown.contains(event.relatedTarget as Node | null)) hide()
  })
  document.addEventListener('focusin', (event) => open(event.target, 0))
  document.addEventListener('focusout', hide)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide()
  })
  addEventListener('scroll', hide, { passive: true })
}

/** Hides the rows of a list that do not contain every word typed into the filter that names it. */
const listFilters = (): void => {
  document.addEventListener('input', (event) => {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || input.dataset['filter'] === undefined) return
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean)
    const list = document.querySelector(`[data-filter-list="${input.dataset['filter']}"]`)
    for (const row of list?.querySelectorAll<HTMLElement>('[data-filter-text]') ?? []) {
      const text = row.dataset['filterText'] ?? ''
      row.style.display = words.every((word) => text.includes(word)) ? '' : 'none'
    }
  })
}

const TOP_LABELS: Readonly<Record<string, string>> = { es: 'Volver arriba', ja: '先頭へ' }

/** On a phone, three thumb-reach buttons at the bottom of the window: menu, search, and back to top. */
const mobileBar = (): void => {
  const style = document.createElement('style')
  style.textContent =
    '.mobile-bar{display:none}@media (max-width:639px){.mobile-bar{position:fixed;left:0;right:0;bottom:0;z-index:45;display:flex;border-top:1px solid var(--border);background:var(--background);padding-bottom:env(safe-area-inset-bottom)}.mobile-bar button{flex:1;display:grid;place-items:center;height:3rem;font-size:1.125rem;background:none;border:0;color:var(--foreground)}body{padding-bottom:3.25rem}}'
  const bar = document.createElement('div')
  bar.className = 'mobile-bar'
  const make = (glyph: string, label: () => string, action: () => void): HTMLButtonElement => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = glyph
    button.addEventListener('click', action)
    button.addEventListener('pointerenter', () => button.setAttribute('aria-label', label()))
    button.setAttribute('aria-label', label())
    return button
  }
  const header = (name: string): string =>
    document.querySelector(`[data-needs-hydration="${name}"]`)?.getAttribute('aria-label') ?? ''
  bar.append(
    make(
      '☰',
      () => header('menu'),
      () => {
        document.querySelector<HTMLButtonElement>('[data-needs-hydration="menu"]')?.click()
      },
    ),
    make(
      '⌕',
      () => document.getElementById('search')?.getAttribute('aria-label') ?? '',
      openSearch,
    ),
    make(
      '↑',
      () => TOP_LABELS[document.documentElement.lang.slice(0, 2)] ?? 'Back to top',
      () => scrollTo({ top: 0, behavior: 'smooth' }),
    ),
  )
  document.head.append(style)
  document.body.append(bar)
}

const mainOf = (): HTMLElement | null => document.querySelector('main')

const focusMain = (): void => {
  const main = mainOf()
  if (main === null) return
  main.setAttribute('tabindex', '-1')
  main.focus({ preventScroll: true })
}

/** A skip link that is the first Tab stop, and focus that follows in-app navigation to the new page. */
const focusFollowsNavigation = (skipLabel: () => string): void => {
  const skip = document.createElement('a')
  skip.href = '#main'
  skip.className = 'skip-link'
  skip.textContent = skipLabel()
  skip.addEventListener('focus', () => {
    skip.textContent = skipLabel()
  })
  skip.addEventListener('click', (event) => {
    event.preventDefault()
    focusMain()
  })
  document.body.prepend(skip)
  const arrived = (): void => {
    if (location.hash === '') requestAnimationFrame(() => setTimeout(focusMain, 60))
  }
  const push = history.pushState.bind(history)
  history.pushState = (...args) => {
    const from = location.pathname
    push(...args)
    if (location.pathname !== from) arrived()
  }
  addEventListener('popstate', arrived)
}

const dialogCopy = () => langOf(localeOfPath(location.pathname)).t.keys

/** Escape closes whatever is open, and `?` lists the keys. */
const keyHelp = (): void => {
  const dialog = document.createElement('dialog')
  dialog.setAttribute('aria-labelledby', 'keys-title')
  dialog.style.cssText =
    'max-width:26rem;width:calc(100% - 2rem);padding:1.25rem;border:1px solid var(--border);border-radius:.75rem;background:var(--background);color:var(--foreground)'
  document.body.append(dialog)
  const render = (): void => {
    const copy = dialogCopy()
    const title = document.createElement('h2')
    title.id = 'keys-title'
    title.textContent = copy.title
    title.style.cssText = 'font-weight:600;margin-bottom:.75rem'
    const list = document.createElement('dl')
    list.style.cssText =
      'display:grid;grid-template-columns:auto 1fr;gap:.5rem 1rem;font-size:.875rem'
    for (const [keys, what] of copy.rows) {
      const dt = document.createElement('dt')
      dt.textContent = keys
      dt.style.fontFamily = 'ui-monospace,monospace'
      const dd = document.createElement('dd')
      dd.textContent = what
      list.append(dt, dd)
    }
    const close = document.createElement('button')
    close.type = 'button'
    close.textContent = copy.close
    close.style.cssText =
      'margin-top:1rem;border:1px solid var(--border);border-radius:.375rem;padding:.25rem .75rem;font-size:.8125rem'
    close.addEventListener('click', () => dialog.close())
    dialog.replaceChildren(title, list, close)
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === '?' && !typing(event.target) && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      render()
      dialog.showModal()
      return
    }
    if (event.key !== 'Escape' || dialog.open) return
    const open = document.querySelector<HTMLElement>(
      '[aria-expanded="true"][aria-haspopup], [data-needs-hydration="menu"][aria-expanded="true"]',
    )
    if (open !== null) {
      open.click()
      open.focus()
    }
  })
}

/** Enter in the search box opens the highlighted result, or the first. */
const searchEnter = (): void => {
  document.addEventListener('keydown', (event) => {
    const input = event.target
    if (event.key !== 'Enter' || !(input instanceof HTMLInputElement) || input.id !== 'search')
      return
    const active = input.getAttribute('aria-activedescendant')
    const hit = document.getElementById(active || 'hit-0')
    if (hit instanceof HTMLAnchorElement) {
      event.preventDefault()
      hit.click()
      input.blur()
    }
  })
}

const focusRing = (): void => {
  const style = document.createElement('style')
  style.textContent =
    ':where(a,button,summary,select,textarea,[tabindex]):focus-visible{outline:2px solid var(--foreground);outline-offset:2px}.skip-link{position:fixed;left:.75rem;top:.75rem;z-index:80;transform:translateY(-200%);padding:.5rem .75rem;border-radius:.375rem;background:var(--foreground);color:var(--background);font-size:.875rem}.skip-link:focus{transform:none}'
  document.head.append(style)
}

export const startReader = (): void => {
  focusRing()
  focusFollowsNavigation(() => dialogCopy().skip)
  keyHelp()
  searchEnter()
  mobileBar()
  listFilters()
  hotkeys()
  progressLine()
  linkPreviews()
}
