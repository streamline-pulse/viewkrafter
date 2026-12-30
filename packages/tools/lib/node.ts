/** The command and the help, on the files of this machine. */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadEngine, type Engine } from '@streamline-pulse/viewkrafter-documents'
import { runCommand, type Disk } from './check.ts'
import { Server } from './server.ts'
import type { Lang } from './words.ts'

const here = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url))

/** Loads `check.wasm`. */
export const loadCheck = (): Promise<Engine> => loadEngine(readFileSync(here('check.wasm')))

export function folderDisk(folder: string): Disk {
  return {
    read(path) {
      try {
        return readFileSync(resolve(folder, path), 'utf8')
      } catch {
        return undefined
      }
    },
    list(path) {
      try {
        // A link is what it leads to; one that leads nowhere is left out.
        return readdirSync(resolve(folder, path), { withFileTypes: true }).map((one) => (one.isDirectory() ? `${one.name}/` : one.name))
      } catch {
        return undefined
      }
    },
  }
}

/** Paths with `/`, everywhere. */
const slashed = (path: string) => path.replace(/\\/g, '/')

/** The server of an editor, on the files of this machine: `send` gives what it says by itself. */
export function createServer(send: (method: string, params: unknown) => void, engine: Promise<Engine> = loadCheck()): Server {
  return new Server({ notify: send, engine, disk: folderDisk, toPath: (uri) => slashed(fileURLToPath(uri)), toUri: (path) => pathToFileURL(path).href })
}

/** Speaks with an editor through the two streams of this program: a header, then a message in JSON. */
export function serve(input: NodeJS.ReadableStream, output: NodeJS.WritableStream, leave: (code: number) => void): void {
  const write = (message: object) => {
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }))
    output.write(`Content-Length: ${body.length}\r\n\r\n`)
    output.write(body)
  }
  const server = createServer((method, params) => write({ method, params }))
  let stopped = false
  let held = Buffer.alloc(0)
  const receive = (message: { id?: number | string; method?: string; params?: Record<string, unknown> }) => {
    const { id, method, params } = message
    if (method === undefined) return
    if (method === 'exit') return leave(stopped ? 0 : 1)
    if (method === 'shutdown') stopped = true
    if (method === 'initialized') write({ id: 'files', method: 'client/registerCapability', params: { registrations: [{ id: 'files', method: 'workspace/didChangeWatchedFiles', registerOptions: { watchers: [{ globPattern: '**/*.{xml,json,ts,tsx}' }] } }] } })
    try {
      const result = server.receive(method, params)
      if (id === undefined) return
      if (result === undefined) write({ id, error: { code: -32601, message: `${method} is not known here` } })
      else write({ id, result })
    } catch (error) {
      if (id !== undefined) write({ id, error: { code: -32603, message: error instanceof Error ? error.message : String(error) } })
    }
  }
  input.on('data', (chunk: Buffer | string) => {
    held = Buffer.concat([held, Buffer.from(chunk as Buffer)])
    for (;;) {
      const end = held.indexOf('\r\n\r\n')
      if (end < 0) return
      const length = Number(/content-length:\s*(\d+)/i.exec(held.subarray(0, end).toString())?.[1] ?? 0)
      if (held.length < end + 4 + length) return
      const body = held.subarray(end + 4, end + 4 + length).toString()
      held = held.subarray(end + 4 + length)
      receive(JSON.parse(body))
    }
  })
  input.on('end', () => leave(stopped ? 0 : 1))
}

const WORDS = {
  en: {
    help: `viewkrafter — screens, pages and documents, written as data

  viewkrafter new <folder>   Starts a project: a list, a form, a document
  viewkrafter check [...]    Tells what is wrong, with the file and the line
  viewkrafter editor         Helps an editor, by the protocol they share (LSP)

viewkrafter check --help tells more of the check.
`,
    name: 'Say where the project goes: viewkrafter new my-shop',
    taken: (folder: string) => `${folder} already holds something: name another folder.`,
    made: (folder: string) => `The project is in ${folder}. To see it:\n\n  cd ${folder}\n  npm install\n  npm run dev\n`,
    unknown: (word: string) => `viewkrafter does not know ${word}.\n\n`,
  },
  fr: {
    help: `viewkrafter — des écrans, des pages et des documents, écrits comme des données

  viewkrafter new <dossier>  Commence un projet : une liste, un formulaire, un document
  viewkrafter check [...]    Dit ce qui ne va pas, avec le fichier et la ligne
  viewkrafter editor         Aide un éditeur, par le protocole commun (LSP)

viewkrafter check --help en dit plus sur la vérification.
`,
    name: 'Dites où mettre le projet : viewkrafter new ma-boutique',
    taken: (folder: string) => `${folder} contient déjà quelque chose : choisissez un autre dossier.`,
    made: (folder: string) => `Le projet est dans ${folder}. Pour le voir :\n\n  cd ${folder}\n  npm install\n  npm run dev\n`,
    unknown: (word: string) => `viewkrafter ne connaît pas ${word}.\n\n`,
  },
}

/** Copies the project to start from. */
export function start(folder: string): void {
  cpSync(here('starter'), folder, { recursive: true, filter: (path) => !/[\\/](node_modules|dist)$/.test(path) })
  // npm leaves out a file of that name when it publishes.
  renameSync(join(folder, '_gitignore'), join(folder, '.gitignore'))
  const { version } = JSON.parse(readFileSync(here('package.json'), 'utf8')) as { version: string }
  const file = join(folder, 'package.json')
  const project = JSON.parse(readFileSync(file, 'utf8')) as { name: string; dependencies: Record<string, string>; devDependencies: Record<string, string> }
  project.name = basename(resolve(folder)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-shop'
  for (const list of [project.dependencies, project.devDependencies]) for (const [name, asked] of Object.entries(list)) if (asked === 'workspace:*') list[name] = `^${version}`
  writeFileSync(file, `${JSON.stringify(project, null, 2)}\n`)
}

/** The command `viewkrafter`. Gives its exit code, or nothing while an editor is served. */
export async function main(args: string[], lang: Lang = /^fr/i.test(process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '') ? 'fr' : 'en'): Promise<number | undefined> {
  const words = WORDS[lang]
  const [asked, ...rest] = args
  if (asked === 'check') {
    const { out, err, code } = runCommand(await loadCheck(), args.map((one, i) => (i && !one.startsWith('-') ? slashed(one) : one)), folderDisk(process.cwd()))
    process.stdout.write(out)
    process.stderr.write(err)
    return code
  }
  if (asked === 'editor') {
    serve(process.stdin, process.stdout, (code) => process.exit(code))
    return undefined
  }
  if (asked === 'new') {
    const folder = rest.find((one) => !one.startsWith('-'))
    if (!folder) {
      process.stderr.write(`${words.name}\n`)
      return 2
    }
    if (existsSync(folder) && (!statSync(folder).isDirectory() || readdirSync(folder).length)) {
      process.stderr.write(`${words.taken(folder)}\n`)
      return 2
    }
    mkdirSync(folder, { recursive: true })
    start(folder)
    process.stdout.write(words.made(folder))
    return 0
  }
  const known = !asked || asked === 'help' || asked === '--help' || asked === '-h'
  ;(known ? process.stdout : process.stderr).write(known ? words.help : words.unknown(asked) + words.help)
  return known ? 0 : 2
}
