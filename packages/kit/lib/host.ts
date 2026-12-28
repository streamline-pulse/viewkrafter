/** The host of a project that uses the kit, and its question before something is done. */

import { createHost, prefixed, type Component, type Confirmation, type HostOptions, type SimpleHost } from '@streamline-pulse/viewkrafter-templates'
import { Confirm } from './components/confirm.ts'
import { definePieces, type KitHost } from './kit.ts'
import { messages } from './messages.ts'

/**
 * Asks the person to confirm in a window of the kit; true when they do. `near` is an element of the
 * part of the page that asks: the window has its host and its theme, those of the page when not said.
 */
export function ask(asked: Confirmation, near: ParentNode & Node = document.body): Promise<boolean> {
  definePieces([Confirm])
  const question = typeof asked === 'string' ? { title: asked, tone: 'primary' } : asked
  return new Promise((resolve) => {
    const window = document.createElement(prefixed('confirm')) as Component
    window.props = {
      ...question,
      answer: (yes: boolean) => {
        window.remove()
        resolve(yes)
      },
    }
    near.append(window)
  })
}

export type KitHostOptions = HostOptions & Pick<KitHost, 'languages' | 'help'>

/**
 * `createHost`, with the questions of the kit in place of those of the browser, and what the kit asks
 * for. The texts of the kit are under those of the application: one it changes in English alone stays
 * in French what the kit says.
 */
export function createKitHost(options: KitHostOptions = {}): SimpleHost & KitHost {
  const texts = { ...options.messages }
  for (const [language, own] of Object.entries(messages)) texts[language] = { ...own, ...texts[language] }
  // Property by property, so that a `locale` given as a getter stays one.
  const given = Object.defineProperties({ confirm: (asked: Confirmation) => ask(asked) }, Object.getOwnPropertyDescriptors(options)) as KitHostOptions
  return createHost(Object.defineProperty(given, 'messages', { value: texts, enumerable: true }))
}

