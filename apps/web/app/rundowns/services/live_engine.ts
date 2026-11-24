import type { Logger } from '@adonisjs/core/logger'
import { DateTime, IANAZone } from 'luxon'

import env from '#start/env'

import type Action from '#rundowns/models/action'
import Rundown from '#rundowns/models/rundown'
import Step from '#rundowns/models/step'
import type { HardStart, LiveEvent, LiveState } from '#rundowns/types/live'

const RUNDOWN_TIMEZONE = env.get('RUNDOWN_TIMEZONE', 'Europe/Brussels')
if (!IANAZone.isValidZone(RUNDOWN_TIMEZONE)) {
  throw new Error(`RUNDOWN_TIMEZONE is not a valid IANA zone: ${RUNDOWN_TIMEZONE}`)
}

const HALF_DAY_MS = 12 * 3600 * 1000

// Milliseconds until the next occurrence of a wall-clock time of the rundown zone,
// negative if it passed less than 12 hours ago (a show crossing midnight).
function msUntil(time: string): number {
  const now = DateTime.now().setZone(RUNDOWN_TIMEZONE)
  const [hour = 0, minute = 0, second = 0] = time.split(':').map(Number)
  const diff = now.set({ hour, minute, second, millisecond: 0 }).diff(now).as('milliseconds')
  if (diff < -HALF_DAY_MS) return diff + 2 * HALF_DAY_MS
  if (diff > HALF_DAY_MS) return diff - 2 * HALF_DAY_MS
  return diff
}

export type LiveActionRunner = { run(action: Action): Promise<void> }

const OFF_AIR: Omit<LiveState, 'seq'> = {
  rundownId: null,
  rundownName: null,
  currentStepId: null,
  lastStepId: null,
  cuedStepId: null,
  startedAt: null,
  hardStart: null,
}

/**
 * Plays the on-air rundown: one step at a time, firing its actions on schedule.
 * - Actions with a delay >= 0 fire that long after their step starts, and are dropped
 *   if the step ends first.
 * - Actions with a negative delay fire as soon as the previous step starts (or when the
 *   rundown goes on air, for the first step), whatever the delay.
 * - A step with a hard time (`waitUntil`) starts on its own, chained or not, once it is
 *   the step up next: at that time, but never before the planned end of the step playing.
 *   A time passed less than 12 hours ago starts it at that end, like an autonext (right
 *   away when nothing plays). Armed while the previous step plays, or before the first
 *   step; never after a stop.
 * State is in memory: a restart takes the rundown off air.
 * Registered as a container singleton by LiveProvider.
 */
export class LiveEngine {
  // Starts from the clock so a restarted server still outranks what browsers hold.
  #state: LiveState = { seq: Date.now(), ...OFF_AIR }
  // Order of the last started step, to resume after it even if it was deleted meanwhile.
  #lastOrder: number | null = null
  // Pending actions, autonext and hard start of the current step.
  #timers = new Set<NodeJS.Timeout>()
  // Commands run one at a time, so concurrent `next` (UI, API, autonext) can't skip a step.
  #queue: Promise<unknown> = Promise.resolve()
  // Set by `stop`: nothing starts on its own until a step is played again.
  #stopped = false

  constructor(
    private runner: LiveActionRunner,
    private emit: (event: LiveEvent) => void,
    private logger: Logger
  ) {}

  snapshot(): LiveState {
    return { ...this.#state }
  }

  takeOnAir(rundownId: number) {
    return this.#enqueue(async () => {
      this.#clearTimers()
      const rundown = await Rundown.findOrFail(rundownId)
      // Live timing starts again from the plan.
      await Step.query().where('rundown_id', rundown.id).update({ playedTime: null })

      this.#lastOrder = null
      this.#stopped = false
      this.#setState({
        ...OFF_AIR,
        rundownId: rundown.id,
        rundownName: rundown.name,
      })

