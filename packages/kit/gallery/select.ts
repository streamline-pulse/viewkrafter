import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-grid-2">
      <vk-field label="'${l('Mechanic', 'Mécanicien')}'">
        <vk-select options="people" value="state.person" clearable="true" t-on-change="(ev) => state.person = ev.detail"/>
      </vk-field>
      <vk-field label="'${l('Kind of bike', 'Type de vélo')}'" hint="'${l('Past six choices, the list has a search.', 'Au-delà de six choix, la liste a une recherche.')}'">
        <vk-select options="kinds" value="state.kind" t-on-change="(ev) => state.kind = ev.detail"/>
      </vk-field>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ person: 'awa', kind: null })
    people = [
      { value: 'awa', label: 'Awa', description: l('Wheels and frames', 'Roues et cadres') },
      { value: 'jonas', label: 'Jonas', description: l('Brakes', 'Freins') },
      { value: 'mina', label: 'Mina', description: l('Electric bikes', 'Vélos électriques') },
    ]
    kinds = [
      { value: 'city', label: l('City bike', 'Vélo de ville') },
      { value: 'cargo', label: l('Cargo bike', 'Vélo cargo') },
      { value: 'child', label: l('Child’s bike', 'Vélo d’enfant') },
      { value: 'electric', label: l('Electric bike', 'Vélo électrique') },
      { value: 'folding', label: l('Folding bike', 'Vélo pliant') },
      { value: 'mountain', label: l('Mountain bike', 'Vélo tout-terrain') },
      { value: 'racer', label: l('Road racer', 'Vélo de course') },
      { value: 'tandem', label: l('Tandem', 'Tandem') },
    ]
  },
  // #endregion
})) satisfies Make
