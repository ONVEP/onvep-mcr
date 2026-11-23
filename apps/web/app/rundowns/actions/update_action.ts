import { toActionDefinition } from '#rundowns/actions/create_action'
import type Action from '#rundowns/models/action'
import type { ActionPayload } from '#rundowns/validators/actions'

export type UpdateActionInput = ActionPayload & { target: Action }

export default class UpdateAction {
  async handle({ target, ...payload }: UpdateActionInput): Promise<Action> {
    target.merge({ ...toActionDefinition(payload), delay: payload.delay })
    await target.save()

    return target
  }
}
