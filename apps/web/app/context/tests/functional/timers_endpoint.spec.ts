import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import TimerControl from '#context/models/timer_control'
import type { TimerValue } from '#context/types/engine'
import { UserFactory } from '#users/database/factories/user'
import { ROLES } from '#users/enums/role'
import { fakeContextEngine, type FakeContextEngine } from '#tests/helpers/context_engine'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { ensureBaseRoles, withRole } from '#tests/helpers/rbac'

async function admin() {
  const user = await UserFactory.create()
  await withRole(user, ROLES.ADMIN)
  return user
}

const TIMER: TimerValue = {
  start_time: null,
  pause_time: null,
  countdown_durations: ['PT5M'],
  loop: false,
  auto_stop: true,
  time_text: '5:00',
  state: 'stopped',
}

test.group('Endpoint /context/timers', (group) => {
  let engine: FakeContextEngine

  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())
  group.each.setup(() => {
    const { fake, restore } = fakeContextEngine()
    engine = fake
    return restore
  })

  test('GET sans permission est refusé', async ({ client }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client.get('/context/timers').loginAs(user).redirects(0)
    assertForbiddenRedirect(response)
  })

  test('GET donne une clé courte à chaque timer et oublie les supprimés', async ({
    client,
    assert,
  }) => {
    await TimerControl.create({ path: 'clocks.gone' })
    engine.timers = [{ path: 'clocks.main', value: TIMER }]

    const response = await client
      .get('/context/timers')
      .loginAs(await admin())
      .withInertia()

    response.assertInertiaComponent('context/timers')
    const [timer] = response.inertiaProps.timers
    assert.match(timer.key, /^[a-z2-9]{6}$/)
    assert.deepInclude(timer, { path: 'clocks.main', value: TIMER })
    const controls = await TimerControl.all()
    assert.deepEqual(
      controls.map((control) => control.path),
      ['clocks.main']
    )
  })

  test('GET rend la page même moteur injoignable', async ({ client }) => {
    engine.goOffline()

    const response = await client
      .get('/context/timers')
      .loginAs(await admin())
      .withInertia()

    response.assertInertiaComponent('context/timers')
    response.assertInertiaPropsContains({ timers: null })
  })

  test('POST déclare le timer et crée sa page de contrôle', async ({ client, assert }) => {
    const settings = { countdownDurations: ['PT5M'], loop: false, autoStop: true }
    const response = await client
      .post('/context/timers')
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ path: ' clocks.main ', ...settings })

    assert.equal(response.header('location'), '/context/timers')
    assert.deepEqual(engine.callsTo('declareTimer'), [['clocks.main', settings]])
    assert.exists(await TimerControl.findBy('path', 'clocks.main'))
  })

  test('PUT met à jour les réglages, PUT key change la clé', async ({ client, assert }) => {
    const control = await TimerControl.create({ path: 'clocks.main' })
    const user = await admin()

    await client
      .put(`/context/timers/${control.key}`)
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({ countdownDurations: null, loop: false, autoStop: false })
    assert.deepEqual(engine.callsTo('declareTimer'), [
      ['clocks.main', { countdownDurations: null, loop: false, autoStop: false }],
    ])

    await client
      .put(`/context/timers/${control.key}/key`)
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
    const previousKey = control.key
    await control.refresh()
    assert.notEqual(control.key, previousKey)
  })

  test('DELETE supprime le timer, même déjà supprimé du moteur', async ({ client, assert }) => {
    const control = await TimerControl.create({ path: 'clocks.main' })
    engine.rejectNext(404, 'No timer is declared at path "clocks.main"')

    const response = await client
      .delete(`/context/timers/${control.key}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)

    assert.equal(response.header('location'), '/context/timers')
    assert.isNull(await TimerControl.find(control.id))
  })
})

test.group('Endpoint /timers/:key (public)', (group) => {
  let engine: FakeContextEngine

  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => {
    const { fake, restore } = fakeContextEngine()
    engine = fake
    return restore
  })

  test('GET rend la page de contrôle sans connexion', async ({ client }) => {
    const control = await TimerControl.create({ path: 'clocks.main' })
    engine.context = TIMER as unknown as typeof engine.context

    const response = await client.get(`/timers/${control.key}`).withInertia()

    response.assertInertiaComponent('context/timer_control')
    response.assertInertiaPropsContains({
      timer: { key: control.key, path: 'clocks.main', value: TIMER },
      available: true,
    })
  })

  test('GET avec une clé inconnue répond 404', async ({ client }) => {
    const response = await client.get('/timers/nope42')
    response.assertStatus(404)
  })

  test('POST start, pause et reset pilotent le timer sans connexion', async ({
    client,
    assert,
  }) => {
    const control = await TimerControl.create({ path: 'clocks.main' })

    for (const command of ['start', 'pause', 'reset']) {
      const response = await client
        .post(`/timers/${control.key}/${command}`)
        .withCsrfToken()
        .redirects(0)
      response.assertStatus(302)
    }

    assert.deepEqual(engine.callsTo('commandTimer'), [
      ['clocks.main', 'start'],
      ['clocks.main', 'pause'],
      ['clocks.main', 'reset'],
    ])
  })
})
