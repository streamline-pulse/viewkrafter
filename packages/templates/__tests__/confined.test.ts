// What keeps a screen in its place: one test for each thing the package promises.
import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { compiled, markup, Markup } from '../lib/compile.ts'
import { Component } from '../lib/component.ts'
import { COMPONENT, FORBIDDEN_NAMES, FORBIDDEN_ON_ELEMENTS, run, store } from '../lib/expressions.ts'
import { component, draw, place, tick } from './helpers.ts'

afterEach(() => document.body.replaceChildren())

/** A link and a confined frame on the page. */
function element(): HTMLElement {
  const holder = document.createElement('div')
  holder.innerHTML = '<a href="/x">x</a><iframe sandbox="" srcdoc="x"></iframe>'
  document.body.append(holder)
  return holder
}

describe('forbidden names', () => {
  test.each(Array.from(FORBIDDEN_NAMES))('%s is neither read, set, called nor written in a record', (name) => {
    const it = () => ({ a: { [name]: 1 }, b: {} as Record<string, unknown>, half: name.slice(0, 3), rest: name.slice(3) })
    for (const source of [name, `a.${name}`, `a['${name}']`, 'a[half + rest]', `a?.${name}`, `a.${name}()`, `b.${name} = 1`, 'b[half + rest] = 1', `{ ${name}: 1 }`, '{ [half + rest]: 1 }', `${name} = 1`]) {
      const scope = it()
      expect(() => run(source, scope), source).toThrow('not readable')
      expect(Object.keys(scope.b), source).toEqual([])
    }
  })

  test.each(Array.from(FORBIDDEN_ON_ELEMENTS))('%s is closed on an element, and an ordinary name on a record', (name) => {
    expect(() => run(`el.${name}`, { el: document.createElement('iframe') })).toThrow('not readable')
    expect(run(`el.${name}`, { el: { [name]: 1 } })).toBe(1)
  })

  test('a name is read once: a value that answers differently each time gains nothing', () => {
    let asked = 0
    const name = { toString: () => (asked++ ? 'constructor' : 'length') }
    expect(run('a[name]', { a: [1], name })).toBe(1)
    expect(asked).toBe(1)
  })
})

describe('the page is out of reach', () => {
  test('its window and its document, by any way to them', () => {
    const el = element()
    const scope = { el, ev: { view: globalThis, currentTarget: document, source: window }, pages: [document], give: () => document }
    for (const source of ['el.ownerDocument', 'el.getRootNode()', 'ev.view', 'ev.currentTarget', 'ev.source', 'pages[0]', 'pages.at(0)', 'give()', 'pages.map((d) => d.title)', "el.closest('body').parentNode.parentNode", 'el.lastChild.contentWindow', 'el.lastChild.contentDocument'])
      expect(() => void run(source, scope), source).toThrow('not readable')
    expect(run('el.localName', scope)).toBe('div')
  })

  test('nothing of the global scope but a few plain helpers', () => {
    for (const name of ['window', 'document', 'globalThis', 'self', 'fetch', 'Function', 'eval', 'Reflect', 'Proxy', 'location', 'localStorage', 'setTimeout', 'Symbol', 'Promise'])
      expect(run(name, {}), name).toBeUndefined()
    expect(run('Object.assign || Object.defineProperty || Object.setPrototypeOf || Object.getPrototypeOf', {})).toBeUndefined()
  })

  test('the window of another site, which lets nothing be read', () => {
    const closed = new Proxy(Object.create(null) as object, {
      get() {
        throw new Error('cross-origin')
      },
    })
    expect(() => run('ev.source', { ev: { source: closed } })).toThrow('not readable')
  })

  test('what the whole page shares is not changed', () => {
    const { max } = Math
    for (const source of ['Math.max = 1', 'JSON.parse = 1', 'Array.from = 1', 'Object.keys = 1', 'String.raw = 1', 'Date.now = 1'])
      expect(() => run(source, {}), source).toThrow()
    expect(Math.max).toBe(max)
  })
})

