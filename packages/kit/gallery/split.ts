import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div style="height: 15rem">
      <vk-split store-key="'workshop'" left-width="180" right-width="240" min="150" right-name="'${l('Customer', 'Client')}'">
        <t t-set-slot="left"><p style="margin: 0; padding: 12px">${l('Repairs of the day', 'Réparations du jour')}</p></t>
        <t t-set-slot="default"><p style="margin: 0; padding: 12px">${l('Drag the edges of the panes, or reach them with Tab and use the arrows.', 'Tirez les bords des panneaux, ou atteignez-les avec Tab et prenez les flèches.')}</p></t>
        <t t-set-slot="right">
          <div class="vk-row" style="padding: 8px 12px"><strong>${l('Customer', 'Client')}</strong><vk-split-tools/></div>
          <p style="margin: 0; padding: 0 12px 12px">${l('Comes on Friday, late in the day.', 'Passe vendredi, en fin de journée.')}</p>
        </t>
      </vk-split>
    </div>`,
})) satisfies Make
