import type { HttpContext } from '@adonisjs/core/http'

import TimerControl, { generateTimerKey } from '#context/models/timer_control'
import ContextPolicy from '#context/policies/context_policy'

export default class TimerKeysController {
  /** New link for the control page: whoever had the old one loses control. */
  async update({ bouncer, params, response }: HttpContext) {
    await bouncer.with(ContextPolicy).authorize('edit')

    const control = await TimerControl.findByOrFail('key', params.key)
    control.key = generateTimerKey()
    await control.save()

    return response.redirect().toRoute('context.timers.index')
  }
}