describe('elements', () => {
  test('no expression writes HTML, an attribute, an address or a sandbox', () => {
    const el = element()
    const before = el.innerHTML
    for (const source of [
      `Object.assign(el, JSON.parse('{"inner' + 'HTML":"<img src=x>"}'))`,
      `el['inner' + 'HTML'] = 'x'`,
      `el['insertAdjacent' + 'HTML']('beforeend', 'x')`,
      `el['set' + 'HTML']('x')`,
      `el.setAttribute('onclick', 'x()')`,
      `el.textContent = 'x'`,
      `el.onclick = 'x()'`,
      `el.firstChild.href = 'java' + 'script:x()'`,
      `el.firstChild.attributes.href.value = 'java' + 'script:x()'`,
      `el.firstChild['toggle' + 'Attribute']('onclick')`,
      `el.lastChild['remove' + 'Attribute']('sandbox')`,
      `el.lastChild.sandbox.add('allow-same-origin')`,
      `el.lastChild.srcdoc = 'x'`,
      `el.lastChild.src = 'java' + 'script:x()'`,
      `link.baseVal = 'java' + 'script:x()'`,
    ]) {
      expect(() => run(source, { el, link: { baseVal: '' } }), source).toThrow()
      expect(el.innerHTML, source).toBe(before)
    }
  })

  test('a field still takes its state, and a record any name', () => {
    const el = document.createElement('input')
    run(`(el.value = 'x', el.checked = true)`, { el })
    expect([el.value, el.checked]).toEqual(['x', true])
    const item: Record<string, unknown> = { attributes: ['a'], sandbox: true }
    expect(run('item.attributes[0]', { item })).toBe('a')
    run('(item.sandbox = false, item.label = 1)', { item })
    expect(item).toEqual({ attributes: ['a'], sandbox: false, label: 1 })
  })

  test('t-model stores with the same checks', () => {
    const el = element()
    expect(() => store('el.innerHTML', { el }, 'x')).toThrow('not readable')
    expect(() => store('el.title', { el }, 'x')).toThrow('cannot assign')
  })

  test('a component is not written over by the name of what its element has', () => {
    component(class extends Component { static override template = 'safe.Bare' }, '<p title="x">kept</p>')
    const el = place('safe-bare')
    for (const source of [`innerHTML = '<img src=x>'`, `outerHTML = ''`, `this.innerHTML = 'x'`]) expect(() => run(source, scopeOf(el)), source).toThrow('not readable')
    expect(el.textContent).toBe('kept')
  })
})

/** The scope a template of `el` has. */
const scopeOf = (el: Component) => ({ [COMPONENT]: el, this: el }) as Record<string, unknown>

describe('HTML as is', () => {
  test('data is text, whatever it looks like', () => {
    const forged = { _$litType$: 1, strings: Object.assign(['<b>x</b>'], { raw: ['<b>x</b>'] }), values: [] }
    for (const text of ['<b>x</b>', forged, [forged], { html: '<b>x</b>' }, { ...new Markup('<b>x</b>') }]) {
      expect(draw('<p t-out="text"/>', { text }).querySelector('b')).toBeNull()
      expect(draw('<p t-esc="text"/>', { text }).querySelector('b')).toBeNull()
      expect(draw('<p t-att-title="text"/>', { text }).querySelector('b')).toBeNull()
    }
  })

  test('only code asks for it, with markup, and nothing changes it after', () => {
    const text = markup('<b>x</b>')
    expect(draw('<p t-out="text"/>', { text }).querySelector('b')!.textContent).toBe('x')
    expect(draw('<p t-esc="text"/>', { text }).querySelector('b')).toBeNull()
    expect(draw(`<t t-set="went" t-value="(text.html = '&lt;i/&gt;', text.value = '&lt;i/&gt;')"/><p t-out="text"/>`, { text }).querySelector('i')).toBeNull()
    expect(run('markup', {})).toBeUndefined()
    expect('markup' in new (component(class extends Component { static override template = 'safe.Plain' }, '<p/>'))()).toBe(false)
  })

  test('what an element is given as a property is no order to the renderer', () => {
    const el = draw('<p t-prop-spec="spec"/>', { spec: { _$litDirective$: class {}, values: [] } }).querySelector('p')! as HTMLElement & { spec?: unknown }
    expect(el.spec).toBeUndefined()
  })
})

