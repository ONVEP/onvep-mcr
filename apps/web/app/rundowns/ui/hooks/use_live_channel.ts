import { useEffect, useRef } from 'react'
import { router } from '@inertiajs/react'

import { toast } from '@workspace/ui/hooks/use-toast'

import { getTransmitSingleton } from '#common/ui/hooks/use_transmit'
import { useTranslation } from '#common/ui/hooks/use_translation'

import { LIVE_CHANNEL, type LiveEvent } from '#rundowns/types/live'

const LIVE_PROPS = ['live', 'rundown', 'steps']

/**
 * Follows the live engine: reloads the page props whenever the server state is newer
 * than the one rendered, and toasts failed actions.
 */
export function useLiveChannel(seq: number) {
  const { t } = useTranslation()
  const seqRef = useRef(seq)
  seqRef.current = seq
  const tRef = useRef(t)
  tRef.current = t

  useEffect(() => {
    let cancelled = false
    let subscription: { delete: () => Promise<void> } | null = null

    const init = async () => {
      const transmit = await getTransmitSingleton()
      if (cancelled) return

      const sub = transmit.subscription(LIVE_CHANNEL)
      sub.onMessage<LiveEvent>((event) => {
        if (event.type === 'action_failed') {
          toast.error(
            tRef.current('rundowns.live.action_failed', {
              step: event.stepTitle,
              error: event.error,
            })
          )
        } else if (event.state.seq > seqRef.current) {
          router.reload({ only: LIVE_PROPS })
        }
      })
      await sub.create()
      subscription = sub
      // Changes between the page render and the subscription were missed: resync once.
      if (!cancelled) router.reload({ only: LIVE_PROPS })
    }

    void init()

    return () => {
      cancelled = true
      void subscription?.delete()
    }
  }, [])
}
