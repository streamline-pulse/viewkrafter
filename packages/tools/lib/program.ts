/**
 * What a program in TypeScript or JavaScript says of its templates: those it writes, and the names
 * its components give them. It is read by its words, not compiled: what is not plain is left out.
 */

export interface Written {
  /** The owner `addTemplates` names. */
  owner?: string
  start: number
  end: number
}

/** The templates a program writes: `static xml = \`…\`` and `addTemplates('shop', \`…\`)`. As the check reads them. */
export function writtenIn(program: string): Written[] {
  const out: Written[] = []
  const openings = /(?:(?<![\w$.])xml\s*=\s*|addTemplates\s*\(\s*(?:'([^'\n]*)'|"([^"\n]*)")\s*,\s*)`/g
  for (let found = openings.exec(program); found; found = openings.exec(program)) {
    const start = openings.lastIndex
    let end = start
    while (end < program.length && program[end] !== '`') end += program[end] === '\\' ? 2 : 1
    openings.lastIndex = end + 1
    const text = program.slice(start, end)
    if (text.includes('${')) continue
    out.push({ owner: found[1] ?? found[2], start, end: Math.min(end, program.length) })
  }
  return out
}

const blanks = (text: string) => text.replace(/[^\n]/g, ' ')

/** One of its templates alone, every other character a blank: places stay those of the program. */
export const alone = (program: string, { start, end }: Written): string => blanks(program.slice(0, start)) + program.slice(start, end)

/** The program without its texts and its comments, which could look like code. */
function bare(program: string): string {
  const texts = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`|(?<=[(,=:[!&|?{};\n]\s*)\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n])*\//g
  return program.replace(texts, (text) => (text.length > 1 && !text.startsWith('/') ? text[0] + blanks(text.slice(1, -1)) + text[0] : blanks(text)))
}

/** Where what opens at `open` closes. */
function closing(code: string, open: number): number {
  let depth = 0
  for (let at = open; at < code.length; at++) {
    if ('([{'.includes(code[at])) depth++
    else if (')]}'.includes(code[at]) && --depth === 0) return at
  }
  return code.length
}

export interface ClassRead {
  /** The template it draws. */
  template: string
  /** The tag `define` gives it. */
  tag?: string
  /** Its fields and its methods, and where each one stands. */
  members: Record<string, number>
  /** What `useState` starts with. */
  state: Record<string, number>
}

/** The names an object written in place holds, in what opens at `open`. */
function namesOf(code: string, open: number): Record<string, number> {
  const out: Record<string, number> = {}
  const end = closing(code, open)
  let at = open + 1
  while (at < end) {
    const name = /\s*(?:(?:async|get|set)\s+(?=[\w$]))?([\w$]+)/y
    name.lastIndex = at
    const found = name.exec(code)
    if (found) out[found[1]] = name.lastIndex - found[1].length
    // On to the next comma of this object.
    while (at < end && code[at] !== ',') at = '([{'.includes(code[at]) ? closing(code, at) + 1 : at + 1
    at++
  }
  return out
}

const NOT_MEMBERS = new Set(['constructor', 'static', 'if', 'for', 'while', 'switch', 'return'])

/** The components a program writes. */
export function classesIn(program: string): ClassRead[] {
  const code = bare(program)
  const out: (ClassRead & { name?: string })[] = []
  for (const found of code.matchAll(/\bclass\b\s*([\w$]+)?[^{]*\{/g)) {
    const open = found.index + found[0].length - 1
    const end = closing(code, open)
    const read: ClassRead & { name?: string } = { name: found[1] === 'extends' ? undefined : found[1], template: '', members: {}, state: {} }
    let at = open + 1
    while (at < end) {
      const member = /[\s;]*((?:(?:static|override|private|protected|public|readonly|async|declare|get|set)\s+)*)([\w$]+)\s*[!?]?\s*([=(:<;\n}])/y
      member.lastIndex = at
      const said = member.exec(code)
      if (said) {
        const [whole, before, name, after] = said
        const place = at + whole.indexOf(name, whole.lastIndexOf(before) + before.length)
        const still = /\bstatic\b/.test(before)
        if (still && name === 'template') read.template = /['"`]([^'"`]*)/.exec(program.slice(place))?.[1] ?? ''
        // A template written in the class gives its name.
        if (still && name === 'xml' && !read.template) read.template = /^[^`]*`[\s\S]*?t-name\s*=\s*["']([\w.-]+)/.exec(program.slice(place, end))?.[1] ?? ''
        if (!still && !NOT_MEMBERS.has(name)) read.members[name] ??= place
        const state = /^[^;{(]*=\s*this\s*\.\s*useState\s*(?:<[^(]*>)?\s*\(\s*\{/.exec(code.slice(place, end))
        if (name === 'state' && state) read.state = namesOf(code, place + state[0].length - 1)
        at = member.lastIndex - (after === '(' || after === '}' ? 1 : 0)
      }
      // On to the end of this member: a semicolon, a body, or a line that is whole.
      while (at < end) {
        const c = code[at]
        if (c === ';') break
        if ('([{'.includes(c)) {
          at = closing(code, at) + 1
          if (c === '{' && !/^\s*[)\].,]/.test(code.slice(at, at + 20))) break
          continue
        }
        if (c === '\n' && !/[=,(+?:&|>]\s*$/.test(code.slice(Math.max(open, at - 40), at)) && !/^\s*[.?:&|+{=]/.test(code.slice(at, at + 60))) break
        at++
      }
      at++
    }
    // `define('shop-basket', class extends Component {…})`, or by its name further down.
    const before = program.slice(Math.max(0, found.index - 120), found.index)
    read.tag = /define\s*\(\s*['"]([\w-]+)['"]\s*,\s*$/.exec(before)?.[1]
    if (read.name) read.tag ??= new RegExp(`define\\s*\\(\\s*['"]([\\w-]+)['"]\\s*,\\s*${read.name.replace(/\$/g, '\\$')}\\s*\\)`).exec(program)?.[1]
    if (read.template) out.push(read)
  }
  return out.map(({ name: _name, ...read }) => read)
}
