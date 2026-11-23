import vine from '@vinejs/vine'
import type { Infer } from '@vinejs/vine/types'

import { jsonString } from '#context/validators/rules'

import { ACTION_TYPES, CONTEXT_WRITE_OPERATIONS } from '#rundowns/enums/action_type'

// One branch per action type: each declares its `type` literal so the output is a discriminated union.
const actionTypes = vine
  .group([
    vine.group.if((data) => data.type === ACTION_TYPES.contextWrite, {
      type: vine.literal(ACTION_TYPES.contextWrite),
      config: vine.object({
        // Null for the root: the body parser turns '' into null.
        path: vine.string().trim().maxLength(1024).nullable(),
        operation: vine.enum(CONTEXT_WRITE_OPERATIONS),
        // JSON-encoded, like the context explorer's values.
        value: vine.string().use(jsonString()).optional().requiredWhen('operation', '!=', 'remove'),
      }),
    }),
    vine.group.if((data) => data.type === ACTION_TYPES.contextMutator, {
      type: vine.literal(ACTION_TYPES.contextMutator),
      config: vine.object({
        name: vine
          .string()
          .trim()
          .regex(/^[\w-]+(\/[\w-]+)*(\.m?js)?$/),
      }),
    }),
    vine.group.if((data) => data.type === ACTION_TYPES.companionButton, {
      type: vine.literal(ACTION_TYPES.companionButton),
      config: vine.object({
        companionServerId: vine
          .number()
          .withoutDecimals()
          .exists({ table: 'companion_servers', column: 'id' }),
        pageId: vine.string().trim().minLength(1).maxLength(64),
        row: vine.number().withoutDecimals().min(0).max(99),
        column: vine.number().withoutDecimals().min(0).max(99),
      }),
    }),
  ])
  .otherwise((_, field) => {
    field.report('The {{ field }} field has an unknown action type', 'action_type', field)
  })

const actionSchema = vine
  .object({
    // Milliseconds from the step start; negative fires before it. Bounded to ±24h.
    delay: vine.number().withoutDecimals().min(-86_400_000).max(86_400_000),
  })
  .merge(actionTypes)

export const actionValidator = vine.create(actionSchema)

export type ActionPayload = Infer<typeof actionSchema>
