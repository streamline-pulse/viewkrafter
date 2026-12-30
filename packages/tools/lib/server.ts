/**
 * The help of an editor, by the protocol editors share (LSP). It knows neither Node nor a socket:
 * who holds it gives it the messages, and the disk.
 */

import type { Finding } from '@streamline-pulse/viewkrafter-documents'
import { checkProject, type Asked, type Disk } from './check.ts'
import { gather, partOf, type Part, type Project } from './project.ts'
import { kindOfFile, Service, type Item, type ItemKind } from './service.ts'
import type { Lang } from './words.ts'

export interface Place {
  line: number
  character: number
}
export interface Range {
  start: Place
  end: Place
}
export interface Diagnostic {
  range: Range
  /** 1 error, 2 warning, 3 note. */
  severity: 1 | 2 | 3
  code: string
  source: 'viewkrafter'
  message: string
}

export interface ServerOptions {
  /** Sends what nobody asked for: what is wrong in a file. */
  notify(method: string, params: unknown): void
  /** The check; the rest works without it. */
  engine?: Asked | Promise<Asked>
  /** The files of a folder of this machine. */
  disk(folder: string): Disk
  toPath(uri: string): string
  toUri(path: string): string
  /** How long to wait after a change before the project is checked, in milliseconds. */
  delay?: number
}

/** Folders nobody writes in: the check does not read them either. */
const OTHERS = new Set(['node_modules', 'target', 'dist', 'vendor'])
const KINDS: Record<ItemKind, number> = { component: 7, element: 10, property: 10, event: 23, slot: 5, directive: 14, value: 12, variable: 6, function: 3, template: 18, member: 5 }
const LEVELS = { error: 1, warning: 2, note: 3 } as const

const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), 0))

export function placeAt(text: string, offset: number): Place {
  const line = text.lastIndexOf('\n', offset - 1) + 1
  return { line: text.slice(0, line).split('\n').length - 1, character: offset - line }
}
export function offsetAt(text: string, { line, character }: Place): number {
  let start = 0
  for (let i = 0; i < line; i++) {
    const next = text.indexOf('\n', start)
    if (next < 0) return text.length
    start = next + 1
  }
  const end = text.indexOf('\n', start)
  return Math.min(start + character, end < 0 ? text.length : end)
}

interface Root {
  folder: string
  disk: Disk
  parts: Map<string, { text: string; part: Part }>
  project?: Project
  timer?: ReturnType<typeof setTimeout>
}

type Params = Record<string, unknown> & { textDocument?: { uri: string; text?: string }; position?: Place }

export class Server {
  readonly #options: ServerOptions
  /** The texts being written, by their path: they count before those of the disk. */
  readonly #open = new Map<string, string>()
  readonly #roots = new Map<string, Root>()
  /** The files something was said of, whatever their project: they are told when nothing is any more. */
  readonly #told = new Set<string>()
  #folders: string[] = []
  #lang: Lang = 'en'
  #snippets = false

  constructor(options: ServerOptions) {
    this.#options = options
  }

