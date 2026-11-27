import type { HttpContext } from '@adonisjs/core/http'

import CreateFont from '#graphics/actions/create_font'
import DeleteFont from '#graphics/actions/delete_font'
import UpdateFont from '#graphics/actions/update_font'
import Font from '#graphics/models/font'
import LayerPolicy from '#graphics/policies/layer_policy'
import { createFontValidator, editFontValidator } from '#graphics/validators/fonts'

// Listed on the custom CSS page (css_variables.index).
export default class FontsController {
  public async store({ bouncer, request, response }: HttpContext) {
    await bouncer.with(LayerPolicy).authorize('manage')

    const payload = await request.validateUsing(createFontValidator)

    await new CreateFont().handle(payload)

    return response.redirect().toRoute('css_variables.index')
  }

  public async update({ bouncer, params, request, response }: HttpContext) {
    const font = await Font.findOrFail(params.id)

    await bouncer.with(LayerPolicy).authorize('manage')

    const payload = await request.validateUsing(editFontValidator, {
      meta: { fontId: font.id },
    })

    await new UpdateFont().handle({ target: font, ...payload })

    return response.redirect().toRoute('css_variables.index')
  }

  public async destroy({ bouncer, params, response }: HttpContext) {
    const font = await Font.findOrFail(params.id)

    await bouncer.with(LayerPolicy).authorize('manage')

    await new DeleteFont().handle({ target: font })

    return response.redirect().toRoute('css_variables.index')
  }
}
