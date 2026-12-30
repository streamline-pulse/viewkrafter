import type { FieldMeta, ModelMeta, PageField, PageStep, Row, StepsBlock } from '@streamline-pulse/viewkrafter-core'
import { Alert, Button, Skeleton } from '@streamline-pulse/viewkrafter-kit'
import { guard, PagePart, refusedFields, sourceOf, Unfinished } from '../base.ts'
import type { Act } from './actions.ts'
import { answersOf, completed, Fields, problemsOf } from './fields.ts'
import { PageHead } from './head.ts'
import { Stepper, type Stage } from './stepper.ts'

/** What a steps page takes: a `steps` block, and what only code can give. */
export type StepsPageProps = Omit<StepsBlock, 'kind' | 'key'> & {
  name?: string
  description?: unknown
  meta?: ModelMeta
  /** What is known already. */
  values?: Row
  /** What only the application can tell of a step: what is wrong by field, or a sentence. */
  check?: (step: string, values: Row) => Promise<Record<string, string> | string | void> | Record<string, string> | string | void
  act?: Act
  back?: string
  /** Keeps what is filled in this tab of the browser, under this name, until it is sent. Secrets are never kept. */
  draft?: string
  inside?: boolean
}

const SUMMARY = 'summary'

/**
 * A long creation, step by step: a step opens the next once it is right, those done are opened again,
 * a last one shows what was filled. What the server refuses brings back to the step at fault.
 */
export class StepsPage extends PagePart {
  static override piece = 'steps-page'
  static override template = 'pages.StepsPage'
  static override uses = [Alert, Button, Fields, PageHead, Skeleton, Stepper]
  static override xml = `
  <t t-name="pages.StepsPage">
    <t t-set="view" t-value="view()"/>
    <t t-set="step" t-value="step()"/>
    <section class="vk-steps-page">
      <vk-page-head back="!!view.back" title="localized(view.label)" description="localized(view.description)" inside="props.inside" t-on-back="() => go(view.back)"/>
      <vk-stepper class="vk-steps-page__stages" items="stages()" active="at()" t-on-change="(ev) => open(ev.detail)"/>
      <form class="vk-steps-page__body" t-ref="body" t-on-submit.prevent.stop="() => next()">
        <vk-skeleton t-if="meta.loading &amp;&amp; !meta.value"/>
        <div t-else="" class="vk-stack vk-steps-page__inner" t-att-data-step="at()">
          <div>
            <p class="vk-steps-page__count" t-esc="said('step-of', { n: position() + 1, total: stages().length })"/>
            <h2 class="vk-steps-page__title" tabindex="-1" t-ref="title" t-esc="step ? localized(step.label) : said('summary')"/>
            <p t-if="step &amp;&amp; step.description" class="vk-steps-page__text" t-esc="localized(step.description)"/>
          </div>
          <vk-alert t-if="state.error" tone="'danger'" text="state.error"/>
          <t t-if="step">
            <vk-fields t-if="step.fields" fields="step.fields" model="meta.value" values="state.values" errors="state.errors" scope="props.scope" may="props.may" columns="props.columns" t-on-change="(ev) => fill(ev.detail)"/>
            <vk-blocks t-if="step.blocks" blocks="step.blocks" scope="around()" may="props.may" act="props.act"/>
            <t t-slot="step" t-props="{ step: step, values: state.values, errors: state.errors, set: (name, value) => put(name, value) }"/>
          </t>
          <t t-else="">
            <section t-foreach="steps()" t-as="one" t-key="one.key" class="vk-steps-page__sum" t-att-data-sum="one.key">
              <div class="vk-row"><h3 t-esc="localized(one.label)"/><vk-button variant="'link'" size="'sm'" text="said('change')" label="said('change') + ' · ' + localized(one.label)" t-on-click="() => open(one.key)"/></div>
              <dl class="vk-steps-page__answers"><div t-foreach="answers(one)" t-as="answer" t-key="answer.name"><dt t-esc="answer.label"/><dd t-out="answer.text"/></div></dl>
              <t t-slot="sum" t-props="{ step: one, values: state.values }"/>
            </section>
          </t>
          <button type="submit" hidden="hidden" tabindex="-1" aria-hidden="true"/>
        </div>
      </form>
      <footer class="vk-steps-page__foot">
        <vk-button t-if="position()" variant="'ghost'" text="said('previous-step')" disabled="!!state.busy" data-previous="" t-on-click="previous"/>
        <vk-button class="vk-steps-page__next" text="last() ? (localized(view.submit) || said('finish')) : said('next-step')" loading="state.busy" data-next="" t-on-click="() => next()"/>
      </footer>
    </section>
  </t>`
  static override css = `
vk-steps-page { display: block; height: 100%; min-height: 0; min-width: 0; }
.vk-steps-page { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--vk-color-text); }
.vk-steps-page > :not(.vk-steps-page__body) { flex: none; }
.vk-steps-page__stages { padding-bottom: 12px; border-bottom: 1px solid var(--vk-color-border); }
/* The step scrolls between its stages and the buttons, which stay. */
.vk-steps-page__body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 20px 2px; }
.vk-steps-page__inner { max-width: 46rem; margin-inline: auto; gap: 20px; }
.vk-steps-page__count { margin: 0; font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
.vk-steps-page__title { margin: 2px 0 0; font-size: 1.2rem; font-weight: 650; line-height: 1.3; outline: none; }
.vk-steps-page__text { margin: 4px 0 0; font-size: var(--vk-font-size); line-height: 1.5; color: var(--vk-color-muted); }
.vk-steps-page__sum { border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius-lg, var(--vk-radius)); padding: 14px 16px; background: var(--vk-color-surface); }
.vk-steps-page__sum > .vk-row { justify-content: space-between; }
.vk-steps-page__sum h3 { margin: 0; font-size: var(--vk-font-size); font-weight: 650; }
.vk-steps-page__answers { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); gap: 12px 24px; margin: 10px 0 0; }
.vk-steps-page__answers dt { font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
.vk-steps-page__answers dd { margin: 2px 0 0; font-size: var(--vk-font-size); font-weight: 500; overflow-wrap: anywhere; white-space: pre-line; }
.vk-steps-page__foot { display: flex; justify-content: space-between; gap: 8px; padding-top: 12px; border-top: 1px solid var(--vk-color-border); }
.vk-steps-page__next { margin-left: auto; }
`

