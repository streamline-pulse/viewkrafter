/**
 * State that draws again the components that read it. One proxy per record, shared by every
 * component; what is read while a component draws subscribes it.
 */

export interface Observer {
  invalidate(): void
}

const proxies = new WeakMap<object, object>()
const readers = new WeakMap<object, Set<Observer>>()
const reads = new WeakMap<Observer, Set<object>>()
const RAW = Symbol('raw')
let current: Observer | null = null

/** Whether a value is followed: a list or a plain record, and no other object. */
function plain(value: unknown): value is object {
  if (value === null || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === Array.prototype || proto === null
}

function track(target: object): void {
  if (!current) return
  let set = readers.get(target)
  if (!set) readers.set(target, (set = new Set()))
  set.add(current)
  let mine = reads.get(current)
  if (!mine) reads.set(current, (mine = new Set()))
  mine.add(target)
}

function notify(target: object): void {
  for (const observer of Array.from(readers.get(target) ?? [])) observer.invalidate()
}

/** Whether a proxy has to give the property as it is: the language asks it of what is frozen. */
function fixed(target: object, key: PropertyKey): boolean {
  const d = Object.getOwnPropertyDescriptor(target, key)
  return d !== undefined && !d.configurable && !d.writable && 'value' in d
}

/** `value` followed: a component that reads it draws again when it changes. Other objects are given back as they are. */
export function reactive<T extends object>(value: T): T {
  if (!plain(value) || (value as Record<symbol, unknown>)[RAW]) return value
  const known = proxies.get(value)
  if (known) return known as T
  const proxy = new Proxy(value, {
    get(target, key, receiver) {
      if (key === RAW) return target
      track(target)
      const v = Reflect.get(target, key, receiver) as unknown
      return plain(v) && !fixed(target, key) ? reactive(v) : v
    },
    has(target, key) {
      track(target)
      return Reflect.has(target, key)
    },
    ownKeys(target) {
      track(target)
      return Reflect.ownKeys(target)
    },
    set(target, key, v, receiver) {
      const raw = toRaw(v) as unknown
      const had = Object.hasOwn(target, key)
      const before = Reflect.get(target, key, receiver) as unknown
      const ok = Reflect.set(target, key, raw, receiver)
      if (!had || !Object.is(before, raw) || (Array.isArray(target) && key === 'length')) notify(target)
      return ok
    },
    deleteProperty(target, key) {
      const had = Object.hasOwn(target, key)
      const ok = Reflect.deleteProperty(target, key)
      if (had) notify(target)
      return ok
    },
  })
  proxies.set(value, proxy)
  return proxy
}

/** The record behind a followed one. */
export function toRaw<T>(value: T): T {
  return plain(value) ? (((value as Record<symbol, unknown>)[RAW] as T | undefined) ?? value) : value
}

/** Runs `read` with `observer` subscribed to what it reads, and only to that. */
export function observe<T>(observer: Observer, read: () => T): T {
  forget(observer)
  return follow(observer, read)
}

/** Runs `read` with `observer` subscribed to what it reads too, beside what it follows already. */
export function follow<T>(observer: Observer | undefined, read: () => T): T {
  const previous = current
  current = observer ?? current
  try {
    return read()
  } finally {
    current = previous
  }
}

/** Unsubscribes `observer` from everything. */
export function forget(observer: Observer): void {
  const mine = reads.get(observer)
  if (!mine) return
  for (const target of mine) readers.get(target)?.delete(observer)
  mine.clear()
}
