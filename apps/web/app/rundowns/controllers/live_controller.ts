import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

import SyncTimerControls from '#context/actions/sync_timer_controls'
import ContextEngineUnavailableException from '#context/exceptions/context_engine_unavailable_exception'
import { ContextEngineClient } from '#context/services/context_engine_client'
import Rundown from '#rundowns/models/rundown'
import LivePolicy from '#rundowns/policies/live_policy'
import GetRundownSteps from '#rundowns/queries/get_rundown_steps'
import ListRundowns from '#rundowns/queries/list_rundowns'
import { LiveEngine } from '#rundowns/services/live_engine'
import RundownTransformer from '#rundowns/transformers/rundown_transformer'
import StepTransformer from '#rundowns/transformers/step_transformer'

@inject()
export default class LiveController {
  constructor(
    private engine: LiveEngine,
    private contextEngine: ContextEngineClient
  ) {}

  public async handle({ bouncer, inertia }: HttpContext) {
    await bouncer.with(LivePolicy).authorize('view')

    const live = this.engine.snapshot()
    const rundown = live.rundownId === null ? null : await Rundown.find(live.rundownId)
    const steps = rundown ? await new GetRundownSteps().handle(rundown, { followPlayed: true }) : []
    const rundowns = await new ListRundowns().handle()

    let timers = null
    try {
      timers = await new SyncTimerControls().handle({
        timers: await this.contextEngine.listTimers(),
      })
    } catch (error) {
      // The rundown must stay operable without the context engine.
      if (!(error instanceof ContextEngineUnavailableException)) throw error
    }

    return inertia.render('rundowns/live', {
      // serverNow lets the browser correct its clock against `startedAt`.
      live: { ...live, serverNow: Date.now() },
      rundown: rundown && RundownTransformer.transform(rundown).useVariant('forShow'),
      steps: StepTransformer.transform(steps).useVariant('forTimeline'),
      rundowns: RundownTransformer.transform(rundowns).useVariant('forList'),
      timers,
      engineUrl: ContextEngineClient.publicUrl(),
    })
  }
}
