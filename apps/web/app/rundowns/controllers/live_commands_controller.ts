import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

import Rundown from '#rundowns/models/rundown'
import Step from '#rundowns/models/step'
import LivePolicy from '#rundowns/policies/live_policy'
import { LiveEngine } from '#rundowns/services/live_engine'
import { onAirValidator } from '#rundowns/validators/live'

@inject()
export default class LiveCommandsController {
  constructor(private engine: LiveEngine) {}

  public async onAir({ bouncer, request, response }: HttpContext) {
    await bouncer.with(LivePolicy).authorize('operate')

    const { rundownId } = await request.validateUsing(onAirValidator)

    if (rundownId === null) {
      await this.engine.release()
    } else {
      const rundown = await Rundown.findOrFail(rundownId)
      await this.engine.takeOnAir(rundown.id)
    }

    return response.redirect().toRoute('live.show')
  }

  public async next({ bouncer, response }: HttpContext) {
    await bouncer.with(LivePolicy).authorize('operate')

    await this.engine.next()

    return response.redirect().toRoute('live.show')
  }

  public async play({ bouncer, params, response }: HttpContext) {
    await bouncer.with(LivePolicy).authorize('operate')

    // Only a step of the rundown on air can be played.
    await Step.query()
      .where('id', params.id)
      .where('rundown_id', this.engine.snapshot().rundownId ?? 0)
      .firstOrFail()

    await this.engine.goTo(Number(params.id))

    return response.redirect().toRoute('live.show')
  }

  public async stop({ bouncer, response }: HttpContext) {
    await bouncer.with(LivePolicy).authorize('operate')

    await this.engine.stop()

    return response.redirect().toRoute('live.show')
  }
}
