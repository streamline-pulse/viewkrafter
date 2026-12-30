import type { Drawn, Page } from './engine.ts'

/** Pixels in a millimetre, as a style sheet counts them. */
const PER_MM = 96 / 25.4

export interface ShowOptions {
  /** `fit`, the default: as wide as the frame's own place. Else 1 is the size of the paper. */
  scale?: number | 'fit'
  /**
   * The page around may read the sheet, to know where things stand in it: an editor does. Nothing
   * runs in it all the same, and what is drawn next takes its place without a flash.
   */
  readable?: boolean
}

interface Policy {
  createHTML(html: string): string
}
let policy: Policy | undefined

/** The document, as a page that asks for Trusted Types takes it: the frame runs nothing of it. */
function trusted(html: string): string {
  const types = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: Policy): Policy } }).trustedTypes
  policy ??= types ? types.createPolicy('viewkrafter-documents', { createHTML: (given) => given }) : { createHTML: (given) => given }
  return policy.createHTML(html)
}

/** Gives a frame the size of its page, at the scale asked for: again when its place changes. */
export function fit(frame: HTMLIFrameElement, page: Pick<Page, 'width' | 'height'>, options: ShowOptions = {}): void {
  const wide = page.width * PER_MM
  const high = page.height * PER_MM
  const { scale = 'fit' } = options
  const room = frame.parentElement?.clientWidth || wide
  const by = scale === 'fit' ? Math.min(1, room / wide) : scale
  frame.style.display = 'block'
  frame.style.width = `${wide}px`
  frame.style.height = `${high}px`
  frame.style.transformOrigin = '0 0'
  frame.style.transform = by === 1 ? '' : `scale(${by})`
  frame.style.marginBottom = `${high * (by - 1)}px`
  frame.style.marginRight = `${wide * (by - 1)}px`
}

/**
 * Shows a document in a frame, on a sheet as wide as its page. No script of it runs and it reads
 * nothing of the page around it. The sheet is one: where a page ends is for what makes the PDF.
 */
export function show(frame: HTMLIFrameElement, drawn: Pick<Drawn, 'html' | 'page'>, options: ShowOptions = {}): void {
  const { margin } = drawn.page
  // No permission is given back: no script, no form, no link that opens elsewhere.
  const sandbox = options.readable ? 'allow-same-origin' : ''
  const known = frame.getAttribute('sandbox') === sandbox && options.readable ? frame.contentDocument : null
  frame.setAttribute('sandbox', sandbox)
  frame.style.border = '0'
  frame.style.background = '#fff'
  fit(frame, drawn.page, options)
  // The margins of the paper are those of @page, which a screen does not draw.
  const sheet = `<style>@media screen{html{box-sizing:border-box;min-height:100%;padding:${margin ?? '0'};background:#fff}}</style>`
  const head = drawn.html.indexOf('</head>')
  const html = trusted(head < 0 ? sheet + drawn.html : drawn.html.slice(0, head) + sheet + drawn.html.slice(head))
  if (known?.documentElement && known.URL === 'about:srcdoc' && known.readyState === 'complete') {
    const next = new DOMParser().parseFromString(html, 'text/html')
    known.replaceChild(known.adoptNode(next.documentElement), known.documentElement)
  } else frame.srcdoc = html
}
