/** What a project holds, read from its files: the names an editor proposes, and where they are written. */

import { member, readJson, textOf, type Node } from './json.ts'
import type { Component } from './known.ts'
import { alone, classesIn, writtenIn, type ClassRead } from './program.ts'
import { above, readXml, valueOf } from './xml.ts'

/** Something that has a name, and where that name is written. */
export interface Named {
  name: string
  file: string
  start: number
  end: number
}

export interface Project {
  templates: Named[]
  documents: Named[]
  pages: Named[]
  /** The components of the project, by their tag. */
  components: Record<string, Component>
  classes: (ClassRead & { file: string })[]
  /** The kinds of blocks the application draws itself. */
  kinds: string[]
  prefix: string
  kit: boolean
}

export const EMPTY: Project = { templates: [], documents: [], pages: [], components: {}, classes: [], kinds: [], prefix: 'vk', kit: true }

/** What one file adds to the project. */
export interface Part {
  templates: Named[]
  documents: Named[]
  pages: Named[]
  classes: ClassRead[]
  /** Whether it holds a document without a name: it takes that of its owner and its file. */
  unnamed: boolean
}

export function partOf(path: string, text: string): Part {
  const part: Part = { templates: [], documents: [], pages: [], classes: [], unnamed: false }
  const read = (xml: string) => {
    const { tags } = readXml(xml)
    for (const tag of tags) {
      const value = tag.attributes.find((a) => a.name === 't-name')?.value
      const document = [...above(tag)].some((one) => one.name === 'document')
      if (value && !valueOf(tag, 't-foreach')) (document ? part.documents : part.templates).push({ name: value.text, file: path, start: value.start, end: value.end })
      else if (tag.name === 'document' && !tag.parent) part.unnamed = true
    }
  }
  if (path.endsWith('.xml')) read(text)
  else if (path.endsWith('.page.json')) {
    const name = member(readJson(text), 'name')
    if (textOf(name)) part.pages.push({ name: textOf(name)!, file: path, start: name!.start + 1, end: name!.end - 1 })
  } else if (/\.[mc]?[jt]sx?$/.test(path)) {
    for (const written of writtenIn(text)) read(alone(text, written))
    part.classes = classesIn(text)
  }
  return part
}

const texts = (node: Node | undefined): string[] => (node?.kind === 'array' ? node.items!.map(textOf) : [textOf(node)]).filter((one): one is string => Boolean(one))
const plain = (path: string) => path.replace(/^\.\//, '').replace(/\/+$/, '')

/** The project the files make. Paths are those of the folder of `viewkrafter.json`; `read` gives the files it names. */
export function gather(parts: Iterable<[path: string, part: Part]>, config = '', read: (path: string) => string | undefined = () => undefined): Project {
  const root = readJson(config)
  const project: Project = { ...EMPTY, templates: [], documents: [], pages: [], classes: [], components: {}, kinds: texts(member(root, 'kinds')), prefix: textOf(member(root, 'prefix')) ?? 'vk', kit: member(root, 'kit')?.value !== false }
  const folders = (of: string) => (member(root, of)?.members ?? []).flatMap(({ key, value }) => texts(value).map((path) => [String(key.value), plain(path)] as const))
  const documents = folders('documents')
  const owners = folders('owners')
  const ownerOf = (path: string, of: typeof owners) => of.find(([, folder]) => path === folder || path.startsWith(`${folder}/`) || folder === '.' || folder === '')?.[0]
  for (const [path, part] of parts) {
    const owner = ownerOf(path, documents)
    // In a folder of documents, a part of a document is one too.
    if (owner) project.documents.push(...part.documents, ...part.templates)
    else {
      project.documents.push(...part.documents)
      project.templates.push(...part.templates)
    }
    const by = owner ?? ownerOf(path, owners)
    if (part.unnamed && by) project.documents.push({ name: `${by}.${path.slice(path.lastIndexOf('/') + 1).replace(/\.xml$/, '')}`, file: path, start: 0, end: 0 })
    project.pages.push(...part.pages)
    for (const one of part.classes) {
      project.classes.push({ ...one, file: path })
      if (one.tag) project.components[one.tag] = { template: one.template, props: {}, events: {}, slots: {} }
    }
  }
  const describe = (node: Node | undefined): void => {
    for (const item of node?.kind === 'array' ? node.items! : [node]) {
      const path = textOf(item)
      const held = path === undefined ? item : readJson(read(plain(path)) ?? '')
      const components = (member(held, 'components') ?? held)?.members ?? []
      for (const { key, value } of components) {
        const words = (name: string) => {
          const node = member(value, name)
          const names = node?.kind === 'object' ? node.members!.map((m) => [String(m.key.value), { type: textOf(member(m.value, 'type')), detail: textOf(member(m.value, 'detail')), en: textOf(member(m.value, 'en')), fr: textOf(member(m.value, 'fr')) }]) : texts(node).map((one) => [one, {}])
          return Object.fromEntries(names) as Record<string, object>
        }
        project.components[String(key.value)] = { template: textOf(member(value, 'template')) ?? project.components[String(key.value)]?.template, props: words('props'), events: words('events'), slots: words('slots') }
      }
    }
  }
  describe(member(root, 'components'))
  return project
}
