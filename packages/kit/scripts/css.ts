// The styles as a file, for a page that loads them itself: `defineKit({ styles: false })`.
import { pieces, stylesOf } from '../dist/index.js'

await Bun.write(`${import.meta.dir}/../dist/styles.css`, stylesOf(pieces))
