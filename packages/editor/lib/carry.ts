/** Something carried with the pointer: the mouse, a pen, a finger. It works inside shadow roots, where the drag and drop of the browser does not. */

/** How far the pointer goes before it is a drag, and not a click. */
const FAR = 5
/** Near an edge, what scrolls goes on by itself. */
const EDGE = 40

export interface Carried<At> {
  /** What is said beside the pointer. */
  label: string
  /** Where the label is drawn: an element of the same root, which nothing cuts. */
  holder: HTMLElement
  /** Where it would go; null when nowhere. */
  over(x: number, y: number): At | null
  /** Shows where it would go, or no longer. */
  mark(at: At | null): void
  drop(at: At): void
  /** The pointer was let go without going anywhere. */
  click?(): void
}

/** The elements under a point, the innermost first, whatever root they are in. */
export function under(near: Node, x: number, y: number): Element[] {
  const root = near.getRootNode() as Document | ShadowRoot
  return root.elementsFromPoint?.(x, y) ?? []
}

function scrolled(near: Node, x: number, y: number): void {
  for (const element of under(near, x, y)) {
    if (element.scrollHeight <= element.clientHeight || !/auto|scroll/.test(getComputedStyle(element).overflowY)) continue
    const { top, bottom } = element.getBoundingClientRect()
    const by = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0
    if (by) element.scrollTop += by / 3
    return
  }
}

/** Follows the pointer from the `pointerdown` until it is let go. Escape puts everything back. */
export function carry<At>(event: PointerEvent, { label, holder, over, mark, drop, click }: Carried<At>): void {
  if (event.button) return
  const start = { x: event.clientX, y: event.clientY }
  let ghost: HTMLElement | undefined
  let at: At | null = null
  let point = start
  let turn: ReturnType<typeof setInterval> | undefined

  const look = () => {
    at = over(point.x, point.y)
    mark(at)
    ghost!.toggleAttribute('data-nowhere', at === null)
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return
    point = { x: e.clientX, y: e.clientY }
    if (!ghost) {
      if (Math.hypot(point.x - start.x, point.y - start.y) < FAR) return
      ghost = holder.ownerDocument.createElement('div')
      ghost.className = 'vk-editor-carried'
      ghost.textContent = label
      holder.append(ghost)
      holder.toggleAttribute('data-carrying', true)
      turn = setInterval(() => {
        scrolled(holder, point.x, point.y)
        look()
      }, 40)
    }
    e.preventDefault()
    ghost.style.transform = `translate(${point.x + 14}px, ${point.y + 10}px)`
    look()
  }
  const stop = () => {
    clearInterval(turn)
    ghost?.remove()
    holder.toggleAttribute('data-carrying', false)
    window.removeEventListener('pointermove', move, true)
    window.removeEventListener('pointerup', up, true)
    window.removeEventListener('pointercancel', stop, true)
    window.removeEventListener('keydown', key, true)
    if (ghost) mark(null)
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return
    const to = at
    const carried = ghost !== undefined
    stop()
    if (!carried) click?.()
    else if (to !== null) drop(to)
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !ghost) return
    e.preventDefault()
    e.stopPropagation()
    stop()
  }
  // Before anything under the pointer, which may keep the event for itself.
  window.addEventListener('pointermove', move, true)
  window.addEventListener('pointerup', up, true)
  window.addEventListener('pointercancel', stop, true)
  window.addEventListener('keydown', key, true)
}
