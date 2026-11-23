import { BaseTransformer } from '@adonisjs/core/transformers'

import type Action from '#rundowns/models/action'
import type { ActionDefinition } from '#rundowns/types/actions'

export default class ActionTransformer extends BaseTransformer<Action> {
  toObject() {
    return {
      id: this.resource.id,
      delay: this.resource.delay,
      ...({ type: this.resource.type, config: this.resource.config } as ActionDefinition),
    }
  }
}
