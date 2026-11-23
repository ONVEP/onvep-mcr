import type { JsonValue } from '#context/types/engine'

import Action from '#rundowns/models/action'
import Step from '#rundowns/models/step'
import type StepType from '#rundowns/models/step_type'
import type { ActionDefinition } from '#rundowns/types/actions'
import type { ActionPayload } from '#rundowns/validators/actions'

export type CreateActionInput = ActionPayload & { owner: Step | StepType }

// Context values travel JSON-encoded in the request; store them decoded.
export function toActionDefinition(payload: ActionPayload): ActionDefinition {
  if (payload.type === 'context_write') {
    const { path, operation, value } = payload.config
    return {
      type: payload.type,
      config: {
        path,
        operation,
        value:
          operation === 'remove' || value === undefined ? null : (JSON.parse(value) as JsonValue),
      },
    }
  }
  return { type: payload.type, config: payload.config } as ActionDefinition
}

export default class CreateAction {
  async handle({ owner, ...payload }: CreateActionInput): Promise<Action> {
    return Action.create({
      ...(owner instanceof Step ? { stepId: owner.id } : { stepTypeId: owner.id }),
      ...toActionDefinition(payload),
      delay: payload.delay,
    })
  }
}
