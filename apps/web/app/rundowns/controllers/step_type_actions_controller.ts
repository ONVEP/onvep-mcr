import type { HttpContext } from '@adonisjs/core/http'

import CreateAction from '#rundowns/actions/create_action'
import DeleteAction from '#rundowns/actions/delete_action'
import UpdateAction from '#rundowns/actions/update_action'
import StepType from '#rundowns/models/step_type'
import RundownPolicy from '#rundowns/policies/rundown_policy'
import { actionValidator } from '#rundowns/validators/actions'

export default class StepTypeActionsController {
  public async store({ bouncer, params, request, response }: HttpContext) {
    const stepType = await StepType.findOrFail(params.step_type_id)

    await bouncer.with(RundownPolicy).authorize('manageStepTypes')

    const payload = await request.validateUsing(actionValidator)

    await new CreateAction().handle({ owner: stepType, ...payload })

    return response.redirect().toRoute('step_types.index')
  }

  public async update({ bouncer, params, request, response }: HttpContext) {
    const stepType = await StepType.findOrFail(params.step_type_id)
    const action = await stepType.related('actions').query().where('id', params.id).firstOrFail()

    await bouncer.with(RundownPolicy).authorize('manageStepTypes')

    const payload = await request.validateUsing(actionValidator)

    await new UpdateAction().handle({ target: action, ...payload })

    return response.redirect().toRoute('step_types.index')
  }

  public async destroy({ bouncer, params, response }: HttpContext) {
    const stepType = await StepType.findOrFail(params.step_type_id)
    const action = await stepType.related('actions').query().where('id', params.id).firstOrFail()

    await bouncer.with(RundownPolicy).authorize('manageStepTypes')

    await new DeleteAction().handle({ target: action })

    return response.redirect().toRoute('step_types.index')
  }
}
