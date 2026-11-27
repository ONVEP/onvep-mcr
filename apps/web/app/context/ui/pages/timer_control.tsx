import { useMemo } from 'react'

import { Toaster } from '@workspace/ui/components/sonner'

import type { InertiaProps } from '#core/ui/types'

import useFlashToasts from '#common/ui/hooks/use_flash_toasts'
import { useTranslation } from '#common/ui/hooks/use_translation'

import type { TimerValue } from '#context/types/engine'
import { useLiveValues } from '#context/ui/hooks/use_live_values'
import {
  LiveDot,
  TimerButtons,
  TimerFace,
  TimerSummary,
} from '#context/ui/components/timer_controls'

type PageProps = InertiaProps<{
  /** value is null when the timer no longer exists in the engine */
  timer: { key: string; path: string; value: TimerValue | null }
  available: boolean
  engineUrl: string
}>

/** Public, no shell: a phone held by an operator, one timer, big buttons. */
export default function TimerControlPage({ timer, available, engineUrl }: PageProps) {
  const { t } = useTranslation()
  const initial = useMemo(() => ({ [timer.path]: timer.value ?? undefined }), [timer])
  const { values, status } = useLiveValues<TimerValue>(engineUrl, initial, 'timer')
  const value = values[timer.path]

  useFlashToasts()

  return (
    <>
      <Toaster />
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-3">
          <h1 className="truncate font-mono text-sm text-muted-foreground">{timer.path}</h1>
          <LiveDot status={available ? status : 'offline'} />
        </header>

        <main className="flex flex-1 flex-col items-center justify-center gap-4 py-8">
          <TimerFace value={value} className="text-[min(24vw,9rem)]" />
          <TimerSummary value={value} />
          {!available && (
            <p className="text-center text-sm text-muted-foreground">
              {t('context.timers.unavailable')}
            </p>
          )}
        </main>

        <TimerButtons controlKey={timer.key} value={value} large />
      </div>
    </>
  )
}
