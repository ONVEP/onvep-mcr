import InvalidPathException from '#context/exceptions/invalid_path_exception'
import TimerNotFoundException from '#context/exceptions/timer_not_found_exception'
import type { JsonObject, PathSegments } from '#context/lib/path'
import { WILDCARD, getAt, parsePath, setAt } from '#context/lib/path'
import { TIMER_SCHEMA, nextChangeIn, refreshTimer } from '#context/lib/timer'
import ContextTimer from '#context/models/context_timer'
import type { Mutator } from '#context/services/mutator_registry'

/**
 * Paths declared as timers. Their value lives in the context; the engine
 * validates it against `TIMER_SCHEMA` and keeps its derived fields
 * (`state`, `time_text`) up to date through a built-in mutator.
 */
export class TimerRegistry {
  #paths: string[] = []
  #mutator: Mutator | null = null

  constructor(readonly now: () => number = Date.now) {}

  async reload() {
    const rows = await ContextTimer.query().orderBy('path')
    this.#paths = rows.map((row) => row.path)
    this.#mutator = this.#buildMutator()
  }

  all(): readonly string[] {
    return this.#paths
  }

  has(path: string) {
    return this.#paths.includes(path)
  }

  assertDeclared(path: string) {
    if (!this.has(path)) throw new TimerNotFoundException(path)
  }

  async add(path: string) {
    const segments = parsePath(path)
    if (segments.length === 0) throw new InvalidPathException('A timer cannot be the root context')
    if (segments.includes(WILDCARD)) {
      throw new InvalidPathException(`A timer path cannot contain "${WILDCARD}"`)
    }
    await ContextTimer.updateOrCreate({ path }, {})
    await this.reload()
  }

  async remove(path: string) {
    await ContextTimer.query().where('path', path).delete()
    await this.reload()
  }

  validators() {
    return this.#paths.map((path) => ({ pattern: parsePath(path), schema: TIMER_SCHEMA }))
  }

  /** Runs before user mutators, which may subscribe to a timer's `time_text` */
  mutator() {
    return this.#mutator
  }

  /** Ms until the next timer's text changes; null when no timer is running */
  nextChangeIn(context: JsonObject): number | null {
    const now = this.now()
    let next: number | null = null
    for (const path of this.#paths) {
      const delay = nextChangeIn(getAt(context, parsePath(path)), now)
      if (delay !== null && (next === null || delay < next)) next = delay
    }
    return next
  }

  #buildMutator(): Mutator | null {
    if (this.#paths.length === 0) return null
    const patterns: PathSegments[] = this.#paths.map(parsePath)
    return {
      name: 'timers',
      subscriptions: [...this.#paths],
      enabled: true,
      patterns,
      handle: (_previous, context) => {
        const now = this.now()
        for (const segments of patterns) {
          const value = getAt(context, segments)
          // A missing timer is reported by its validator, not recreated here.
          if (value !== undefined) setAt(context, segments, refreshTimer(value, now)!)
        }
        return context
      },
    }
  }
}
