import { belongsTo, column, computed } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

import BaseModel from '#common/models/base_model'
import type { FontStyle } from '#graphics/enums/font_style'
import Asset from '#graphics/models/asset'

export default class Font extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  // Injected raw into the CG stylesheet: the validator restricts it to an identifier.
  @column()
  declare family: string

  @column()
  declare assetId: number

  @column()
  declare weight: number

  @column()
  declare style: FontStyle

  @belongsTo(() => Asset)
  declare asset: BelongsTo<typeof Asset>

  // Tailwind's `--font-*` namespace: the family also exists as a `font-<family>` class.
  @computed()
  get property() {
    return `--font-${this.family}`
  }
}
