import type { ApplicationService } from '@adonisjs/core/types'

import { LiveEngine } from '#rundowns/services/live_engine'
import { LIVE_CHANNEL } from '#rundowns/types/live'

/**
 * Owns the app-wide live engine: one instance, so the on-air rundown and its timers are
 * shared by the UI, the API and autonext. Services are resolved in the factory, not
 * imported: their modules wait for the app to boot, which would deadlock `register`.
 */
export default class LiveProvider {
  #engine: LiveEngine | null = null

  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(LiveEngine, async (resolver) => {
      const { ActionRunner } = await import('#rundowns/services/action_runner')
      const transmit = await resolver.make('transmit')
      const logger = await resolver.make('logger')

      this.#engine = new LiveEngine(
        await resolver.make(ActionRunner),
        (event) =>
          transmit.broadcast(
            LIVE_CHANNEL,
            event as unknown as Parameters<typeof transmit.broadcast>[1]
          ),
        logger
      )
      return this.#engine
    })
  }

  async shutdown() {
    this.#engine?.dispose()
  }
}
