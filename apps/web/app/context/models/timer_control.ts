import { randomInt } from 'node:crypto'
import { beforeCreate, column } from '@adonisjs/lucid/orm'

import BaseModel from '#common/models/base_model'

// No 0/o, 1/l/i: keys are read aloud and typed on phones.
const KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const KEY_LENGTH = 6

export function generateTimerKey() {
  return Array.from(
    { length: KEY_LENGTH },
    () => KEY_ALPHABET[randomInt(KEY_ALPHABET.length)]
  ).join('')
}

/** Public control page of a context engine timer */
export default class TimerControl extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare key: string

  @column()
  declare path: string

  @beforeCreate()
  static assignKey(control: TimerControl) {
    control.key ??= generateTimerKey()
  }
}
