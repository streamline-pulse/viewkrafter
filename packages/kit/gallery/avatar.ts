import type { Make } from './specimen.ts'

export default (() => ({
  xml: `
    <div class="vk-row">
      <vk-avatar name="'Awa Martin'"/>
      <vk-avatar name="'Jonas Petit'"/>
      <vk-avatar name="'Mina'"/>
    </div>`,
})) satisfies Make
