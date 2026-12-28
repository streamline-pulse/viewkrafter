import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-field label="'${l('Name of the service', 'Nom du service')}'" hint="'${l('An empty language shows the text of the other one.', 'Une langue vide montre le texte de l’autre.')}'">
      <vk-texts label="'${l('Name of the service', 'Nom du service')}'" languages="languages" value="state.name" t-on-change="(ev) => state.name = ev.detail"/>
    </vk-field>`,
  // #region
  code: class extends Component {
    state = this.useState({ name: { en: 'Yearly check', fr: 'Révision annuelle' } as Record<string, string> })
    // createKitHost({ languages: () => […] }) gives them to every screen at once.
    languages = [
      { code: 'en', native: 'English' },
      { code: 'fr', native: 'Français' },
      { code: 'ar', native: 'العربية', dir: 'rtl' },
    ]
  },
  // #endregion
})) satisfies Make
