import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'

import { ActionFactory, RundownFactory, StepFactory } from '#rundowns/database/factories/rundowns'
import type Action from '#rundowns/models/action'
import Step from '#rundowns/models/step'
import { LiveEngine } from '#rundowns/services/live_engine'
import type { LiveEvent } from '#rundowns/types/live'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Wall-clock time of the rundown zone, offset from now.
const clock = (seconds: number) =>
  DateTime.now().setZone('Europe/Brussels').plus({ seconds }).toFormat('HH:mm:ss')

class FakeRunner {
  fired: string[] = []
  failing = new Set<string>()

  async run(action: Action) {
    const name = (action.config as { name: string }).name
    this.fired.push(name)
    if (this.failing.has(name)) throw new Error(`${name} broke`)
  }
}

async function rundownOf(
  ...steps: { title: string; plannedDuration?: number; autoNext?: boolean; waitUntil?: string }[]
) {
  const rundown = await RundownFactory.create()
  const created = []
  for (const [index, step] of steps.entries()) {
    created.push(
      await StepFactory.merge({
        rundownId: rundown.id,
        order: index + 1,
        playedTime: '12:00:00',
        ...step,
      }).create()
    )
  }
  return { rundown, steps: created }
}

const action = (step: Step, name: string, delay: number) =>
  ActionFactory.merge({ stepId: step.id, config: { name }, delay }).create()

