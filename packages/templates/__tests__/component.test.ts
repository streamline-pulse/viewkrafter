import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test'
import { Component, define, mount } from '../lib/component.ts'
import { createHost, provideHost, RequestError, type Confirmation } from '../lib/host.ts'
import { addTemplates } from '../lib/store.ts'
import { component, draw, place, tick, ticks } from './helpers.ts'

let errors: Mock<typeof console.error>
let warnings: Mock<typeof console.warn>
beforeEach(() => {
  errors = spyOn(console, 'error').mockImplementation(() => undefined)
  warnings = spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  errors.mockRestore()
  warnings.mockRestore()
  document.body.replaceChildren()
})

/** A frame with slots, as a library of components has. */
component(
  class extends Component { static override template = 'lib.Card' },
  `<section><h2 t-esc="props.title"/><div t-if="hasSlot('actions')" class="actions"><t t-slot="actions" t-props="{ size: 2 }"/></div><div class="body"><t t-slot="default">empty</t></div></section>`,
)

describe('drawing', () => {
  test('state, loops, conditions, events and components', async () => {
    class Counter extends Component {
      static override template = 'demo.Counter'
      state = this.useState({ count: 0, items: ['a', 'b'], name: '' })
      increment() {
        this.state.count++
        this.state.items.push(String(this.state.count))
      }
    }
    component(
      Counter,
      `<span class="count" t-esc="state.count"/>
       <ul><li t-foreach="state.items" t-as="item" t-key="item" t-esc="item_index + ':' + item"/></ul>
       <p t-if="state.count &gt; 1" class="many">many</p><p t-elif="state.count === 1" class="one">one</p><p t-else="" class="none">none</p>
       <button t-on-click="increment">+</button><input t-model="state.name"/><em t-esc="props.who"/>
       <lib-card title="state.name || 'nobody'"/>`,
    )
    const el = place<Counter>('demo-counter', { who: 'Awa' })
    const q = (s: string) => el.querySelector<HTMLElement>(s)!
    expect([q('.count').textContent, q('em').textContent, el.querySelectorAll('li').length]).toEqual(['0', 'Awa', 2])
    expect(q('.none')).not.toBeNull()
    q('button').click()
    await tick()
    expect([q('.count').textContent, el.querySelectorAll('li')[2].textContent]).toEqual(['1', '2:1'])
    expect([q('.none'), q('.one').textContent]).toEqual([null as never, 'one'])
    const input = q('input') as HTMLInputElement
    input.value = 'Moussa'
    input.dispatchEvent(new Event('input'))
    await tick()
    expect(q('h2').textContent).toBe('Moussa')
    el.props = { who: 'Ibrahim' }
    await tick()
    expect(q('em').textContent).toBe('Ibrahim')
  })

  test('t-foreach goes through a list, a number, a record, a set, and nothing', () => {
    const items = (value: unknown) => draw(`<i t-foreach="value" t-as="v" t-esc="v.key ? v.key + v.value : v"/>`, { value }).textContent
    expect([items([1, 2]), items(3), items({ a: 1 }), items(new Set(['x'])), items(null)]).toEqual(['12', '012', 'a1', 'x', ''])
  })

  test('an item of a keyed loop is drawn again when it changes', async () => {
    class Keyed extends Component {
      static override template = 'demo.Keyed'
      state = this.useState({ items: [{ id: 'a', text: 'one' }] })
    }
    component(Keyed, `<li t-foreach="state.items" t-as="item" t-key="item.id" t-esc="item.text"/>`)
    const el = place<Keyed>('demo-keyed')
    el.state.items[0].text = 'two'
    await tick()
    expect(el.textContent).toBe('two')
  })

  test('t-set, t-call and what the caller gives', () => {
    addTemplates('drawn', '<t t-name="drawn.Line"><b t-esc="who"/><t t-out="0"/></t>')
    const el = draw('<t t-set="who" t-value="\'Awa\'"/><t t-set="rich"><i>x</i></t><p t-call="drawn.Line"><u>inside</u></p><t t-out="rich"/>')
    expect(el.innerHTML.replace(/<!--.*?-->/g, '')).toBe('<b>Awa</b><u>inside</u><i>x</i>')
  })

  test('what is written and what is computed on one element add up', () => {
    const p = draw(`<p class="a" t-att-class="b" title="old" t-att-title="now" style="color: red" t-att-style="more"/>`, { b: 'b', now: 'new', more: 'margin: 0px' }).querySelector('p')!
    expect([p.className, p.title, p.style.color, p.style.margin]).toEqual(['a b', 'new', 'red', '0px'])
    const q = draw(`<p class="a" t-attf-class="is-{{ kind }}" t-att-hidden="false" t-att-lang="null"/>`, { kind: 'open' }).querySelector('p')!
    expect([q.className, q.hidden, q.hasAttribute('lang')]).toEqual(['a is-open', false, false])
  })

  test('a text of an expression follows what it holds', async () => {
    class Live extends Component {
      static override template = 'demo.Live'
      state = this.useState({ id: 1 })
    }
    component(Live, '<p t-att-title="`task:${state.id}`"/>')
    const el = place<Live>('demo-live')
    el.state.id = 2
    await tick()
    expect(el.querySelector('p')!.title).toBe('task:2')
  })

  test('drawings and formulas keep their own markup, and HTML in the places that hold some', () => {
    const el = draw(`<svg><g t-if="on"><circle r="1"/><foreignObject><p t-if="on">html</p></foreignObject></g></svg><math><mi t-if="on">x</mi></math>`, { on: true })
    const spaces = ['g', 'circle', 'p', 'mi'].map((tag) => el.querySelector(tag)!.namespaceURI!.split('/').at(-1))
    expect(spaces).toEqual(['svg', 'svg', 'xhtml', 'MathML'])
  })

  test('the ways to hear an event: a call, a method, an arrow, and what stops it', () => {
    const heard: unknown[] = []
    const el = draw(
      `<div t-on-click="log('outer')"><button class="a" t-on-click.stop="log('call')"/><button class="b" t-on-click.stop="log"/><button class="c" t-on-click="(e) => log(e.type)"/><form t-on-submit.prevent="log('sent')"/><p t-on-click.self="log('self')"><i/></p></div>`,
      { log: (what: unknown) => heard.push(what instanceof Event ? 'event' : what) },
    )
    for (const name of ['a', 'b', 'c']) el.querySelector<HTMLElement>(`.${name}`)!.click()
    el.querySelector('i')!.click()
    const sent = new Event('submit', { cancelable: true })
    el.querySelector('form')!.dispatchEvent(sent)
    expect(heard).toEqual(['call', 'event', 'click', 'outer', 'outer', 'sent'])
    expect(sent.defaultPrevented).toBe(true)
  })

  test('a word nothing reads is told once, and does nothing', () => {
    draw('<p t-iff="x"/>')
    draw('<p t-iff="x"/>')
    expect(warnings.mock.calls.filter(([m]) => String(m).includes('t-iff')).length).toBe(2)
    expect(() => draw('<p t-else=""/>')).toThrow('without a t-if')
    expect(() => draw('<p t-att="x"/>')).toThrow('t-att-<name>')
  })
})

