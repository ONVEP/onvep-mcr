import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { toInstant } from '#context/lib/timer'
import { latestVersion, setupContextEngine } from '#tests/helpers/context'

const T0 = Date.parse('2026-01-01T10:00:00.000Z')

test.group('timers | api', (group) => {
  let ctx: Awaited<ReturnType<typeof setupContextEngine>>
  let now = T0

  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(async () => {
    now = T0
    ctx = await setupContextEngine({ now: () => now })
    await ctx.seed({ clocks: {} })
    return () => ctx.cleanup()
  })

  test('declares a stopped timer in the context', async ({ client }) => {
    const response = await client
      .put('/timers/clocks.main')
      .json({ countdownDurations: ['PT5M', 'PT30S'], loop: true })
    response.assertStatus(200)
    response.assertBodyContains({
      path: 'clocks.main',
      value: {
        start_time: null,
        pause_time: null,
        countdown_durations: ['PT5M', 'PT30S'],
        loop: true,
        auto_stop: false,
        time_text: '5:00',
        state: 'stopped',
      },
    })

    const list = await client.get('/timers')
    list.assertBodyContains([{ path: 'clocks.main', value: { state: 'stopped' } }])
  })

  test('starts, pauses, resumes and resets', async ({ client }) => {
    await client.put('/timers/clocks.main').json({})

    const started = await client.post('/timers/clocks.main/start')
    started.assertBodyContains({ value: { start_time: toInstant(T0), state: 'running' } })

    now = T0 + 65_000
    const paused = await client.post('/timers/clocks.main/pause')
    paused.assertBodyContains({
      value: { pause_time: toInstant(now), state: 'paused', time_text: '1:05' },
    })

    now = T0 + 100_000
    const resumed = await client.post('/timers/clocks.main/start')
    resumed.assertBodyContains({
      value: { start_time: toInstant(T0 + 35_000), pause_time: null, time_text: '1:05' },
    })

    const reset = await client.post('/timers/clocks.main/reset')
    reset.assertBodyContains({
      value: { start_time: null, pause_time: null, state: 'stopped', time_text: '0:00' },
    })
  })

  test('adds milliseconds to a running or paused timer', async ({ client }) => {
    await client.put('/timers/clocks.main').json({ countdownDurations: ['PT5M'] })
    await client.post('/timers/clocks.main/start')

    now = T0 + 10_000
    const forward = await client.post('/timers/clocks.main/add').json({ milliseconds: 30_000 })
    forward.assertBodyContains({ value: { start_time: toInstant(T0 - 30_000), time_text: '4:20' } })

    await client.post('/timers/clocks.main/pause')
    const backward = await client.post('/timers/clocks.main/add').json({ milliseconds: -20_000 })
    backward.assertBodyContains({ value: { state: 'paused', time_text: '4:40' } })

    const invalid = await client.post('/timers/clocks.main/add').json({ milliseconds: 1.5 })
    invalid.assertStatus(422)
  })

  test('derives state and text on generic writes too', async ({ client }) => {
    await client.put('/timers/clocks.main').json({ countdownDurations: ['PT1M'] })

    const response = await client
      .patch('/context/clocks.main')
      .json({ value: { start_time: toInstant(T0 - 15_000), state: 'stopped' } })
    response.assertBodyContains({ value: { state: 'running', time_text: '0:45' } })
  })

  test('validates the timer schema', async ({ client }) => {
    await client.put('/timers/clocks.main').json({})

    const badInstant = await client.put('/context/clocks.main.start_time').json({ value: 'now' })
    badInstant.assertStatus(422)
    badInstant.assertBodyContains({ code: 'E_CONTEXT_VALIDATION' })

    const extra = await client.patch('/context/clocks.main').json({ value: { color: 'red' } })
    extra.assertStatus(422)

    const removed = await client.delete('/context/clocks.main')
    removed.assertStatus(422)

    const badDuration = await client
      .put('/timers/clocks.other')
      .json({ countdownDurations: ['5 minutes'] })
    badDuration.assertStatus(422)
    const notDeclared = await client.post('/timers/clocks.other/start')
    notDeclared.assertStatus(404)
  })

  test('keeps the running state when redeclared', async ({ client }) => {
    await client.put('/timers/clocks.main').json({})
    await client.post('/timers/clocks.main/start')

    const response = await client.put('/timers/clocks.main').json({ autoStop: true })
    response.assertBodyContains({ value: { start_time: toInstant(T0), auto_stop: true } })
  })

  test('deletes a timer and its value', async ({ client, assert }) => {
    await client.put('/timers/clocks.main').json({})

    const response = await client.delete('/timers/clocks.main')
    response.assertStatus(200)
    assert.deepEqual(ctx.engine.get('clocks'), {})
    assert.deepEqual(ctx.engine.listTimers(), [])

    const again = await client.delete('/timers/clocks.main')
    again.assertStatus(404)
  })

  test('refuses timer paths with a wildcard', async ({ client }) => {
    const wildcard = await client.put('/timers/clocks.*').json({})
    wildcard.assertStatus(400)
  })

  test('ticks on second boundaries without persisting a version', async ({ assert }) => {
    // Real clock: the tick is scheduled with setTimeout.
    ctx.cleanup()
    ctx = await setupContextEngine()
    await ctx.seed({ clocks: {} })
    await ctx.engine.declareTimer('clocks.main', {
      countdown_durations: null,
      loop: false,
      auto_stop: false,
    })
    await ctx.engine.startTimer('clocks.main')
    const before = await latestVersion()

    await new Promise((resolve) => setTimeout(resolve, 1100))
    assert.equal((ctx.engine.get('clocks.main') as { time_text: string }).time_text, '0:01')
    const after = await latestVersion()
    assert.equal(after.id, before.id)
  })
})
