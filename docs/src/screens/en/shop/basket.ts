import { addTemplates, Component, define } from '@streamline-pulse/viewkrafter-templates'
import basket from './basket.xml?raw'

interface Item {
  id: number
  name: string
}

class Basket extends Component {
  static override template = 'shop.Basket'
  state = this.useState({ name: '', items: [] as Item[] })

  add() {
    this.state.items.push({ id: Date.now(), name: this.state.name.trim() })
    this.state.name = ''
  }
  takeOut(item: Item) {
    this.state.items = this.state.items.filter((other) => other.id !== item.id)
  }
}

addTemplates('shop', basket)
define('shop-basket', Basket)
