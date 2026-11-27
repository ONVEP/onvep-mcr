import type { FontStyle } from '#graphics/enums/font_style'
import type Font from '#graphics/models/font'
import { reloadCgPages } from '#graphics/services/cg_live_reload'

export interface UpdateFontInput {
  target: Font
  family: string
  assetId: number
  weight: number
  style: FontStyle
}

export default class UpdateFont {
  async handle({ target, ...input }: UpdateFontInput): Promise<Font> {
    target.merge(input)
    await target.save()
    reloadCgPages()

    return target
  }
}
