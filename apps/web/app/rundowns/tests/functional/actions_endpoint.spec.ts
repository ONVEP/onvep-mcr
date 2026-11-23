import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { ROLES } from '#users/enums/role'
import { PERMISSIONS } from '#users/enums/permission'
import { UserFactory } from '#users/database/factories/user'
import ContextEngineUnavailableException from '#context/exceptions/context_engine_unavailable_exception'
import { ContextEngineClient } from '#context/services/context_engine_client'
import {
  ActionFactory,
  CompanionServerFactory,
  RundownFactory,
  StepTypeFactory,
} from '#rundowns/database/factories/rundowns'
import Action from '#rundowns/models/action'
import Step from '#rundowns/models/step'
import { CompanionLive } from '#rundowns/services/companion_live'
import type { CompanionButton, CompanionSnapshot } from '#rundowns/types/companion'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { ensureBaseRoles, withPermissions, withRole } from '#tests/helpers/rbac'

async function admin() {
  const user = await UserFactory.create()
  await withRole(user, ROLES.ADMIN)
  return user
}

async function rundownWithStep() {
  const rundown = await RundownFactory.with('steps', 1).create()
  return { rundown, step: rundown.steps[0] }
}

test.group('Endpoint /preparation/:rundown_id/steps/:step_id/actions', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  test('POST crée une écriture de contexte avec la valeur décodée', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()

    const response = await client
      .post(`/preparation/${rundown.id}/steps/${step.id}/actions`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({
        type: 'context_write',
        delay: -500,
        config: { path: 'show.title', operation: 'set', value: '{"text":"Bonjour"}' },
      })

    response.assertStatus(302)
    const action = await Action.findByOrFail('step_id', step.id)
    assert.equal(action.type, 'context_write')
    assert.equal(action.delay, -500)
    assert.isNull(action.stepTypeId)
    assert.deepEqual(action.config, {
      path: 'show.title',
      operation: 'set',
      value: { text: 'Bonjour' },
    })
  })

  test('POST crée un lancement de mutator', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()

    const response = await client
      .post(`/preparation/${rundown.id}/steps/${step.id}/actions`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ type: 'context_mutator', delay: 0, config: { name: 'layers/sync.js' } })

    response.assertStatus(302)
    const action = await Action.findByOrFail('step_id', step.id)
    assert.deepEqual(action.config, { name: 'layers/sync.js' })
  })

  test('POST crée un appui de bouton Companion', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()
    const server = await CompanionServerFactory.create()

    const response = await client
      .post(`/preparation/${rundown.id}/steps/${step.id}/actions`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({
        type: 'companion_button',
        delay: 1000,
        config: { companionServerId: server.id, pageId: 'abc', row: 1, column: 2 },
      })

    response.assertStatus(302)
    const action = await Action.findByOrFail('step_id', step.id)
    assert.deepEqual(action.config, {
      companionServerId: server.id,
      pageId: 'abc',
      row: 1,
      column: 2,
    })
  })

  test('POST rejette des paramètres invalides ({$i})')
    .with([
      { type: 'unknown', delay: 0, config: {} },
      { type: 'context_write', delay: 0, config: { path: 'a', operation: 'set', value: '{nope' } },
      { type: 'context_write', delay: 0, config: { path: 'a', operation: 'set' } },
      {
        type: 'companion_button',
        delay: 0,
        config: { companionServerId: 999999, pageId: 'abc', row: 0, column: 0 },
      },
      { type: 'context_mutator', delay: 1.5, config: { name: 'x.js' } },
    ])
    .run(async ({ client }, payload) => {
      const { rundown, step } = await rundownWithStep()

      const response = await client
        .post(`/preparation/${rundown.id}/steps/${step.id}/actions`)
        .loginAs(await admin())
        .withCsrfToken()
        .accept('json')
        .redirects(0)
        .json(payload)

      response.assertStatus(422)
    })

  test('POST accepte une suppression de contexte sans valeur', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()

    const response = await client
      .post(`/preparation/${rundown.id}/steps/${step.id}/actions`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ type: 'context_write', delay: 0, config: { path: 'a', operation: 'remove' } })

    response.assertStatus(302)
    const action = await Action.findByOrFail('step_id', step.id)
    assert.deepEqual(action.config, { path: 'a', operation: 'remove', value: null })
  })

  test('POST sans permission est refusé', async ({ client }) => {
    const { rundown, step } = await rundownWithStep()
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client
      .post(`/preparation/${rundown.id}/steps/${step.id}/actions`)
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({ type: 'context_mutator', delay: 0, config: { name: 'x.js' } })

    assertForbiddenRedirect(response)
  })

  test('PUT change le type et les paramètres', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()
    const action = await ActionFactory.merge({ stepId: step.id }).create()

    const response = await client
      .put(`/preparation/${rundown.id}/steps/${step.id}/actions/${action.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({
        type: 'context_write',
        delay: 250,
        config: { path: null, operation: 'set', value: '1' },
      })

    response.assertStatus(302)
    await action.refresh()
    assert.equal(action.type, 'context_write')
    assert.equal(action.delay, 250)
    assert.deepEqual(action.config, { path: null, operation: 'set', value: 1 })
  })

  test("PUT sur l'action d'une autre step retourne 404", async ({ client }) => {
    const { rundown, step } = await rundownWithStep()
    const other = await rundownWithStep()
    const action = await ActionFactory.merge({ stepId: other.step.id }).create()

    const response = await client
      .put(`/preparation/${rundown.id}/steps/${step.id}/actions/${action.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ type: 'context_mutator', delay: 0, config: { name: 'x.js' } })

    response.assertStatus(404)
  })

  test('DELETE supprime l’action', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()
    const action = await ActionFactory.merge({ stepId: step.id }).create()

    const response = await client
      .delete(`/preparation/${rundown.id}/steps/${step.id}/actions/${action.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.isNull(await Action.find(action.id))
  })

  test('supprimer la step supprime ses actions', async ({ assert }) => {
    const { step } = await rundownWithStep()
    const action = await ActionFactory.merge({ stepId: step.id }).create()

    await step.delete()

    assert.isNull(await Action.find(action.id))
  })

  test('GET show expose les actions de chaque step', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()
    await ActionFactory.merge({ stepId: step.id, delay: 300 }).create()
    await ActionFactory.merge({ stepId: step.id, delay: -100 }).create()

    const response = await client
      .get(`/preparation/${rundown.id}`)
      .loginAs(await admin())
      .withInertia()

    response.assertStatus(200)
    const [shown] = response.inertiaProps.steps as { actions: { delay: number }[] }[]
    assert.deepEqual(
      shown.actions.map((a) => a.delay),
      [-100, 300]
    )
  })
})

test.group('Endpoint /rundowns/step-types/:step_type_id/actions', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  test('POST crée une action template sur le type', async ({ client, assert }) => {
    const type = await StepTypeFactory.create()

    const response = await client
      .post(`/rundowns/step-types/${type.id}/actions`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ type: 'context_mutator', delay: 0, config: { name: 'x.js' } })

    response.assertStatus(302)
    const action = await Action.findByOrFail('step_type_id', type.id)
    assert.isNull(action.stepId)
  })

  test('POST avec rundowns.manage seul est refusé', async ({ client }) => {
    const type = await StepTypeFactory.create()
    const user = await UserFactory.create()
    await withPermissions(user, 'editor', [PERMISSIONS.rundownsManage])

    const response = await client
      .post(`/rundowns/step-types/${type.id}/actions`)
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({ type: 'context_mutator', delay: 0, config: { name: 'x.js' } })

    assertForbiddenRedirect(response)
  })

  test('DELETE supprime l’action template', async ({ client, assert }) => {
    const type = await StepTypeFactory.create()
    const action = await ActionFactory.merge({ stepTypeId: type.id }).create()

    const response = await client
      .delete(`/rundowns/step-types/${type.id}/actions/${action.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.isNull(await Action.find(action.id))
  })

  test('GET index expose les actions de chaque type', async ({ client, assert }) => {
    const type = await StepTypeFactory.merge({ name: 'Avec actions' }).create()
    await ActionFactory.merge({ stepTypeId: type.id }).create()

    const response = await client
      .get('/rundowns/step-types')
      .loginAs(await admin())
      .withInertia()

    response.assertStatus(200)
    const shown = (response.inertiaProps.stepTypes as { name: string; actions: unknown[] }[]).find(
      (t) => t.name === 'Avec actions'
    )
    assert.lengthOf(shown!.actions, 1)
  })
})

