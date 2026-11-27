import type { FontStyle } from '#graphics/enums/font_style'
import Font from '#graphics/models/font'
import { reloadCgPages } from '#graphics/services/cg_live_reload'

export interface CreateFontInput {
  family: string
  assetId: number
  weight: number
  style: FontStyle
}

export default class CreateFont {
  async handle(input: CreateFontInput): Promise<Font> {
    const font = await Font.create(input)
    reloadCgPages()

    return font
  }
}
