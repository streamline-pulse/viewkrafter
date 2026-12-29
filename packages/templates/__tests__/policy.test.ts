// In a file of its own: the policy is made once, the first time a template is read.
import { expect, test } from 'bun:test'

test('XML is read through the policy the page allows, and a style carries its nonce', async () => {
  const made: string[] = []
  const passed: string[] = []
  ;(globalThis as Record<string, unknown>).trustedTypes = {
    createPolicy(name: string, rules: { createHTML(s: string): string }) {
      made.push(name)
      return { createHTML: (source: string) => { if (name === 'viewkrafter') passed.push(source); return rules.createHTML(source) } }
    },
  }
  const { configure } = await import('../lib/configure.ts')
  const { draw } = await import('./helpers.ts')
  configure({ nonce: 'a"b' })
  expect(draw('<style>a { }</style><p>x</p>').querySelector('style')!.getAttribute('nonce')).toBe('a"b')
  expect(draw('<iframe sandbox="" t-att-srcdoc="page"/>', { page: '<p>y</p>' }).querySelector('iframe')!.getAttribute('srcdoc')).toBe('<p>y</p>')
  expect(passed.at(-1)).toBe('<p>y</p>')
  expect(made.filter((name) => name === 'viewkrafter')).toEqual(['viewkrafter'])
})