test.group('LiveEngine', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  let runner: FakeRunner
  let events: LiveEvent[]
  let engine: LiveEngine
  group.each.setup(() => {
    runner = new FakeRunner()
    events = []
    engine = new LiveEngine(runner, (event) => events.push(event), logger)
    return () => engine.dispose()
  })

  test('la mise à l’antenne repart du plan et lance les actions anticipées du 1er pas', async ({
    assert,
  }) => {
    const { rundown, steps } = await rundownOf({ title: 'one' }, { title: 'two' })
    await action(steps[0], 'one-early', -2000)
    await action(steps[0], 'one-start', 0)
    await action(steps[1], 'two-early', -500)

    const state = await engine.takeOnAir(rundown.id)

    assert.equal(state.rundownId, rundown.id)
    assert.isNull(state.currentStepId)
    assert.deepEqual(runner.fired, ['one-early'])
    const played = await Step.query().where('rundown_id', rundown.id).whereNotNull('played_time')
    assert.lengthOf(played, 0)
    assert.equal(events.at(-1)?.type, 'state')
  })

  test('next démarre le pas, ses actions et les actions anticipées du suivant', async ({
    assert,
  }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one' },
      { title: 'two' },
      { title: 'three' }
    )
    await action(steps[0], 'one-now', 0)
    await action(steps[0], 'one-later', 40)
    await action(steps[1], 'two-early', -60_000)
    await action(steps[2], 'three-early', -1000)
    await engine.takeOnAir(rundown.id)

    const state = await engine.next()

    assert.equal(state.currentStepId, steps[0].id)
    assert.isNumber(state.startedAt)
    assert.deepEqual(runner.fired, ['one-now', 'two-early'])
    await steps[0].refresh()
    // Wall-clock time of the rundown zone, not of the process (TZ=UTC).
    const expected = DateTime.now().setZone('Europe/Brussels')
    const played = DateTime.fromFormat(steps[0].playedTime!, 'HH:mm:ss', {
      zone: 'Europe/Brussels',
    }).set({ year: expected.year, month: expected.month, day: expected.day })
    assert.isBelow(Math.abs(expected.diff(played, 'seconds').seconds), 5)

    await wait(80)
    assert.deepEqual(runner.fired, ['one-now', 'two-early', 'one-later'])
  })

  test('passer au pas suivant annule les actions pas encore parties', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'one' }, { title: 'two' })
    await action(steps[0], 'one-later', 50)
    await engine.takeOnAir(rundown.id)

    await engine.next()
    const state = await engine.next()

    assert.equal(state.currentStepId, steps[1].id)
    await wait(100)
    assert.notInclude(runner.fired, 'one-later')
  })

  test('stop annule le pas en cours, next reprend au pas suivant', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'one' }, { title: 'two' })
    await action(steps[0], 'one-later', 50)
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const stopped = await engine.stop()
    assert.isNull(stopped.currentStepId)
    assert.equal(stopped.lastStepId, steps[0].id)
    assert.equal(stopped.rundownId, rundown.id)

    await wait(100)
    assert.notInclude(runner.fired, 'one-later')

    const resumed = await engine.next()
    assert.equal(resumed.currentStepId, steps[1].id)
  })

  test('next après le dernier pas termine la conduite', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'one' })
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const state = await engine.next()

    assert.isNull(state.currentStepId)
    assert.equal(state.lastStepId, steps[0].id)
    assert.equal(state.rundownId, rundown.id)
  })

  test('autonext enchaîne au bout de la durée prévue', async ({ assert }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one', plannedDuration: 1, autoNext: true },
      { title: 'two' }
    )
    await engine.takeOnAir(rundown.id)
    await engine.next()

    await wait(1200)

    assert.equal(engine.snapshot().currentStepId, steps[1].id)
  }).timeout(5000)

  test('un autonext devancé par un next manuel est ignoré', async ({ assert }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one', plannedDuration: 1, autoNext: true },
      { title: 'two' },
      { title: 'three' }
    )
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const next = engine.next()
    // Raced by the manual next above: targets a step that is no longer current.
    const stale = engine.next({ from: steps[0].id })
    await Promise.all([next, stale])

    assert.equal(engine.snapshot().currentStepId, steps[1].id)
  })

  test('une action en échec est signalée sans bloquer la conduite', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'one' }, { title: 'two' })
    await action(steps[0], 'broken', 0)
    runner.failing.add('broken')
    await engine.takeOnAir(rundown.id)

    await engine.next()
    await wait(10)

    const failure = events.find((event) => event.type === 'action_failed')
    assert.deepInclude(failure, { type: 'action_failed', stepTitle: 'one', error: 'broken broke' })
    const next = await engine.next()
    assert.equal(next.currentStepId, steps[1].id)
  })

  test('goTo saute à un pas et annule le reste du pas en cours', async ({ assert }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one' },
      { title: 'two' },
      { title: 'three' },
      { title: 'four' }
    )
    await action(steps[0], 'one-later', 50)
    await action(steps[2], 'three-now', 0)
    await action(steps[3], 'four-early', -1000)
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const state = await engine.goTo(steps[2].id)

    assert.equal(state.currentStepId, steps[2].id)
    assert.deepEqual(runner.fired, ['three-now', 'four-early'])
    await wait(100)
    assert.notInclude(runner.fired, 'one-later')

    const next = await engine.next()
    assert.equal(next.currentStepId, steps[3].id)
  })

  test('goTo à l’arrêt met le pas en attente sans le lire', async ({ assert }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one' },
      { title: 'two' },
      { title: 'three' },
      { title: 'four' }
    )
    await action(steps[2], 'three-early', -1000)
    await action(steps[2], 'three-now', 0)
    await action(steps[3], 'four-early', -1000)
    await engine.takeOnAir(rundown.id)
    await engine.next()
    await engine.stop()
    runner.fired = []

    const cued = await engine.goTo(steps[2].id)

    assert.isNull(cued.currentStepId)
    assert.equal(cued.cuedStepId, steps[2].id)
    assert.deepEqual(runner.fired, ['three-early'])

    const played = await engine.next()
    assert.equal(played.currentStepId, steps[2].id)
    assert.isNull(played.cuedStepId)
    assert.deepEqual(runner.fired, ['three-early', 'three-now', 'four-early'])
  })

  test('goTo avant le premier pas met le pas en attente', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'one' }, { title: 'two' })
    await engine.takeOnAir(rundown.id)

    const cued = await engine.goTo(steps[1].id)

    assert.isNull(cued.currentStepId)
    assert.equal(cued.cuedStepId, steps[1].id)
    const played = await engine.next()
    assert.equal(played.currentStepId, steps[1].id)
  })

  test('goTo ignore un pas qui n’est pas dans la conduite', async ({ assert }) => {
    const { rundown } = await rundownOf({ title: 'one' })
    const other = await rundownOf({ title: 'elsewhere' })
    await engine.takeOnAir(rundown.id)

    const state = await engine.goTo(other.steps[0].id)

    assert.isNull(state.currentStepId)
  })

  test('release retire la conduite de l’antenne', async ({ assert }) => {
    const { rundown } = await rundownOf({ title: 'one' })
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const state = await engine.release()

    assert.isNull(state.rundownId)
    assert.isNull(state.currentStepId)
    const next = await engine.next()
    assert.isNull(next.rundownId)
  })

  test('un pas à heure fixe attend son heure même si le précédent est chaîné', async ({
    assert,
  }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one', plannedDuration: 1, autoNext: true },
      { title: 'hard', waitUntil: clock(3) }
    )
    await engine.takeOnAir(rundown.id)
    const started = await engine.next()

    assert.equal(started.hardStart?.stepId, steps[1].id)
    await wait(1500)
    assert.equal(engine.snapshot().currentStepId, steps[0].id)

    await wait(2000)
    assert.equal(engine.snapshot().currentStepId, steps[1].id)
    assert.isNull(engine.snapshot().hardStart)
  }).timeout(8000)

  test('un pas à heure fixe démarre à son heure sans chaînage', async ({ assert }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one', plannedDuration: 1 },
      // Whole seconds: starts between 2 and 3 s from now.
      { title: 'hard', waitUntil: clock(3) }
    )
    await engine.takeOnAir(rundown.id)
    await engine.next()

    await wait(1500)
    assert.equal(engine.snapshot().currentStepId, steps[0].id)
    await wait(1800)

    assert.equal(engine.snapshot().currentStepId, steps[1].id)
  }).timeout(8000)

  test('le premier pas à heure fixe démarre seul après la mise à l’antenne', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'hard', waitUntil: clock(2) })

    const onAir = await engine.takeOnAir(rundown.id)
    assert.equal(onAir.hardStart?.stepId, steps[0].id)

    await wait(2500)
    assert.equal(engine.snapshot().currentStepId, steps[0].id)
  }).timeout(8000)

  test('une heure fixe passée démarre à la fin du pas précédent, sans chaînage', async ({
    assert,
  }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one', plannedDuration: 1 },
      { title: 'late', waitUntil: clock(-60) }
    )
    await engine.takeOnAir(rundown.id)
    const started = await engine.next()
    assert.equal(started.hardStart?.stepId, steps[1].id)

    await wait(500)
    assert.equal(engine.snapshot().currentStepId, steps[0].id)
    await wait(800)
    assert.equal(engine.snapshot().currentStepId, steps[1].id)
  }).timeout(5000)

  test('une heure fixe atteinte avant la fin du pas précédent ne le coupe pas', async ({
    assert,
  }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one', plannedDuration: 2 },
      { title: 'hard', waitUntil: clock(1) }
    )
    await engine.takeOnAir(rundown.id)
    await engine.next()

    await wait(1500)
    assert.equal(engine.snapshot().currentStepId, steps[0].id)
    await wait(800)
    assert.equal(engine.snapshot().currentStepId, steps[1].id)
  }).timeout(5000)

  test('un premier pas à heure fixe passée démarre dès la mise à l’antenne', async ({ assert }) => {
    const { rundown, steps } = await rundownOf({ title: 'late', waitUntil: clock(-60) })

    await engine.takeOnAir(rundown.id)
    await wait(100)

    assert.equal(engine.snapshot().currentStepId, steps[0].id)
  })

  test('une heure fixe passée depuis plus de 12 h est attendue au lendemain', async ({
    assert,
  }) => {
    const { rundown, steps } = await rundownOf({ title: 'far', waitUntil: clock(-13 * 3600) })

    const onAir = await engine.takeOnAir(rundown.id)
    await wait(100)

    assert.equal(onAir.hardStart?.stepId, steps[0].id)
    assert.isAbove(onAir.hardStart!.at - Date.now(), 10 * 3600 * 1000)
    assert.isNull(engine.snapshot().currentStepId)
  })

  test('stop annule l’attente de l’heure fixe', async ({ assert }) => {
    const { rundown } = await rundownOf({ title: 'hard', waitUntil: clock(2) })
    await engine.takeOnAir(rundown.id)

    const stopped = await engine.stop()
    assert.isNull(stopped.hardStart)

    await wait(2500)
    assert.isNull(engine.snapshot().currentStepId)
  }).timeout(8000)

  test('next pendant l’attente lance le pas tout de suite', async ({ assert }) => {
    const { rundown, steps } = await rundownOf(
      { title: 'one' },
      { title: 'hard', waitUntil: clock(2) },
      { title: 'three' }
    )
    await engine.takeOnAir(rundown.id)
    await engine.next()

    const next = await engine.next()
    assert.equal(next.currentStepId, steps[1].id)
    assert.isNull(next.hardStart)

    await wait(2500)
    assert.equal(engine.snapshot().currentStepId, steps[1].id)
  }).timeout(8000)
})
