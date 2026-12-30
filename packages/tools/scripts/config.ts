/** What `viewkrafter.json` says of a project. The names are those the check reads: a test compares them. */
import type { Schema } from './schema.ts'

const list = (description: string): Schema => ({ type: 'array', items: { type: 'string' }, description })
const paths: Schema = { anyOf: [{ type: 'string', 'x-kind': 'path' }, { type: 'array', items: { type: 'string', 'x-kind': 'path' } }] }

export const configSchema: Schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://viewkrafter.com/schemas/viewkrafter.json',
  title: 'A project of ViewKrafter',
  type: 'object',
  additionalProperties: false,
  properties: {
    $schema: { type: 'string', description: 'Where an editor finds this schema.' },
    owners: { type: 'object', additionalProperties: paths, description: 'The files and folders of each owner, in the order the page adds them.' },
    documents: { type: 'object', additionalProperties: paths, description: 'The files and folders of the documents of each owner.' },
    rights: { type: 'object', additionalProperties: { type: 'array', items: { type: 'string' } }, description: 'Whose templates and pages each owner may change.' },
    components: {
      description: 'The components of the project: what is named is checked. A file, or a list of files, works too.',
      anyOf: [
        { type: 'string', 'x-kind': 'path' },
        { type: 'array', items: { anyOf: [{ type: 'string', 'x-kind': 'path' }, { type: 'object', additionalProperties: { $ref: '#/$defs/Component' } }] } },
        { type: 'object', additionalProperties: { $ref: '#/$defs/Component' } },
      ],
    },
    kinds: list('The kinds of blocks the application draws itself in its pages.'),
    protect: { type: 'object', additionalProperties: { $ref: '#/$defs/Protection' }, description: 'What a change of another owner may not take away.' },
    prefix: { type: 'string', description: 'What the names of the components of the kit start with: `vk` when nothing says.' },
    hidingClasses: list('The classes of the project that hide an element.'),
    kit: { type: 'boolean', description: 'Whether the components of the kit and of the pages are there.' },
  },
  $defs: {
    Component: {
      type: 'object',
      properties: {
        template: { type: 'string', 'x-kind': 'template', description: 'The template it draws.' },
        props: list('The properties it takes.'),
        events: list('The events it sends.'),
        slots: list('The places it has.'),
      },
    },
    Protection: {
      type: 'object',
      properties: {
        roots: list('The templates that are drawn whole.'),
        keep: list('What must stay in them.'),
      },
    },
  },
}
