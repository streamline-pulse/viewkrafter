import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <vk-alert text="'${l('The workshop closes at noon on Saturday.', 'L’atelier ferme à midi le samedi.')}'"/>
      <vk-alert tone="'success'" text="'${l('The invoice is paid.', 'La facture est payée.')}'"/>
      <vk-alert tone="'warning'" title="'${l('A part is missing', 'Une pièce manque')}'" text="'${l('The chain comes on Thursday.', 'La chaîne arrive jeudi.')}'">
        <t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" text="'${l('Tell the customer', 'Prévenir le client')}'"/></t>
      </vk-alert>
      <vk-alert tone="'danger'" text="'${l('The message did not leave: the number has nine digits.', 'Le message n’est pas parti : le numéro a neuf chiffres.')}'"/>
      <vk-alert tone="'ai'" text="'${l('Suggested: change both brake pads together.', 'Proposition : changer les deux patins ensemble.')}'"/>
    </div>`,
})) satisfies Make
