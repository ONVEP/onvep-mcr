import vine from '@vinejs/vine'

// Null takes the current rundown off air.
export const onAirValidator = vine.create({
  rundownId: vine.number().withoutDecimals().positive().nullable(),
})
