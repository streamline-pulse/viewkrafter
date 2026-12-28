import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <div class="vk-row">
        <vk-status t-foreach="['open', 'running', 'waiting', 'done', 'rejected', 'draft']" t-as="value" t-key="value" value="value"/>
      </div>
      <p class="vk-row" style="margin: 0">
        <vk-status value="'ready'" kind="'repair'"/>
        <span class="vk-muted">${l('A status the workshop named itself', 'Un statut que l’atelier a nommé lui-même')}</span>
      </p>
    </div>`,
})) satisfies Make
