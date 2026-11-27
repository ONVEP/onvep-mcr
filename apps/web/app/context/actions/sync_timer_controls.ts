import TimerControl from '#context/models/timer_control'
import type { ContextTimer } from '#context/types/engine'

export interface SyncTimerControlsInput {
  /** Timers declared in the engine, including those created from Companion or Node-RED */
  timers: ContextTimer[]
}

/**
 * Gives every engine timer a control page and forgets the pages of timers
 * deleted elsewhere. Returns the controls in the engine's order.
 */
export default class SyncTimerControls {
  async handle({ timers }: SyncTimerControlsInput) {
    const paths = timers.map((timer) => timer.path)
    await TimerControl.query()
      .if(paths.length > 0, (query) => query.whereNotIn('path', paths))
      .delete()

    const existing = await TimerControl.query().whereIn('path', paths)
    const known = new Set(existing.map((control) => control.path))
    const created = await TimerControl.createMany(
      paths.filter((path) => !known.has(path)).map((path) => ({ path }))
    )

    const byPath = new Map([...existing, ...created].map((control) => [control.path, control]))
    return timers.map((timer) => ({ key: byPath.get(timer.path)!.key, ...timer }))
  }
}
