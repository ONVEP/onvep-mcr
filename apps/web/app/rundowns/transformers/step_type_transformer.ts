import { BaseTransformer } from '@adonisjs/core/transformers'

import type StepType from '#rundowns/models/step_type'
import ActionTransformer from '#rundowns/transformers/action_transformer'

export default class StepTypeTransformer extends BaseTransformer<StepType> {
  toObject() {
    return {
      id: this.resource.id,
      name: this.resource.name,
      color: this.resource.color,
    }
  }

  forOption() {
    return this.toObject()
  }

  // Expects the step type to come from ListStepTypes (actions preloaded).
  forList() {
    return {
      ...this.toObject(),
      actions: ActionTransformer.transform(this.resource.actions),
    }
  }
}
