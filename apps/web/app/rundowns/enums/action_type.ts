export const ACTION_TYPES = {
  contextWrite: 'context_write',
  contextMutator: 'context_mutator',
  companionButton: 'companion_button',
} as const

export type ActionType = (typeof ACTION_TYPES)[keyof typeof ACTION_TYPES]

export const CONTEXT_WRITE_OPERATIONS = ['set', 'append', 'remove'] as const

export type ContextWriteOperation = (typeof CONTEXT_WRITE_OPERATIONS)[number]
