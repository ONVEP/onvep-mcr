import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'

export default class ContextTimer extends BaseModel {
  static table = 'context_timers'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare path: string

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
