# @streamline-pulse/viewkrafter-templates

Screens written as XML templates and drawn by web components: safe expressions without `eval`, tracked
state, loadings and actions, and changes that one part of an application makes to the screens of another
without ever breaking the page. Used by [Streamline Pulse](https://streamline-pulse.com).

```sh
npm install @streamline-pulse/viewkrafter-templates
```

## Quick start

```ts
import { addTemplates, Component, define } from '@streamline-pulse/viewkrafter-templates'

addTemplates('shop', `
  <t t-name="shop.Basket">
    <p t-if="!state.items.length">Nothing yet.</p>
    <ul t-else="">
      <li t-foreach="state.items" t-as="item" t-key="item.id" t-esc="item.name"/>
    </ul>
    <input t-model="state.name"/>
    <button t-on-click="add" t-att-disabled="!state.name">Add</button>
  </t>`)

class Basket extends Component {
  static override template = 'shop.Basket'
  state = this.useState({ name: '', items: [] as { id: number; name: string }[] })

  add() {
    this.state.items.push({ id: Date.now(), name: this.state.name })
    this.state.name = ''
  }
}

define('shop-basket', Basket)
```

```html
<shop-basket></shop-basket>
```

Nothing else to set. A component is an ordinary custom element: it works in any page, framework or none, and
the styles of the page apply to it.

[`example`](example) is a small application with a screen, a component and an extension that changes both,
under a strict security policy: `bun run example`, then open `http://localhost:4321`.

## Templates

A template is named `<owner>.<name>`. The owner is the part of the application it belongs to: a feature, a
plug-in, a library.

| Written | Does |
|---|---|
| `t-esc="expr"` | Draws the value as text |
| `t-out="expr"` | Same, and draws as HTML what the code made with `markup(html)` |
| `t-if`, `t-elif`, `t-else` | Draws one branch |
| `t-foreach="list" t-as="item" t-key="item.id"` | Repeats, with `item_index`, `item_first`, `item_last`; a list, a number, a record |
| `t-att-<name>="expr"`, `t-attf-<name>="a {{ expr }}"` | Computes an attribute; `class` and `style` add to the written ones |
| `t-prop-<name>="expr"` | Gives a property, as it is: a list, a record |
| `t-on-<event>="handler"` | Hears an event; `.prevent`, `.stop`, `.self` |
| `t-model="state.name"` | Ties a field to the state |
| `t-ref="name"` | Gives the element in `this.refs` |
| `t-set="name" t-value="expr"` | Names a value for what follows |
| `t-call="owner.Name"` | Draws another template here; it draws what the caller holds with `t-out="0"` |
| `t-slot="name" t-props="…"` | A place the parent fills with `<t t-set-slot="name">`, which reads `slotProps` |

On the tag of a component, attributes are expressions and become its `props`: `<shop-row item="item" compact="true"/>`.
`class`, `style`, `id`, `slot`, `aria-*` and `data-*` stay attributes.

Expressions have paths, calls, `?.`, `??`, operators, arrows, lists, records, `` `text ${value}` `` and
assignments, with `Math`, `JSON`, `Number`, `String`, `Boolean`, `Array`, `Date` and `Object.keys`, `values`,
`entries`. They read the names of the template first, then the component.

## Components

`setup`, `willStart` (awaited before the first drawing), `mounted`, `patched`, `willUpdateProps`, `willUnmount`.

```ts
class Orders extends Component {
  static override template = 'shop.Orders'
  // Loaded at the start, again on `reload()` and when the live topic is heard.
  orders = this.useResource(() => this.env.rpc<Order[]>('GET', '/orders'), { live: 'orders' })
  // One run at a time, confirmed, its failure told to the person.
  cancel = this.useAction((order: Order) => this.env.rpc('DELETE', `/orders/${order.id}`), {
    confirm: (order) => `Cancel order ${order.number}?`,
    done: 'Cancelled',
    reload: [this.orders],
  })
}
```

```xml
<p t-if="orders.loading">Loading…</p>
<p t-elif="orders.error" t-esc="orders.error"/>
<button t-on-click="cancel.run(order)" t-att-disabled="cancel.busy">Cancel</button>
```

`mount(Orders, element, props)` places a component by code. When a change of its class arrives, a component on
the page starts over: `willUnmount`, then `setup` again. What its class declares, state and loadings, stays.

## The host

The host is what a project gives its screens. Components reach it as `this.env`, templates as `env`. Each
service has a simple default; give only what differs.

```ts
import { configure, createHost } from '@streamline-pulse/viewkrafter-templates'

configure({
  host: createHost({
    baseUrl: '/data',
    messages: { en: { hello: 'Hello {name}' }, fr: { hello: 'Bonjour {name}' } },
    components: { 'shop-chart': () => import('./chart.js') },
    navigate: (to) => router.push(to),
  }),
})
```

| Service | Does | Default |
|---|---|---|
| `locale` | The language of the person | `lang` of the page, then the browser |
| `t(key, vars)` | A text of the application, `{name}` and `{n, plural, one {…} other {…}}` filled | `messages`, then the key |
| `localized(value)` | A label of the data in several languages, `{ en, fr }` | The best one |
| `rpc(method, path, body)` | Calls the server; throws a `RequestError` | `fetch` with JSON, after `baseUrl` |
| `navigate(to, { replace })` | Opens a page | The address bar |
| `notify(message)` | Tells the person something | A short message at the bottom |
| `confirm(asked)` | Asks before acting | The question of the browser |
| `failure(error)` | What to say when a call failed | The message of the server |
| `onLive(listener)` | Live events by topic; `*` when some may have been missed | `publish(topic)` of the host |
| `component(tag)` | Loads the code of a component the first time it is drawn | `components` |
| `of(owner)` | The same services for one owner | The same host |

An object with these members is a host too: `createHost` is not required. `provideHost(element, host)` gives a
part of the page a host of its own. After the language changes, call `redraw()`.

## Changing the screens of others

Every part of the application may change the templates and the components of another, when it has the right to.

```ts
configure({ rights: { gifts: ['shop'] } })   // or (owner, target) => boolean

const gifts = extension('gifts')
gifts.templates(`
  <t t-inherit="shop.Basket">
    <xpath expr="//button" position="before"><label><input type="checkbox" t-model="state.gift"/> Gift</label></xpath>
  </t>`)
gifts.patch('shop-basket', {
  add() {
    super.add()
    this.env.notify('Added')
  },
})
```

`position` is `inside`, `before`, `after`, `replace` or `attributes`; an `<xpath … position="move"/>` inside
another moves an element. With `t-inherit-mode="primary"` and a `t-name`, a template is a copy of another.

**A change never breaks a page.** What one owner changes of one component applies whole or not at all. When it no
longer fits, or makes the component fail, it is set aside: the original screen comes back, the changes of the
others stay, and `onSetAside(({ owner, template, reason }) => …)` tells the application. `setAsides()` lists
them, `setAsideAll(owner, target, reason)` sets aside on request.

**What a page cannot do without stays.** `protect('shop', { roots: ['shop.Page'], keep: ['shop-exit'] })` closes
the templates of an owner to anything but changes, and refuses each change that removes or hides one of the
elements to keep, whatever the way.

Named lists let the parts add to each other:

```ts
gifts.add('shop.tabs', 'gifts', { label: 'Gifts' }, { order: 20 })
registry<Tab>('shop.tabs').values()   // in order; subscribe(listener) hears changes
```

## Prefix

Names of the library, elements, classes, events and theme variables, start with `vk-`. A project may choose
another, before its first screen is drawn:

```ts
configure({ prefix: 'acme' })
withPrefix('<vk-card class="vk-card"/>')   // <acme-card class="acme-card"/>
```

Templates and styles of a library are written once with `vk-` and go through `withPrefix`; `--vk-color-text`
becomes `--acme-color-text` the same way.

## Check

`viewkrafter check` reads the templates of a project without a browser and tells each mistake with its file and its line:
an expression that does not read, a change that finds nothing, a property no component has.

```sh
npm install -D @streamline-pulse/viewkrafter-tools
npx viewkrafter check
```

[Check your screens](https://viewkrafter.com/guides/check/) says more. In the page, an expression that does not read is
told as soon as its template is, whether the branch it stands in is drawn or not.

## Security

- Expressions are read and evaluated by the package: no `eval`, no `Function`. They have no way to the window,
  the document, the prototypes or the attributes of an element.
- What data holds is text. Only code draws HTML, with `markup`.
- Templates write no `<script>`, no `on…` attribute, no address that runs, and no frame without its sandbox.
- It runs under a strict policy: `script-src 'self'; style-src 'self'; require-trusted-types-for 'script';
  trusted-types lit-html viewkrafter`. Styles are set through the object of the element. For `<style>` elements
  in templates, give `configure({ nonce })`.

Each of these has its test in [`__tests__/confined.test.ts`](__tests__/confined.test.ts). Components are code: load
only the code you trust.

## Weight

One dependency, [`lit-html`](https://lit.dev/docs/libraries/standalone-templates/). Minified and compressed, by what
is imported (`bun run size`):

| Import | With lit-html | Without |
| --- | --- | --- |
| Everything | 23.3 kB | 18.9 kB |
| A component | 21.7 kB | 17.4 kB |
| Templates only | 3.5 kB | 3.5 kB |
| Expressions only | 3.9 kB | 3.9 kB |
| State only | 0.6 kB | 0.6 kB |

## Parity

[`parity/templates.json`](../../parity/templates.json) holds what every implementation answers alike: how changes apply, what
each XPath finds, what expressions give and refuse, what a template may write. [`parity/kit.json`](../../parity/kit.json)
holds real templates, whole and spoiled. This package, the Rust crate, Chrome and the engine of Safari pass them all.

## License

MIT