test.group('Actions template des step types', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  test('créer une step copie les actions de son type', async ({ client, assert }) => {
    const rundown = await RundownFactory.create()
    const type = await StepTypeFactory.create()
    await ActionFactory.merge({ stepTypeId: type.id, delay: -200 }).create()

    await client
      .post(`/preparation/${rundown.id}/steps`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ title: 'Copie', stepTypeId: type.id, plannedDuration: 10, autoNext: false })

    const step = await Step.findByOrFail('title', 'Copie')
    const actions = await Action.query().where('step_id', step.id)
    assert.lengthOf(actions, 1)
    assert.equal(actions[0].delay, -200)
    assert.isNull(actions[0].stepTypeId)
    // The template stays on the type.
    assert.lengthOf(await Action.query().where('step_type_id', type.id), 1)
  })

  test('changer le type ajoute ses actions sans retirer les existantes', async ({
    client,
    assert,
  }) => {
    const { rundown, step } = await rundownWithStep()
    await ActionFactory.merge({ stepId: step.id }).create()
    const type = await StepTypeFactory.create()
    await ActionFactory.merge({ stepTypeId: type.id }).createMany(2)

    await client
      .put(`/preparation/${rundown.id}/steps/${step.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({ title: step.title, stepTypeId: type.id, plannedDuration: 10, autoNext: false })

    assert.lengthOf(await Action.query().where('step_id', step.id), 3)
  })

  test('changer le type avec replaceActions remplace les actions existantes', async ({
    client,
    assert,
  }) => {
    const { rundown, step } = await rundownWithStep()
    await ActionFactory.merge({ stepId: step.id }).create()
    const type = await StepTypeFactory.create()
    await ActionFactory.merge({ stepTypeId: type.id }).createMany(2)

    await client
      .put(`/preparation/${rundown.id}/steps/${step.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({
        title: step.title,
        stepTypeId: type.id,
        plannedDuration: 10,
        autoNext: false,
        replaceActions: true,
      })

    const actions = await Action.query().where('step_id', step.id)
    assert.lengthOf(actions, 2)
    // The templates stay on the type.
    assert.lengthOf(await Action.query().where('step_type_id', type.id), 2)
  })

  test('modifier une step sans changer son type ne copie rien', async ({ client, assert }) => {
    const { rundown, step } = await rundownWithStep()
    await ActionFactory.merge({ stepTypeId: step.stepTypeId }).create()

    await client
      .put(`/preparation/${rundown.id}/steps/${step.id}`)
      .loginAs(await admin())
      .withCsrfToken()
      .redirects(0)
      .json({
        title: 'Renommée',
        stepTypeId: step.stepTypeId,
        plannedDuration: 10,
        autoNext: false,
      })

    assert.lengthOf(await Action.query().where('step_id', step.id), 0)
  })
})

