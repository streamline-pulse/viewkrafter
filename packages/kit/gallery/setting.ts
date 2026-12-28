import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <vk-setting t-foreach="settings" t-as="setting" t-key="setting.name" name="setting.name" setting="setting" value="state[setting.name]" t-on-change="(ev) => state[setting.name] = ev.detail"/>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ remind: true, days: 2, unit: 'day', key: null } as Record<string, unknown>)
    settings = [
      { name: 'remind', type: 'boolean', label: l('Remind the customer', 'Relancer le client'), help: l('A message when the bike waits for them.', 'Un message quand le vélo l’attend.') },
      { name: 'days', type: 'integer', label: l('After how many days', 'Après combien de jours') },
      { name: 'unit', type: 'enum', label: l('Prices per', 'Prix par'), options: [{ value: 'hour', label: l('hour', 'heure') }, { value: 'day', label: l('day', 'jour') }] },
      { name: 'key', type: 'secret', set: true, label: l('Key of the message service', 'Clé du service de messages') },
    ]
  },
  // #endregion
})) satisfies Make