describe('fields', () => {
  test('a list of choices shows its value from the first drawing, and after its options change', async () => {
    class Choices extends Component {
      static override template = 'demo.Choices'
      state = this.useState({ unit: 'c', units: ['a', 'b', 'c'] })
    }
    const options = '<option t-foreach="state.units" t-as="u" t-key="u" t-att-value="u" t-esc="u"/>'
    component(Choices, `<select class="bound" t-model="state.unit">${options}</select><select class="read" t-att-value="state.unit">${options}</select>`)
    const el = place<Choices>('demo-choices')
    const values = () => Array.from(el.querySelectorAll('select'), (s) => s.value)
    await tick()
    expect(values()).toEqual(['c', 'c'])
    Object.assign(el.state, { units: ['x', 'y', 'z'], unit: 'y' })
    await tick()
    expect(values()).toEqual(['y', 'y'])
    const bound = el.querySelector<HTMLSelectElement>('.bound')!
    bound.value = 'z'
    bound.dispatchEvent(new Event('change'))
    await tick()
    expect([el.state.unit, ...values()]).toEqual(['z', 'z', 'z'])
  })

  test('numbers, boxes and radios are stored by their type', async () => {
    class Fields extends Component {
      static override template = 'demo.Fields'
      state = this.useState({ n: 1 as number | null, on: false, pick: 'a' })
    }
    component(Fields, `<input type="number" t-model="state.n"/><input type="checkbox" t-model="state.on"/><input type="radio" value="a" t-model="state.pick"/><input type="radio" value="b" t-model="state.pick"/>`)
    const el = place<Fields>('demo-fields')
    const [n, on, a, b] = Array.from(el.querySelectorAll('input'))
    expect([n.value, on.checked, a.checked, b.checked]).toEqual(['1', false, true, false])
    n.value = '2.5'
    n.dispatchEvent(new Event('input'))
    on.checked = true
    on.dispatchEvent(new Event('change'))
    b.dispatchEvent(new Event('change'))
    await tick()
    expect(el.state).toEqual({ n: 2.5, on: true, pick: 'b' })
    n.value = ''
    n.dispatchEvent(new Event('input'))
    expect(el.state.n).toBeNull()
    expect(b.checked).toBe(true)
  })
})

