import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div style="display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr))">
      <vk-stat label="'${l('Repairs under way', 'Réparations en cours')}'" value="12" icon="'wrench'"/>
      <vk-stat label="'${l('Late', 'En retard')}'" value="2" icon="'clock'" tone="'warning'"/>
      <vk-stat label="'${l('Given back this week', 'Rendues cette semaine')}'" value="31" icon="'circle-check'" tone="'success'"/>
    </div>`,
})) satisfies Make
