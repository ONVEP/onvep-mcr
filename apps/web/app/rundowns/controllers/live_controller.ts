import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

import Rundown from '#rundowns/models/rundown'
import LivePolicy from '#rundowns/policies/live_policy'
import GetRundownSteps from '#rundowns/queries/get_rundown_steps'
import ListRundowns from '#rundowns/queries/list_rundowns'
import { LiveEngine } from '#rundowns/services/live_engine'
import RundownTransformer from '#rundowns/transformers/rundown_transformer'
import StepTransformer from '#rundowns/transformers/step_transformer'

@inject()
export default class LiveController {
  constructor(private engine: LiveEngine) {}

  public async handle({ bouncer, inertia }: HttpContext) {
    await bouncer.with(LivePolicy).authorize('view')

    const live = this.engine.snapshot()
    const rundown = live.rundownId === null ? null : await Rundown.find(live.rundownId)
    const steps = rundown ? await new GetRundownSteps().handle(rundown, { followPlayed: true }) : []
    const rundowns = await new ListRundowns().handle()

    return inertia.render('rundowns/live', {
      // serverNow lets the browser correct its clock against `startedAt`.
      live: { ...live, serverNow: Date.now() },
      rundown: rundown && RundownTransformer.transform(rundown).useVariant('forShow'),
      steps: StepTransformer.transform(steps).useVariant('forTimeline'),
      rundowns: RundownTransformer.transform(rundowns).useVariant('forList'),
    })
  }
}
