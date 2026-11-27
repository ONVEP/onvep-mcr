import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

import ContextEngineException from '#context/exceptions/context_engine_exception'
import ContextEngineUnavailableException from '#context/exceptions/context_engine_unavailable_exception'
import TimerControl from '#context/models/timer_control'
import { ContextEngineClient } from '#context/services/context_engine_client'
import type { TimerValue } from '#context/types/engine'

/**
 * Public control page of a timer: knowing its key is the only authorization,
 * so operators can use it on a phone without an account.
 */
@inject()
export default class TimerControlsController {
  constructor(private engine: ContextEngineClient) {}

  async show({ inertia, params }: HttpContext) {
    const { key, path } = await TimerControl.findByOrFail('key', params.key)

    let value: TimerValue | null = null
    let available = true
    try {
      value = (await this.engine.getValue(path)) as TimerValue
    } catch (error) {
      // Rendering the page (with an error state) beats redirecting back in a loop.
      if (error instanceof ContextEngineUnavailableException) available = false
      else if (!(error instanceof ContextEngineException && error.status === 404)) throw error
    }

    return inertia.render('context/timer_control', {
      timer: { key, path, value },
      available,
      engineUrl: ContextEngineClient.publicUrl(),
    })
  }

  start(ctx: HttpContext) {
    return this.#command(ctx, 'start')
  }

  pause(ctx: HttpContext) {
    return this.#command(ctx, 'pause')
  }

  reset(ctx: HttpContext) {
    return this.#command(ctx, 'reset')
  }

  async #command({ params, response }: HttpContext, command: 'start' | 'pause' | 'reset') {
    const { path } = await TimerControl.findByOrFail('key', params.key)
    await this.engine.commandTimer(path, command)
    return response.redirect().back()
  }
}
