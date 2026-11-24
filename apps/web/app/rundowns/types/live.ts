import type { ActionType } from '#rundowns/enums/action_type'

export const LIVE_CHANNEL = 'live'

// The step up next waits for its hard time (`waitUntil`) to start on its own.
export type HardStart = {
  stepId: number
  // Epoch ms, by the server clock.
  at: number
  armedAt: number
}

export type LiveState = {
  seq: number
  rundownId: number | null
  rundownName: string | null
  // Null between steps: before the first one, after a stop, at the end.
  currentStepId: number | null
  // Last step that was playing; `next` resumes after it once stopped.
  lastStepId: number | null
  // Step a jump landed on while stopped: `next` plays it.
  cuedStepId: number | null
  // Epoch ms the current step started at, by the server clock.
  startedAt: number | null
  hardStart: HardStart | null
}

export type LiveEvent =
  | { type: 'state'; state: LiveState }
  | { type: 'action_failed'; stepTitle: string; actionType: ActionType; error: string }
