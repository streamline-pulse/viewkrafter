// The template on the left, the document on the right: both change as one types.
import { type DocumentError, loadEngine, show } from '../lib/index.ts'
import { data, files } from './library.ts'

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const template = find<HTMLTextAreaElement>('template')
const values = find<HTMLTextAreaElement>('values')
const locale = find<HTMLSelectElement>('locale')
const frame = find<HTMLIFrameElement>('sheet')
const said = find('said')

const engine = await loadEngine('/engine.wasm')
template.value = files.find((f) => f.file === 'tools/loan.xml')?.xml ?? ''
values.value = JSON.stringify(data, null, 2)

async function draw(): Promise<void> {
  const library = engine.open({ files: files.map((f) => (f.file === 'tools/loan.xml' ? { ...f, xml: template.value } : f)) })
  try {
    const wrong = library.check().findings.map((f) => `${f.file}:${f.line}:${f.column} ${f.message}`)
    said.textContent = wrong.join('\n')
    const drawn = await library.draw('tools.loan', JSON.parse(values.value), { locale: locale.value, currency: 'EUR' })
    show(frame, drawn)
    if (wrong.length === 0) said.textContent = `${drawn.filename}, ${drawn.page.size}`
  } catch (error) {
    // The last document that could be made stays, with what stops the next one.
    said.textContent ||= (error as DocumentError).message
  } finally {
    library.close()
  }
}

for (const field of [template, values, locale]) field.addEventListener('input', draw)
await draw()
document.body.dataset.ready = 'yes'
