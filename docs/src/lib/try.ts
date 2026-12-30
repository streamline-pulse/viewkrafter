import type { Trial } from './try-editor'

/** The page where the editors are tried. What draws them comes after the rest, and is asked nothing before it is there. */

type What = 'page' | 'document'

const KEPT = 'viewkrafter-try'
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const one = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const place = one('#editor')
const panel = one('.trial-code')
const code = one<HTMLTextAreaElement>('#code')
const act = (name: string) => one<HTMLButtonElement>(`[data-act=${name}]`)
const start = (of: What) => one<HTMLSelectElement>(`[data-start=${of}]`)

let what: What = 'page'
let trial: Trial | undefined

/** What was composed, by what it started from: kept in this browser, and nowhere else. */
const name = () => `${KEPT}:${what}:${start(what).value}`
function kept(): string | null {
  try {
    return localStorage.getItem(name())
  } catch {
    return null
  }
}
function keep(text: string | null): void {
  try {
    if (text === null) localStorage.removeItem(name())
    else localStorage.setItem(name(), text)
  } catch {
    // Without storage, it holds as long as the page is open.
  }
}

function seeCode(on: boolean): void {
  act('code').setAttribute('aria-pressed', String(on))
  panel.hidden = !on
  place.hidden = on
  if (!on) return
  code.value = trial!.text()
  code.scrollTop = 0
}

/** Draws what is chosen above, as it was left. */
async function open(): Promise<void> {
  for (const button of all('[data-what]')) button.setAttribute('aria-pressed', String(button.dataset.what === what))
  for (const list of all('[data-start]')) list.hidden = list.dataset.start !== what
  act('code').textContent = act('code').dataset[what]!
  panel.querySelector('label')!.textContent = panel.querySelector('label')!.dataset[what]!
  const asked = name()
  const { compose } = await import('./try-editor')
  const next = await compose(what, start(what).value, kept(), keep)
  // Another was asked for meanwhile.
  if (asked !== name()) return
  trial = next
  place.replaceChildren(trial.element)
  place.removeAttribute('aria-busy')
  seeCode(!panel.hidden)
}
function show(): void {
  open().catch((error: unknown) => {
    console.error(error)
    const wait = document.createElement('p')
    wait.className = 'trial-wait'
    wait.setAttribute('role', 'alert')
    wait.textContent = failed
    place.replaceChildren(wait)
  })
}
const failed = one('.trial-wait').dataset.failed!

for (const button of all('[data-what]'))
  button.addEventListener('click', () => {
    what = button.dataset.what as What
    show()
  })
for (const list of all('[data-start]')) list.addEventListener('change', show)
act('code').addEventListener('click', () => trial && seeCode(panel.hidden))

let waiting: ReturnType<typeof setTimeout>
code.addEventListener('input', () => {
  clearTimeout(waiting)
  waiting = setTimeout(() => {
    trial?.write(code.value)
    keep(code.value)
  }, 250)
})

act('copy').addEventListener('click', async () => {
  if (!trial) return
  const button = act('copy')
  const says = button.dataset.said ?? (button.dataset.said = button.textContent!)
  const done = await navigator.clipboard.writeText(trial.text()).then(
    () => true,
    () => false,
  )
  button.textContent = one('.trial-said').textContent = done ? button.dataset.done! : button.dataset.failed!
  setTimeout(() => {
    button.textContent = says
    one('.trial-said').textContent = ''
  }, 1800)
})
act('reset').addEventListener('click', () => {
  if (!trial) return
  clearTimeout(waiting)
  trial.write(trial.first)
  keep(null)
  code.value = trial.first
})

show()
