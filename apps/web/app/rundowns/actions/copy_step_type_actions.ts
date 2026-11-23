import Action from '#rundowns/models/action'
import type Step from '#rundowns/models/step'

export interface CopyStepTypeActionsInput {
  step: Step
  stepTypeId: number
}

/**
 * Step type actions are templates: a step gets a copy of them when it is created
 * or changes type, appended to the actions it already has.
 */
export default class CopyStepTypeActions {
  async handle(input: CopyStepTypeActionsInput): Promise<void> {
    const templates = await Action.query({ client: input.step.$trx })
      .where('step_type_id', input.stepTypeId)
      .orderBy('delay', 'asc')
      .orderBy('id', 'asc')
    if (templates.length === 0) return

    await input.step.related('actions').createMany(
      templates.map((template) => ({
        type: template.type,
        config: template.config,
        delay: template.delay,
      }))
    )
  }
}
