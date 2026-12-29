import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div>
      <vk-button variant="'outline'" text="'${l('Give the bike back', 'Rendre le vélo')}'" t-on-click="() => state.open = true"/>
      <vk-dialog open="state.open" title="'${l('Give the bike back', 'Rendre le vélo')}'" description="'${l('The customer gets a message with the invoice.', 'Le client reçoit un message avec la facture.')}'" t-on-close="() => state.open = false">
        <vk-field label="'${l('A word for the customer', 'Un mot pour le client')}'">
          <textarea class="vk-input vk-grows" t-model="state.word"/>
        </vk-field>
        <t t-set-slot="footer">
          <vk-button variant="'ghost'" text="'${l('Cancel', 'Annuler')}'" t-on-click="() => state.open = false"/>
          <vk-button text="'${l('Give back', 'Rendre')}'" t-on-click="() => state.open = false"/>
        </t>
      </vk-dialog>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ open: false, word: '' })
  },
  // #endregion
})) satisfies Make
