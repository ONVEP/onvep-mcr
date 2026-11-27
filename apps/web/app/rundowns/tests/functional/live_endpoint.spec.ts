import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { UserFactory } from '#users/database/factories/user'
import { PERMISSIONS } from '#users/enums/permission'
import { RundownFactory } from '#rundowns/database/factories/rundowns'
import { LiveEngine } from '#rundowns/services/live_engine'
import { fakeContextEngine, type FakeContextEngine } from '#tests/helpers/context_engine'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { ensureBaseRoles, withPermissions } from '#tests/helpers/rbac'

const PASSWORD = 'secret-password'

async function viewer() {
  const user = await UserFactory.merge({ password: PASSWORD }).create()
  await withPermissions(user, 'live_viewer', [PERMISSIONS.liveView])
  return user
}

async function operator() {
  const user = await UserFactory.merge({ password: PASSWORD }).create()
  await withPermissions(user, 'live_operator', [PERMISSIONS.liveView, PERMISSIONS.liveOperate])
  return user
}

test.group('Endpoint /live', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  let engine: LiveEngine
  group.each.setup(() => {
    engine = new LiveEngine({ run: async () => {} }, () => {}, logger)
    app.container.swap(LiveEngine, () => engine)
    return () => {
      engine.dispose()
      app.container.restore(LiveEngine)
    }
  })

  let contextEngine: FakeContextEngine
  group.each.setup(() => {
    const { fake, restore } = fakeContextEngine()
    contextEngine = fake
    return restore
  })

  test('GET affiche la conduite à l’antenne', async ({ client, assert }) => {
    const rundown = await RundownFactory.with('steps', 2).create()
    await engine.takeOnAir(rundown.id)

    const response = await client
      .get('/live')
      .loginAs(await viewer())
      .withInertia()

    response.assertStatus(200)
    const props = response.inertiaProps as {
      live: { rundownId: number; serverNow: number }
      rundown: { id: number }
      steps: unknown[]
    }
    assert.equal(props.live.rundownId, rundown.id)
    assert.isNumber(props.live.serverNow)
    assert.equal(props.rundown.id, rundown.id)
    assert.lengthOf(props.steps, 2)
  })

  test('GET liste les timers avec leur clé de contrôle', async ({ client, assert }) => {
    contextEngine.timers = [{ path: 'clocks.main' }]

    const response = await client
      .get('/live')
      .loginAs(await viewer())
      .withInertia()

    const [timer] = response.inertiaProps.timers
    assert.equal(timer.path, 'clocks.main')
    assert.match(timer.key, /^[a-z2-9]{6}$/)
  })

  test('GET reste disponible sans le moteur de contexte', async ({ client }) => {
    contextEngine.goOffline()

    const response = await client
      .get('/live')
      .loginAs(await viewer())
      .withInertia()

    response.assertStatus(200)
    response.assertInertiaPropsContains({ timers: null })
  })

  test('GET sans conduite à l’antenne', async ({ client, assert }) => {
    const response = await client
      .get('/live')
      .loginAs(await viewer())
      .withInertia()

    response.assertStatus(200)
    assert.isNull(response.inertiaProps.rundown)
    assert.deepEqual(response.inertiaProps.steps, [])
  })

  test('POST on-air, next et stop pilotent le moteur', async ({ client, assert }) => {
    const rundown = await RundownFactory.with('steps', 2).create()
    const user = await operator()

    const onAir = await client
      .post('/live/on-air')
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({ rundownId: rundown.id })
    onAir.assertStatus(302)
    assert.equal(engine.snapshot().rundownId, rundown.id)

    await client.post('/live/next').loginAs(user).withCsrfToken().redirects(0)
    assert.equal(engine.snapshot().currentStepId, rundown.steps[0].id)

    await client.post('/live/stop').loginAs(user).withCsrfToken().redirects(0)
    assert.isNull(engine.snapshot().currentStepId)

    await client
      .post('/live/on-air')
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({ rundownId: null })
    assert.isNull(engine.snapshot().rundownId)
  })

  test('POST on-air est refusé sans la permission live.operate', async ({ client, assert }) => {
    const rundown = await RundownFactory.create()

    const response = await client
      .post('/live/on-air')
      .loginAs(await viewer())
      .withCsrfToken()
      .redirects(0)
      .json({ rundownId: rundown.id })

    assertForbiddenRedirect(response)
    assert.isNull(engine.snapshot().rundownId)
  })
})