  /** Answers a message; a promise only when it takes time. What nobody knows gives undefined. */
  receive(method: string, params: Params = {}): unknown {
    const path = params.textDocument ? this.#options.toPath(params.textDocument.uri) : ''
    switch (method) {
      case 'initialize':
        return this.#start(params)
      case 'textDocument/didOpen':
        return this.#changed(path, params.textDocument!.text!)
      case 'textDocument/didChange':
        return this.#changed(path, (params.contentChanges as { text: string }[]).at(-1)!.text)
      case 'textDocument/didClose':
        this.#open.delete(path)
        return this.#moved(path)
      case 'textDocument/didSave':
        return this.#moved(path)
      case 'workspace/didChangeWatchedFiles':
        for (const { uri } of params.changes as { uri: string }[]) this.#moved(this.#options.toPath(uri))
        return undefined
      case 'textDocument/completion':
        return this.#at(path, params, (service, text, offset, name) => ({ isIncomplete: false, items: service.complete(name, text, offset).map((item, i) => this.#item(item, i, text)) }))
      case 'textDocument/hover':
        return this.#at(path, params, (service, text, offset, name) => {
          const found = service.hover(name, text, offset)
          return found ? { contents: { kind: 'markdown', value: found.says }, range: range(text, found.start, found.end) } : null
        })
      case 'textDocument/definition':
        return this.#at(path, params, (service, text, offset, name, root) =>
          service.definition(name, text, offset).map((one) => {
            const full = `${root.folder}/${one.file}`
            return { uri: this.#options.toUri(full), range: range(this.#text(root, one.file) ?? '', one.start, one.end) }
          }),
        )
      case 'shutdown':
        for (const root of this.#roots.values()) clearTimeout(root.timer)
        return null
      default:
        return undefined
    }
  }

  #start(params: Params): unknown {
    const { toPath } = this.#options
    const folders = (params.workspaceFolders as { uri: string }[] | null | undefined)?.map((one) => one.uri) ?? (params.rootUri ? [params.rootUri as string] : [])
    this.#folders = folders.map((uri) => toPath(uri).replace(/\/$/, ''))
    this.#lang = String(params.locale ?? '').startsWith('fr') ? 'fr' : 'en'
    const completion = (params.capabilities as { textDocument?: { completion?: { completionItem?: { snippetSupport?: boolean } } } } | undefined)?.textDocument?.completion
    this.#snippets = completion?.completionItem?.snippetSupport === true
    return {
      capabilities: {
        textDocumentSync: { openClose: true, change: 1, save: true },
        completionProvider: { triggerCharacters: ['<', '/', '"', "'", ' ', '-', '.', ':', '{'] },
        hoverProvider: true,
        definitionProvider: true,
      },
      serverInfo: { name: 'viewkrafter' },
    }
  }

  #changed(path: string, text: string): void {
    this.#open.set(path, text)
    this.#moved(path)
  }

  /** A file is not what it was: the project is read and checked again. */
  #moved(path: string): void {
    if (!kindOfFile(path)) return
    const moved = [path]
    // Where a project starts may have changed: each one is found, and checked, again.
    if (path.endsWith('/viewkrafter.json')) {
      for (const { folder, timer } of this.#roots.values()) {
        clearTimeout(timer)
        moved.push(`${folder}/viewkrafter.json`)
      }
      this.#roots.clear()
    }
    for (const root of new Set(moved.map((one) => this.#rootOf(one)))) if (root) this.#later(root)
  }

  #later(root: Root): void {
    root.project = undefined
    clearTimeout(root.timer)
    root.timer = setTimeout(() => void this.check(root.folder), this.#options.delay ?? 200)
  }

  /** The project a file is of: the closest folder with a `viewkrafter.json`, or the one that is open. */
  #rootOf(path: string): Root | undefined {
    const home = this.#folders.filter((folder) => path.startsWith(`${folder}/`)).sort((a, b) => b.length - a.length)[0] ?? folderOf(path)
    if (!home) return undefined
    let folder = folderOf(path)
    while (folder.length > home.length && !this.#has(folder)) folder = folderOf(folder)
    if (folder.length < home.length) folder = home
    let root = this.#roots.get(folder)
    if (!root) this.#roots.set(folder, (root = { folder, disk: this.#disk(folder), parts: new Map() }))
    return root
  }
  #has = (folder: string) => this.#open.has(`${folder}/viewkrafter.json`) || this.#options.disk(folder).read('viewkrafter.json') !== undefined

  /** The disk, with the texts being written in place of those that are saved. */
  #disk(folder: string): Disk {
    const disk = this.#options.disk(folder)
    return { list: (path) => disk.list(path), read: (path) => this.#open.get(`${folder}/${path}`) ?? disk.read(path) }
  }
  #text = (root: Root, file: string) => root.disk.read(file)

  #project(root: Root): Project {
    if (root.project) return root.project
    const found = new Set<string>()
    const walk = (folder: string) => {
      for (const name of root.disk.list(folder || '.') ?? []) {
        const path = folder ? `${folder}/${name}` : name
        if (name.endsWith('/')) {
          const inside = path.slice(0, -1)
          // A folder with a `viewkrafter.json` of its own is another project.
          if (!name.startsWith('.') && !OTHERS.has(name.slice(0, -1)) && root.disk.read(`${inside}/viewkrafter.json`) === undefined) walk(inside)
        } else if (kindOfFile(name) && kindOfFile(name) !== 'viewkrafter' && !/\.(test|spec)\.[jt]sx?$/.test(name)) found.add(path)
      }
    }
    walk('')
    // One that is being written may not be saved yet.
    for (const path of this.#open.keys()) if (this.#rootOf(path) === root && kindOfFile(path) !== undefined && !path.endsWith('/viewkrafter.json')) found.add(path.slice(root.folder.length + 1))
    for (const path of root.parts.keys()) if (!found.has(path)) root.parts.delete(path)
    for (const path of found) {
      const text = root.disk.read(path) ?? ''
      if (root.parts.get(path)?.text !== text) root.parts.set(path, { text, part: partOf(path, text) })
    }
    const parts = [...root.parts].map(([path, { part }]): [string, Part] => [path, part])
    return (root.project = gather(parts, root.disk.read('viewkrafter.json'), (path) => root.disk.read(path)))
  }

  #at<T>(path: string, params: Params, answer: (service: Service, text: string, offset: number, name: string, root: Root) => T): T | null {
    const root = this.#rootOf(path)
    const text = this.#open.get(path)
    if (!root || text === undefined) return null
    return answer(new Service(this.#project(root), this.#lang), text, offsetAt(text, params.position!), path.slice(root.folder.length + 1), root)
  }

  #item(item: Item, i: number, text: string): unknown {
    const quoted = /['"]/.test(text[item.start] ?? '') && item.start < item.end
    const plain = item.insert.replace(/\$\{\d+:([^}]*)\}|\$\d/g, '$1')
    return {
      label: item.label,
      kind: KINDS[item.kind],
      detail: item.detail,
      documentation: item.says ? { kind: 'markdown', value: item.says } : undefined,
      sortText: String(i).padStart(4, '0'),
      // What is typed includes the quote: so does what it is compared to.
      filterText: quoted ? `${text[item.start]}${item.label}` : item.label,
      insertTextFormat: this.#snippets ? 2 : 1,
      textEdit: { range: range(text, item.start, item.end), newText: this.#snippets ? item.insert : plain },
      data: item.more ? { more: true } : undefined,
    }
  }

  /** Checks a project, and says what is wrong in each of its files. */
  async check(folder: string): Promise<void> {
    const root = this.#roots.get(folder)
    const engine = await this.#options.engine
    if (!root || !engine) return
    const said = new Map<string, Diagnostic[]>()
    const tell = (file: string, diagnostic: Diagnostic) => said.set(file, [...(said.get(file) ?? []), diagnostic])
    const { findings, stopped } = checkProject(engine, root.disk)
    for (const finding of findings) tell(finding.file, this.#diagnostic(root, finding))
    const config = root.disk.read('viewkrafter.json')
    if (stopped && config !== undefined) {
      const [, line = '1', column = '1'] = /line (\d+) column (\d+)/.exec(stopped) ?? []
      tell('viewkrafter.json', { range: spot(config, Number(line), Number(column)), severity: 1, code: 'project', source: 'viewkrafter', message: stopped })
    }
    const publish = (path: string, diagnostics: Diagnostic[]) => this.#options.notify('textDocument/publishDiagnostics', { uri: this.#options.toUri(path), diagnostics })
    for (const path of this.#told) {
      if (said.has(path.slice(folder.length + 1)) || this.#rootOf(path) !== root) continue
      this.#told.delete(path)
      publish(path, [])
    }
    for (const [file, diagnostics] of said) {
      this.#told.add(`${folder}/${file}`)
      publish(`${folder}/${file}`, diagnostics)
    }
  }

  #diagnostic(root: Root, { file, line, column, level, code, message, near }: Finding): Diagnostic {
    const closest = near && !message.includes(near) ? `; the closest is ${near}` : ''
    return { range: spot(this.#text(root, file) ?? '', line, column), severity: LEVELS[level], code, source: 'viewkrafter', message: `${message}${closest}` }
  }
}

const range = (text: string, start: number, end: number): Range => ({ start: placeAt(text, start), end: placeAt(text, end) })

/** What stands at a line and a column, counted from 1 in letters: the word, or the value in quotes. */
function spot(text: string, line: number, column: number): Range {
  const written = text.split('\n')[line - 1] ?? ''
  const before = [...written].slice(0, Math.max(column - 1, 0)).join('').length
  const rest = written.slice(before)
  const length = /^(?:"(?:\\.|[^"\\])*"|'[^']*'|<?[^\s"'<>=,]+|.)/.exec(rest)?.[0].length ?? 0
  return { start: { line: Math.max(line - 1, 0), character: before }, end: { line: Math.max(line - 1, 0), character: before + length } }
}
