import { test } from '@japa/runner'
import {
  type TimerSettings,
  addToTimer,
  createTimer,
  display,
  nextChangeIn,
  pauseTimer,
  refreshTimer,
  resetTimer,
  startTimer,
  toInstant,
} from '#context/lib/timer'
import type { JsonObject } from '#context/lib/path'

const T0 = Date.parse('2026-01-01T10:00:00.000Z')
const countUp: TimerSettings = { countdown_durations: null, loop: false, auto_stop: false }

function running(settings: TimerSettings, startedAgo: number) {
  return { ...createTimer(settings), start_time: toInstant(T0 - startedAgo) }
}

test.group('context timer | display', () => {
  test('counts up as m:ss without durations', ({ assert }) => {
    assert.deepEqual(display(0, null, false), { text: '0:00', nextChange: 1000 })
    assert.deepEqual(display(61_250, null, false), { text: '1:01', nextChange: 750 })
    assert.equal(display(5_999_000, null, false).text, '99:59')
  })

  test('counts down rounding up, through the durations in order', ({ assert }) => {
    const durations = [60_000, 10_000]
    assert.deepEqual(display(0, durations, false), { text: '1:00', nextChange: 1000 })
    assert.deepEqual(display(400, durations, false), { text: '1:00', nextChange: 600 })
    assert.equal(display(59_000, durations, false).text, '0:01')
    assert.equal(display(60_000, durations, false).text, '0:10')
    assert.equal(display(69_500, durations, false).text, '0:01')
  })

  test('counts up past the durations, or loops through them', ({ assert }) => {
    const durations = [60_000, 10_000]
    assert.equal(display(70_000, durations, false).text, '0:00')
    assert.equal(display(75_000, durations, false).text, '0:05')
    assert.equal(display(70_000, durations, true).text, '1:00')
    assert.equal(display(135_000, durations, true).text, '0:05')
  })

  test('waits for a start in the future', ({ assert }) => {
    assert.deepEqual(display(-300, [5000], false), { text: '0:05', nextChange: 300 })
  })
})

test.group('context timer | refresh', () => {
  test('derives the state from start and pause times', ({ assert }) => {
    const stopped = refreshTimer(createTimer(countUp), T0) as JsonObject
    assert.include(stopped, { state: 'stopped', time_text: '0:00' })

    const timer = running(countUp, 5_000)
    assert.include(refreshTimer(timer, T0) as JsonObject, { state: 'running', time_text: '0:05' })

    const paused = { ...timer, pause_time: toInstant(T0 - 2_000) }
    assert.include(refreshTimer(paused, T0) as JsonObject, { state: 'paused', time_text: '0:03' })
  })

  test('shows the first duration while stopped', ({ assert }) => {
    const timer = createTimer({ ...countUp, countdown_durations: ['PT5M', 'PT30S'] })
    assert.include(refreshTimer(timer, T0) as JsonObject, { time_text: '5:00' })
  })

  test('stops an auto-stop countdown at 0:00 when it ends', ({ assert }) => {
    const settings = { countdown_durations: ['PT10S'], loop: false, auto_stop: true }
    const timer = refreshTimer(running(settings, 12_000), T0) as JsonObject
    assert.include(timer, {
      state: 'paused',
      time_text: '0:00',
      pause_time: toInstant(T0 - 2_000),
    })
    assert.isNull(nextChangeIn(timer, T0))
  })

  test('leaves malformed timers to the validator', ({ assert }) => {
    const timer = { ...createTimer(countUp), start_time: 'yesterday' }
    assert.strictEqual(refreshTimer(timer, T0), timer)
    assert.isNull(nextChangeIn(timer, T0))
  })
})

test.group('context timer | commands', () => {
  test('starts, pauses, resumes shifted by the pause and resets', ({ assert }) => {
    const started = startTimer(createTimer(countUp), T0)
    assert.include(started, { start_time: toInstant(T0), pause_time: null })

    const paused = pauseTimer(started, T0 + 4_000)
    assert.include(paused, { pause_time: toInstant(T0 + 4_000) })
    assert.deepEqual(pauseTimer(paused, T0 + 5_000), paused)

    const resumed = startTimer(paused, T0 + 10_000)
    assert.include(resumed, { start_time: toInstant(T0 + 6_000), pause_time: null })
    assert.deepEqual(startTimer(resumed, T0 + 11_000), resumed)

    assert.include(resetTimer(resumed), { start_time: null, pause_time: null })
  })

  test('adds elapsed time, never before the start', ({ assert }) => {
    const started = startTimer(createTimer(countUp), T0)
    assert.include(addToTimer(started, T0 + 5_000, 30_000), { start_time: toInstant(T0 - 30_000) })
    assert.include(addToTimer(started, T0 + 5_000, -10_000), { start_time: toInstant(T0 + 5_000) })

    const paused = pauseTimer(started, T0 + 5_000)
    assert.include(addToTimer(paused, T0 + 60_000, 1_000), {
      start_time: toInstant(T0 - 1_000),
      pause_time: toInstant(T0 + 5_000),
    })

    const stopped = createTimer(countUp)
    assert.deepEqual(addToTimer(stopped, T0, 1_000), stopped)
  })

  test('keeps start and pause times when redeclared', ({ assert }) => {
    const timer = startTimer(createTimer(countUp), T0)
    const redeclared = createTimer({ ...countUp, loop: true }, timer)
    assert.include(redeclared, { start_time: toInstant(T0), loop: true })
  })
})