describe('slots', () => {
  test('carry content and params from the parent', () => {
    component(class extends Component { static override template = 'demo.Slots'; text = 'content' }, `<lib-card title="'T'"><t t-set-slot="actions"><b t-esc="slotProps.size"/></t><p t-esc="text"/></lib-card>`)
    const el = place('demo-slots')
    expect([el.querySelector('.actions b')!.textContent, el.querySelector('.body')!.textContent]).toEqual(['2', 'content'])
    expect(draw('<lib-card/>').children.length).toBe(1)
  })

  test('a condition on a slot is read', () => {
    component(class extends Component { static override template = 'demo.SlotIf' }, `<lib-card><t t-set-slot="default" t-if="props.on">given</t></lib-card>`)
    expect(place('demo-slotif', { on: false }).querySelector('.body')!.textContent).toBe('')
    expect(place('demo-slotif', { on: true }).querySelector('.body')!.textContent).toBe('given')
  })

  test('the parent sees in patched what its slots draw', async () => {
    let release = (_: string[]) => {}
    const seen: number[] = []
    class Waits extends Component {
      static override template = 'demo.Waits'
      rows = this.useResource(() => new Promise<string[]>((r) => (release = r)))
      override patched() {
        if (this.refs.list) seen.push(this.refs.list.children.length)
      }
    }
    component(class extends Component { static override template = 'demo.Async' }, `<t t-if="props.of.value"><t t-slot="default"/></t>`)
    component(Waits, `<demo-async of="rows"><ul t-ref="list"><li t-foreach="rows.value" t-as="r" t-key="r" t-esc="r"/></ul></demo-async>`)
    place('demo-waits')
    release(['a', 'b'])
    await ticks()
    expect(seen.at(-1)).toBe(2)
  })
})

describe('life of a component', () => {
  test('from setup to its removal, and back on the page', async () => {
    const told: string[] = []
    const host = createHost()
    let loads = 0
    class Life extends Component {
      static override template = 'demo.Life'
      list = this.useResource(async () => ++loads, { live: 'items' })
      override setup() { told.push('setup') }
      override async willStart() { told.push('willStart') }
      override mounted() { told.push('mounted') }
      override patched() { told.push('patched') }
      override willUnmount() { told.push('willUnmount') }
      override willUpdateProps() { told.push('willUpdateProps') }
    }
    component(Life, '<p t-esc="list.value"/>')
    const holder = document.createElement('div')
    provideHost(holder, host)
    document.body.append(holder)
    const { element, update } = mount(Life as never, holder, { a: 1 })
    await ticks()
    expect(told.slice(0, 4)).toEqual(['setup', 'willStart', 'patched', 'mounted'])
    update({ a: 1 })
    expect(told).not.toContain('willUpdateProps')
    update({ a: 2 })
    expect(told).toContain('willUpdateProps')
    // Moved in the page: nothing stops.
    holder.prepend(element)
    await tick()
    expect(told).not.toContain('willUnmount')
    element.remove()
    await tick()
    expect(told.at(-1)).toBe('willUnmount')
    host.publish('items')
    await tick()
    expect(loads).toBe(1)
    // Back: it loads what it may have missed, and follows again.
    told.length = 0
    holder.append(element)
    await tick()
    expect(told).toContain('mounted')
    expect(loads).toBe(2)
    host.publish('items')
    host.publish('*')
    host.publish('other')
    await tick()
    expect([loads, element.textContent]).toEqual([4, '4'])
  })

  test('props given before the class is known are read', () => {
    const early = document.createElement('demo-early') as HTMLElement & { props?: unknown }
    early.props = { who: 'Awa' }
    document.body.append(early)
    component(class extends Component { static override template = 'demo.Early' }, '<p t-esc="props.who"/>')
    expect(early.textContent).toBe('Awa')
  })

  test('a component may not hide what its element has', async () => {
    expect(() => define('demo-shadow', class extends Component { static override template = 'demo.Shadow'; override remove() {} })).toThrow('remove hides')
    component(class extends Component { static override template = 'demo.Own'; override closest = (() => null) as never }, '<p/>')
    expect(place('demo-own').textContent).toContain("closest hides the element's own")
    class Named extends Component {
      static override template = 'demo.Named'
      begin() { return 'a' }
      stop() { return 'b' }
      scope() { return 'c' }
    }
    component(Named, '<p t-esc="scope() + begin() + stop()"/>')
    expect(place('demo-named').textContent).toBe('cab')
  })

  test('one that changes its own state each time it is drawn stops, and says so', async () => {
    class Endless extends Component {
      static override template = 'demo.Endless'
      state = this.useState({ n: 0 })
      next() { return ++this.state.n }
    }
    component(Endless, '<p t-esc="next()"/>')
    const el = place<Endless>('demo-endless')
    await ticks()
    expect(el.textContent).toContain('it changes its own state')
    expect(el.state.n).toBeLessThan(200)
  })

  test('state: what is not a number does not draw for ever, what is frozen is read', async () => {
    let drawn = 0
    class State extends Component {
      static override template = 'demo.State'
      state = this.useState({ n: NaN, by: Object.freeze({ list: Object.freeze([{ a: 1 }]) }) })
      override patched() { drawn++ }
    }
    component(State, '<p t-esc="state.by.list[0].a"/>')
    const el = place<State>('demo-state')
    el.state.n = NaN
    await tick()
    expect([drawn, el.textContent]).toEqual([1, '1'])
  })

  test('t-prop gives lists and records to any custom element, which the host is asked to load once', async () => {
    const asked: string[] = []
    const host = createHost({ component: async (tag) => { asked.push(tag); customElements.define(tag, class extends HTMLElement {}) } })
    customElements.define('x-known', class extends HTMLElement {})
    component(class extends Component { static override template = 'demo.Uses' }, `<x-chart t-prop-row-items="[1, 2]"/><x-chart/><x-known/>`)
    const { element } = mount(customElements.get('demo-uses') as never, document.body, {}, host)
    await ticks()
    expect((element.querySelector('x-chart') as unknown as { rowItems: unknown }).rowItems).toEqual([1, 2])
    expect(asked).toEqual(['x-chart'])
  })
})

