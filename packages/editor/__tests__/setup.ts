import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html lang="en"><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true })
const from = dom.window as unknown as Record<string, unknown>
for (const key of [
  'window', 'document', 'customElements', 'HTMLElement', 'Element', 'Node', 'Text', 'Comment', 'DocumentFragment', 'ShadowRoot',
  'DOMParser', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'InputEvent', 'HTMLInputElement',
  'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLTemplateElement', 'navigator', 'Document', 'location', 'localStorage', 'File', 'getComputedStyle',
  'history', 'sessionStorage', 'MutationObserver', 'SVGElement', 'requestAnimationFrame', 'cancelAnimationFrame',
]) {
  ;(globalThis as Record<string, unknown>)[key] = from[key]
}
