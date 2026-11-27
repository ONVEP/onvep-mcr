import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { ContextEngine } from '#context/services/context_engine'
import { timerAddValidator, timerSettingsValidator } from '#context/validators/context'

@inject()
export default class TimersController {
  constructor(private engine: ContextEngine) {}

  async index() {
    return this.engine.listTimers()
  }

  async update({ params, request }: HttpContext) {
    const { countdownDurations, loop, autoStop } =
      await request.validateUsing(timerSettingsValidator)
    return this.engine.declareTimer(params.path, {
      countdown_durations: countdownDurations ?? null,
      loop: loop ?? false,
      auto_stop: autoStop ?? false,
    })
  }

  async destroy({ params }: HttpContext) {
    return this.engine.removeTimer(params.path)
  }

  async start({ params }: HttpContext) {
    return this.engine.startTimer(params.path)
  }

  async pause({ params }: HttpContext) {
    return this.engine.pauseTimer(params.path)
  }

  async reset({ params }: HttpContext) {
    return this.engine.resetTimer(params.path)
  }

  async add({ params, request }: HttpContext) {
    const { milliseconds } = await request.validateUsing(timerAddValidator)
    return this.engine.addToTimer(params.path, milliseconds)
  }
}
