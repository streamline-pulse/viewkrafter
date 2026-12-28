// What each component takes, tells and holds, as JSON: for an editor, a server, `viewkrafter check`.
import '../__tests__/setup.ts'

const { referenceJson } = await import('../gallery/shared.ts')
await Bun.write(`${import.meta.dir}/../dist/reference.json`, `${JSON.stringify(referenceJson(), null, 2)}\n`)
