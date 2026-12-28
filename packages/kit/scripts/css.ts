// The styles as a file, for a page that loads them itself: `defineKit({ styles: false })`.
import { pieces } from '../dist/index.js'
import { rulesOf, THEME } from '../dist/styles.js'

const rules = new Map(pieces.map((piece) => [`vk-${piece.piece}`, piece.css] as const))
await Bun.write(`${import.meta.dir}/../dist/styles.css`, `${THEME}${rulesOf(rules)}`.replace(/\n{2,}/g, '\n').trimStart())
