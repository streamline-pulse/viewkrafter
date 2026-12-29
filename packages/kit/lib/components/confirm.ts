import { KitComponent } from '../kit.ts'
import { Button } from './button.ts'
import { Dialog } from './dialog.ts'

/** A question before something is done. `answer` is called with what the person said; code asks it with `ask`. */
export class Confirm extends KitComponent {
  static override piece = 'confirm'
  static override template = 'kit.Confirm'
  static override uses = [Dialog, Button]
  static override xml = `
  <t t-name="kit.Confirm">
    <vk-dialog open="true" role="'alertdialog'" title="props.title" label="said('confirm')" description="props.text" width="'26rem'" t-on-close="() => reply(false)">
      <t t-set-slot="footer">
        <vk-button variant="'outline'" text="said('cancel')" data-confirm-no="" t-on-click="() => reply(false)"/>
        <vk-button variant="props.tone || 'danger'" text="props.confirm || said('confirm')" data-confirm="" t-on-click="() => reply(true)"/>
      </t>
    </vk-dialog>
  </t>`

  private replied = false
  /** Said once: a double click answers one question. */
  reply(yes: boolean): void {
    if (this.replied) return
    this.replied = true
    ;(this.props.answer as ((yes: boolean) => void) | undefined)?.(yes)
  }
}
