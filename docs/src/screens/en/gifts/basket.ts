import { configure, extension } from '@streamline-pulse/viewkrafter-templates'
import basket from './basket.xml?raw'

configure({ rights: { gifts: ['shop'] } })

const gifts = extension('gifts')
gifts.templates(basket)
gifts.patch('shop-basket', {
  takeOut(item) {
    super.takeOut(item)
    if (!this.state.items.length) this.state.gift = false
  },
})
