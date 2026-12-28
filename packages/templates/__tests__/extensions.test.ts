// What owners change of each other's components: applied whole or not at all, and never at the
// price of what a page cannot do without.
import { afterEach, beforeEach, expect, spyOn, test, type Mock } from 'bun:test'
import { extension, patch, setAsideAll } from '../lib/changes.ts'
import { Component, define, redraw, type ComponentClass, type Resource } from '../lib/component.ts'
import { configure } from '../lib/configure.ts'
import { createHost } from '../lib/host.ts'
import { registry } from '../lib/registry.ts'
import { addTemplates, onSetAside, protect, resetTemplates, setRights, template, type SetAside } from '../lib/store.ts'
import { component, place, tick, ticks } from './helpers.ts'

let told: SetAside[] = []
let stop = () => {}
let quiet: Mock<typeof console.error>[]

beforeEach(() => {
  quiet = [spyOn(console, 'error').mockImplementation(() => undefined), spyOn(console, 'warn').mockImplementation(() => undefined)]
  stop()
  document.body.replaceChildren()
  resetTemplates()
  setRights({ alpha: ['shop', 'house'], beta: ['shop', 'house'], gamma: ['shop'] })
  told = []
  stop = onSetAside((what) => told.push(what))
})
afterEach(() => quiet.forEach((spy) => spy.mockRestore()))

const aside = () => told.map((t) => `${t.owner} ${t.template}`)
const change = (owner: string, name: string, body: string) => addTemplates(owner, `<t t-inherit="${name}">${body}</t>`)
const after = (what: string) => `<xpath expr="//p" position="after">${what}</xpath>`

function greeter(name: string) {
  class Greeter extends Component {
    static override template = name
    text(): string {
      return 'hello'
    }
  }
  return component(Greeter, '<p t-esc="text()"/>') as unknown as ComponentClass
}

/** A patch that adds a word to the text, through `super`. */
const adds = (word: string) => ({
  text(): string {
    return `${(super.text as () => string)()} ${word}`
  },
}) as Record<string, unknown>

test('the change that makes a component fail is set aside, the others stay', () => {
  const cls = greeter('shop.Greeter')
  change('alpha', 'shop.Greeter', after('<b>alpha</b>'))
  change('beta', 'shop.Greeter', after('<i t-esc="nothing.here()"/>'))
  extension('gamma').patch(cls, adds('gamma'))
  const el = place('shop-greeter')
  expect(el.querySelector('p')!.textContent).toBe('hello gamma')
  expect([!!el.querySelector('b'), !!el.querySelector('i'), !!el.querySelector('[role=alert]')]).toEqual([true, false, false])
  expect(aside()).toEqual(['beta shop.Greeter'])
})

test('a patched method that throws goes with the rest of what its owner changes', () => {
  const cls = greeter('shop.Thrower')
  change('alpha', 'shop.Thrower', after('<b>alpha</b>'))
  patch(cls, { text() { throw new Error('broken') } }, 'alpha')
  patch(cls, adds('beta'), 'beta')
  const el = place('shop-thrower')
  expect(el.textContent).toBe('hello beta')
  expect(told).toEqual([{ owner: 'alpha', template: 'shop.Thrower', reason: 'broken' }])
})

test('a change that only breaks the template it lands in is found by trying', () => {
  component(class extends Component { static override template = 'shop.Uses' }, `<t t-set="who" t-value="{ name: 'Awa' }"/><p t-esc="who.name.trim()"/>`)
  change('alpha', 'shop.Uses', '<xpath expr="//t[@t-set]" position="replace"/>')
  change('beta', 'shop.Uses', after('<b>beta</b>'))
  const el = place('shop-uses')
  expect(el.querySelector('p')!.textContent).toBe('Awa')
  expect(el.querySelector('b')).not.toBeNull()
  expect(aside()).toEqual(['alpha shop.Uses'])
})

test('a change that keeps a component drawing for ever is set aside', async () => {
  class Loops extends Component {
    static override template = 'shop.Loops'
    state = this.useState({ n: 0 })
  }
  component(Loops, '<p t-esc="state.n"/>')
  change('alpha', 'shop.Loops', after('<b t-esc="state.n = state.n + 1"/>'))
  change('beta', 'shop.Loops', after('<i/>'))
  const el = place('shop-loops')
  await ticks()
  expect(el.querySelector('[role=alert]')).toBeNull()
  expect([!!el.querySelector('b'), !!el.querySelector('i')]).toEqual([false, true])
  expect(aside()).toEqual(['alpha shop.Loops'])
})

