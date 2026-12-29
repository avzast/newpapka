// Durable Object, который двигает конвейер: один будильник — один шаг. Работает без открытой страницы.
import { DurableObject } from 'cloudflare:workers'
import type { Run } from '../shared/news.ts'
import { tick, type Saved } from '../shared/steps.ts'
import { newsPipeline } from './newsPipeline.ts'

const RETRY_MS = 10_000
const STEP = 'step:'
const FAIL = 'fail:'

export class NewsRunner extends DurableObject<Env> {
  /** false — прошлый выпуск ещё идёт. */
  async start(run: Run): Promise<boolean> {
    if ((await this.ctx.storage.getAlarm()) !== null) return false
    await this.ctx.storage.deleteAll()
    await this.ctx.storage.put('run', run)
    await this.ctx.storage.setAlarm(Date.now())
    return true
  }

  async alarm() {
    const run = await this.ctx.storage.get<Run>('run')
    if (!run) return
    const read = async <T>(prefix: string) => new Map([...(await this.ctx.storage.list<T>({ prefix }))].map(([key, value]) => [key.slice(prefix.length), value]))
    const result = await tick(await read<Saved>(STEP), await read<number>(FAIL), (step) => newsPipeline(this.env, run, step))
    if (result.done) return this.ctx.storage.deleteAll()
    if (result.saved) await this.ctx.storage.put(STEP + result.name, result.saved)
    else await this.ctx.storage.put(FAIL + result.name, result.failures)
    await this.ctx.storage.setAlarm(Date.now() + (result.saved ? 0 : RETRY_MS))
  }
}
