import type { HttpContext } from '@adonisjs/core/http'

import CreateAction from '#rundowns/actions/create_action'
import DeleteAction from '#rundowns/actions/delete_action'
import UpdateAction from '#rundowns/actions/update_action'
import Rundown from '#rundowns/models/rundown'
import RundownPolicy from '#rundowns/policies/rundown_policy'
import { actionValidator } from '#rundowns/validators/actions'

export default class StepActionsController {
  public async store({ bouncer, params, request, response }: HttpContext) {
    const rundown = await Rundown.findOrFail(params.rundown_id)
    const step = await rundown.related('steps').query().where('id', params.step_id).firstOrFail()

    await bouncer.with(RundownPolicy).authorize('manage')

    const payload = await request.validateUsing(actionValidator)

    await new CreateAction().handle({ owner: step, ...payload })

    return response.redirect().toRoute('rundowns.show', { id: rundown.id })
  }

  public async update({ bouncer, params, request, response }: HttpContext) {
    const rundown = await Rundown.findOrFail(params.rundown_id)
    const step = await rundown.related('steps').query().where('id', params.step_id).firstOrFail()
    const action = await step.related('actions').query().where('id', params.id).firstOrFail()

    await bouncer.with(RundownPolicy).authorize('manage')

    const payload = await request.validateUsing(actionValidator)

    await new UpdateAction().handle({ target: action, ...payload })

    return response.redirect().toRoute('rundowns.show', { id: rundown.id })
  }

  public async destroy({ bouncer, params, response }: HttpContext) {
    const rundown = await Rundown.findOrFail(params.rundown_id)
    const step = await rundown.related('steps').query().where('id', params.step_id).firstOrFail()
    const action = await step.related('actions').query().where('id', params.id).firstOrFail()

    await bouncer.with(RundownPolicy).authorize('manage')

    await new DeleteAction().handle({ target: action })

    return response.redirect().toRoute('rundowns.show', { id: rundown.id })
  }
}
