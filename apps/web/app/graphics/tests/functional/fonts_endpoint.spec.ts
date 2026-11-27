import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { ROLES } from '#users/enums/role'
import { UserFactory } from '#users/database/factories/user'
import { AssetFactory } from '#graphics/database/factories/assets'
import { LayerFactory } from '#graphics/database/factories/layers'
import Font from '#graphics/models/font'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { ensureBaseRoles, withRole } from '#tests/helpers/rbac'

async function admin() {
  const user = await UserFactory.create()
  await withRole(user, ROLES.ADMIN)
  return user
}

const fontAsset = (name = 'inter.woff2') => AssetFactory.merge({ name }).create()

test.group('Endpoint /graphics/fonts', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  test('POST sans permission est refusé', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    const asset = await fontAsset()

    const response = await client
      .post('/graphics/fonts')
      .withCsrfToken()
      .json({ family: 'Inter', assetId: asset.id, weight: 400, style: 'normal' })
      .loginAs(user)
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.isNull(await Font.findBy('family', 'Inter'))
  })

  test('POST crée une police, listée sur la page CSS', async ({ client, assert }) => {
    const user = await admin()
    const asset = await fontAsset()

    const response = await client
      .post('/graphics/fonts')
      .withCsrfToken()
      .json({ family: 'Inter', assetId: asset.id, weight: 700, style: 'italic' })
      .loginAs(user)
      .redirects(0)
    response.assertStatus(302)

    const page = await client.get('/graphics/css-variables').loginAs(user).withInertia()
    const font = page.inertiaProps.fonts.find((f: { family: string }) => f.family === 'Inter')
    assert.include(font, {
      assetId: asset.id,
      weight: 700,
      style: 'italic',
      property: '--font-Inter',
    })
    assert.include(
      page.inertiaProps.fontAssets.map((a: { id: number }) => a.id),
      asset.id
    )
  })

  test('POST refuse un fichier qui n’est pas une police', async ({ client, assert }) => {
    const asset = await AssetFactory.merge({ name: 'logo.png' }).create()

    await client
      .post('/graphics/fonts')
      .withCsrfToken()
      .json({ family: 'Logo', assetId: asset.id, weight: 400, style: 'normal' })
      .loginAs(await admin())
      .redirects(0)

    assert.isNull(await Font.findBy('family', 'Logo'))
  })

  test('POST refuse un nom qui sortirait de la déclaration', async ({ client, assert }) => {
    const asset = await fontAsset()

    for (const family of ["a'; } body { display: none", '</style>', '1abc']) {
      await client
        .post('/graphics/fonts')
        .withCsrfToken()
        .json({ family, assetId: asset.id, weight: 400, style: 'normal' })
        .loginAs(await admin())
        .redirects(0)
    }

    assert.lengthOf(await Font.query().where('asset_id', asset.id), 0)
  })

  test('POST accepte plusieurs graisses d’une famille, mais pas deux fois la même', async ({
    client,
    assert,
  }) => {
    const user = await admin()
    const regular = await fontAsset('inter-regular.woff2')
    const bold = await fontAsset('inter-bold.woff2')

    for (const [asset, weight] of [
      [regular, 400],
      [bold, 700],
      [bold, 700],
    ] as const) {
      await client
        .post('/graphics/fonts')
        .withCsrfToken()
        .json({ family: 'Inter', assetId: asset.id, weight, style: 'normal' })
        .loginAs(user)
        .redirects(0)
    }

    assert.lengthOf(await Font.query().where('family', 'Inter'), 2)
  })

  test('PUT modifie une police', async ({ client, assert }) => {
    const asset = await fontAsset()
    const font = await Font.create({
      family: 'Old',
      assetId: asset.id,
      weight: 400,
      style: 'normal',
    })

    const response = await client
      .put(`/graphics/fonts/${font.id}`)
      .withCsrfToken()
      .json({ family: 'New', assetId: asset.id, weight: 400, style: 'normal' })
      .loginAs(await admin())
      .redirects(0)

    response.assertStatus(302)
    await font.refresh()
    assert.equal(font.family, 'New')
  })

  test('DELETE supprime une police', async ({ client, assert }) => {
    const asset = await fontAsset()
    const font = await Font.create({
      family: 'Gone',
      assetId: asset.id,
      weight: 400,
      style: 'normal',
    })

    const response = await client
      .delete(`/graphics/fonts/${font.id}`)
      .withCsrfToken()
      .loginAs(await admin())
      .redirects(0)

    response.assertStatus(302)
    assert.isNull(await Font.find(font.id))
  })

  test('supprimer le fichier supprime la police', async ({ assert }) => {
    const asset = await fontAsset()
    const font = await Font.create({
      family: 'Inter',
      assetId: asset.id,
      weight: 400,
      style: 'normal',
    })

    await asset.delete()

    assert.isNull(await Font.find(font.id))
  })

  test('les pages CG déclarent la police et sa classe Tailwind', async ({ client, assert }) => {
    const asset = await fontAsset()
    await Font.create({ family: 'Inter', assetId: asset.id, weight: 700, style: 'italic' })
    await LayerFactory.merge({ slug: 'titled' }).create()

    const response = await client.get('/cg/layer/titled')
    const html = response.text()

    assert.match(
      html,
      /@font-face \{\s*font-family: 'Inter';\s*src: url\('\/cg\/files\/inter\.woff2'\);\s*font-weight: 700;\s*font-style: italic;/
    )
    assert.match(html, /@theme \{\s*--font-Inter: 'Inter';\s*\}/)
  })
})