  state = this.useState({
    at: '',
    /** The steps that were right when they were left. */
    right: [] as string[],
    /** The step the server refused. */
    wrong: '',
    values: {} as Row,
    errors: {} as Record<string, string>,
    error: '',
    busy: false,
    touched: false,
  })

  meta = this.useResource(async (): Promise<ModelMeta> => {
    const { meta, model } = this.view()
    if (meta) return meta
    const source = sourceOf(this.env)
    return source && model ? source.meta(model) : { model: model ?? '', fields: [] }
  })

  private unguard: (() => void) | undefined

  override setup(): void {
    this.state.values = { ...(this.props.values as Row | undefined), ...this.draft() }
  }
  override mounted(): void {
    this.unguard = guard(() => this.state.touched && !this.props.draft)
  }
  override willUnmount(): void {
    this.unguard?.()
  }

  view(): StepsPageProps {
    return this.shown<StepsPageProps>('steps')
  }
  /** The steps of this case: some depend on what was filled. */
  steps(): PageStep[] {
    return this.seen(this.view().steps, { values: this.state.values })
  }
  private keys(): string[] {
    return [...this.steps().map((s) => s.key), ...(this.view().summary ? [SUMMARY] : [])]
  }
  at(): string {
    const keys = this.keys()
    return keys.includes(this.state.at) ? this.state.at : keys[0]
  }
  position(): number {
    return Math.max(0, this.keys().indexOf(this.at()))
  }
  step(): PageStep | undefined {
    return this.steps().find((s) => s.key === this.at())
  }
  last(): boolean {
    return this.position() === this.keys().length - 1
  }
  stages(): Stage[] {
    const { right, wrong } = this.state
    const steps: Stage[] = this.steps().map((s) => ({ key: s.key, label: this.localized(s.label), state: wrong === s.key ? 'stopped' : right.includes(s.key) ? 'done' : 'todo' }))
    return this.view().summary ? [...steps, { key: SUMMARY, label: this.said('summary'), state: 'todo' }] : steps
  }
  around(): Record<string, unknown> {
    return { ...(this.props.scope as Record<string, unknown> | undefined), values: this.state.values }
  }

  // ---- What is filled ----

  fill({ name, value }: { name: string; value: unknown }): void {
    this.put(name, value)
  }
  put(name: string, value: unknown): void {
    this.state.values = { ...this.state.values, [name]: value }
    this.state.errors = { ...this.state.errors, [name]: '' }
    this.state.touched = true
    this.keepDraft()
    this.trigger('change', { name, value, values: this.state.values })
  }

  private place(): string {
    return `viewkrafter:draft:${String(this.props.draft)}`
  }
  private draft(): Row {
    if (!this.props.draft) return {}
    try {
      return JSON.parse(sessionStorage.getItem(this.place()) ?? '{}') as Row
    } catch {
      return {}
    }
  }
  private fields(step: PageStep): PageField[] {
    return (step.fields ?? []).map((f) => completed(f, this.meta.value))
  }
  private keepDraft(): void {
    if (!this.props.draft) return
    const secret = this.steps().flatMap((s) => this.fields(s).filter((f) => f.sensitive || f.type === 'file').map((f) => f.name))
    try {
      sessionStorage.setItem(this.place(), JSON.stringify(Object.fromEntries(Object.entries(this.state.values).filter(([name]) => !secret.includes(name)))))
    } catch {
      // No room, or none allowed: what is filled stays on the page.
    }
  }
  private forget(): void {
    try {
      if (this.props.draft) sessionStorage.removeItem(this.place())
    } catch {
      // It was never kept.
    }
  }

