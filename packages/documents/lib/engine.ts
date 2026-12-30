/** A file of templates: a document, a part, several of them, or changes of others' documents. */
export interface TemplateFile {
  owner: string
  /** The name messages tell; without a `t-name`, a document is named after its owner and its file. */
  file: string
  xml: string
}

/** A template somebody wrote in the application, or a change of one: the higher rank comes last. */
export interface TemplateVersion {
  by: string
  /** 0 replaces what files say, the others come after it. */
  rank?: number
  name: string
  xml: string
}

export interface Templates {
  files?: TemplateFile[]
  versions?: TemplateVersion[]
  /** Owners that are here even without a file: a part of theirs that is missing is a mistake. */
  owners?: string[]
  /** Whom each owner may change. Without it, everyone may change everyone. */
  rights?: Record<string, string[]>
}

/** How a language the engine does not know writes numbers and days. */
export interface Language {
  group: string
  decimal: string
  months: string[]
  short: string
  long: string
  month: string
  first: string
}

export interface DrawOptions {
  /** `en` when nothing says. */
  locale?: string
  language?: Language
  /** Whether a printed value must be there; without it, as the template says. */
  strict?: boolean
  /** The currency of an amount that names none. */
  currency?: string
  /** The moment the document is made; now, by the clocks of this browser, when nothing says. */
  now?: Date | string
  /** The address of a picture the document prints: `data:…`, or one the page may read. */
  picture?: (asked: unknown) => string | undefined | Promise<string | undefined>
}

export type Level = 'error' | 'warning' | 'note'

export interface Finding {
  level: Level
  code: string
  file: string
  line: number
  column: number
  owner: string
  template?: string
  message: string
  expr?: string
  near?: string
}

export interface Report {
  findings: Finding[]
  changes: { owner: string; template: string; files: string[]; count: number; status: string }[]
  templates: number
}

export interface Page {
  /** `A4`, `A5 landscape`, `210mm 99mm`. */
  size: string
  margin: string | null
  foot: string | null
  /** In millimetres. */
  width: number
  height: number
}

export interface Drawn {
  html: string
  filename: string | null
  page: Page
  /** The changes left out because they no longer apply. */
  set_aside: Finding[]
  /** What it was drawn from. */
  used: { template: string; by: string; file: string; change: boolean }[]
  /** The pictures nobody gave an address: their place is empty here, and a server refuses to go on. */
  pictures: unknown[]
}

/** Why there is no document. `missing` is what the data should have held. */
export class DocumentError extends Error {
  override name = 'DocumentError'
  template?: string
  file?: string
  line?: number
  column?: number
  missing?: string

  constructor(why: { message: string; [key: string]: unknown }) {
    super(why.message)
    for (const key of ['template', 'file', 'line', 'column', 'missing'] as const) {
      const value = why[key]
      if (value !== undefined && value !== null && value !== '' && value !== 0) Object.assign(this, { [key]: value })
    }
  }
}

/** Where a piece stands in a template: the indexes that lead to it from the root, `[]`. */
export type Place = readonly number[]

export type Piece =
  | { kind: 'element'; tag: string; attributes: { name: string; value: string }[]; children: Piece[]; line: number; column: number }
  | { kind: 'text' | 'comment' | 'instruction'; text: string }

/** A change of the text of a template: every other character stays as it was written. */
export type Edit =
  | { do: 'set_attribute'; at: Place; name: string; value: string | null }
  | { do: 'set_text'; at: Place; text: string }
  | { do: 'insert'; into: Place; before: number; xml: string }
  | { do: 'replace'; at: Place; xml: string }
  | { do: 'remove'; at: Place }
  | { do: 'move'; from: Place; into: Place; before: number }

interface Exports {
  memory: WebAssembly.Memory
  room(length: number): number
  ask(at: number, length: number): number
  read(at: number): void
}

export type Source = string | URL | Response | BufferSource | WebAssembly.Module

async function compiled(from: Source): Promise<WebAssembly.Module> {
  if (from instanceof WebAssembly.Module) return from
  if (from instanceof ArrayBuffer || ArrayBuffer.isView(from)) return WebAssembly.compile(from as BufferSource)
  const reply = from instanceof Response ? from : await fetch(from)
  if (!reply.ok) throw new Error(`the engine of documents did not come: ${reply.status} ${reply.url}`)
  // A server that does not say application/wasm is common: the bytes are read whole then.
  const streams = reply.headers.get('content-type')?.startsWith('application/wasm') === true
  return streams ? WebAssembly.compileStreaming(reply) : WebAssembly.compile(await reply.arrayBuffer())
}

/**
 * Loads the engine, `engine.wasm` of this package when nothing says where it is. A page with a
 * security policy needs `'wasm-unsafe-eval'` in its `script-src`: it lets WebAssembly be compiled,
 * and no text become a script.
 */
export async function loadEngine(from: Source = new URL('../engine.wasm', import.meta.url)): Promise<Engine> {
  const module = await compiled(from)
  const running: unknown = await WebAssembly.instantiate(module)
  return new Engine(module, running as WebAssembly.Instance)
}

const writer = new TextEncoder()
const reader = new TextDecoder()

