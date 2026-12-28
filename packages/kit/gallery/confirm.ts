import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-row">
      <vk-button variant="'danger'" text="'${l('Remove the repair', 'Retirer la réparation')}'" action="removeRepair"/>
      <span class="vk-muted" role="status" t-esc="state.said"/>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ said: '' })
    // The host asks: createKitHost() does it with <vk-confirm>.
    removeRepair = this.useAction(async () => void (this.state.said = l('Removed.', 'Retirée.')), {
      confirm: {
        title: l('Remove repair 214?', 'Retirer la réparation 214 ?'),
        text: l('Its photos go with it.', 'Ses photos partent avec elle.'),
        confirm: l('Remove', 'Retirer'),
      },
    })
  },
  // #endregion
})) satisfies Make
