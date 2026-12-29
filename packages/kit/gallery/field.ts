import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <div class="vk-grid-2">
        <vk-field label="'${l('Phone', 'Téléphone')}'" required="true" hint="'${l('We call once the bike is ready.', 'Nous appelons quand le vélo est prêt.')}'" error="problem()">
          <input class="vk-input" type="tel" t-model="state.phone"/>
        </vk-field>
        <vk-field label="'${l('Promised for', 'Promis pour')}'">
          <select class="vk-input" t-model="state.day"><option value="fri">${l('Friday', 'Vendredi')}</option><option value="mon">${l('Monday', 'Lundi')}</option></select>
        </vk-field>
      </div>
      <vk-field label="'${l('To check', 'À vérifier')}'">
        <div class="vk-row">
          <label><input type="checkbox" t-model="state.brakes"/> ${l('Brakes', 'Freins')}</label>
          <label><input type="checkbox" t-model="state.lights"/> ${l('Lights', 'Éclairage')}</label>
        </div>
      </vk-field>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ phone: '06 12', day: 'fri', brakes: true, lights: false })
    problem() {
      return this.state.phone.replace(/\D/g, '').length < 10 ? l('Ten digits are needed.', 'Il faut dix chiffres.') : ''
    }
  },
  // #endregion
})) satisfies Make
