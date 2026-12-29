import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-card title="'${l('Repair 214', 'Réparation 214')}'" description="'${l('Received this morning', 'Reçue ce matin')}'">
      <t t-set-slot="actions"><vk-status value="'running'"/></t>
      <dl class="vk-dl">
        <dt>${l('Bike', 'Vélo')}</dt><dd>${l('Blue tandem', 'Tandem bleu')}</dd>
        <dt>${l('To do', 'À faire')}</dt><dd>${l('True both wheels', 'Dévoiler les deux roues')}</dd>
      </dl>
      <t t-set-slot="footer">
        <vk-button variant="'ghost'" text="'${l('Call', 'Appeler')}'"/>
        <vk-button text="'${l('It is ready', 'C’est prêt')}'"/>
      </t>
    </vk-card>`,
})) satisfies Make
