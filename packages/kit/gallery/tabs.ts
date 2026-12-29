import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <vk-tabs label="'${l('Repair', 'Réparation')}'" items="tabs" active="state.tab" t-on-change="(ev) => state.tab = ev.detail"/>
      <p id="tab-shown" role="tabpanel" tabindex="0" style="margin: 0" t-esc="tabs.find((tab) => tab.key === state.tab).text"/>
      <div><vk-tabs variant="'pill'" label="'${l('Period', 'Période')}'" items="periods" active="state.period" t-on-change="(ev) => state.period = ev.detail"/></div>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ tab: 'work', period: 'week' })
    tabs = [
      { key: 'work', label: l('Work', 'Travaux'), icon: 'wrench', panel: 'tab-shown', text: l('True both wheels, change the chain.', 'Dévoiler les deux roues, changer la chaîne.') },
      { key: 'parts', label: l('Parts', 'Pièces'), count: 3, panel: 'tab-shown', text: l('A chain, two brake pads.', 'Une chaîne, deux patins de frein.') },
      { key: 'notes', label: l('Notes', 'Notes'), panel: 'tab-shown', text: l('Call before Friday.', 'Appeler avant vendredi.') },
    ]
    periods = [
      { key: 'week', label: l('Week', 'Semaine') },
      { key: 'month', label: l('Month', 'Mois') },
    ]
  },
  // #endregion
})) satisfies Make
