import { KitComponent, ownId } from '../kit.ts'
import { kitOnly } from '../styles.ts'

const mine = kitOnly('vk-card > *')

/** A frame around what belongs together, with a title, actions and a foot when they are given. */
export class Card extends KitComponent {
  static override piece = 'card'
  static override template = 'kit.Card'
  static override xml = `
  <t t-name="kit.Card">
    <section t-att-class="names('card', props.interactive ? 'interactive' : '', props.flush ? 'flush' : '')" t-att-aria-labelledby="props.title &amp;&amp; !hasSlot('header') ? name : null">
      <header class="vk-card__head" t-if="props.title || hasSlot('header') || hasSlot('actions')">
        <div class="vk-grow">
          <t t-slot="header">
            <h3 class="vk-card__title" t-att-id="name" t-esc="props.title"/>
            <p class="vk-card__description" t-if="props.description" t-esc="props.description"/>
          </t>
        </div>
        <div class="vk-row" t-if="hasSlot('actions')"><t t-slot="actions"/></div>
      </header>
      <div class="vk-card__body"><t t-slot="default"/></div>
      <footer class="vk-card__foot" t-if="hasSlot('footer')"><t t-slot="footer"/></footer>
    </section>
  </t>`
  static override css = `
vk-card { display: block; min-width: 0; }
.vk-card${mine} { background: var(--vk-color-surface); color: var(--vk-color-text); border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius-lg); }
.vk-card--interactive { transition: border-color 150ms; cursor: pointer; }
.vk-card--interactive:hover { border-color: var(--vk-color-border-strong); }
.vk-card__head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 18px 20px 0; }
.vk-card__head > .vk-grow { flex: 1 1 12rem; }
.vk-card__title { margin: 0; font-size: 1rem; font-weight: 600; line-height: 1.35; }
.vk-card__description { margin: 4px 0 0; color: var(--vk-color-muted); font-size: var(--vk-font-size); }
.vk-card__body { padding: 16px 20px; }
.vk-card__foot { padding: 12px 20px; border-top: 1px solid var(--vk-color-border); display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.vk-card--flush .vk-card__body { padding: 0; }
.vk-card--flush .vk-card__head { padding-bottom: 14px; }
`
  readonly name = ownId('card')
}
