import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-copy value="'R-2027-00214'" label="'${l('the number of the repair', 'le numéro de la réparation')}'"/>`,
})) satisfies Make
