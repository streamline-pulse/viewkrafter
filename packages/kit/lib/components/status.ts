import { Circle, CircleCheck, CircleDashed, CircleStop, CircleX, Clock, Info, LoaderCircle, Minus, Pencil, TriangleAlert } from 'lucide'
import { KitComponent } from '../kit.ts'
import { describeStatus } from '../statuses.ts'
import { Badge } from './badge.ts'

/** The state of a record, read from its code: its colour, its icon and its name come from the registry of statuses. */
export class Status extends KitComponent {
  static override piece = 'status'
  static override template = 'kit.Status'
  static override uses = [Badge]
  static override icons = {
    circle: Circle,
    'circle-check': CircleCheck,
    'circle-dashed': CircleDashed,
    'circle-stop': CircleStop,
    'circle-x': CircleX,
    clock: Clock,
    info: Info,
    'loader-circle': LoaderCircle,
    minus: Minus,
    pencil: Pencil,
    'triangle-alert': TriangleAlert,
  }
  static override xml = `
  <t t-name="kit.Status">
    <t t-set="info" t-value="describe()"/>
    <vk-badge tone="info.tone" icon="info.icon" label="info.label"/>
  </t>`

  describe(): { tone: string; icon: string; label: string } {
    return describeStatus(this.props.value, this.props.kind, this, this.props.label)
  }
}
