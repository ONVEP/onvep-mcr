import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

import SyncTimerControls from '#context/actions/sync_timer_controls'
import ContextEngineException from '#context/exceptions/context_engine_exception'
import ContextEngineUnavailableException from '#context/exceptions/context_engine_unavailable_exception'
import TimerControl from '#context/models/timer_control'
import ContextPolicy from '#context/policies/context_policy'
import { ContextEngineClient } from '#context/services/context_engine_client'
import { createTimerValidator, updateTimerValidator } from '#context/validators/timers'

@inject()
export default class TimersController {
  constructor(private engine: ContextEngineClient) {}

  async index({ bouncer, inertia }: HttpContext) {
    await bouncer.with(ContextPolicy).authorize('edit')

    let timers = null
    try {
      timers = await new SyncTimerControls().handle({ timers: await this.engine.listTimers() })
    } catch (error) {
      // Rendering the page (with an error state) beats redirecting back in a loop.
      if (!(error instanceof ContextEngineUnavailableException)) throw error
    }

    return inertia.render('context/timers', {
      timers,
      engineUrl: ContextEngineClient.publicUrl(),
    })
  }

  async store({ bouncer, request, response }: HttpContext) {
    await bouncer.with(ContextPolicy).authorize('edit')

    const { path, ...settings } = await request.validateUsing(createTimerValidator)
    await this.engine.declareTimer(path, settings)
    await TimerControl.firstOrCreate({ path })

    return response.redirect().toRoute('context.timers.index')
  }

  async update({ bouncer, params, request, response }: HttpContext) {
    await bouncer.with(ContextPolicy).authorize('edit')

    const control = await TimerControl.findByOrFail('key', params.key)
    const settings = await request.validateUsing(updateTimerValidator)
    await this.engine.declareTimer(control.path, settings)

    return response.redirect().toRoute('context.timers.index')
  }

  async destroy({ bouncer, params, response }: HttpContext) {
    await bouncer.with(ContextPolicy).authorize('edit')

    const control = await TimerControl.findByOrFail('key', params.key)
    try {
      await this.engine.deleteTimer(control.path)
    } catch (error) {
      // Already deleted from Companion or Node-RED: only the page is left.
      if (!(error instanceof ContextEngineException && error.status === 404)) throw error
    }
    await control.delete()

    return response.redirect().toRoute('context.timers.index')
  }
}