test.group('Endpoint /live/steps/:id/play', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  let engine: LiveEngine
  group.each.setup(() => {
    engine = new LiveEngine({ run: async () => {} }, () => {}, logger)
    app.container.swap(LiveEngine, () => engine)
    return () => {
      engine.dispose()
      app.container.restore(LiveEngine)
    }
  })

  test('lit le pas demandé de la conduite à l’antenne', async ({ client, assert }) => {
    const rundown = await RundownFactory.with('steps', 3).create()
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const response = await client
      .post(`/live/steps/${rundown.steps[2].id}/play`)
      .loginAs(await operator())
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.equal(engine.snapshot().currentStepId, rundown.steps[2].id)
  })

  test('répond 404 pour un pas d’une autre conduite', async ({ client, assert }) => {
    const onAir = await RundownFactory.with('steps', 1).create()
    const other = await RundownFactory.with('steps', 1).create()
    await engine.takeOnAir(onAir.id)

    const response = await client
      .post(`/live/steps/${other.steps[0].id}/play`)
      .loginAs(await operator())
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(404)
    assert.isNull(engine.snapshot().currentStepId)
  })

  test('est refusé sans la permission live.operate', async ({ client, assert }) => {
    const rundown = await RundownFactory.with('steps', 1).create()
    await engine.takeOnAir(rundown.id)

    const response = await client
      .post(`/live/steps/${rundown.steps[0].id}/play`)
      .loginAs(await viewer())
      .withCsrfToken()
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.isNull(engine.snapshot().currentStepId)
  })
})

test.group('API /api/live', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  let engine: LiveEngine
  group.each.setup(() => {
    engine = new LiveEngine({ run: async () => {} }, () => {}, logger)
    app.container.swap(LiveEngine, () => engine)
    return () => {
      engine.dispose()
      app.container.restore(LiveEngine)
    }
  })

  test('refuse une requête sans identifiants', async ({ client }) => {
    const response = await client.post('/api/live/next')

    response.assertStatus(401)
  })

  test('refuse un mauvais mot de passe', async ({ client }) => {
    const user = await operator()

    const response = await client.post('/api/live/next').basicAuth(user.email, 'wrong')

    response.assertStatus(401)
  })

  test('refuse un utilisateur sans la permission live.operate', async ({ client, assert }) => {
    const rundown = await RundownFactory.with('steps', 1).create()
    await engine.takeOnAir(rundown.id)
    const user = await viewer()

    const response = await client.post('/api/live/next').basicAuth(user.email, PASSWORD)

    response.assertStatus(403)
    assert.isNull(engine.snapshot().currentStepId)
  })

  test('répond 409 sans conduite à l’antenne', async ({ client }) => {
    const user = await operator()

    const response = await client.post('/api/live/next').basicAuth(user.email, PASSWORD)

    response.assertStatus(409)
  })

  test('next puis stop renvoient l’état', async ({ client, assert }) => {
    const rundown = await RundownFactory.with('steps', 2).create()
    await engine.takeOnAir(rundown.id)
    const user = await operator()

    const next = await client.post('/api/live/next').basicAuth(user.email, PASSWORD)
    next.assertStatus(200)
    assert.equal(next.body().state.currentStepId, rundown.steps[0].id)

    const stop = await client.post('/api/live/stop').basicAuth(user.email, PASSWORD)
    stop.assertStatus(200)
    assert.isNull(stop.body().state.currentStepId)
    assert.equal(stop.body().state.lastStepId, rundown.steps[0].id)
  })
})
