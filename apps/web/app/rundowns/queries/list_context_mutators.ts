import ContextEngineException from '#context/exceptions/context_engine_exception'
import ContextEngineUnavailableException from '#context/exceptions/context_engine_unavailable_exception'
import type { ContextEngineClient } from '#context/services/context_engine_client'

import type { MutatorOption } from '#rundowns/types/actions'

/** Mutators of the context engine; null when the engine can't list them. */
export default class ListContextMutators {
  constructor(private engine: ContextEngineClient) {}

  async handle(): Promise<MutatorOption[] | null> {
    try {
      const mutators = await this.engine.listMutators()
      return mutators
        .map(({ name, enabled }) => ({ name, enabled }))
        .sort((a, b) => a.name.localeCompare(b.name))
    } catch (error) {
      if (
        error instanceof ContextEngineUnavailableException ||
        error instanceof ContextEngineException
      )
        return null
      throw error
    }
  }
}
