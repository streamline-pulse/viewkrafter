import { RefreshCw } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Alert } from './alert.ts'
import { Button } from './button.ts'
import { Empty } from './empty.ts'
import { Skeleton } from './skeleton.ts'

/** What stands around loaded data: its place while it comes, its failure with a way to try again, or that there is none. */
export class Async extends KitComponent {
  static override piece = 'async'
  static override template = 'kit.Async'
  static override uses = [Skeleton, Alert, Button, Empty]
  static override icons = { refresh: RefreshCw }
  static override xml = `
  <t t-name="kit.Async">
    <t t-set="res" t-value="props.of"/>
    <vk-skeleton t-if="res.loading &amp;&amp; res.value === undefined" lines="props.lines || 3"/>
    <t t-else="">
      <vk-alert t-if="res.error" tone="'danger'" text="res.error">
        <t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" icon="'refresh'" text="said('retry')" loading="res.loading" t-on-click="() => res.reload()"/></t>
      </vk-alert>
      <t t-if="res.value !== undefined">
        <vk-empty t-if="props.empty" icon="props.emptyIcon" title="props.emptyTitle || said('nothing-here')" description="props.emptyHint"/>
        <t t-else=""><t t-slot="default"/></t>
      </t>
    </t>
  </t>`
  static override css = `
vk-async { display: block; min-width: 0; }
`
}
