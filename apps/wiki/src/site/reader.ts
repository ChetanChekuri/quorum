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

export const startReader = (): void => {
  hotkeys()
}
