import type { JsonValue } from '#context/types/engine'

import type { ContextWriteOperation } from '#rundowns/enums/action_type'

// Adding an action type: extend ACTION_TYPES, this union, the validator group,
// the UI config fields and the i18n labels.
export type ActionDefinition =
  | {
      type: 'context_write'
      // Null for the root of the context tree.
      config: { path: string | null; operation: ContextWriteOperation; value: JsonValue }
    }
  | { type: 'context_mutator'; config: { name: string } }
  | {
      type: 'companion_button'
      // Companion page id (stable), not its page number.
      config: { companionServerId: number; pageId: string; row: number; column: number }
    }

export type ActionConfig = ActionDefinition['config']

// A mutator an action can run, as listed in the action editor.
export type MutatorOption = { name: string; enabled: boolean }
