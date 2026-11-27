import { BaseTransformer } from '@adonisjs/core/transformers'

import type Font from '#graphics/models/font'

export default class FontTransformer extends BaseTransformer<Font> {
  toObject() {
    return {
      id: this.resource.id,
      family: this.resource.family,
      assetId: this.resource.assetId,
      weight: this.resource.weight,
      style: this.resource.style,
      property: this.resource.property,
    }
  }

  forList() {
    return this.toObject()
  }
}
