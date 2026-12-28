import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <vk-search value="state.sought" placeholder="'${l('Search a part…', 'Chercher une pièce…')}'" t-on-search="(ev) => state.sought = ev.detail"/>
      <ul style="margin: 0"><li t-foreach="found()" t-as="part" t-key="part" t-esc="part"/></ul>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ sought: '' })
    parts = [l('Chain', 'Chaîne'), l('Brake pad', 'Patin de frein'), l('Saddle', 'Selle'), l('Spoke', 'Rayon')]
    found() {
      return this.parts.filter((part) => part.toLowerCase().includes(this.state.sought.toLowerCase()))
    }
  },
  // #endregion
})) satisfies Make