class FakeCompanionLive extends CompanionLive {
  snapshots = 0

  override async snapshot(): Promise<CompanionSnapshot> {
    this.snapshots++
    const button = (row: number, column: number, extra: Partial<CompanionButton>) => ({
      seq: 1,
      pageId: 'tech',
      page: 2,
      row,
      column,
      image: null,
      controlType: 'button',
      textSource: null,
      text: null,
      textError: null,
      ...extra,
    })
    return {
      seq: 1,
      status: { seq: 1, connected: true, error: null },
      pages: null,
      buttons: [
        button(1, 0, { text: 'Second', controlType: 'preset-reference' }),
        button(0, 1, { text: 'Premier' }),
        button(0, 0, { controlType: 'pageup' }),
      ],
    }
  }
}

test.group('Boutons Companion de l’éditeur d’actions', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  let live: FakeCompanionLive
  group.each.setup(() => {
    live = new FakeCompanionLive()
    app.container.swap(CompanionLive, () => live)
    return () => app.container.restore(CompanionLive)
  })

  test('GET show ne contacte pas Companion sans rechargement partiel', async ({
    client,
    assert,
  }) => {
    const { rundown } = await rundownWithStep()
    await CompanionServerFactory.create()

    const response = await client
      .get(`/preparation/${rundown.id}`)
      .loginAs(await admin())
      .withInertia()

    response.assertStatus(200)
    assert.isUndefined(response.inertiaProps.companionButtons)
    assert.equal(live.snapshots, 0)
  })

  test('le rechargement partiel liste les boutons triés, sans la navigation', async ({
    client,
    assert,
  }) => {
    const { rundown } = await rundownWithStep()
    const server = await CompanionServerFactory.create()

    const response = await client
      .get(`/preparation/${rundown.id}`)
      .loginAs(await admin())
      .withInertiaPartialReload('rundowns/show', ['companionButtons'])

    response.assertStatus(200)
    const buttons = (
      response.inertiaProps.companionButtons as { companionServerId: number }[]
    ).filter((b) => b.companionServerId === server.id)
    assert.deepEqual(buttons, [
      { companionServerId: server.id, pageId: 'tech', page: 2, row: 0, column: 1, text: 'Premier' },
      { companionServerId: server.id, pageId: 'tech', page: 2, row: 1, column: 0, text: 'Second' },
    ])
  })
})