test('a change that fails inside the slot of another component is the one set aside', async () => {
  component(class extends Component { static override template = 'lib.Frame' }, '<section><t t-slot="default"/></section>')
  component(class extends Component { static override template = 'shop.Card' }, '<lib-frame><p>body</p></lib-frame>')
  change('alpha', 'shop.Card', after('<b t-esc="gone.away()"/>'))
  const el = place('shop-card')
  await tick()
  expect(el.querySelector('p')!.textContent).toBe('body')
  expect(el.querySelector('b')).toBeNull()
  expect(aside()).toEqual(['alpha shop.Card'])
})

test('a component that fails on its own keeps the changes made to it', () => {
  component(class extends Component { static override template = 'shop.Own' }, '<p t-esc="missing.thing()"/>')
  change('alpha', 'shop.Own', after('<b/>'))
  expect(place('shop-own').querySelector('[role=alert]')).not.toBeNull()
  expect(told).toEqual([])
})

test('loading that fails again and again asks no more than it should', async () => {
  let asked = 0
  component(class extends Component { static override template = 'shop.Loads'; override async willStart() { asked++; throw new Error('no network') } }, '<p>x</p>')
  change('alpha', 'shop.Loads', after('<b/>'))
  const el = place('shop-loads')
  await ticks(10)
  expect(asked).toBeLessThan(4)
  expect(el.textContent).toBe('no network')
  expect(told).toEqual([])
})

test('a patch taken back leaves the later ones, and one that comes late starts the component over', () => {
  const cls = greeter('shop.Late')
  const el = place('shop-late')
  const undo = extension('alpha').patch(cls, adds('alpha'))
  extension('beta').patch('shop-late', adds('beta'))
  expect(el.textContent).toBe('hello alpha beta')
  undo()
  undo()
  expect(el.textContent).toBe('hello beta')
})

test('a component that starts over still loads and hears what it follows', async () => {
  const host = createHost()
  configure({ host })
  let loads = 0
  let made = 0
  class Follows extends Component {
    static override template = 'shop.Follows'
    list = this.useResource(async () => ++loads, { live: 'items' })
    own?: Resource<number>
    override setup() {
      this.own = this.useResource(async () => ++made, { live: 'items' })
    }
  }
  component(Follows, '<p t-esc="list.value"/>')
  const el = place<Follows>('shop-follows')
  await ticks()
  extension('alpha').patch('shop-follows', { text: () => '' })
  await ticks()
  expect([loads, made]).toEqual([2, 2])
  host.publish('items')
  await ticks()
  expect([loads, made, el.textContent, el.own!.value]).toEqual([3, 3, '3', 3])
})

test('a patch of one half of a pair keeps the other, and one of a class reaches those made from it', () => {
  class Base extends Component {
    static override template = 'shop.Pair'
    kept = 1
    get size() { return this.kept }
    set size(n: number) { this.kept = n }
  }
  component(Base, '<p t-esc="size"/>')
  class Child extends Base { static override template = 'shop.Child' }
  component(Child, '<p t-esc="size"/>')
  extension('alpha').patch(Base as never, { get size() { return (super.size as number) * 10 } } as never)
  for (const cls of [Base, Child]) {
    const it = new cls()
    it.size = 3
    expect(it.size).toBe(30)
  }
})

test('nobody changes what they have no right over, and rights that come late are read', () => {
  const cls = greeter('shop.Closed')
  change('rogue', 'shop.Closed', after('<b/>'))
  expect(template('shop.Closed').querySelector('b')).toBeNull()
  expect(() => patch(cls, {}, 'rogue')).toThrow('no right over shop')
  expect(() => addTemplates('rogue', '<t t-name="shop.Fake"/>')).toThrow('belongs to shop')
  setRights((owner, target) => owner === 'rogue' && target === 'shop')
  expect(template('shop.Closed').querySelector('b')).not.toBeNull()
  expect(() => patch(cls, {}, 'alpha')).toThrow('no right')
})

test('setAsideAll takes out all an owner changes of another, with no one told when it is asked quietly', async () => {
  const cls = greeter('shop.All')
  greeter('shop.Other')
  change('alpha', 'shop.All', after('<b/>'))
  extension('alpha').patch(cls, adds('alpha'))
  change('alpha', 'shop.Other', after('<b>alpha</b>'))
  extension('beta').patch(cls, adds('beta'))
  const [one, two] = [place('shop-all'), place('shop-other')]
  expect([one.textContent, two.textContent]).toEqual(['hello alpha beta', 'helloalpha'])
  setAsideAll('alpha', 'shop', 'out of its policy', true)
  await tick()
  expect([one.textContent, two.textContent, !!one.querySelector('b')]).toEqual(['hello beta', 'hello', false])
  expect(told).toEqual([])
})

