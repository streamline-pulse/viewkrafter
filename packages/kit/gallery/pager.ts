import { Component } from '@streamline-pulse/viewkrafter-templates'
import type { Make } from './specimen.ts'

export default (() => ({
  xml: `
    <vk-pager page="state.page" pages="8" total="153" t-on-page="(ev) => state.page = ev.detail"/>`,
  // #region
  code: class extends Component {
    state = this.useState({ page: 3 })
  },
  // #endregion
})) satisfies Make