describe('addresses', () => {
  const code = ' java\nscript:x()'
  test('one that would run is left out, in an attribute or a property', () => {
    expect(draw('<a t-att-href="code">x</a>', { code }).querySelector('a')!.hasAttribute('href')).toBe(false)
    expect(draw('<a t-attf-href="{{ code }}">x</a>', { code }).querySelector('a')!.hasAttribute('href')).toBe(false)
    expect(draw('<a t-prop-href="code">x</a>', { code }).querySelector('a')!.href).not.toContain('script')
    expect(draw('<form t-prop-action="code"/>', { code }).querySelector('form')!.action).not.toContain('script')
  })
  test('any other is kept as it is', () => {
    expect(draw('<a t-att-href="to">x</a>', { to: '/a?q=javascript:' }).querySelector('a')!.getAttribute('href')).toBe('/a?q=javascript:')
  })
})

describe('frames and styles', () => {
  test('a frame keeps its page and its sandbox', () => {
    const frame = draw('<iframe sandbox="" t-att-srcdoc="page"/>', { page: '<p>x</p>' }).querySelector('iframe')!
    expect([frame.getAttribute('srcdoc'), frame.getAttribute('sandbox')]).toEqual(['<p>x</p>', ''])
  })

  test('no tag starts inside a style, whatever reads it', () => {
    for (const body of ['<style>a { } &lt;/style>&lt;img src="x" onerror="x()"/></style>', '<svg><style>a { } &lt;img src="x" onerror="x()"/></style></svg>', '<style>a::after { content: "&lt;/style>&lt;img src=x>" }</style>'])
      expect(draw(body).querySelector('img'), body).toBeNull()
  })

  test('a style keeps its selectors as they are written', () => {
    const el = draw('<style>.a > b { color: red; } .c::after { content: "a &amp; b"; }</style><p>1 &gt; 0</p>')
    expect(el.querySelector('style')!.textContent).toBe('.a > b { color: red; } .c::after { content: "a & b"; }')
    expect(el.querySelector('p')!.textContent).toBe('1 > 0')
  })
})

describe('a strict security policy', () => {
  const lib = new URL('../lib/', import.meta.url).pathname
  const source = readdirSync(lib).map((file) => readFileSync(lib + file, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')

  test('no code made of text', () => {
    expect(source).not.toMatch(/\beval\s*\(|\bnew Function\b|\bFunction\s*\(|setTimeout\(\s*['"`]|\bimport\s*\(/)
    const real = globalThis.Function
    const closed = function () {
      throw new Error('refused by the policy')
    }
    ;(globalThis as Record<string, unknown>).Function = closed
    try {
      expect(draw('<p t-foreach="[1, 2]" t-as="n" t-esc="((a) => a * n)(2)"/>').textContent).toBe('24')
    } finally {
      globalThis.Function = real
    }
  })

  test('no HTML written by the library itself', () => {
    expect(source).not.toMatch(/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\(|document\.write/)
  })

  test('a style is set through its object: the policy refuses the attribute', () => {
    const set = spyOn(Element.prototype, 'setAttribute')
    try {
      const el = draw(`<p style="color: red"/><p style="color: red" t-att-style="more"/><p t-attf-style="width: {{ w }}px"/>`, { more: 'margin: 0px', w: 4 })
      const css = Array.from(el.querySelectorAll('p'), (p) => p.style.cssText.replace(/;$/, ''))
      expect(css).toEqual(['color: red', 'color: red; margin: 0px', 'width: 4px'])
      expect(set.mock.calls.filter(([name]) => name === 'style')).toEqual([])
    } finally {
      set.mockRestore()
    }
    expect(compiled('drawn.T0')).toBeFunction()
  })
})

test('a component that fails shows its message as text', async () => {
  const quiet = spyOn(console, 'error').mockImplementation(() => undefined)
  component(class extends Component { static override template = 'safe.Fails'; override setup() { throw new Error('<img src=x>') } }, '<p/>')
  const el = place('safe-fails')
  await tick()
  quiet.mockRestore()
  expect(el.querySelector('img')).toBeNull()
  expect(el.querySelector('[role=alert]')!.textContent).toBe('<img src=x>')
})
