import db from '@adonisjs/lucid/services/db'

import CopyStepTypeActions from '#rundowns/actions/copy_step_type_actions'
import type Step from '#rundowns/models/step'

export interface UpdateStepInput {
  target: Step
  title: string
  stepTypeId: number
  plannedDuration: number
  playedTime?: string | null
  waitUntil?: string | null
  autoNext: boolean
  replaceActions?: boolean
}

export default class UpdateStep {
  async handle(input: UpdateStepInput): Promise<Step> {
    await db.transaction(async (trx) => {
      const step = input.target.useTransaction(trx)
      const typeChanged = step.stepTypeId !== input.stepTypeId

      step.merge({
        title: input.title,
        stepTypeId: input.stepTypeId,
        plannedDuration: input.plannedDuration,
        playedTime: input.playedTime ?? null,
        waitUntil: input.waitUntil ?? null,
        autoNext: input.autoNext,
      })
      await step.save()

      if (typeChanged) {
        if (input.replaceActions) await step.related('actions').query().delete()
        await new CopyStepTypeActions().handle({ step, stepTypeId: input.stepTypeId })
      }
    })

    return input.target
  }
}
