/**
 * The host is what a project gives its screens: calls to its server, the way from page to page,
 * messages, confirmations, texts, live events, the code of components. Components reach it as
 * `this.env`, templates as `env`. Everything has a simple default: see `createHost`.
 */

import { runsCode } from './expressions.ts'
import { prefixed } from './settings.ts'
import { format, pick, tried } from './texts.ts'

/** What a person is asked before something is done: a sentence, or a title and its details. */
export type Confirmation = string | { title?: string; text?: string; confirm?: string; tone?: 'danger' | 'primary' }

export interface Host {
  /** The language of the person: `en`, `fr-CA`… */
  readonly locale: string
  /** A text of the application by its key, `{name}` replaced by `vars`; the key itself when nothing has it. */
  t(key: string, vars?: Record<string, unknown>): string
  /** A label the data holds in several languages, `{ en, fr, … }`, in the language of the person. */
  localized(value: unknown): string
  /** Calls the server and gives the body of the answer; throws a `RequestError` on an error status. */
  rpc<T = unknown>(method: string, path: string, body?: unknown, options?: object): Promise<T>
  /** Opens a page of the application; `replace` takes the place of the current one in the history. */
  navigate(to: string, options?: { replace?: boolean }): void
  /** Tells the person something, without stopping them. */
  notify(message: string): void
  /** Asks the person to confirm; true when they do. */
  confirm(asked: Confirmation): Promise<boolean>
  /** What to tell the person when a call failed. */
  failure(error: unknown): string
  /**
   * Hears live events, by topic; gives how to stop. The topic `*` says that events may have been
   * missed: whatever follows a topic is loaded again.
   */
  onLive(listener: (topic: string, data?: unknown) => void): () => void
  /** Loads the code that defines the element `tag`: asked the first time a template draws an element the page does not know. */
  component(tag: string): Promise<void>
  /** The same services as a component of `owner` gets them, where components of several owners meet. */
  of?(owner: string): Host
}

/** A call to the server that came back with an error status. */
export class RequestError extends Error {
  /** The code of the error, when the body carries one: `{ error: { code, message } }` or `{ code, message }`. */
  readonly code?: string

  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    const record = (value: unknown) => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {})
    const error = record(body).error
    const said = { ...record(body), ...record(error) }
    const words = [body, error, said.message, said.detail, said.title].find((w) => typeof w === 'string' && w)
    super(typeof words === 'string' ? words : `request failed (${status})`)
    if (typeof said.code === 'string') this.code = said.code
  }
}

export interface HostOptions extends Partial<Host> {
  /** The texts of the application, by language then by key. */
  messages?: Record<string, Record<string, string>>
  /** The languages read when a text lacks in that of the person, best first; English when not said. */
  fallbacks?: string[]
  /** What the paths of `rpc` are added to. */
  baseUrl?: string
  /** The code of components, by tag, loaded the first time one is drawn. */
  components?: Record<string, () => Promise<unknown>>
}

/** A host made by `createHost`: it also sends the live events of the page. */
export interface SimpleHost extends Host {
  /** Sends a live event to the components that follow `topic`. */
  publish(topic: string, data?: unknown): void
}

/**
 * A host from what the project has; what it does not give works in a simple way: `fetch` for
 * the calls, the address bar for the pages, a short message at the bottom of the page, the
 * confirmation of the browser.
 */
export function createHost(options: HostOptions = {}): SimpleHost {
  const { messages = {}, fallbacks = ['en'], baseUrl = '', components = {} } = options
  const listeners = new Set<(topic: string, data?: unknown) => void>()
  const loading = new Map<string, Promise<void>>()
  const host: SimpleHost = {
    get locale() {
      return document.documentElement.lang || navigator.language || 'en'
    },
    t(key, vars) {
      for (const code of tried(host.locale, fallbacks)) {
        const text = messages[code]?.[key]
        if (text !== undefined) return format(code, text, vars)
      }
      return key
    },
    localized: (value) => pick(host.locale, value, fallbacks),
    rpc: (method, path, body) => call(baseUrl + path, method, body),
    navigate(to, { replace } = {}) {
      if (runsCode(to)) throw new Error('a page is not opened by code')
      if (replace) location.replace(to)
      else location.assign(to)
    },
    notify: notice,
    confirm: async (asked) => window.confirm(typeof asked === 'string' ? asked : [asked.title, asked.text].filter(Boolean).join('\n\n')),
    failure: (error) => (error instanceof RequestError ? error.message : 'The service does not answer. Try again.'),
    onLive(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    publish(topic, data) {
      for (const listener of Array.from(listeners)) listener(topic, data)
    },
    component(tag) {
      const load = Object.hasOwn(components, tag) ? components[tag] : undefined
      if (!load) return Promise.reject(new Error('nothing defines it'))
      const known = loading.get(tag)
      if (known) return known
      const asked = load().then(() => undefined)
      loading.set(tag, asked)
      // What failed is asked again the next time.
      asked.catch(() => loading.delete(tag))
      return asked
    },
  }
  // Property by property, so that a `locale` given as a getter stays one.
  const { messages: _m, fallbacks: _f, baseUrl: _b, components: _c, ...own } = Object.getOwnPropertyDescriptors(options)
  return Object.defineProperties(host, own)
}

async function call<T>(address: string, method: string, body: unknown): Promise<T> {
  const raw = body instanceof Blob || body instanceof FormData || body instanceof URLSearchParams
  const reply = await fetch(address, {
    method,
    credentials: 'same-origin',
    headers: { accept: 'application/json', ...(body === undefined || raw ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  })
  const text = await reply.text()
  let read: unknown = text || null
  if (text && /\bjson\b/.test(reply.headers.get('content-type') ?? '')) read = JSON.parse(text)
  if (!reply.ok) throw new RequestError(reply.status, read)
  return read as T
}

/** A short message at the bottom of the page, told to screen readers, gone after five seconds. */
function notice(message: string): void {
  const name = prefixed('notices')
  let place = document.querySelector<HTMLElement>(`.${name}`)
  if (!place) {
    place = document.createElement('div')
    place.className = name
    place.setAttribute('role', 'status')
    place.style.cssText = 'position:fixed;inset:auto 16px 16px;display:grid;gap:8px;justify-items:center;pointer-events:none;z-index:2147483647'
    document.body.append(place)
  }
  const said = document.createElement('p')
  said.className = prefixed('notice')
  said.textContent = message
  const color = (part: string, fallback: string) => `var(--${prefixed(`color-${part}`)}, ${fallback})`
  said.style.cssText = `margin:0;padding:10px 16px;border-radius:var(--${prefixed('radius')}, 8px);background:${color('text', '#1c2b33')};color:${color('surface', '#fff')};box-shadow:0 4px 16px rgb(0 0 0 / .2)`
  place.append(said)
  setTimeout(() => said.remove(), 5000)
}

// ---- Which host an element has ----

const hosts = new WeakMap<Node, Host>()
let pageHost: Host | null = null

/** The host of the components that no element gives another one. */
export function setPageHost(host: Host): void {
  pageHost = host
}

/** Gives `element`, and all it holds, a host of its own. */
export function provideHost(element: Node, host: Host): void {
  hosts.set(element, host)
}

/** The host an element is drawn with: that of the closest element given one, through shadow roots, else that of the page. */
export function hostOf(node: Node | null): Host {
  for (let at = node; at; at = at.parentNode ?? (at as ShadowRoot).host ?? null) {
    const host = hosts.get(at)
    if (host) return host
  }
  return (pageHost ??= createHost())
}