class FakeContextEngine extends ContextEngineClient {
  calls = 0
  down = false

  override async listMutators() {
    this.calls++
    if (this.down) throw new ContextEngineUnavailableException('down')
    return [
      { name: 'z/last.js', subscriptions: [], enabled: true },
      { name: 'a/first.js', subscriptions: [], enabled: false },
    ]
  }
}

test.group('Mutators de l’éditeur d’actions', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => ensureBaseRoles())

  let engine: FakeContextEngine
  group.each.setup(() => {
    engine = new FakeContextEngine('http://127.0.0.1:1')
    app.container.swap(ContextEngineClient, () => engine)
    return () => app.container.restore(ContextEngineClient)
  })

  test('GET index des types ne contacte pas le moteur sans rechargement partiel', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/rundowns/step-types')
      .loginAs(await admin())
      .withInertia()

    response.assertStatus(200)
    assert.isUndefined(response.inertiaProps.contextMutators)
    assert.equal(engine.calls, 0)
  })

  test('le rechargement partiel liste les mutators triés par nom', async ({ client, assert }) => {
    const response = await client
      .get('/rundowns/step-types')
      .loginAs(await admin())
      .withInertiaPartialReload('rundowns/step_types/index', ['contextMutators'])

    response.assertStatus(200)
    assert.deepEqual(response.inertiaProps.contextMutators, [
      { name: 'a/first.js', enabled: false },
      { name: 'z/last.js', enabled: true },
    ])
  })

  test('un moteur injoignable donne null au lieu d’une erreur', async ({ client, assert }) => {
    engine.down = true
    const { rundown } = await rundownWithStep()

    const response = await client
      .get(`/preparation/${rundown.id}`)
      .loginAs(await admin())
      .withInertiaPartialReload('rundowns/show', ['contextMutators'])

    response.assertStatus(200)
    assert.isNull(response.inertiaProps.contextMutators)
  })
})
