import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default ((l) => ({
  xml: `
    <vk-timeline label="'${l('What happened to the repair', 'Ce qui est arrivé à la réparation')}'" items="items"/>`,
  // #region
  code: class extends Component {
    items = [
      { title: l('Bike received', 'Vélo reçu'), meta: l('Monday, 9:10, at the counter', 'Lundi, 9 h 10, au comptoir'), icon: 'bike', tone: 'primary' },
      { title: l('Quote accepted', 'Devis accepté'), meta: l('Monday, 14:32', 'Lundi, 14 h 32'), icon: 'check', tone: 'success' },
      { title: l('Chain ordered', 'Chaîne commandée'), meta: l('Tuesday, 8:45, Jonas', 'Mardi, 8 h 45, Jonas'), icon: 'package', status: 'waiting' },
    ]
  },
  // #endregion
})) satisfies Make
