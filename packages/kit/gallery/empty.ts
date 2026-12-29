import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-empty icon="'bike'" title="'${l('No repair today', 'Aucune réparation aujourd’hui')}'" description="'${l('A bike left at the counter shows here at once.', 'Un vélo déposé au comptoir s’affiche ici aussitôt.')}'">
      <vk-button variant="'outline'" size="'sm'" icon="'plus'" text="'${l('New repair', 'Nouvelle réparation')}'"/>
    </vk-empty>`,
})) satisfies Make
