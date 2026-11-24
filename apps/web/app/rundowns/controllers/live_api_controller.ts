import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

import LivePolicy from '#rundowns/policies/live_policy'
import { LiveEngine } from '#rundowns/services/live_engine'

/**
 * Remote control of the on-air rundown (Companion, Stream Deck…), behind basic auth.
 * Answers in JSON whatever the Accept header: such clients rarely send one, and the app
 * handler would otherwise redirect a refused request.
 */
@inject()
export default class LiveApiController {
  constructor(private engine: LiveEngine) {}

  public async next(ctx: HttpContext) {
    return this.#command(ctx, () => this.engine.next())
  }

  public async stop(ctx: HttpContext) {
    return this.#command(ctx, () => this.engine.stop())
  }

  async #command(
    { bouncer, response }: HttpContext,
    command: () => ReturnType<LiveEngine['next']>
  ) {
    if (await bouncer.with(LivePolicy).denies('operate')) {
      return response.forbidden({ error: 'Not allowed to operate the live' })
    }
    if (this.engine.snapshot().rundownId === null) {
      return response.conflict({ error: 'No rundown on air' })
    }

    return { state: await command() }
  }
}
