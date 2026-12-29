import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <div class="vk-row">
        <vk-button text="'${l('Save', 'Enregistrer')}'" action="save"/>
        <vk-button variant="'outline'" icon="'printer'" text="'${l('Print', 'Imprimer')}'"/>
        <vk-button variant="'secondary'" text="'${l('Duplicate', 'Dupliquer')}'"/>
        <vk-button variant="'ghost'" text="'${l('Later', 'Plus tard')}'"/>
        <vk-button variant="'danger'" text="'${l('Remove', 'Retirer')}'"/>
        <vk-button variant="'link'" text="'${l('See the invoice', 'Voir la facture')}'"/>
      </div>
      <div class="vk-row">
        <vk-button size="'sm'" text="'${l('Small', 'Petit')}'"/>
        <vk-button size="'lg'" text="'${l('Large', 'Grand')}'" icon-end="'chevron-right'"/>
        <vk-button variant="'outline'" icon="'pencil'" label="'${l('Change the repair', 'Modifier la réparation')}'"/>
        <vk-button variant="'outline'" text="'${l('Not now', 'Pas maintenant')}'" disabled="true"/>
        <vk-button variant="'outline'" icon="'bell'" text="'${l('Follow', 'Suivre')}'" pressed="state.followed" t-on-click="() => state.followed = !state.followed"/>
      </div>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ followed: true })
    // The button is busy, and takes no second click, as long as this runs.
    save = this.useAction(() => new Promise((done) => setTimeout(done, 1200)))
  },
  // #endregion
})) satisfies Make
