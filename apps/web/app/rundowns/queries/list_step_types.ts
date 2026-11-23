import StepType from '#rundowns/models/step_type'

export default class ListStepTypes {
  async handle(): Promise<StepType[]> {
    return StepType.query()
      .preload('actions', (q) => q.orderBy('delay', 'asc').orderBy('id', 'asc'))
      .orderBy('name', 'asc')
  }
}
