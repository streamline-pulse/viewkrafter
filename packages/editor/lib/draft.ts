/** A text being changed, with what was before and what was undone. The text is all there is: nothing else is kept beside it. */

export interface Step<At> {
  text: string
  /** What was selected with this text. */
  at: At
}

export class Draft<At> {
  #now: Step<At>
  #past: Step<At>[] = []
  #future: Step<At>[] = []
  /** What the last change was about: another of the same is the same step back. */
  #about = ''

  constructor(text: string, at: At) {
    this.#now = { text, at }
  }

  get text(): string {
    return this.#now.text
  }
  get at(): At {
    return this.#now.at
  }
  get undoable(): boolean {
    return this.#past.length > 0
  }
  get redoable(): boolean {
    return this.#future.length > 0
  }

  /** Selects something else: no step back of its own, but what is typed next is another change. */
  select(at: At): void {
    this.#now = { ...this.#now, at }
    this.#about = ''
  }

  /** Changes the text. What is typed in one place, `about`, comes back in one step. */
  change(text: string, at: At, about = ''): boolean {
    if (text === this.#now.text) {
      this.select(at)
      return false
    }
    if (!about || about !== this.#about) this.#past.push(this.#now)
    if (this.#past.length > 500) this.#past.shift()
    this.#now = { text, at }
    this.#future = []
    this.#about = about
    return true
  }
  /** What is selected once the last change is read: part of the same step. */
  settle(at: At): void {
    this.#now = { ...this.#now, at }
  }
  /** The next change is a step of its own, wherever it is. */
  pause(): void {
    this.#about = ''
  }

  undo(): boolean {
    return this.#turn(this.#past, this.#future)
  }
  redo(): boolean {
    return this.#turn(this.#future, this.#past)
  }
  #turn(from: Step<At>[], to: Step<At>[]): boolean {
    const step = from.pop()
    if (!step) return false
    to.push(this.#now)
    this.#now = step
    this.#about = ''
    return true
  }
}
