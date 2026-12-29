import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-help text="'${l('A repair is late when its promised day has passed.', 'Une réparation est en retard quand son jour promis est passé.')}'" page="'repairs#late'"/>`,
})) satisfies Make