test('templates that change draw again the components on the page', async () => {
  greeter('shop.Again')
  const el = place('shop-again')
  change('alpha', 'shop.Again', after('<b>new</b>'))
  await tick()
  expect(el.querySelector('b')!.textContent).toBe('new')
  redraw()
  await tick()
  expect(el.querySelectorAll('b').length).toBe(1)
})

test('a document type has no place in templates', () => {
  expect(() => addTemplates('shop', '<!DOCTYPE t [<!ENTITY a "b">]><t t-name="shop.Typed">&a;</t>')).toThrow()
})

// ---- Protected elements ----

function house() {
  addTemplates(
    'house',
    `<templates>
      <t t-name="house.frame"><aside><house-side/></aside><main class="page"><house-content/></main><house-top/></t>
      <t t-name="house.side"><nav/><house-exit/></t>
      <t t-name="house.top"><h1>top</h1></t>
      <t t-name="house.exit"><button>out</button></t>
      <t t-name="house.content"><section/></t>
    </templates>`,
  )
  for (const name of ['frame', 'side', 'top', 'exit', 'content']) if (!customElements.get(`house-${name}`)) define(`house-${name}`, class extends Component { static override template = `house.${name}` })
  return protect('house', { roots: ['house.frame'], keep: ['house-content', 'house-exit'] })!
}

test('a page keeps its protected elements on the screen, whatever is tried', async () => {
  house()
  change('alpha', 'house.frame', '<xpath expr="//main" position="attributes"><attribute name="t-prop-hidden">true</attribute></xpath>')
  change('beta', 'house.frame', '<xpath expr="//main" position="before"><b>beta</b></xpath>')
  const el = place('house-frame')
  await tick()
  expect([!!el.querySelector('main house-content section'), !!el.querySelector('house-exit button'), !!el.querySelector('b')]).toEqual([true, true, true])
  expect(el.querySelector('main')!.hidden).toBeFalsy()
  expect(aside()).toEqual(['alpha house.frame'])
  expect(told[0].reason).toContain('<house-content>')
})

test('the protected components, and the templates of the owner, are closed', () => {
  house()
  change('alpha', 'house.exit', '<xpath expr="//button" position="replace"><i/></xpath>')
  expect(template('house.exit').querySelector('button')).not.toBeNull()
  expect(aside()).toEqual(['alpha house.exit'])
  expect(() => extension('alpha').patch('house-exit', { open: false })).toThrow('protected')
  expect(() => addTemplates('house', '<t t-name="house.frame"><div/></t>')).toThrow('closed')
})

test('whoever closes the templates may add some and one more root, checked as it is added', () => {
  const keeper = house()
  expect(protect('house', { roots: [], keep: [] })).toBeNull()
  keeper.add('<t t-name="house.other"><house-content/><house-exit/></t>')
  expect(keeper.root('house.other')).toEqual([])
  change('alpha', 'house.other', '<xpath expr="//house-exit" position="replace"/>')
  expect(template('house.other').querySelector('house-exit')).not.toBeNull()
  expect(aside()).toContain('alpha house.other')
  addTemplates('guest', '<templates><t t-name="guest.frame"><t t-call="house.other"/></t><t t-name="guest.half"><house-content/><house-exit t-if="false"/></t></templates>')
  expect(keeper.root('guest.frame')).toEqual([])
  expect(keeper.root('guest.half')).toEqual(['house-exit'])
})

// ---- Registries ----

test('entries come in order, and those of another owner change only with the right', () => {
  const tabs = registry<string>('shop.tabs')
  let heard = 0
  const stop = tabs.subscribe(() => heard++)
  extension('shop').add('shop.tabs', 'b', 'B')
  extension('shop').add('shop.tabs', 'a', 'A')
  extension('gamma').add('shop.tabs', 'first', 'F', { order: 10 })
  expect(tabs.values()).toEqual(['F', 'A', 'B'])
  expect(() => extension('shop').add('shop.tabs', 'a', 'A2')).toThrow('already')
  expect(() => extension('rogue').add('shop.tabs', 'a', 'x', { replace: true })).toThrow('no right')
  expect(() => extension('rogue').delete('shop.tabs', 'a')).toThrow('no right')
  extension('gamma').add('shop.tabs', 'a', 'A+', { replace: true })
  extension('alpha').delete('shop.tabs', 'b')
  expect(tabs.entries()).toEqual([['first', 'F'], ['a', 'A+']])
  expect([tabs.has('b'), tabs.get('a'), heard]).toEqual([false, 'A+', 5])
  stop()
  expect(registry('shop.tabs')).toBe(tabs as never)
})
