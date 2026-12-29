import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <vk-table label="'${l('Repairs', 'Réparations')}'" columns="columns" rows="rows" page-size="4" clickable="true" selected="state.opened" t-on-open="(ev) => state.opened = ev.detail.id">
        <t t-set-slot="cell"><strong t-esc="slotProps.value"/></t>
      </vk-table>
      <p class="vk-muted" style="margin: 0" role="status" t-esc="state.opened ? '${l('Opened: ', 'Ouverte : ')}' + state.opened : '${l('Click a row, or reach it with Tab and press Enter.', 'Cliquez une ligne, ou atteignez-la avec Tab puis Entrée.')}'"/>
    </div>`,
  // #region
  code: class extends Component {
    state = this.useState({ opened: '' })
    columns = [
      { key: 'bike', label: l('Bike', 'Vélo'), sortable: true, slot: true },
      { key: 'status', label: l('Status', 'Statut'), type: 'status' },
      { key: 'due', label: l('Promised for', 'Promis pour'), type: 'date', style: 'day-month', sortable: true },
      { key: 'price', label: l('Price', 'Prix'), type: 'money', align: 'end', sortable: true },
    ]
    rows = [
      { id: 'R-214', bike: l('Blue tandem', 'Tandem bleu'), status: 'running', due: '2027-03-12', price: { amount_minor: 8450, currency: 'EUR' } },
      { id: 'R-215', bike: l('Cargo bike', 'Vélo cargo'), status: 'waiting', due: '2027-03-15', price: { amount_minor: 21000, currency: 'EUR' } },
      { id: 'R-216', bike: l('Child’s bike', 'Vélo d’enfant'), status: 'done', due: '2027-03-09', price: { amount_minor: 1800, currency: 'EUR' } },
      { id: 'R-217', bike: l('Folding bike', 'Vélo pliant'), status: 'open', due: '2027-03-18', price: null },
      { id: 'R-218', bike: l('Mountain bike', 'Vélo tout-terrain'), status: 'open', due: '2027-03-20', price: { amount_minor: 6290, currency: 'EUR' } },
      { id: 'R-219', bike: l('Steel racer', 'Course en acier'), status: 'draft', due: '2027-03-23', price: { amount_minor: 12000, currency: 'EUR' } },
    ]
  },
  // #endregion
})) satisfies Make
