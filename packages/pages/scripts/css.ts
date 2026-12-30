// The styles as a file, those of the kit included, for a page that loads them itself:
// `definePages({ styles: false })`. The views have their own, `viewkrafter-wc/styles.css`.
import { pieces as kit, stylesOf } from '@streamline-pulse/viewkrafter-kit'
import { pieces } from '../dist/index.js'

await Bun.write(`${import.meta.dir}/../dist/styles.css`, stylesOf([...kit, ...pieces]))
