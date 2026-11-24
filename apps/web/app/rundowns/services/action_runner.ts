import { inject } from '@adonisjs/core'

import { ContextEngineClient } from '#context/services/context_engine_client'

import type Action from '#rundowns/models/action'
import CompanionServer from '#rundowns/models/companion_server'
import { CompanionLive } from '#rundowns/services/companion_live'
import type { ActionDefinition } from '#rundowns/types/actions'

/** Fires one step action against its target system. */
@inject()
export class ActionRunner {
  constructor(
    private engine: ContextEngineClient,
    private companion: CompanionLive
  ) {}

  async run(action: Action) {
    const definition = { type: action.type, config: action.config } as ActionDefinition

    switch (definition.type) {
      case 'context_write': {
        const { path, operation, value } = definition.config
        if (operation === 'set') await this.engine.setValue(path ?? '', value)
        else if (operation === 'append') await this.engine.appendValue(path ?? '', value)
        else await this.engine.removeValue(path ?? '')
        return
      }
      case 'context_mutator':
        await this.engine.runMutator(definition.config.name)
        return
      case 'companion_button': {
        const { companionServerId, pageId, row, column } = definition.config
        const server = await CompanionServer.findOrFail(companionServerId)
        await this.companion.press(server, pageId, row, column)
        return
      }
    }
  }
}
