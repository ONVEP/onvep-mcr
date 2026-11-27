import type Font from '#graphics/models/font'
import { reloadCgPages } from '#graphics/services/cg_live_reload'

export interface DeleteFontInput {
  target: Font
}

export default class DeleteFont {
  async handle(input: DeleteFontInput): Promise<void> {
    await input.target.delete()
    reloadCgPages()
  }
}
