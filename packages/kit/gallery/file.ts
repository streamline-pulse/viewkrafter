import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-file accept="'.pdf,image/*'" label="'${l('Drop the quote or a photo', 'Déposer le devis ou une photo')}'" hint="'${l('PDF or picture', 'PDF ou image')}'"/>`,
})) satisfies Make
