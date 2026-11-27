import Asset from '#graphics/models/asset'
import { FONT_EXTNAMES } from '#graphics/validators/fonts'

/** Assets a font face can point to. */
export default class ListFontAssets {
  async handle(): Promise<Asset[]> {
    return Asset.query()
      .where((query) => {
        for (const ext of FONT_EXTNAMES) query.orWhereILike('name', `%.${ext}`)
      })
      .orderBy('name', 'asc')
  }
}