  answers(step: PageStep): { name: string; label: string; text: unknown }[] {
    const { values } = this.state
    return this.fields(step)
      .filter((f) => this.holds(f.when, { values }))
      .map((f) => ({ name: f.name, label: this.localized(f.label) || f.name, text: f.sensitive ? (values[f.name] ? '••••••••' : '—') : values[f.name] instanceof File ? (values[f.name] as File).name : this.written(values[f.name], f as FieldMeta, undefined, values) }))
  }

  // ---- From step to step ----

  private move(key: string): void {
    Object.assign(this.state, { at: key, error: '', errors: {} })
    this.trigger('step', key)
    queueMicrotask(() => {
      ;(this.refs.body as HTMLElement | undefined)?.scrollTo?.({ top: 0 })
      ;(this.refs.title as HTMLElement | undefined)?.focus({ preventScroll: true })
    })
  }
  open(key: string): void {
    if (!this.state.busy) this.move(key)
  }
  previous(): void {
    const at = this.position()
    if (at > 0) this.move(this.keys()[at - 1])
  }

  /** What is wrong in a step: what its fields ask, then what the application says. */
  private async wrongIn(step: PageStep): Promise<{ errors: Record<string, string>; error: string }> {
    const { values } = this.state
    const errors = problemsOf(this, step.fields ?? [], values, this.meta.value)
    if (Object.keys(errors).length) return { errors, error: this.said('failed-check') }
    const { check } = this.props as unknown as StepsPageProps
    const told = await check?.(step.key, { ...values })
    if (typeof told === 'string') return { errors: {}, error: told }
    const wrong = Object.fromEntries(Object.entries(told ?? {}).filter(([, words]) => words))
    return { errors: wrong, error: Object.keys(wrong).length ? this.said('failed-check') : '' }
  }

  async next(): Promise<void> {
    if (this.state.busy) return
    this.state.busy = true
    try {
      const step = this.step()
      if (step) {
        const { errors, error } = await this.wrongIn(step)
        Object.assign(this.state, { errors, error })
        if (error) return this.toError()
        this.state.right = [...new Set([...this.state.right, step.key])]
        if (this.state.wrong === step.key) this.state.wrong = ''
      }
      if (!this.last()) return this.move(this.keys()[this.position() + 1])
      await this.send()
    } catch (e) {
      this.refused(e)
    } finally {
      this.state.busy = false
    }
  }

  /** The keyboard goes to the first field to look at again. */
  private toError(): void {
    // Once the fields inside are drawn too, each in its turn.
    setTimeout(() => this.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
  }

  private async send(): Promise<void> {
    const steps = this.steps()
    // A step opened again and left wrong is seen before anything is sent.
    for (const step of steps) {
      const wrong = problemsOf(this, step.fields ?? [], this.state.values, this.meta.value)
      if (!Object.keys(wrong).length) continue
      this.move(step.key)
      Object.assign(this.state, { errors: wrong, error: this.said('failed-check'), wrong: step.key })
      return
    }
    const { model, to, done } = this.view()
    const known = steps.flatMap((s) => this.fields(s))
    // What the places of the application put themselves goes too; what a condition hides does not.
    const own = Object.fromEntries(Object.entries(this.state.values).filter(([name]) => !this.view().steps.some((s) => this.fields(s).some((f) => f.name === name))))
    const values = { ...own, ...answersOf(this, known, this.state.values, this.meta.value) }
    const act = this.props.act as Act | undefined
    const source = model ? this.writer('create') : undefined
    let result: unknown
    if (source) result = await source.create(model!, values)
    else if (act) result = await act({ key: 'send', label: {} }, { values })
    else throw new Error('nothing sends: give act, or a data source that creates')
    this.forget()
    this.state.touched = false
    this.env.notify(this.localized(done) || this.said('sent'))
    this.trigger('done', result)
    if (to) this.go(to, typeof result === 'object' && result ? result : { id: result })
  }

  /** The server refused: the step of the first field it names opens again. */
  private refused(e: unknown): void {
    const errors = refusedFields(e)
    const at = this.steps().find((s) => this.fields(s).some((f) => f.name in errors))
    const error = e instanceof Unfinished ? e.message : this.failure(e)
    if (at) {
      if (at.key !== this.at()) this.move(at.key)
      this.state.wrong = at.key
    }
    Object.assign(this.state, { errors, error })
    if (at) this.toError()
  }
}
