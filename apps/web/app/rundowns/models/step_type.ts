import { column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'

import BaseModel from '#common/models/base_model'

import Action from '#rundowns/models/action'

export default class StepType extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare name: string

  // Hex, e.g. #ef4444.
  @column()
  declare color: string

  // Templates: copied onto a step when it gets this type.
  @hasMany(() => Action)
  declare actions: HasMany<typeof Action>
}
