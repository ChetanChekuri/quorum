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

export const startReader = (): void => {
  hotkeys()
  progressLine()
}
