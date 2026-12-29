// Выполнение программы по одному шагу за вызов. На бесплатном плане у вызова Worker не больше
// 50 внешних запросов, поэтому весь выпуск новостей в один вызов не помещается.
// Программа каждый раз идёт с начала: готовые шаги отдают сохранённый результат, новый выполняется один.

export type Saved = { ok: true; value: unknown } | { ok: false; error: string }
export type Step = { do<T>(name: string, work: () => Promise<T>): Promise<T> }

/** Сколько раз пробовать шаг, прежде чем считать его проваленным. */
export const STEP_ATTEMPTS = 3

/** done — программа дошла до конца. Иначе что сохранить: результат шага или счётчик неудач. */
export type Tick = { done: true } | { done: false; name: string; saved?: Saved; failures?: number }

export async function tick(saved: ReadonlyMap<string, Saved>, failures: ReadonlyMap<string, number>, program: (step: Step) => Promise<void>): Promise<Tick> {
  let claimed = false
  let finish: (result: Tick) => void
  const stopped = new Promise<Tick>((resolve) => (finish = resolve))
  // Обещание, которое не выполняется: программа на нём замирает до следующего вызова.
  const wait = <T>() => new Promise<T>(() => {})

  const step: Step = {
    async do<T>(name: string, work: () => Promise<T>): Promise<T> {
      const ready = saved.get(name)
      if (ready) {
        if (!ready.ok) throw new Error(ready.error)
        return ready.value as T
      }
      if (claimed) return wait<T>()
      claimed = true
      try {
        finish({ done: false, name, saved: { ok: true, value: await work() } })
      } catch (error) {
        console.error('step failed', name, error)
        const count = (failures.get(name) ?? 0) + 1
        const message = error instanceof Error ? error.message.slice(0, 200) : 'Не получилось.'
        finish(count < STEP_ATTEMPTS ? { done: false, name, failures: count } : { done: false, name, saved: { ok: false, error: message } })
      }
      return wait<T>()
    },
  }
  return Promise.race([program(step).then((): Tick => ({ done: true })), stopped])
}
