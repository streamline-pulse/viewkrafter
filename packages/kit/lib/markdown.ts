import { markup, type Markup } from '@streamline-pulse/viewkrafter-templates'

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ENTITIES[c]!)
}

const plain = (escaped: string) => escaped.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => Object.keys(ENTITIES).find((c) => ENTITIES[c] === entity)!)

function safeUrl(url: string): string | null {
  const u = url.trim()
  return /^(https?:\/\/|mailto:|\/(?!\/))/i.test(u) ? u : null
}

/** Bold, italics, code, links, on one escaped line. */
function inline(text: string): string {
  const codes: string[] = []
  // Two characters no text has hold the place of a code while the rest is read.
  let out = escape(text).replace(/[\ue000\ue001]/g, '').replace(/`([^`]+)`/g, (_, code: string) => {
    codes.push(`<code>${code}</code>`)
    return `\ue000${codes.length - 1}\ue001`
  })
  out = out
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label: string, url: string) => {
      const href = safeUrl(plain(url))
      if (!href) return label
      const external = /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : ''
      return `<a href="${escape(href)}"${external}>${label}</a>`
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|[^\w_])_([^_\s][^_]*)_/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
  return out.replace(/\ue000(\d+)\ue001/g, (_, i: string) => codes[Number(i)]!)
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

/**
 * Markdown as safe HTML: headings, paragraphs, lists (also numbered and
 * nested by two spaces), quotes, code blocks, rules, tables, bold, italics,
 * code and links. Raw HTML is shown as text; links only go to the web, a mail address or
 * a path of the application.
 */
export function renderMarkdown(source: string): string {
  const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let i = 0
  const para: string[] = []
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`)
    para.length = 0
  }
  while (i < lines.length) {
    const line = lines[i]!
    const trimmed = line.trim()
    if (!trimmed) {
      flush()
      i++
      continue
    }
    if (trimmed.startsWith('```')) {
      flush()
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) code.push(lines[i++]!)
      i++
      out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`)
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed)
    if (heading) {
      flush()
      const level = Math.min(6, heading[1]!.length + 1)
      out.push(`<h${level}>${inline(heading[2]!)}</h${level}>`)
      i++
      continue
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush()
      out.push('<hr>')
      i++
      continue
    }
    if (trimmed.startsWith('>')) {
      flush()
      const quote: string[] = []
      while (i < lines.length && lines[i]!.trim().startsWith('>')) quote.push(lines[i++]!.trim().replace(/^>\s?/, ''))
      out.push(`<blockquote>${renderMarkdown(quote.join('\n'))}</blockquote>`)
      continue
    }
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1]!)) {
      flush()
      const head = cells(trimmed)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i]!.includes('|') && lines[i]!.trim()) rows.push(cells(lines[i++]!))
      out.push(
        `<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] ?? '')}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
      )
      continue
    }
    if (/^([-*+]|\d+[.)])\s+/.test(trimmed)) {
      flush()
      out.push(list(lines, i, (next) => (i = next)))
      continue
    }
    para.push(trimmed)
    i++
  }
  flush()
  return out.join('')
}

function list(lines: string[], start: number, done: (next: number) => void): string {
  const indent = (l: string) => l.length - l.trimStart().length
  const base = indent(lines[start]!)
  const ordered = /^\d+[.)]/.test(lines[start]!.trim())
  const items: string[] = []
  let i = start
  while (i < lines.length) {
    const line = lines[i]!
    if (!line.trim()) break
    const depth = indent(line)
    const item = /^([-*+]|\d+[.)])\s+(.*)$/.exec(line.trim())
    if (depth > base && item) {
      const nested = list(lines, i, (next) => (i = next))
      items[items.length - 1] = (items[items.length - 1] ?? '') + nested
      continue
    }
    if (depth < base || !item || /^\d/.test(item[1]!) !== ordered) break
    items.push(inline(item[2]!))
    i++
  }
  done(i)
  const tag = ordered ? 'ol' : 'ul'
  return `<${tag}>${items.map((x) => `<li>${x}</li>`).join('')}</${tag}>`
}

/** Markdown for a template's `t-out`. */
export function markdown(source: string): Markup {
  return markup(renderMarkdown(source))
}
