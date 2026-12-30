/** The command `viewkrafter`, the one written in Rust, on files something else reads. */

import type { Finding } from '@streamline-pulse/viewkrafter-documents'

/** Where files are read. Paths are written with `/`, from the folder of the project. */
export interface Disk {
  /** The text of a file; undefined when there is none. */
  read(path: string): string | undefined
  /** The names a folder holds, those of folders with a `/` at the end; undefined when there is none. */
  list(path: string): string[] | undefined
}

export interface Said {
  out: string
  err: string
  /** 0 when all is well, 1 when something is wrong, 2 when the check cannot be done. */
  code: number
}

/** What runs `check.wasm`: `loadEngine('…/check.wasm')` of `viewkrafter-documents`. */
export interface Asked {
  ask(question: string, asked: object): unknown
}

/** Runs `viewkrafter` with these arguments. It is asked again until it has all the files it looks for. */
export function runCommand(engine: Asked, args: string[], disk: Disk): Said {
  const files: Record<string, string> = {}
  const folders: Record<string, string[]> = {}
  const absent: string[] = []
  for (;;) {
    const { said, wanted } = engine.ask('command', { args, files, folders, absent }) as { said: Said; wanted: string[] }
    if (!wanted.length) return said
    for (const path of wanted) {
      const names = disk.list(path)
      const text = names ? undefined : disk.read(path)
      if (names) folders[path] = names
      else if (text !== undefined) files[path] = text
      else absent.push(path)
    }
  }
}

export interface Checked {
  findings: Finding[]
  /** Why there is no answer: `viewkrafter.json` does not read, a folder it names is not there. */
  stopped?: string
}

/** What is wrong in the project of a disk. */
export function checkProject(engine: Asked, disk: Disk): Checked {
  const { out, err, code } = runCommand(engine, ['check', '--json'], disk)
  if (code === 2) return { findings: [], stopped: err.split('\n')[0].replace(/^viewkrafter: /, '') }
  return { findings: (JSON.parse(out) as { findings: Finding[] }).findings }
}
