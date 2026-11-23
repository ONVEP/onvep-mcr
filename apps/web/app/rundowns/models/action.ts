import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

import BaseModel from '#common/models/base_model'

import type { ActionType } from '#rundowns/enums/action_type'
import Step from '#rundowns/models/step'
import StepType from '#rundowns/models/step_type'
import type { ActionConfig } from '#rundowns/types/actions'

// Belongs to exactly one of a step or a step type (enforced by a check constraint).
export default class Action extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare stepId: number | null

  @column()
  declare stepTypeId: number | null

  @column()
  declare type: ActionType

  // Shape depends on `type`, see ActionDefinition.
  @column({ prepare: (value: ActionConfig) => JSON.stringify(value) })
  declare config: ActionConfig

  // Milliseconds from the step start; negative fires before it.
  @column()
  declare delay: number

  @belongsTo(() => Step)
  declare step: BelongsTo<typeof Step>

  @belongsTo(() => StepType)
  declare stepType: BelongsTo<typeof StepType>
}
