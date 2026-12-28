import { KitComponent } from '../kit.ts'
import { kitOnly } from '../styles.ts'

const mine = kitOnly('vk-skeleton *, vk-table *')

/** The place of what is still loading. A screen reader hears that it loads, not the bars. */
export class Skeleton extends KitComponent {
  static override piece = 'skeleton'
  static override template = 'kit.Skeleton'
  static override xml = `
  <t t-name="kit.Skeleton">
    <div class="vk-stack vk-skeletons" role="status">
      <span class="vk-sr" t-esc="props.label || said('loading')"/>
      <span t-foreach="props.lines || 1" t-as="line" t-key="line" class="vk-skeleton" t-att-style="'height:' + (props.height || '14px') + ';width:' + (line_last &amp;&amp; (props.lines || 1) &gt; 1 ? '60%' : '100%')"/>
    </div>
  </t>`
  static override css = `
vk-skeleton { display: block; }
.vk-skeletons { position: relative; gap: 8px; }
.vk-skeleton${mine} { display: block; height: 14px; max-width: none; border-radius: var(--vk-radius); background: linear-gradient(90deg, var(--vk-color-subtle), var(--vk-color-faint), var(--vk-color-subtle)); background-size: 200% 100%; animation: vk-glimmer 1.4s ease-in-out infinite; }
@keyframes vk-glimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
`
}
