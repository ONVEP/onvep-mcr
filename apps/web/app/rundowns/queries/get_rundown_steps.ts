import type Rundown from '#rundowns/models/rundown'
import Step from '#rundowns/models/step'
import { plannedPlayTimes } from '#rundowns/services/planned_play_times'

/**
 * Steps of a rundown in play order, each carrying its computed
 * `$extras.plannedPlayTime` (HH:MM:SS) for StepTransformer.forTimeline.
 * Live passes `followPlayed` so the timing follows what was actually played.
 */
export default class GetRundownSteps {
  async handle(rundown: Rundown, { followPlayed = false } = {}): Promise<Step[]> {
    const steps = await Step.query()
      .where('rundown_id', rundown.id)
      .preload('stepType')
      .preload('actions', (q) => q.orderBy('delay', 'asc').orderBy('id', 'asc'))
      .orderBy('order', 'asc')
      .orderBy('id', 'asc')

    const times = plannedPlayTimes(rundown.startTime, steps, { followPlayed })
    steps.forEach((step, index) => {
      step.$extras.plannedPlayTime = times[index]
    })

    return steps
  }
}
