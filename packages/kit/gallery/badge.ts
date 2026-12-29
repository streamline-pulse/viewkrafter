import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-row">
      <vk-badge label="'${l('City bike', 'Vélo de ville')}'"/>
      <vk-badge tone="'primary'" label="'${l('New', 'Nouveau')}'"/>
      <vk-badge tone="'info'" icon="'info'" label="'${l('Ordered', 'Commandé')}'"/>
      <vk-badge tone="'success'" icon="'circle-check'" label="'${l('In stock', 'En stock')}'"/>
      <vk-badge tone="'warning'" icon="'clock'" label="'${l('Two days late', 'Deux jours de retard')}'"/>
      <vk-badge tone="'danger'" label="'${l('Out of stock', 'Épuisé')}'"/>
      <vk-badge tone="'outline'" label="'v2'"/>
    </div>`,
})) satisfies Make
