import { useMemo } from 'react'
import { Timer } from 'lucide-react'

import { cn } from '@workspace/ui/lib/utils'

import { useTranslation } from '#common/ui/hooks/use_translation'

import type { ContextTimer, TimerValue } from '#context/types/engine'
import { LiveDot, STATE_COLORS, TimerButtons } from '#context/ui/components/timer_controls'
import { useLiveValues } from '#context/ui/hooks/use_live_values'

interface Props {
  /** null when the context engine is unreachable */
  timers: (ContextTimer & { key: string })[] | null
  engineUrl: string
  /** Without it, timers are only shown */
  canOperate: boolean
  /** Page prop holding `timers`, reloaded after a disconnection */
  prop?: string
  className?: string
}

/** Narrow live list of every timer with start/pause and reset at hand. */
export function TimersColumn({ timers, engineUrl, canOperate, prop = 'timers', className }: Props) {
  const { t } = useTranslation()
  const initial = useMemo(
    () => Object.fromEntries((timers ?? []).map((timer) => [timer.path, timer.value])),
    [timers]
  )
  const { values, status } = useLiveValues<TimerValue>(engineUrl, initial, prop)

  return (
    <aside className={cn('flex w-56 shrink-0 flex-col gap-2 overflow-y-auto', className)}>
      <header className="flex items-center justify-between gap-2 px-1">
        <h2 className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <Timer size={14} />
          {t('context.timers.title')}
        </h2>
        {timers && timers.length > 0 && <LiveDot status={status} />}
      </header>

      {!timers ? (
        <p className="px-1 text-xs text-muted-foreground">{t('context.timers.unavailable')}</p>
      ) : timers.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">{t('context.timers.none')}</p>
      ) : (
        <ul className="grid gap-2">
          {timers.map((timer) => {
            const value = values[timer.path]
            return (
              <li key={timer.key} className="flex items-center gap-2 rounded-lg border bg-card p-2">
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate font-mono text-xs text-muted-foreground"
                    title={timer.path}
                  >
                    {timer.path}
                  </p>
                  <p
                    className={cn(
                      'font-mono text-2xl leading-tight font-semibold tabular-nums',
                      value ? STATE_COLORS[value.state] : 'text-muted-foreground'
                    )}
                    title={value ? t(`context.timers.states.${value.state}`) : undefined}
                  >
                    {value?.time_text || '–:––'}
                  </p>
                </div>
                {canOperate && <TimerButtons controlKey={timer.key} value={value} compact />}
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}
