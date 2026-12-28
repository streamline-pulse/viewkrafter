import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div>
      <vk-button variant="'outline'" icon="'panel-right'" text="'${l('Open repair 214', 'Ouvrir la réparation 214')}'" t-on-click="() => state.open = true"/>
      <vk-sheet open="state.open" title="'${l('Repair 214', 'Réparation 214')}'" description="'${l('Blue tandem', 'Tandem bleu')}'" width="'24rem'" t-on-close="() => state.open = false">
        <dl class="vk-dl">
          <dt>${l('Status', 'Statut')}</dt><dd><vk-status value="'running'"/></dd>
          <dt>${l('To do', 'À faire')}</dt><dd>${l('True both wheels', 'Dévoiler les deux roues')}</dd>
        </dl>
        <t t-set-slot="footer"><vk-button text="'${l('It is ready', 'C’est prêt')}'" t-on-click="() => state.open = false"/></t>
      </vk-sheet>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ open: false })
  },
  // #endregion
})) satisfies Make
