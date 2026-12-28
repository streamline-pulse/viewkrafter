import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-breadcrumb items="[
      { label: '${l('Workshop', 'Atelier')}', to: '#workshop' },
      { label: '${l('Repairs', 'Réparations')}', to: '#repairs' },
      { label: '${l('Blue tandem', 'Tandem bleu')}' },
    ]"/>`,
})) satisfies Make