describe('loading and acting', () => {
  test('a resource tells its failure, loads again, and keeps the last answer', async () => {
    const waits: ((v: string) => void)[] = []
    class Loads extends Component {
      static override template = 'demo.Loads'
      lazy = this.useResource(async () => 'never', { lazy: true })
      item = this.useResource<string>(() => {
        if (!waits.length) { waits.push(() => undefined); return Promise.reject(new RequestError(503, { error: { code: 'down', message: 'unavailable' } })) }
        return new Promise((r) => waits.push(r))
      })
    }
    component(Loads, '<p t-esc="item.error || item.value"/>')
    const el = place<Loads>('demo-loads')
    await ticks()
    expect([el.textContent, el.lazy.loading, el.lazy.value]).toEqual(['unavailable', false, undefined])
    const both = [el.item.reload(), el.item.reload()]
    waits[2]('second')
    await tick()
    waits[1]('first')
    await Promise.all(both)
    await tick()
    expect(el.textContent).toBe('second')
  })

  test('an action confirms once, runs once, reloads, tells, and says its failure', async () => {
    const asked: Confirmation[] = []
    const said: string[] = []
    let answer = (_: boolean) => {}
    const host = createHost({ confirm: (what) => { asked.push(what); return new Promise((r) => (answer = r)) }, notify: (m) => void said.push(m) })
    let runs = 0
    let loads = 0
    class Acts extends Component {
      static override template = 'demo.Acts'
      list = this.useResource(async () => ++loads)
      clear = this.useAction(async (what: string) => { runs++; return what }, { confirm: (what: string) => `Clear ${what}?`, done: (what) => `${what} cleared`, reload: [this.list] })
      refused = this.useAction(() => Promise.reject(new RequestError(422, { message: 'to correct' })))
      inline = this.useAction(() => Promise.reject(new RequestError(422, { detail: 'here' })), { inline: true })
      broken = this.useAction(async () => { throw new TypeError('a fault') })
    }
    component(Acts, '<p t-esc="clear.busy"/>')
    const { element } = mount(Acts as never, document.body, {}, host) as { element: Acts }
    await tick()
    const first = element.clear.run('all')
    void element.clear.run('all')
    await tick()
    expect(asked).toEqual(['Clear all?'])
    answer(false)
    expect(await first).toBeUndefined()
    expect(runs).toBe(0)
    const second = element.clear.run('all')
    await tick()
    answer(true)
    expect(await second).toBe('all')
    expect([runs, loads, element.clear.busy]).toEqual([1, 2, false])
    await element.refused.run()
    await element.inline.run()
    expect(said).toEqual(['all cleared', 'to correct'])
    expect(element.inline.error).toBe('here')
    expect(errors).not.toHaveBeenCalled()
    // A fault of the code is not taken for a service that does not answer in silence.
    await element.broken.run()
    expect(errors).toHaveBeenCalledTimes(1)
  })
})
