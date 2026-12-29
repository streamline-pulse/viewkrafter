/** Drives the Chrome of the machine, through its own debugging protocol: nothing is downloaded. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PLACES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
].filter((path): path is string => Boolean(path))

type Json = Record<string, unknown>

export interface Chrome {
  tab(): Promise<Tab>
  close(): Promise<void>
}

/** Starts a Chrome without a window, with a profile of its own that goes with it. */
export async function startChrome(): Promise<Chrome> {
  const found = await Promise.all(PLACES.map(async (path) => ((await Bun.file(path).exists()) ? path : '')))
  const path = found.find(Boolean)
  if (!path) throw new Error('Chrome is not on this machine: say where it is with CHROME=…')
  const profile = mkdtempSync(join(tmpdir(), 'viewkrafter-kit-'))
  const run = Bun.spawn([path, '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdout: 'ignore', stderr: 'pipe' })
  const stop = async () => {
    run.kill()
    await run.exited
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
  let said = ''
  const reader = run.stderr.getReader()
  while (!/DevTools listening on (ws:\S+)/.test(said)) {
    const { value, done } = await reader.read()
    if (done) throw new Error(`Chrome did not start: ${said}`)
    said += new TextDecoder().decode(value)
  }
  void (async () => {
    while (!(await reader.read()).done);
  })()
  const socket = new WebSocket(/DevTools listening on (ws:\S+)/.exec(said)![1])
  await new Promise((open) => (socket.onopen = open))
  let last = 0
  const waiting = new Map<number, { done(value: Json): void; fail(e: Error): void }>()
  const tabs = new Map<string, Tab>()
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(String(data))
    if (id === undefined) return tabs.get(sessionId)?.heard(method, params)
    const one = waiting.get(id)
    waiting.delete(id)
    if (error) one?.fail(new Error(error.message))
    else one?.done(result)
  }
  const send = (method: string, params: Json = {}, sessionId?: string) =>
    new Promise<Json>((done, fail) => {
      waiting.set(++last, { done, fail })
      socket.send(JSON.stringify({ id: last, method, params, sessionId }))
    })
  return {
    async tab() {
      // What one page keeps in the browser is not there for another.
      const { browserContextId } = await send('Target.createBrowserContext')
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true })
      const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })) as { sessionId: string }
      const tab = new Tab((method, params) => send(method, params, sessionId))
      tabs.set(sessionId, tab)
      await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((method) => tab.send(method)))
      return tab
    },
    async close() {
      socket.close()
      await stop()
    },
  }
}

const KEYS: Record<string, { code: string; windowsVirtualKeyCode: number; text?: string }> = {
  Tab: { code: 'Tab', windowsVirtualKeyCode: 9 },
  Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
  ' ': { code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  End: { code: 'End', windowsVirtualKeyCode: 35 },
  Home: { code: 'Home', windowsVirtualKeyCode: 36 },
  ArrowLeft: { code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowUp: { code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowRight: { code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  ArrowDown: { code: 'ArrowDown', windowsVirtualKeyCode: 40 },
}

export interface Look {
  width?: number
  height?: number
  phone?: boolean
  dark?: boolean
  still?: boolean
}

export class Tab {
  /** What the page complained of: errors, warnings, what its policy refused. */
  complaints: string[] = []
  private loaded = () => {}

  constructor(readonly send: (method: string, params?: Json) => Promise<Json>) {}

  heard(method: string, params: Json): void {
    if (method === 'Page.loadEventFired') this.loaded()
    else if (method === 'Runtime.exceptionThrown') this.complaints.push(JSON.stringify((params.exceptionDetails as Json).exception ?? params.exceptionDetails).slice(0, 500))
    else if (method === 'Log.entryAdded' && (params.entry as Json).level !== 'info' && (params.entry as Json).level !== 'verbose') this.complaints.push(String((params.entry as Json).text))
    else if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(String(params.type)))
      this.complaints.push((params.args as Json[]).map((arg) => arg.value ?? arg.description).join(' '))
  }

  async look({ width = 1100, height = 900, phone = false, dark = false, still = true }: Look): Promise<void> {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone })
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: phone })
    await this.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
        { name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' },
        { name: 'pointer', value: phone ? 'coarse' : 'fine' },
      ],
    })
  }

  async open(url: string): Promise<void> {
    const loaded = new Promise<void>((done) => (this.loaded = done))
    await this.send('Page.navigate', { url })
    await loaded
    await this.run('ready')
  }

  /** The value of an expression of the page, awaited. */
  async run<T = unknown>(expression: string): Promise<T> {
    const { result, exceptionDetails } = (await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })) as { result: { value: T }; exceptionDetails?: Json }
    if (exceptionDetails) throw new Error(`${expression.slice(0, 200)}: ${JSON.stringify((exceptionDetails.exception as Json)?.description ?? exceptionDetails).slice(0, 800)}`)
    return result.value
  }

  /** Two frames: what was asked for is drawn. */
  settled(): Promise<void> {
    return this.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))))')
  }

  /** Presses keys, as the person does. */
  async press(...keys: string[]): Promise<void> {
    for (const pressed of keys) {
      const shift = pressed.startsWith('Shift+')
      const key = shift ? pressed.slice(6) : pressed
      const known = KEYS[key] ?? { code: `Key${key.toUpperCase()}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), text: key }
      const one = { key, modifiers: shift ? 8 : 0, ...known }
      await this.send('Input.dispatchKeyEvent', { type: one.text ? 'keyDown' : 'rawKeyDown', ...one })
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...one })
      await this.settled()
    }
  }

  async type(text: string): Promise<void> {
    await this.send('Input.insertText', { text })
    await this.settled()
  }

  /** The middle of what the selector finds, brought in sight. */
  async place(selector: string): Promise<{ x: number; y: number }> {
    const at = await this.run<{ x: number; y: number } | null>(
      `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`,
    )
    if (!at) throw new Error(`nothing for ${selector}`)
    return at
  }

  async mouse(type: 'mousePressed' | 'mouseReleased' | 'mouseMoved', { x, y }: { x: number; y: number }, clickCount = 1): Promise<void> {
    await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount })
  }

  async click(at: string | { x: number; y: number }, times = 1): Promise<void> {
    const place = typeof at === 'string' ? await this.place(at) : at
    for (let n = 1; n <= times; n++) {
      await this.mouse('mousePressed', place, n)
      await this.mouse('mouseReleased', place, n)
    }
    await this.settled()
  }

  async picture(file: string): Promise<void> {
    const { data } = (await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: undefined })) as { data: string }
    writeFileSync(file, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))
  }
}
