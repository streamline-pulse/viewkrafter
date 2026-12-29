/** Filling and choosing texts: what the default host uses, and any other may. */

type Vars = Record<string, unknown>

/** The branch of `{n, plural, one {…} other {…}}` the number takes, as the language counts. */
function plural(locale: string, branches: Map<string, string>, n: number): string {
  let rule: string
  try {
    rule = new Intl.PluralRules(locale).select(n)
  } catch {
    rule = n === 1 ? 'one' : 'other'
  }
  return branches.get(`=${n}`) ?? branches.get(rule) ?? branches.get('other') ?? ''
}

/** What stands between the brace at `at` and the one that closes it, and where the text goes on. */
function braced(message: string, at: number): [string, number] | null {
  let depth = 0
  for (let i = at; i < message.length; i++) {
    if (message[i] === '{') depth++
    else if (message[i] === '}' && --depth === 0) return [message.slice(at + 1, i), i + 1]
  }
  return null
}

/** Fills a text: `{name}` by `vars`, `{n, plural, one {# file} other {# files}}` by the number. */
export function format(locale: string, message: string, vars?: Vars): string {
  if (!vars) return message
  let out = ''
  let at = 0
  while (at < message.length) {
    const open = message.indexOf('{', at)
    const inner = open < 0 ? null : braced(message, open)
    if (!inner) break
    out += message.slice(at, open)
    const counted = /^\s*(\w+)\s*,\s*plural\s*,/.exec(inner[0])
    if (counted) {
      const branches = new Map<string, string>()
      for (let i = counted[0].length; i < inner[0].length; ) {
        const start = inner[0].indexOf('{', i)
        const branch = start < 0 ? null : braced(inner[0], start)
        if (!branch) break
        branches.set(inner[0].slice(i, start).trim(), branch[0])
        i = branch[1]
      }
      const n = vars[counted[1]]
      out += format(locale, plural(locale, branches, Number(n)).replaceAll('#', String(n ?? '')), vars)
    } else {
      const name = inner[0].trim()
      out += Object.hasOwn(vars, name) ? String(vars[name] ?? '') : message.slice(open, inner[1])
    }
    at = inner[1]
  }
  return out + message.slice(at)
}

/** The languages to look in for `locale`, best first: itself, its base language, then `fallbacks`. */
export function tried(locale: string, fallbacks: string[] = []): string[] {
  return Array.from(new Set([locale, locale.split('-')[0], ...fallbacks]))
}

/** The text of a label written in several languages, `{ en, fr, … }`: the best for `locale`, else the first it has. */
export function pick(locale: string, value: unknown, fallbacks: string[] = ['en']): string {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'object') return String(value)
  const by = value as Record<string, unknown>
  const found = [...tried(locale, fallbacks).map((code) => by[code]), ...Object.values(by)].find((v) => typeof v === 'string' && v)
  return typeof found === 'string' ? found : ''
}