/** `2026-03-01T09:30:00.000+01:00`: the moment, and the clocks it is read by. */
function moment(at: Date | string): string {
  if (typeof at === 'string') return at
  const ahead = -at.getTimezoneOffset()
  const two = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  const here = new Date(at.getTime() + ahead * 60_000).toISOString().slice(0, -1)
  return `${here}${ahead < 0 ? '-' : '+'}${two(ahead / 60)}:${two(ahead % 60)}`
}

export class Engine {
  readonly #module: WebAssembly.Module
  #running: Exports | undefined
  /** How many times the engine was started again: what was open before is not in it. */
  #life = 0

  constructor(module: WebAssembly.Module, running?: WebAssembly.Instance) {
    this.#module = module
    if (running) this.#running = running.exports as unknown as Exports
  }

  /** Opens templates, to draw and check them. A change of one of them is a library of its own. */
  open(templates: Templates): Library {
    const open = () => this.ask('open', { ...templates }) as number
    return new Library((question, asked) => this.ask(question, asked), open, () => this.#life)
  }

  /** Reads a template, makes `edits` to it one after the other, and tells what it has become. */
  edit(xml: string, edits: readonly Edit[] = [], kind: 'document' | 'page' = 'document'): { xml: string; tree: Piece } {
    return this.ask('edit', { xml, edits, page: kind === 'page' }) as { xml: string; tree: Piece }
  }

  /** Asks the WebAssembly itself: `viewkrafter-tools` runs its own, which answers more. */
  ask(question: string, asked: object): unknown {
    // Nothing is asked of outside: the engine reads no file, no clock and no network.
    const run = (this.#running ??= new WebAssembly.Instance(this.#module).exports as unknown as Exports)
    const bytes = writer.encode(JSON.stringify({ ...asked, ask: question }))
    let said: { value?: unknown; error?: { message: string } }
    try {
      const at = run.room(bytes.length)
      new Uint8Array(run.memory.buffer, at, bytes.length).set(bytes)
      const answer = run.ask(at, bytes.length) >>> 0
      const length = new DataView(run.memory.buffer).getUint32(answer, true)
      said = JSON.parse(reader.decode(new Uint8Array(run.memory.buffer, answer + 4, length)))
      run.read(answer)
    } catch (error) {
      // What stopped halfway holds nothing that can be trusted: the next question starts anew.
      this.#running = undefined
      this.#life++
      throw new DocumentError({ message: `the engine of documents stopped: ${error instanceof Error ? error.message : String(error)}` })
    }
    if (said.error) throw new DocumentError(said.error)
    return said.value
  }
}

type Ask = (question: string, asked: object) => unknown

/** Templates that are open. {@link close} gives their memory back. */
export class Library {
  readonly #send: Ask
  readonly #open: () => number
  readonly #life: () => number
  #at: { id: number; life: number } | undefined

  /** @internal */
  constructor(send: Ask, open: () => number, life: () => number) {
    this.#send = send
    this.#open = open
    this.#life = life
    this.#at = { id: open(), life: life() }
  }

  #ask(question: string, asked: object = {}): unknown {
    if (!this.#at) throw new DocumentError({ message: 'this library is closed' })
    if (this.#at.life !== this.#life()) this.#at = { id: this.#open(), life: this.#life() }
    return this.#send(question, { ...asked, library: this.#at.id })
  }

  /** The names of the templates. */
  names(): string[] {
    return this.#ask('names') as string[]
  }

  /** What does not hold in the templates, before any data is given. */
  check(): Report {
    return this.#ask('check') as Report
  }

  /** The names a document reads from its data, at their root: `buyer`, `lines`. */
  variables(name: string): string[] {
    return this.#ask('variables', { name }) as string[]
  }

  /** The values a document prints as pictures. */
  pictures(name: string): string[] {
    return this.#ask('pictures', { name }) as string[]
  }

  /** A template with its changes in it, and those left out. */
  composed(name: string): { xml: string; set_aside: Finding[] } {
    return this.#ask('composed', { name }) as { xml: string; set_aside: Finding[] }
  }

  /** Draws a document from its data, or throws a {@link DocumentError}. */
  async draw(name: string, data: unknown, options: DrawOptions = {}): Promise<Drawn> {
    const { picture, now = new Date(), ...others } = options
    const chance = [...crypto.getRandomValues(new Uint32Array(2))]
    const pictures: Record<string, string> = {}
    const draw = () =>
      this.#ask('draw', { name, data, options: { ...others, now: moment(now), chance, pictures } }) as Omit<Drawn, 'pictures'> & {
        pictures: { key: string; value: unknown }[]
      }
    let drawn = draw()
    if (picture && drawn.pictures.length > 0) {
      const given = await Promise.all(drawn.pictures.map(async ({ key, value }) => [key, await picture(value)] as const))
      for (const [key, address] of given) if (address) pictures[key] = address
      if (Object.keys(pictures).length > 0) drawn = draw()
    }
    return { ...drawn, pictures: drawn.pictures.map((p) => p.value) }
  }

  close(): void {
    if (this.#at?.life === this.#life()) this.#ask('close')
    this.#at = undefined
  }
}
