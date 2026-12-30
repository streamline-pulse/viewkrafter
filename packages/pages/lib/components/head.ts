import { Button, Status } from '@streamline-pulse/viewkrafter-kit'
import { ArrowLeft } from 'lucide'
import { PagePart } from '../base.ts'

/** The head of a page: where it goes back to, its title, its status, and on the right what can be done. */
export class PageHead extends PagePart {
  static override piece = 'page-head'
  static override template = 'pages.PageHead'
  static override uses = [Button, Status]
  static override icons = { 'arrow-left': ArrowLeft }
  static override xml = `
  <t t-name="pages.PageHead">
    <header class="vk-page-head">
      <vk-button t-if="props.back" class="vk-page-head__back" variant="'ghost'" size="'sm'" icon="'arrow-left'" text="props.backText || said('back')" data-back="" t-on-click="() => trigger('back')"/>
      <div class="vk-page-head__line">
        <div class="vk-page-head__words">
          <p t-if="props.eyebrow" class="vk-page-head__eyebrow" t-esc="props.eyebrow"/>
          <h1 t-if="props.title &amp;&amp; !props.inside" class="vk-page-head__title"><t t-esc="props.title"/> <vk-status t-if="props.status" value="props.status" kind="props.kind" label="props.statusLabel"/></h1>
          <h2 t-if="props.title &amp;&amp; props.inside" class="vk-page-head__title vk-page-head__title--inside"><t t-esc="props.title"/> <vk-status t-if="props.status" value="props.status" kind="props.kind" label="props.statusLabel"/></h2>
          <p t-if="props.description" class="vk-page-head__text" t-esc="props.description"/>
          <t t-slot="default"/>
        </div>
        <div t-if="hasSlot('actions')" class="vk-page-head__actions"><t t-slot="actions"/></div>
      </div>
    </header>
  </t>`
  static override css = `
vk-page-head { display: block; flex: none; min-width: 0; }
.vk-page-head { display: grid; gap: 6px; padding-bottom: 14px; color: var(--vk-color-text); }
.vk-page-head__back { justify-self: start; margin-left: -10px; }
.vk-page-head__line { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px 20px; }
.vk-page-head__words { flex: 1 1 16rem; min-width: 0; display: grid; gap: 4px; }
.vk-page-head__eyebrow { margin: 0; font-size: var(--vk-font-size-sm); font-weight: 600; color: var(--vk-color-muted); }
.vk-page-head__title { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-family: var(--vk-display, inherit); font-size: 1.5rem; font-weight: 650; line-height: 1.25; letter-spacing: -0.015em; overflow-wrap: anywhere; }
.vk-page-head__title--inside { font-size: 1.2rem; }
.vk-page-head__text { margin: 0; max-width: 70ch; font-size: var(--vk-font-size); line-height: 1.5; color: var(--vk-color-muted); }
.vk-page-head__actions { display: grid; justify-items: end; gap: 6px; }
@media (max-width: 640px) {
  .vk-page-head__title { font-size: 1.25rem; }
  .vk-page-head__actions { justify-items: start; }
}
`
}
