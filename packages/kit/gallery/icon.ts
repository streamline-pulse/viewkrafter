import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-row" style="gap: 20px">
      <vk-icon name="'bike'" size="20"/>
      <vk-icon name="'wrench'" size="20"/>
      <vk-icon name="'package'" size="20"/>
      <vk-icon name="'triangle-alert'" size="20" label="'${l('Late', 'En retard')}'"/>
      <vk-icon name="'bike'" size="36"/>
    </div>`,
})) satisfies Make