      const [first] = await this.#loadSteps(rundown.id)
      if (first) {
        this.#fireEarlyActions(first)
        this.#armHardStart(first)
      }
    })
  }

  release() {
    return this.#enqueue(async () => {
      this.#clearTimers()
      this.#lastOrder = null
      this.#setState(OFF_AIR)
    })
  }

  /**
   * Starts the cued step if any, else the step after the current (or last played) one.
   * With `from`, only if that
   * step is still the current one: an autonext that raced a manual next is dropped.
   */
  next({ from }: { from?: number } = {}) {
    return this.#enqueue(async () => {
      const { rundownId, currentStepId, lastStepId, cuedStepId } = this.#state
      if (rundownId === null) return
      if (from !== undefined && currentStepId !== from) return

      this.#clearTimers()
      const steps = await this.#loadSteps(rundownId)
      const cuedIndex = steps.findIndex((step) => step.id === cuedStepId)
      if (cuedIndex !== -1) return this.#play(steps, cuedIndex)

      const anchorId = currentStepId ?? lastStepId
      const anchorIndex = steps.findIndex((step) => step.id === anchorId)
      const index =
        anchorIndex !== -1
          ? anchorIndex + 1
          : this.#lastOrder === null
            ? 0
            : steps.findIndex((step) => step.order > this.#lastOrder!)
      const step = index === -1 ? undefined : steps[index]

      if (!step) {
        this.#setState({
          currentStepId: null,
          lastStepId: anchorId ?? steps.at(-1)?.id ?? null,
          cuedStepId: null,
          startedAt: null,
          hardStart: null,
        })
        return
      }

      await this.#play(steps, index)
    })
  }

  /**
   * Jumps to a step of the on-air rundown without changing play/stop: while a step plays,
   * the target plays instead (what is left of the current one is dropped); when stopped,
   * the target is only cued for the next `next`, and its early actions fire now as they
   * would have when the previous step started.
   */
  goTo(stepId: number) {
    return this.#enqueue(async () => {
      const { rundownId, currentStepId } = this.#state
      if (rundownId === null) return

      const steps = await this.#loadSteps(rundownId)
      const index = steps.findIndex((step) => step.id === stepId)
      if (index === -1) return

      if (currentStepId === null) {
        this.#clearTimers()
        this.#setState({ cuedStepId: stepId, hardStart: null })
        this.#fireEarlyActions(steps[index])
        if (!this.#stopped) this.#armHardStart(steps[index])
        return
      }

      this.#clearTimers()
      await this.#play(steps, index)
    })
  }

  /** Stops the current step, or cancels the wait for a hard time. */
  stop() {
    return this.#enqueue(async () => {
      const { currentStepId, lastStepId, hardStart } = this.#state
      if (currentStepId === null && hardStart === null) return
      this.#clearTimers()
      this.#stopped = true
      this.#setState({
        currentStepId: null,
        lastStepId: currentStepId ?? lastStepId,
        startedAt: null,
        hardStart: null,
      })
    })
  }

  dispose() {
    this.#clearTimers()
  }

  async #play(steps: Step[], index: number) {
    const step = steps[index]
    await this.#start(step)

    const following = steps[index + 1]
    if (following) this.#fireEarlyActions(following)
    if (this.#armHardStart(following, step.plannedDuration * 1000)) return

    if (step.autoNext && step.plannedDuration > 0) {
      this.#schedule(step.plannedDuration * 1000, () => void this.next({ from: step.id }))
    }
  }

  /**
   * Schedules a step with a hard time to start at that time, or once `notBeforeMs`
   * (what is left of the step playing) has elapsed if that comes later.
   */
  #armHardStart(step: Step | undefined, notBeforeMs = 0): boolean {
    if (!step || step.waitUntil === null) return false
    const delay = Math.max(msUntil(step.waitUntil), notBeforeMs, 0)

    const now = Date.now()
    const hardStart: HardStart = { stepId: step.id, at: now + delay, armedAt: now }
    this.#setState({ hardStart })
    this.#schedule(delay, () => void this.#fireHardStart(hardStart))
    return true
  }

  #fireHardStart(armed: HardStart) {
    return this.#enqueue(async () => {
      const { rundownId, hardStart } = this.#state
      // Superseded meanwhile (next, jump, stop…).
      if (rundownId === null || hardStart !== armed) return

      this.#clearTimers()
      const steps = await this.#loadSteps(rundownId)
      const index = steps.findIndex((step) => step.id === armed.stepId)
      if (index === -1) return this.#setState({ hardStart: null })
      await this.#play(steps, index)
    })
  }

  async #start(step: Step) {
    step.playedTime = DateTime.now().setZone(RUNDOWN_TIMEZONE).toFormat('HH:mm:ss')
    await step.save()

    this.#lastOrder = step.order
    this.#stopped = false
    this.#setState({
      currentStepId: step.id,
      lastStepId: step.id,
      cuedStepId: null,
      startedAt: Date.now(),
      hardStart: null,
    })

    for (const action of step.actions) {
      if (action.delay < 0) continue
      if (action.delay === 0) this.#fire(step, action)
      else this.#schedule(action.delay, () => this.#fire(step, action))
    }
  }

  #fireEarlyActions(step: Step) {
    for (const action of step.actions) {
      if (action.delay < 0) this.#fire(step, action)
    }
  }

  // Not awaited: a slow target must not hold the rundown.
  #fire(step: Step, action: Action) {
    this.runner.run(action).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      this.logger.warn({ stepId: step.id, actionId: action.id }, 'Live action failed: %s', message)
      this.emit({
        type: 'action_failed',
        stepTitle: step.title,
        actionType: action.type,
        error: message,
      })
    })
  }

  #schedule(delayMs: number, callback: () => void) {
    const timer = setTimeout(() => {
      this.#timers.delete(timer)
      callback()
    }, delayMs)
    this.#timers.add(timer)
  }

  #clearTimers() {
    for (const timer of this.#timers) clearTimeout(timer)
    this.#timers.clear()
  }

  #loadSteps(rundownId: number) {
    return Step.query()
      .where('rundown_id', rundownId)
      .preload('actions', (q) => q.orderBy('delay', 'asc').orderBy('id', 'asc'))
      .orderBy('order', 'asc')
      .orderBy('id', 'asc')
  }

  #setState(patch: Partial<Omit<LiveState, 'seq'>>) {
    this.#state = { ...this.#state, ...patch, seq: this.#state.seq + 1 }
    this.emit({ type: 'state', state: this.snapshot() })
  }

  #enqueue(command: () => Promise<void>): Promise<LiveState> {
    const run = this.#queue.then(command).then(() => this.snapshot())
    this.#queue = run.catch(() => {})
    return run
  }
}
