import { test } from '@japa/runner'

import CompanionServer from '#rundowns/models/companion_server'
import { CompanionLive } from '#rundowns/services/companion_live'
import type { CompanionSnapshot } from '#rundowns/types/companion'

class SnapshotOnly extends CompanionLive {
  override async snapshot(): Promise<CompanionSnapshot> {
    return {
      seq: 1,
      status: { seq: 1, connected: true, error: null },
      pages: {
        seq: 1,
        list: [
          { id: 'home', number: 1, name: 'Home', buttonCount: 0 },
          { id: 'tech', number: 2, name: 'Tech', buttonCount: 3 },
        ],
      },
      buttons: [],
    }
  }
}

const server = () => new CompanionServer().merge({ url: 'http://companion.local:8000' })

test.group('CompanionLive.press', (group) => {
  let calls: { url: string; method?: string }[]
  let status: number
  group.each.setup(() => {
    const original = globalThis.fetch
    calls = []
    status = 200
    globalThis.fetch = (async (url: URL, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method })
      return new Response(null, { status })
    }) as typeof fetch
    return () => {
      globalThis.fetch = original
    }
  })

  test('appuie sur le bouton au numéro de page de son id stable', async ({ assert }) => {
    await new SnapshotOnly().press(server(), 'tech', 1, 4)

    assert.deepEqual(calls, [
      { url: 'http://companion.local:8000/api/location/2/1/4/press', method: 'POST' },
    ])
  })

  test('échoue sur une page inconnue', async ({ assert }) => {
    await assert.rejects(() => new SnapshotOnly().press(server(), 'gone', 0, 0), /not found/)
    assert.lengthOf(calls, 0)
  })

  test('échoue quand Companion refuse', async ({ assert }) => {
    status = 404
    await assert.rejects(() => new SnapshotOnly().press(server(), 'tech', 0, 0), /404/)
  })
})
