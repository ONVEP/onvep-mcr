import vine from '@vinejs/vine'

import { FONT_STYLES, FONT_WEIGHTS } from '#graphics/enums/font_style'
import Asset from '#graphics/models/asset'
import Font from '#graphics/models/font'

export const FONT_EXTNAMES = ['woff', 'woff2', 'ttf', 'otf']

// One row per face: family + weight + style is unique.
const family = () =>
  vine
    .string()
    .trim()
    .maxLength(64)
    // Injected raw into the CG stylesheet and used as a Tailwind class suffix.
    .regex(/^[a-zA-Z][\w-]*$/)
    .unique(async (_, value, field) => {
      const query = Font.query()
        .where('family', value)
        .where('weight', field.parent.weight)
        .where('style', field.parent.style)
      if (field.meta.fontId) query.whereNot('id', field.meta.fontId)
      return !(await query.first())
    })

const fields = {
  assetId: vine
    .number()
    .withoutDecimals()
    .exists(async (_, value) => {
      const asset = await Asset.find(value)
      return !!asset && FONT_EXTNAMES.some((ext) => asset.name.endsWith(`.${ext}`))
    }),
  weight: vine.enum(FONT_WEIGHTS),
  style: vine.enum(FONT_STYLES),
}

export const createFontValidator = vine.create({ family: family(), ...fields })

export const editFontValidator = vine
  .withMetaData<{ fontId: number }>()
  .create({ family: family(), ...fields })
