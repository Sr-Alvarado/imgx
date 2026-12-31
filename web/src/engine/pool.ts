import { wrap, type Remote } from 'comlink'
import type { Answer, Engine } from './worker'

const GIGABYTES = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
const SIZE = Math.max(1, Math.min(navigator.hardwareConcurrency, GIGABYTES))
const FAILED = { failure: { code: 'ENGINE_FAILED', message: 'El motor se detuvo: puede que falte memoria en este equipo' } }

interface Thread {
  worker: Worker
  engine: Remote<Engine>
  ready: Promise<unknown>
  crashed: Promise<typeof FAILED>
}

type Task = (thread: Thread) => Promise<unknown>

/** One thread per image, as many as the computer can hold. */
export class EnginePool {
  private threads: Thread[] = []
  private readonly idle: Thread[] = []
  private queue: Task[] = []

  run<Result>(task: (engine: Remote<Engine>) => Promise<Answer<Result>>): Promise<Answer<Result>> {
    return new Promise((resolve) => {
      this.queue.push(async ({ engine, ready, crashed }) => {
        const answer = await Promise.race([crashed, ready.then(() => task(engine)).catch(() => FAILED)])
        resolve(answer)
        return answer
      })
      this.next()
    })
  }

  cancel(): void {
    this.queue = []
  }

  close(): void {
    this.cancel()
    this.threads.forEach(({ worker }) => worker.terminate())
  }

  private async next(): Promise<void> {
    if (!this.queue.length) return
    const thread = this.idle.pop() ?? (this.threads.length < SIZE ? this.open() : undefined)
    if (!thread) return
    if (await this.queue.shift()!(thread) === FAILED) {
      thread.worker.terminate()
      this.threads = this.threads.filter(other => other !== thread)
    } else {
      this.idle.push(thread)
    }
    this.next()
  }

  private open(): Thread {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const thread = {
      worker,
      engine: wrap<Engine>(worker),
      ready: new Promise(resolve => worker.addEventListener('message', resolve, { once: true })),
      crashed: new Promise<typeof FAILED>(resolve => worker.addEventListener('error', () => resolve(FAILED), { once: true })),
    }
    this.threads.push(thread)
    return thread
  }
}
