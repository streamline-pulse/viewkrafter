import type { Confirmation } from '@streamline-pulse/viewkrafter-templates'

/** The question of the application, in a dialog of the page: what a project gives in place of the one of the browser. */
export function ask(asked: Confirmation): Promise<boolean> {
  const { title = '', text = '', confirm = 'OK', tone = 'primary' } = typeof asked === 'string' ? { title: asked } : asked
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, content: string, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), { textContent: content }, props)
  const dialog = document.createElement('dialog')
  const line = make('div', '', { className: 'line' })
  const no = make('button', document.documentElement.lang === 'fr' ? 'Annuler' : 'Cancel', { type: 'button', className: 'quiet' })
  const yes = make('button', confirm, { type: 'button', className: tone })
  line.append(no, yes)
  dialog.append(make('h2', title), make('p', text), line)
  document.body.append(dialog)
  dialog.showModal()
  return new Promise((answer) => {
    yes.onclick = () => dialog.close('yes')
    no.onclick = () => dialog.close()
    dialog.onclose = () => {
      dialog.remove()
      answer(dialog.returnValue === 'yes')
    }
  })
}
