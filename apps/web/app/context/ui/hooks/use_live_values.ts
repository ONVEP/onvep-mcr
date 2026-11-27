import { useEffect, useState } from 'react'
import { router } from '@inertiajs/react'

import type { JsonValue } from '#context/types/engine'
import type { LiveStatus } from '#context/ui/hooks/use_live_context'

type Notification = { path: string; value?: JsonValue }

/**
 * Keeps the values at a few context paths in sync with the engine's SSE
 * stream, one `context/<path>` channel each. `initial` comes from the page
 * props named `prop`, reloaded after a disconnection.
 */
export function useLiveValues<T extends JsonValue>(
  engineUrl: string,
  initial: Record<string, T | undefined>,
  prop: string
) {
  const [values, setValues] = useState(initial)
  const [status, setStatus] = useState<LiveStatus>('connecting')
  const paths = Object.keys(initial)

  // Commands redirect back: the fresh server props win over a possibly stale stream.
  useEffect(() => setValues(initial), [initial])

  useEffect(() => {
    if (paths.length === 0) return

    let cancelled = false
    let cleanup = () => {}

    const init = async () => {
      // Dedicated client: the app-wide singleton targets this app's own origin.
      const { Transmit } = await import('@adonisjs/transmit-client')
      if (cancelled) return

      const transmit = new Transmit({ baseUrl: engineUrl })
      let disconnected = false

      transmit.on('connected', () => {
        setStatus('live')
        // Events emitted while disconnected are lost: refetch once back.
        if (disconnected) router.reload({ only: [prop] })
        disconnected = false
      })
      const onDisconnected = () => {
        disconnected = true
        setStatus('offline')
      }
      transmit.on('disconnected', onDisconnected)
      transmit.on('reconnecting', onDisconnected)

      const subscriptions = paths.map((path) => {
        const subscription = transmit.subscription(`context/${path}`)
        subscription.onMessage<Notification>((message) =>
          setValues((current) => ({ ...current, [path]: message.value as T | undefined }))
        )
        return subscription
      })
      await Promise.all(subscriptions.map((subscription) => subscription.create()))
      if (!cancelled) setStatus('live')

      cleanup = () => {
        for (const subscription of subscriptions) void subscription.delete()
        transmit.close()
      }
    }

    void init().catch(() => setStatus('offline'))

    return () => {
      cancelled = true
      cleanup()
    }
  }, [engineUrl, prop, paths.join('\n')])

  return { values, status }
}
