/**
 * What gives way to the person: a text box as tall as what is typed in it, a panel as wide as
 * they drag it.
 */

/** Whether the browser does it from the style of `vk-grows` alone. */
const native = (): boolean => typeof CSS !== 'undefined' && Boolean(CSS.supports?.('field-sizing', 'content'))

/**
 * Gives a `vk-grows` text box the height of its text, up to the `max-height` of its style, where
 * it scrolls. To call each time the component around it is drawn.
 */
export function grow(box: HTMLTextAreaElement | null | undefined): void {
  if (!box || native()) return
  box.style.height = 'auto'
  box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`
}

export interface Dragged {
  /** The width when the drag begins, as it is on screen. */
  from: number
  min: number
  /** What the panel leaves to the rest of the page: never wider than the room there is. */
  max: number
  /** The side of the panel its handle is on. */
  edge: 'left' | 'right'
  set(width: number): void
  /** Once the handle is let go. */
  done?(width: number): void
}

/** Follows the handle of a panel, from the `pointerdown` on it until it is let go. */
export function dragWidth(event: PointerEvent, { from, min, max, edge, set, done }: Dragged): void {
  event.preventDefault()
  const start = event.clientX
  const most = Math.max(min, max)
  let width = from
  const move = (e: PointerEvent) => {
    const delta = edge === 'right' ? e.clientX - start : start - e.clientX
    width = Math.round(Math.min(most, Math.max(min, from + delta)))
    set(width)
  }
  const stop = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
    done?.(width)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', stop)
  window.addEventListener('pointercancel', stop)
}
