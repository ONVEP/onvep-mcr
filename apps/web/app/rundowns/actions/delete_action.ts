import type Action from '#rundowns/models/action'

export interface DeleteActionInput {
  target: Action
}

export default class DeleteAction {
  async handle(input: DeleteActionInput): Promise<void> {
    await input.target.delete()
  }
}
