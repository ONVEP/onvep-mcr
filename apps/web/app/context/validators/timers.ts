import vine from '@vinejs/vine'

// ISO 8601 durations, built by the UI; the engine checks their exact format.
const settings = {
  countdownDurations: vine.array(vine.string().trim().maxLength(32)).maxLength(50).nullable(),
  loop: vine.boolean(),
  autoStop: vine.boolean(),
}

export const createTimerValidator = vine.create({
  path: vine.string().trim().minLength(1).maxLength(255),
  ...settings,
})

export const updateTimerValidator = vine.create(settings)
