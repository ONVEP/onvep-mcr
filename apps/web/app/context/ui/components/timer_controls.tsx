import { useState } from 'react'
import { router } from '@inertiajs/react'
import { Pause, Play, RotateCcw } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'

import { useTranslation } from '#common/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import type { TimerValue } from '#context/types/engine'
import type { LiveStatus } from '#context/ui/hooks/use_live_context'
import { isoToClock } from '#context/ui/utils/durations'

export const STATE_COLORS = {
  running: 'text-foreground',
  paused: 'text-amber-500',
  stopped: 'text-muted-foreground',
}

export function TimerFace({ value, className }: { value?: TimerValue; className?: string }) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className={cn(
          'font-mono leading-none font-semibold tabular-nums',
          value ? STATE_COLORS[value.state] : 'text-muted-foreground',
          className
        )}
      >
        {value?.time_text || '–:––'}
      </span>
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {value ? t(`context.timers.states.${value.state}`) : t('context.timers.missing')}
      </span>
    </div>
  )
}

/** "5:00 → 0:30 · loop" */
export function TimerSummary({ value }: { value?: TimerValue }) {
  const { t } = useTranslation()
  if (!value) return null

  const parts = [
    value.countdown_durations?.length
      ? value.countdown_durations.map(isoToClock).join(' → ')
      : t('context.timers.count_up'),
  ]
  if (value.countdown_durations?.length) {
    if (value.loop) parts.push(t('context.timers.loop'))
    else if (value.auto_stop) parts.push(t('context.timers.auto_stop'))
  }
  return <span className="text-xs text-muted-foreground">{parts.join(' · ')}</span>
}

export function LiveDot({ status }: { status: LiveStatus }) {
  const { t } = useTranslation()
  const label = t(`context.explorer.${status}`)

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" title={label}>
      <span
        className={cn(
          'size-2 rounded-full',
          status === 'live' && 'bg-emerald-500',
          status === 'connecting' && 'bg-amber-500',
          status === 'offline' && 'bg-destructive'
        )}
      />
      {label}
    </span>
  )
}

interface ButtonsProps {
  controlKey: string
  value?: TimerValue
  /** Large touch targets for the public page */
  large?: boolean
  /** Icon-only, for narrow columns */
  compact?: boolean
}

/** Start/pause toggle + reset, through the public control routes */
export function TimerButtons({ controlKey, value, large = false, compact = false }: ButtonsProps) {
  const { t } = useTranslation()
  const [processing, setProcessing] = useState(false)
  const running = value?.state === 'running'

  const send = (command: 'start' | 'pause' | 'reset') =>
    router.post(
      urlFor(`timers.${command}`, { key: controlKey }),
      {},
      {
        preserveScroll: true,
        preserveState: true,
        onStart: () => setProcessing(true),
        onFinish: () => setProcessing(false),
      }
    )

  const iconSize = large ? 32 : 16
  const toggleLabel = running
    ? t('context.timers.pause')
    : value?.state === 'paused'
      ? t('context.timers.resume')
      : t('context.timers.start')

  if (compact) {
    return (
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          disabled={!value || value.state === 'stopped' || processing}
          onClick={() => send('reset')}
          aria-label={t('context.timers.reset')}
          title={t('context.timers.reset')}
        >
          <RotateCcw size={16} />
        </Button>
        <Button
          size="icon"
          className={cn('size-8', running && 'bg-amber-500 text-white hover:bg-amber-500/90')}
          disabled={!value || processing}
          onClick={() => send(running ? 'pause' : 'start')}
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          {running ? <Pause size={16} /> : <Play size={16} />}
        </Button>
      </div>
    )
  }

  return (
    <div className={cn('grid grid-cols-3 gap-2', large && 'gap-3')}>
      <Button
        variant="outline"
        className={cn(large && 'h-20 text-lg')}
        disabled={!value || value.state === 'stopped' || processing}
        onClick={() => send('reset')}
      >
        <RotateCcw size={iconSize} />
        {t('context.timers.reset')}
      </Button>
      <Button
        className={cn(
          'col-span-2',
          large && 'h-20 text-xl',
          running && 'bg-amber-500 text-white hover:bg-amber-500/90'
        )}
        disabled={!value || processing}
        onClick={() => send(running ? 'pause' : 'start')}
      >
        {running ? <Pause size={iconSize} /> : <Play size={iconSize} />}
        {toggleLabel}
      </Button>
    </div>
  )
}
