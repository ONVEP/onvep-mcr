import { Duration } from 'luxon'

const CLOCK = /^(\d{1,3})(?::([0-5]?\d))?$/

/** ISO 8601 duration (as stored by the engine) → "m:ss" */
export function isoToClock(iso: string) {
  const duration = Duration.fromISO(iso)
  if (!duration.isValid) return iso
  const seconds = Math.round(duration.as('seconds'))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** "m:ss", or just minutes → ISO 8601 duration; null when unreadable or zero */
export function clockToIso(clock: string) {
  const match = CLOCK.exec(clock.trim())
  if (!match) return null
  const seconds = Number(match[1]) * 60 + Number(match[2] ?? 0)
  if (seconds === 0) return null
  return Duration.fromObject({ seconds }).rescale().toISO()
}
