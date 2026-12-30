/**
 * The theme and the rules of the kit. The theme is made of CSS variables, declared so that any
 * rule of the page has the last word: a project gives its colours, the others follow from them.
 */

import { withPrefix } from '@streamline-pulse/viewkrafter-templates'

const LIGHT = `
  --vk-color-primary: var(--fk-color-primary, #24343d);
  --vk-color-surface: var(--fk-color-surface, #ffffff);
  --vk-color-page: #f5f7f8;
  --vk-color-border: var(--fk-color-border, #d5dde2);
  --vk-color-text: var(--fk-color-text, #1c2b33);
  --vk-color-muted: var(--fk-color-muted, #576772);
  --vk-color-danger: var(--fk-color-danger, #c02626);
  --vk-color-success: #157a45;
  --vk-color-warning: #96590a;
  --vk-color-info: #1f64a0;
  --vk-shadow: 0 8px 28px rgb(15 30 40 / 0.16), 0 1px 3px rgb(15 30 40 / 0.08);
  --vk-color-veil: rgb(15 25 32 / 0.45);`

const DARK = `
  --vk-color-primary: var(--fk-color-primary, #d3e0e8);
  --vk-color-surface: var(--fk-color-surface, #111c24);
  --vk-color-page: #0a1218;
  --vk-color-border: var(--fk-color-border, #2d3f4b);
  --vk-color-text: var(--fk-color-text, #e2ecf2);
  --vk-color-muted: var(--fk-color-muted, #93a7b3);
  --vk-color-danger: var(--fk-color-danger, #f98080);
  --vk-color-success: #5fd394;
  --vk-color-warning: #f0b95c;
  --vk-color-info: #86c1f2;
  --vk-shadow: 0 8px 28px rgb(0 0 0 / 0.5), 0 1px 3px rgb(0 0 0 / 0.4);
  --vk-color-veil: rgb(0 0 0 / 0.6);`

const mix = (color: string, share: number, on = 'surface') => `color-mix(in srgb, var(--vk-color-${color}) ${share}%, var(--vk-color-${on}))`

/** White or black, whichever reads on `color`: one of the two always does. */
const readable = (color: string) => {
  const side = 'clamp(0, (0.18 - y) * 1000, 1)'
  return `color(from var(--vk-color-${color}) xyz-d65 calc(0.9505 * ${side}) ${side} calc(1.089 * ${side}))`
}

const TONES = ['danger', 'success', 'warning', 'info']

/** What follows from the colours above, computed again wherever a theme begins. */
const DERIVED = `
  --vk-color-hover: ${mix('text', 5)};
  --vk-color-subtle: ${mix('text', 7)};
  --vk-color-faint: ${mix('text', 2.5)};
  --vk-color-selected: ${mix('primary', 14)};
  --vk-color-primary-hover: ${mix('primary', 86, 'text')};
  --vk-color-border-strong: ${mix('text', 28)};
  --vk-color-control: ${mix('text', 55)};
  --vk-color-ring: var(--vk-color-primary);
  --vk-color-accent: var(--vk-color-primary);
  --vk-color-accent-soft: ${mix('accent', 12)};${TONES.map((tone) => `
  --vk-color-${tone}-soft: ${mix(tone, 11)};
  --vk-color-${tone}-ink: ${mix(tone, 82, 'text')};`).join('')}
  --vk-radius: var(--fk-radius, 8px);
  --vk-radius-sm: calc(var(--vk-radius) * 0.6);
  --vk-radius-lg: calc(var(--vk-radius) * 1.25);
  --vk-font-size: 0.875rem;
  --vk-font-size-sm: calc(var(--vk-font-size) * 0.92);
  --vk-control: 2.375rem;
  --vk-control-sm: 2rem;
  --vk-layer: 50;`

