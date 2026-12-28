import { afterEach, describe, expect, test } from 'bun:test'
import { configure } from '../lib/configure.ts'
import { createHost, hostOf, provideHost, RequestError } from '../lib/host.ts'
import { tick } from './helpers.ts'

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
  document.documentElement.lang = 'en'
  document.body.replaceChildren()
})

describe('a host with nothing set', () => {
  test('texts follow the language of the page, then the fallbacks, then the key', () => {
    const host = createHost({ messages: { en: { hi: 'Hello {name}', n: '{n, plural, =0 {none} one {# file} other {# files}}' }, fr: { hi: 'Bonjour {name}' } } })
    document.documentElement.lang = 'fr-CA'
    expect(host.locale).toBe('fr-CA')
    expect(host.t('hi', { name: 'Awa' })).toBe('Bonjour Awa')
    expect([0, 1, 5].map((n) => host.t('n', { n }))).toEqual(['none', '1 file', '5 files'])
    expect(host.t('missing')).toBe('missing')
    expect([host.localized({ fr: 'Oui', en: 'Yes' }), host.localized({ de: 'Ja' }), host.localized('x'), host.localized(null)]).toEqual(['Oui', 'Ja', 'x', ''])
  })

  test('calls go through fetch, and an error status throws what the server says', async () => {
    const sent: [string, RequestInit][] = []
    const replies = [Response.json({ id: 1 }), new Response(null, { status: 204 }), Response.json({ error: { code: 'taken', message: 'already there' } }, { status: 409 })]
    globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push([url, init]); return replies.shift()! }) as unknown as typeof fetch
    const host = createHost({ baseUrl: '/data' })
    expect(await host.rpc<unknown>('POST', '/items', { a: 1 })).toEqual({ id: 1 })
    expect(await host.rpc('DELETE', '/items/1')).toBeNull()
    expect([sent[0][0], sent[0][1].body, (sent[0][1].headers as Record<string, string>)['content-type']]).toEqual(['/data/items', '{"a":1}', 'application/json'])
    const refused = await host.rpc('GET', '/x').catch((e: unknown) => e)
    expect(refused).toBeInstanceOf(RequestError)
    expect([(refused as RequestError).code, host.failure(refused)]).toEqual(['taken', 'already there'])
    expect(host.failure(new TypeError('fetch failed'))).not.toContain('fetch')
  })

  test('messages show for a while, live events reach who listens, an address that runs is refused', async () => {
    const host = createHost()
    host.notify('Saved')
    expect(document.querySelector('[role=status]')!.textContent).toBe('Saved')
    const heard: unknown[] = []
    const stop = host.onLive((topic, data) => heard.push([topic, data]))
    host.publish('a', 1)
    stop()
    host.publish('a', 2)
    expect(heard).toEqual([['a', 1]])
    expect(() => host.navigate('java\nscript:x()')).toThrow()
  })

  test('the code of a component is loaded once, and again after a failure', async () => {
    let asked = 0
    const host = createHost({ components: { 'x-late': async () => { if (!asked++) throw new Error('no network') } } })
    await expect(host.component('x-late')).rejects.toThrow('no network')
    await tick()
    await Promise.all([host.component('x-late'), host.component('x-late')])
    expect(asked).toBe(2)
    await expect(host.component('x-none')).rejects.toThrow('nothing defines it')
  })
})

test('what a project gives takes the place of the default, a getter included', () => {
  let locale = 'en'
  const host = createHost({ get locale() { return locale }, t: (key) => `<${key}>` })
  locale = 'fr'
  expect([host.locale, host.t('a')]).toEqual(['fr', '<a>'])
})

test('an element has the host of the closest one given, through a shadow root, else that of the page', () => {
  const page = createHost()
  const own = createHost()
  configure({ host: page })
  const outer = document.createElement('div')
  const inner = document.createElement('p')
  outer.attachShadow({ mode: 'open' }).append(inner)
  document.body.append(outer)
  expect(hostOf(inner)).toBe(page)
  provideHost(outer, own)
  expect(hostOf(inner)).toBe(own)
})

test('request errors read the message and the code of the body', () => {
  const e = new RequestError(404, { error: { code: 'not_found', message: 'no such case' } })
  expect([e.message, e.code]).toEqual(['no such case', 'not_found'])
  expect(new RequestError(400, { error: 'bad input' }).message).toBe('bad input')
  expect(new RequestError(502, null).message).toBe('request failed (502)')
})
