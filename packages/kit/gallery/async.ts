import { Component, RequestError } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <div class="vk-stack">
      <vk-async of="parts" lines="3" empty="!parts.value.length" empty-title="'${l('No part is missing', 'Aucune pièce ne manque')}'">
        <ul style="margin: 0"><li t-foreach="parts.value" t-as="part" t-key="part" t-esc="part"/></ul>
      </vk-async>
      <div class="vk-row">
        <vk-button size="'sm'" variant="'outline'" text="'${l('Load again', 'Recharger')}'" t-on-click="() => show('some')"/>
        <vk-button size="'sm'" variant="'outline'" text="'${l('With nothing', 'Sans rien')}'" t-on-click="() => show('none')"/>
        <vk-button size="'sm'" variant="'outline'" text="'${l('With a failure', 'Avec une panne')}'" t-on-click="() => show('fail')"/>
      </div>
    </div>`,
  // #region
  code: class extends Component {
    answer = 'some'
    parts = this.useResource(async () => {
      await new Promise((done) => setTimeout(done, 500))
      if (this.answer === 'fail') {
        this.answer = 'some'
        throw new RequestError(503, l('The stock does not answer.', 'Le stock ne répond pas.'))
      }
      return this.answer === 'none' ? [] : [l('Chain', 'Chaîne'), l('Brake pad', 'Patin de frein')]
    })
    show(answer: string) {
      this.answer = answer
      this.parts.value = undefined
      void this.parts.reload()
    }
  },
  // #endregion
})) satisfies Make
