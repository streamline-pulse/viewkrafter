import { afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { pick } from '@streamline-pulse/viewkrafter-templates'
import { accepted } from '../lib/components/file.ts'
import { all, begin, click, find, press, settled, show, type, words, type Page } from './helpers.ts'

beforeAll(() => begin({ languages: () => [{ code: 'en', native: 'English' }, { code: 'fr', native: 'Français' }] }))
afterEach(() => {
  document.body.replaceChildren()
  document.documentElement.lang = 'en'
})

const at = () => document.activeElement as HTMLElement
const few = [{ value: 'a', label: 'Awa', description: 'Wheels' }, { value: 'j', label: 'Jonas' }, { value: 'm', label: 'Mina' }]
const many = ['City', 'Cargo', 'Électrique', 'Child', 'Folding', 'Racer', 'Tandem'].map((label) => ({ value: label.toLowerCase(), label }))

describe('select', () => {
  const choice = (props = '') =>
    `<div t-on-keydown="() => state.around = state.around + 1"><vk-select options="state.options" value="state.value" ${props} t-on-change="(ev) => state.value = ev.detail"/><button id="after"/></div>`
  const start = (options: object[], value: string | null = null, props = '') => show(choice(props), { options, value, around: 0 })
  const button = (page: Page) => find(page, '[aria-haspopup=listbox]')
  const lit = (page: Page) => words(page.querySelector('[data-lit]'))

  test('a click opens the list, another chooses, and the keyboard is back on the button', async () => {
    const page = await start(few, 'j')
    expect(words(button(page))).toBe('Jonas')
    expect(button(page).getAttribute('aria-expanded')).toBe('false')
    await click(button(page))
    expect(button(page).getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(button(page).getAttribute('aria-controls')!)!.getAttribute('role')).toBe('listbox')
    expect(all(page, '[role=option]').map((o) => o.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
    await click(all(page, '[role=option]')[2])
    expect(page.state.value).toBe('m')
    expect(page.querySelector('[role=listbox]')).toBeNull()
    expect(at()).toBe(button(page))
  })

  test('from the keyboard: arrows, ends, first letters, Enter; nothing around it hears', async () => {
    const page = await start(few)
    button(page).focus()
    await press('ArrowDown')
    expect(find(page, '[role=listbox]')).toBeTruthy()
    const seen: string[] = []
    for (const key of ['ArrowDown', 'ArrowDown', 'End', 'ArrowDown', 'ArrowUp', 'Home', 'j']) {
      await press(key)
      seen.push(lit(page))
      expect(button(page).getAttribute('aria-activedescendant')).toBe(find(page, '[data-lit]').id)
    }
    expect(seen).toEqual(['Awa Wheels', 'Jonas', 'Mina', 'Awa Wheels', 'Mina', 'Awa Wheels', 'Jonas'])
    await press('Enter')
    expect(page.state.value).toBe('j')
    await press('ArrowDown')
    await press('Escape')
    expect(page.querySelector('[role=listbox]')).toBeNull()
    expect(page.state.value).toBe('j')
    expect(page.state.around).toBe(0)
    await press('Escape')
    expect(page.state.around).toBe(1)
  })

  test('a long list is searched, whatever the accents, and Enter takes the first one found', async () => {
    const page = await start(many)
    await click(button(page))
    const search = find<HTMLInputElement>(page, 'input')
    expect(at()).toBe(search)
    await type(search, 'elec')
    expect(all(page, '[role=option]').map(words)).toEqual(['Électrique'])
    expect(search.getAttribute('aria-activedescendant')).toBe(find(page, '[data-lit]').id)
    await type(search, 'zzz')
    expect(words(find(page, '.vk-combo__nothing'))).toBe('No result')
    await press('Enter')
    expect(page.state.value).toBeNull()
    await type(search, 'c')
    await press('ArrowDown')
    await press('Enter')
    expect(page.state.value).toBe('cargo')
  })

  test('an emptied choice, a list that stays closed, a click or a Tab elsewhere', async () => {
    const page = await start(few, 'a', 'clearable="true"')
    await click(button(page))
    await click(all(page, '[role=option]')[0])
    expect(page.state.value).toBeNull()
    expect(words(button(page))).toBe('Choose…')
    await click(button(page))
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    await settled()
    expect(page.querySelector('[role=listbox]')).toBeNull()
    await click(button(page))
    button(page).focus()
    find(page, '#after').focus()
    await settled()
    expect(page.querySelector('[role=listbox]')).toBeNull()
    const off = await start(few, 'a', 'disabled="true"')
    await press('ArrowDown', button(off))
    expect(off.querySelector('[role=listbox]')).toBeNull()
  })
})

describe('field', () => {
  test('ties its label, its hint and its error to the control', async () => {
    const page = await show(`<vk-field label="'Phone'" required="true" hint="'Ten digits'" error="state.error"><input/></vk-field>`, { error: '' })
    const input = find<HTMLInputElement>(page, 'input')
    const said = () => input.getAttribute('aria-describedby')!.split(' ').map((id) => words(document.getElementById(id)))
    expect(find<HTMLLabelElement>(page, 'label').htmlFor).toBe(input.id)
    expect(input.getAttribute('aria-required')).toBe('true')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    expect(said()).toEqual(['Ten digits'])
    page.state.error = 'Too short'
    await settled()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(said()).toEqual(['Too short', 'Ten digits'])
    expect(words(find(page, '[role=alert]'))).toBe('Too short')
  })

  test('names a choice, and a group of boxes', async () => {
    const page = await show(`<div><vk-field label="'Who'"><vk-select options="[]"/></vk-field><vk-field label="'What'"><input type="checkbox"/><input type="checkbox"/></vk-field></div>`)
    expect(find<HTMLLabelElement>(page, 'label').htmlFor).toBe(find(page, '[role=combobox]').id)
    const group = find(page, '[role=group]')
    expect(words(document.getElementById(group.getAttribute('aria-labelledby')!))).toBe('What')
    expect(all<HTMLLabelElement>(page, 'label')[1].htmlFor).toBe('')
  })
})

describe('setting', () => {
  const start = (setting: object, value?: unknown) =>
    show(`<vk-setting name="'it'" setting="state.setting" value="state.value" t-on-change="(ev) => state.value = ev.detail"/>`, { setting, value })

  test('a number is a number, a half typed one stays as typed, an empty one is null', async () => {
    const page = await start({ type: 'float', label: { en: 'Rate', fr: 'Taux' }, value: 2 })
    const input = find<HTMLInputElement>(page, 'input')
    expect([words(find(page, 'label')), input.value]).toEqual(['Rate', '2'])
    await type(input, '3,')
    expect([page.state.value, input.value]).toEqual([3, '3,'])
    await type(input, '3,5')
    expect([page.state.value, input.value]).toEqual([3.5, '3,5'])
    await type(input, 'x')
    expect(page.state.value).toBe('x')
    await type(input, '')
    expect(page.state.value).toBeNull()
  })

  test('a box, a choice, a long text, a secret, a text in several languages', async () => {
    const box = await start({ type: 'boolean', label: 'Remind', help: 'By message' }, false)
    const input = find<HTMLInputElement>(box, 'input')
    input.checked = true
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await settled()
    expect(box.state.value).toBe(true)
    expect(words(box)).toBe('Remind By message')

    const list = await start({ type: 'enum', options: ['hour', { value: 'day', label: { en: 'Day' } }] }, 'hour')
    await click(find(list, '[role=combobox]'))
    await click(all(list, '[role=option]')[1])
    expect(list.state.value).toBe('day')
    expect(words(find(list, '[role=combobox]'))).toBe('Day')

    const long = await start({ type: 'longtext' })
    await type(find<HTMLTextAreaElement>(long, 'textarea'), 'words')
    expect(long.state.value).toBe('words')

    const secret = await start({ type: 'secret', set: true })
    expect(find<HTMLInputElement>(secret, 'input').type).toBe('password')
    expect(words(secret)).toContain('A value is stored')

    const texts = await start({ localized: true }, { en: 'Yes' })
    await type(all<HTMLInputElement>(texts, 'input')[1], 'Oui')
    expect(texts.state.value).toEqual({ en: 'Yes', fr: 'Oui' })
  })
})

describe('texts', () => {
  test('one field per language, that of the person first; an empty one shows the other', async () => {
    document.documentElement.lang = 'fr'
    const page = await show(`<vk-texts name="'title'" label="'Nom'" value="state.value" t-on-change="(ev) => state.value = ev.detail" t-on-commit="(ev) => state.kept = ev.detail"/>`, { value: { en: 'Check', pt: 'Revisão' }, kept: null })
    const [fr, en] = all<HTMLInputElement>(page, 'input')
    expect([fr.lang, en.lang]).toEqual(['fr', 'en'])
    expect([fr.getAttribute('aria-label'), en.getAttribute('aria-label')]).toEqual(['Nom · Français', 'Nom · English'])
    await type(fr, 'Révision')
    await type(en, ' ')
    expect(page.state.value).toEqual({ fr: 'Révision', pt: 'Revisão' })
    // What a person who reads English sees meanwhile.
    expect(en.placeholder).toBe(pick('en', page.state.value))
    en.dispatchEvent(new Event('change', { bubbles: true }))
    await settled()
    expect(page.state.kept).toEqual({ fr: 'Révision', pt: 'Revisão' })
  })

  test('a text without a language is in the first of the application', async () => {
    const page = await show(`<vk-texts value="'Check'" languages="[{code:'fr',native:'Français'},{code:'en',native:'English'}]"/>`)
    expect(all<HTMLInputElement>(page, 'input').map((i) => [i.lang, i.value])).toEqual([['en', ''], ['fr', 'Check']])
  })
})

describe('file', () => {
  test('which files are taken', () => {
    const photo = { name: 'Bike.JPG', type: 'image/jpeg' }
    expect(['', '.jpg', 'image/*', 'image/jpeg', '.pdf, .jpg'].map((a) => accepted(photo, a))).toEqual([true, true, true, true, true])
    expect(['.pdf', 'application/*', 'image/png'].map((a) => accepted(photo, a))).toEqual([false, false, false])
  })

  test('a dropped file shows its name and its size, one that does not fit says why, and it can be removed', async () => {
    const heard: (File | null)[] = []
    const page = await show(`<vk-file accept="'.pdf'" disabled="state.off" t-on-change="(ev) => heard(ev.detail)"/>`, { off: false }, { heard: (f: File | null) => heard.push(f) })
    const drop = async (...files: File[]) => {
      const event = new Event('drop', { bubbles: true, cancelable: true })
      Object.assign(event, { dataTransfer: { files } })
      find(page, '.vk-file').dispatchEvent(event)
      await settled()
      expect(event.defaultPrevented).toBe(true)
    }
    await drop(new File(['x'], 'photo.png', { type: 'image/png' }))
    expect(heard).toEqual([])
    expect(words(find(page, '[role=alert]'))).toBe('This file cannot be used here. Expected: .pdf.')
    expect(find(page, 'input').getAttribute('aria-invalid')).toBe('true')
    await drop(new File(['12345'], 'quote.pdf', { type: 'application/pdf' }))
    expect(heard[0]?.name).toBe('quote.pdf')
    expect(words(page)).toBe('quote.pdf 5 byte')
    // A text let go on it, or a file while it cannot be used, leaves the one it has.
    await drop()
    page.state.off = true
    await settled()
    await drop(new File(['1'], 'other.pdf', { type: 'application/pdf' }))
    expect(heard).toHaveLength(1)
    expect(words(page)).toBe('quote.pdf 5 byte')
    page.state.off = false
    await settled()
    await click(find(page, 'button'))
    expect(heard).toHaveLength(2)
    expect(heard[1]).toBeNull()
    expect(words(page)).toContain('Drop a file')
    expect(at()).toBe(find(page, 'input'))
  })
})

