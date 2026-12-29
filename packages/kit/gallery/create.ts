import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <div><vk-create text="'${l('New repair', 'Nouvelle réparation')}'" description="'${l('Two words are enough to begin.', 'Deux mots suffisent pour commencer.')}'" action="create" disabled="!state.bike.trim()">
        <vk-field label="'${l('Bike', 'Vélo')}'" required="true"><input class="vk-input" t-model="state.bike" autofocus="" autocomplete="off"/></vk-field>
      </vk-create></div>
      <ul style="margin: 0"><li t-foreach="state.bikes" t-as="bike" t-key="bike_index" t-esc="bike"/></ul>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ bike: '', bikes: [l('Blue tandem', 'Tandem bleu')] })
    create = this.useAction(
      async () => {
        await new Promise((done) => setTimeout(done, 600))
        this.state.bikes.push(this.state.bike.trim())
        this.state.bike = ''
      },
      // The failure shows in the window, which stays open.
      { inline: true },
    )
  },
  // #endregion
})) satisfies Make
