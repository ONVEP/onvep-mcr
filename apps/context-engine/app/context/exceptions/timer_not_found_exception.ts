import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class TimerNotFoundException extends Exception {
  static status = 404
  static code = 'E_TIMER_NOT_FOUND'

  constructor(public path: string) {
    super(`No timer is declared at path "${path}"`)
  }

  async handle(error: this, { response }: HttpContext) {
    response
      .status(error.status)
      .send({ code: error.code, message: error.message, path: error.path })
  }
}
