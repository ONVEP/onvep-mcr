import { DateTime, Duration } from 'luxon'
import type { JsonObject, JsonValue } from '#context/lib/path'
import { isPlainObject } from '#context/lib/path'

export type TimerState = 'running' | 'paused' | 'stopped'

export type TimerSettings = {
  countdown_durations: string[] | null
  loop: boolean
  auto_stop: boolean
}

export const TIMER_SCHEMA: JsonObject = {
  type: 'object',
  properties: {
    start_time: { type: ['string', 'null'], format: 'date-time' },
    pause_time: { type: ['string', 'null'], format: 'date-time' },
    countdown_durations: {
      type: ['array', 'null'],
      items: { type: 'string', format: 'duration' },
    },
    loop: { type: 'boolean' },
    auto_stop: { type: 'boolean' },
    time_text: { type: 'string' },
    state: { enum: ['running', 'paused', 'stopped'] },
  },
  required: [
    'start_time',
    'pause_time',
    'countdown_durations',
    'loop',
    'auto_stop',
    'time_text',
    'state',
  ],
  additionalProperties: false,
}

/** null stays null, an unparsable value gives undefined (left for the validator to report) */
function parseInstant(value: JsonValue | undefined): number | null | undefined {
  if (value === null) return null
  if (typeof value !== 'string') return undefined
  const instant = DateTime.fromISO(value, { setZone: true })
  return instant.isValid ? instant.toMillis() : undefined
}

function parseDurations(value: JsonValue | undefined): number[] | null | undefined {
  if (value === null) return null
  if (!Array.isArray(value)) return undefined
  const durations = value.map((item) => {
    if (typeof item !== 'string') return Number.NaN
    const duration = Duration.fromISO(item)
    return duration.isValid ? duration.toMillis() : Number.NaN
  })
  return durations.every((duration) => duration >= 0) ? durations : undefined
}

export function toInstant(millis: number) {
  return new Date(millis).toISOString()
}

function formatSeconds(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * What the timer shows after `elapsed` ms, and in how many ms that text
 * changes. Countdowns round up, so a 5 min countdown shows 5:00 during its
 * first second and reaches 0:00 exactly when it ends.
 */
export function display(
  elapsed: number,
  durations: number[] | null,
  loop: boolean
): { text: string; nextChange: number } {
  if (elapsed < 0) return { text: display(0, durations, loop).text, nextChange: -elapsed }

  const total = durations?.reduce((sum, duration) => sum + duration, 0) ?? 0
  let time = elapsed
  if (loop && total > 0) time = elapsed % total

  let segmentEnd = 0
  for (const duration of durations ?? []) {
    segmentEnd += duration
    if (time >= segmentEnd) continue
    const remaining = segmentEnd - time
    const shown = Math.ceil(remaining / 1000)
    return { text: formatSeconds(shown), nextChange: remaining - (shown - 1) * 1000 }
  }

  const over = time - total
  return { text: formatSeconds(Math.floor(over / 1000)), nextChange: 1000 - (over % 1000) }
}

type ParsedTimer = {
  start: number | null
  pause: number | null
  durations: number[] | null
  loop: boolean
  autoStop: boolean
}

function parseTimer(value: JsonValue | undefined): ParsedTimer | undefined {
  if (!isPlainObject(value)) return undefined
  const start = parseInstant(value.start_time)
  const pause = parseInstant(value.pause_time)
  const durations = parseDurations(value.countdown_durations)
  if (start === undefined || pause === undefined || durations === undefined) return undefined
  return {
    start,
    // Without a start there is nothing to pause.
    pause: start === null ? null : pause,
    durations: durations?.length ? durations : null,
    loop: value.loop === true,
    autoStop: value.auto_stop === true,
  }
}

/**
 * Derives `state` and `time_text` from the other fields at `now`, and
 * freezes a finished auto-stop countdown at its end. A malformed value is
 * returned as-is: the timer validator reports it.
 */
export function refreshTimer(value: JsonValue | undefined, now: number): JsonValue | undefined {
  const timer = parseTimer(value)
  if (!timer) return value
  const { start, durations, loop, autoStop } = timer
  let { pause } = timer

  if (start !== null && pause === null && autoStop && !loop && durations) {
    const end = start + durations.reduce((sum, duration) => sum + duration, 0)
    if (now >= end) pause = end
  }

  const state: TimerState = start === null ? 'stopped' : pause === null ? 'running' : 'paused'
  const elapsed = start === null ? 0 : (pause ?? now) - start
  return {
    ...(value as JsonObject),
    pause_time: pause === null ? null : toInstant(pause),
    time_text: display(elapsed, durations, loop).text,
    state,
  }
}

/** Ms until the text of a running timer changes; null when it can't change by itself. */
export function nextChangeIn(value: JsonValue | undefined, now: number): number | null {
  const timer = parseTimer(value)
  if (!timer || timer.start === null || timer.pause !== null) return null
  return display(now - timer.start, timer.durations, timer.loop).nextChange
}

export function createTimer(settings: TimerSettings, previous?: JsonValue): JsonObject {
  const kept = isPlainObject(previous) ? previous : {}
  return {
    start_time: kept.start_time ?? null,
    pause_time: kept.pause_time ?? null,
    ...settings,
    time_text: '',
    state: 'stopped',
  }
}

/** Stopped → running from now; paused → running again, shifted by the time spent paused. */
export function startTimer(value: JsonObject, now: number) {
  const timer = parseTimer(value)
  if (!timer) return value
  if (timer.start === null) return { ...value, start_time: toInstant(now), pause_time: null }
  if (timer.pause === null) return value
  return { ...value, start_time: toInstant(timer.start + now - timer.pause), pause_time: null }
}

export function pauseTimer(value: JsonObject, now: number) {
  const timer = parseTimer(value)
  if (!timer || timer.start === null || timer.pause !== null) return value
  return { ...value, pause_time: toInstant(now) }
}

/**
 * Moves the timer forward by `milliseconds` of elapsed time (backward when
 * negative), never before its start. A stopped timer has nothing to move.
 */
export function addToTimer(value: JsonObject, now: number, milliseconds: number) {
  const timer = parseTimer(value)
  if (!timer || timer.start === null) return value
  const start = Math.min(timer.start - milliseconds, timer.pause ?? now)
  return { ...value, start_time: toInstant(start) }
}

export function resetTimer(value: JsonObject) {
  return { ...value, start_time: null, pause_time: null }
}