/** Without the colours of FormKrafter: under a name it does not know, those the page holds are its light ones. */
const DARK_OWN = DARK.replace(/var\(--fk-[\w-]+, (#\w+)\)/g, '$1')

const DARK_AT = `.dark, [data-fk-theme='dark'], [data-vk-theme='dark']`

/** Every colour, size and corner of the kit, light and dark. */
export const THEME = `
:where(:root, .light, [data-vk-theme]) {${LIGHT}
  --vk-color-on-primary: #ffffff;
  --vk-color-on-danger: #ffffff;
}
/* A light part of a dark page. */
:where(.light, [data-vk-theme='light']) { color-scheme: light; }
:where([data-vk-theme='dark']) {${DARK_OWN}
}
:where(.dark, [data-fk-theme='dark']) {${DARK}
}
:where(${DARK_AT}) {
  --vk-color-on-primary: #10181d;
  --vk-color-on-danger: #10181d;
  color-scheme: dark;
}
@media (prefers-color-scheme: dark) {
  :where([data-vk-theme='auto']) {${DARK_OWN}
    --vk-color-on-primary: #10181d;
    --vk-color-on-danger: #10181d;
    color-scheme: dark;
  }
}
:where(:root, .light, .dark, [data-fk-theme], [data-vk-theme]) {${DERIVED}
}
@supports (color: color(from red xyz-d65 calc(x * clamp(0, y, 1)) y z)) {
  :where(:root, .light, .dark, [data-fk-theme], [data-vk-theme]) {
    --vk-color-on-primary: ${readable('primary')};
    --vk-color-on-danger: ${readable('danger')};
  }
}
@media (pointer: coarse) {
  :where(:root, .light, .dark, [data-fk-theme], [data-vk-theme]) {
    --vk-control: 2.75rem;
    --vk-control-sm: 2.5rem;
  }
}
`

/**
 * The views of `viewkrafter-wc` draw some elements under the same class names. `kitOnly` limits
 * a rule to what the kit draws, or the page itself writes, and leaves theirs alone.
 */
const VIEWS = ['vk-list', 'vk-kanban', 'vk-dashboard', 'vk-dashboard-builder', 'vk-form']
export const kitOnly = (within: string): string => `:where(${within}, :not(${VIEWS.map((view) => `${view} *`).join(', ')}))`

/** What screens write by themselves with the kit: rows, stacks, fields, long texts. */
export const BASE = `
.vk-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.vk-muted { color: var(--vk-color-muted); }
.vk-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vk-row--end { justify-content: flex-end; }
.vk-row--center { justify-content: center; }
.vk-stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.vk-grow { flex: 1; min-width: 0; }
.vk-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 12px; }
.vk-filters { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); align-items: end; }
.vk-mono { font-family: var(--vk-mono, inherit); font-weight: 600; font-variant-numeric: tabular-nums slashed-zero; letter-spacing: 0.01em; }
.vk-display { font-family: var(--vk-display, inherit); font-weight: 700; line-height: 1.1; letter-spacing: -0.025em; }
.vk-input {
  font: inherit; font-size: var(--vk-font-size); width: 100%; height: var(--vk-control); padding: 0 12px;
  border: 1px solid var(--vk-color-control); border-radius: var(--vk-radius); background: var(--vk-color-surface); color: var(--vk-color-text);
}
.vk-input::placeholder { color: var(--vk-color-muted); opacity: 1; }
.vk-input:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 1px; }
.vk-input:disabled { opacity: 0.6; cursor: not-allowed; }
.vk-input[aria-invalid='true'] { border-color: var(--vk-color-danger); }
select.vk-input { padding-right: 30px; appearance: none; background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%); background-position: calc(100% - 15px) 50%, calc(100% - 10px) 50%; background-size: 5px 5px; background-repeat: no-repeat; }
textarea.vk-input { height: auto; min-height: 5rem; padding: 8px 12px; line-height: 1.5; }
.vk-grows { field-sizing: content; resize: none; max-height: min(40vh, 20rem); overflow-y: auto; }
/* A smaller text makes a phone zoom in as the field is reached. */
@media (pointer: coarse) { .vk-input { font-size: max(1rem, var(--vk-font-size)); } }
.vk-input-wrap { position: relative; display: flex; align-items: center; }
.vk-input-wrap > vk-icon { position: absolute; left: 11px; color: var(--vk-color-muted); pointer-events: none; }
.vk-input-wrap > vk-icon + .vk-input { padding-left: 34px; }
.vk-tag { display: inline-flex; align-items: center; height: 1.5rem; padding: 0 8px; border-radius: var(--vk-radius-sm); font-size: var(--vk-font-size-sm); font-weight: 600; background: var(--vk-color-subtle); color: var(--vk-color-text); white-space: nowrap; }
.vk-chip { font: inherit; font-size: var(--vk-font-size); font-weight: 600; height: var(--vk-control-sm); padding: 0 12px; border-radius: var(--vk-radius); border: 1px solid var(--vk-color-control); background: var(--vk-color-surface); color: var(--vk-color-text); cursor: pointer; }
.vk-chip[aria-pressed='true'] { background: var(--vk-color-primary); border-color: var(--vk-color-primary); color: var(--vk-color-on-primary); }
.vk-chip:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-dl { display: grid; align-items: baseline; grid-template-columns: minmax(7rem, max-content) minmax(0, 1fr); gap: 8px 18px; margin: 0; font-size: var(--vk-font-size); }
.vk-dl dt { color: var(--vk-color-muted); }
.vk-dl dd { margin: 0; font-weight: 500; overflow-wrap: anywhere; }
.vk-dl--tight { grid-template-columns: max-content minmax(0, 1fr); gap: 4px 14px; }
.vk-dl--tight dd { font-weight: 400; }
.vk-failure { padding: 12px; border: 1px solid ${mix('danger', 35)}; border-radius: var(--vk-radius); background: var(--vk-color-danger-soft); color: var(--vk-color-danger-ink); font-size: var(--vk-font-size); }
.vk-prose { line-height: 1.65; overflow-wrap: anywhere; }
.vk-prose > :first-child { margin-top: 0; }
.vk-prose > :last-child { margin-bottom: 0; }
.vk-prose :is(p, ul, ol, blockquote, pre, table) { margin: 0 0 12px; }
.vk-prose :is(h2, h3, h4, h5, h6) { margin: 18px 0 8px; line-height: 1.3; font-size: 1rem; }
.vk-prose h2 { font-size: 1.25rem; }
.vk-prose h3 { font-size: 1.1rem; }
.vk-prose :is(ul, ol) { padding-left: 22px; }
.vk-prose li + li { margin-top: 4px; }
.vk-prose a { color: inherit; text-decoration: underline; text-decoration-color: var(--vk-color-accent); text-underline-offset: 3px; }
.vk-prose code { font-family: var(--vk-mono, ui-monospace, monospace); font-size: 0.88em; padding: 1px 5px; border-radius: var(--vk-radius-sm); background: var(--vk-color-subtle); }
.vk-prose pre { padding: 12px 14px; border-radius: var(--vk-radius); background: var(--vk-color-subtle); overflow: auto; }
.vk-prose pre code { padding: 0; background: none; }
.vk-prose blockquote { padding: 8px 14px; border-radius: var(--vk-radius); background: var(--vk-color-faint); color: var(--vk-color-muted); }
.vk-prose hr { border: 0; border-top: 1px solid var(--vk-color-border); margin: 16px 0; }
.vk-prose table { border-collapse: collapse; width: 100%; font-size: 0.94em; }
.vk-prose :is(th, td) { border: 1px solid var(--vk-color-border); padding: 6px 10px; text-align: left; }
.vk-prose th { background: var(--vk-color-faint); font-weight: 600; }
`

/** Movement helps nobody who asked for less of it, and colours alone say nothing where the system picks them. */
export const CARE = `
@media (prefers-reduced-motion: reduce) {
  [class^='vk-'], [class*=' vk-'] { animation: none !important; transition: none !important; }
}
@media (forced-colors: active) {
  [class^='vk-'][aria-selected='true'], [class*=' vk-'][aria-selected='true'], .vk-combo__option[data-lit], .vk-table tr[aria-current='true'], .vk-chip[aria-pressed='true'] { forced-color-adjust: none; background: Highlight; color: HighlightText; }
}
`

// ---- Putting them in place ----

/** The rules of the components in place, by component, in the order they came. */
const rules = new Map<string, string>()
let theme: CSSStyleSheet | undefined
let sheet: CSSStyleSheet | undefined

const adopts = (root: Document | ShadowRoot, added: CSSStyleSheet) => {
  if (root.adoptedStyleSheets && !root.adoptedStyleSheets.includes(added)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, added]
}

const made = (css: string) => {
  const one = new CSSStyleSheet()
  one.replaceSync(withPrefix(css))
  return one
}

/** The rules of the kit for these components, by tag. */
export function rulesOf(pieces: ReadonlyMap<string, string>): string {
  const tags = `:where(${[...pieces.keys()].join(', ')})`
  const every = `
:where([class^='vk-'], [class*=' vk-'])${kitOnly(`:where(${VIEWS.join(', ')}) ${tags} *`)} { box-sizing: border-box; }
${tags} { font-family: var(--vk-font, inherit); }`
  return [every, BASE, ...pieces.values(), CARE].join('')
}

/** The theme and the rules of these components, for a file: what a page loads with `styles: false`. */
export const stylesOf = (pieces: readonly { piece: string; css: string }[]): string =>
  `${THEME}${rulesOf(new Map(pieces.map(({ piece, css }) => [`vk-${piece}`, css] as const)))}`.replace(/\n{2,}/g, '\n').trimStart()

let waiting = false

/** Adds the rules of one component to the shared sheet, which every place that took the styles follows. */
export function addRules(css: string, key: string): void {
  if (rules.has(key)) return
  rules.set(key, css)
  adoptStyles()
  if (waiting) return
  waiting = true
  // Thirty components are defined at once: their rules are read once.
  queueMicrotask(() => {
    waiting = false
    sheet?.replaceSync(withPrefix(rulesOf(rules)))
  })
}

/**
 * Gives the page, or a shadow root, the styles of the kit. The page has them as soon as a
 * component is defined; a shadow root that holds components asks for them.
 */
export function adoptStyles(root: Document | ShadowRoot = document): void {
  if (typeof CSSStyleSheet === 'undefined' || !('replaceSync' in CSSStyleSheet.prototype)) return
  if (!sheet || !theme) {
    theme = made(THEME)
    sheet = made(rulesOf(rules))
  }
  // The variables come down from the page into the shadow roots it holds.
  for (const at of new Set([document, root])) {
    adopts(at, theme)
    adopts(at, sheet)
  }
}
