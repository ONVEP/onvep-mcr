import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { router } from '@inertiajs/react'
import { ArrowDownToLine, Link2, ListClock, Play, Radio, SkipForward, Square } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import { ColumnDef, DataTable } from '@workspace/ui/components/data-table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@workspace/ui/components/select'
import { cn } from '@workspace/ui/lib/utils'

import type { InertiaProps } from '#core/ui/types'

import AuthenticatedLayout from '#common/ui/components/authenticated_layout'
import Heading from '#common/ui/components/heading'
import { Main } from '#common/ui/components/main'
import useCan from '#common/ui/hooks/use_can'
import { useTranslation } from '#common/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import type { ContextTimer } from '#context/types/engine'
import { TimersColumn } from '#context/ui/components/timers_column'

import type { LiveState } from '#rundowns/types/live'
import { formatDuration } from '#rundowns/ui/components/duration'
import { useLiveChannel } from '#rundowns/ui/hooks/use_live_channel'

import type { Data } from '@generated/data'

type StepRow = Data.Rundowns.Step.Variants['forTimeline']

type PageProps = InertiaProps<{
  live: LiveState & { serverNow: number }
  rundown: Data.Rundowns.Rundown.Variants['forShow'] | null
  steps: StepRow[]
  rundowns: Data.Rundowns.Rundown.Variants['forList'][]
  /** null when the context engine is unreachable */
  timers: (ContextTimer & { key: string })[] | null
  engineUrl: string
}>

const NONE = 'none'

/**
 * Seconds the current step has been playing, by the server clock, and whether it ran
 * past its planned duration (flips on its own when the time comes).
 */
function usePlayback(live: PageProps['live'], plannedDuration: number | undefined) {
  // Measured once per server snapshot: the offset between the two clocks.
  const clockOffset = useMemo(() => live.serverNow - Date.now(), [live.serverNow])
  const elapsed = useMemo(
    () =>
      live.startedAt === null ? 0 : Math.max(0, (Date.now() + clockOffset - live.startedAt) / 1000),
    [live.startedAt, clockOffset]
  )
  const remaining = plannedDuration === undefined ? Infinity : plannedDuration - elapsed
  const [overrun, setOverrun] = useState(remaining <= 0)

  useEffect(() => {
    setOverrun(remaining <= 0)
    if (remaining <= 0 || remaining === Infinity) return
    const timer = setTimeout(() => setOverrun(true), remaining * 1000)
    return () => clearTimeout(timer)
  }, [remaining])

  return { elapsed, overrun, clockOffset }
}

/**
 * The wait before the step up next starts at its hard time: from the end of the current
 * step (or from when the wait was armed, if later) to that time. Null when there is no
 * wait: the hard time comes before that end, so the step starts at it like an autonext.
 */
function waitWindow(
  live: PageProps['live'],
  current: StepRow | undefined,
  clockOffset: number
): { stepId: number; duration: number; delay: number } | null {
  const { hardStart } = live
  if (!hardStart) return null
  const currentEnd =
    current && live.startedAt !== null
      ? live.startedAt + current.plannedDuration * 1000
      : hardStart.armedAt
  const from = Math.max(hardStart.armedAt, currentEnd)
  const duration = (hardStart.at - from) / 1000
  if (duration <= 0) return null
  return { stepId: hardStart.stepId, duration, delay: (from - (Date.now() + clockOffset)) / 1000 }
}

// Thin bar along the top border of the waiting row; a positive delay holds it empty
// until the current step's planned end.
function waitStyle({ duration, delay }: { duration: number; delay: number }): CSSProperties {
  return {
    backgroundImage: 'linear-gradient(var(--color-primary), var(--color-primary))',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'left top',
    backgroundSize: '0% 4px',
    animation: `live-wait ${duration}s linear ${delay}s both`,
  }
}

function progressStyle(
  color: string,
  duration: number,
  elapsed: number,
  overrun: boolean
): CSSProperties {
  const fill = `color-mix(in srgb, ${color} 45%, transparent)`
  return {
    backgroundImage: `linear-gradient(${fill}, ${fill})`,
    backgroundRepeat: 'no-repeat',
    backgroundSize: '100% 100%',
    // Past its planned duration the full row blinks. Before that, a negative delay starts
    // the fill where the step is at (page reloaded mid-step).
    animation: overrun
      ? 'live-overrun 1s ease-in-out infinite'
      : `live-progress ${duration}s linear ${-elapsed}s both`,
  }
}

export default function LivePage({ live, rundown, steps, rundowns, timers, engineUrl }: PageProps) {
  const { t } = useTranslation()
  const { operateLive: canOperate } = useCan()
  useLiveChannel(live.seq)

  const currentIndex = steps.findIndex((step) => step.id === live.currentStepId)
  const current = currentIndex === -1 ? undefined : steps[currentIndex]
  const lastIndex = steps.findIndex((step) => step.id === live.lastStepId)
  const cuedIndex = steps.findIndex((step) => step.id === live.cuedStepId)
  // Stopped: the step `next` will play (the cued one, else the one after the last played).
  const upNextIndex = cuedIndex !== -1 ? cuedIndex : lastIndex + 1
  const { elapsed, overrun, clockOffset } = usePlayback(live, current?.plannedDuration)
  // Memoized: a new delay on every render would restart the animation.
  const wait = useMemo(
    () => waitWindow(live, current, clockOffset),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live.hardStart, live.startedAt, current?.plannedDuration, clockOffset]
  )

  const post = (name: 'live.next.store' | 'live.stop.store') =>
    router.post(urlFor(name), {}, { preserveScroll: true, preserveState: true })

  const stepCount = steps.length
  const columns = useMemo<ColumnDef<StepRow>[]>(
    () => [
      {
        id: 'order',
        header: '#',
        meta: { columnClasses: 'relative w-[48px] text-muted-foreground' },
        cell: ({ row }) => (
          <>
            <span className="inline-block w-5 text-center">{row.index + 1}</span>
            {row.original.autoNext && row.index < stepCount - 1 && (
              // Straddles the border with the next row to show the two steps are chained.
              <span
                className="absolute bottom-0 left-2 z-10 flex w-5 translate-y-1/2 justify-center"
                title={t('rundowns.steps.table.auto_next')}
              >
                <span className="flex size-6 items-center justify-center rounded-full border bg-background text-foreground shadow-xs">
                  <Link2
                    size={16}
                    aria-label={t('rundowns.steps.table.auto_next')}
                    className="rotate-90"
                  />
                </span>
              </span>
            )}
          </>
        ),
      },
      {
        id: 'waitUntil',
        header: () => (
          <span title={t('rundowns.steps.table.wait_until')}>
            <ListClock
              size={16}
              aria-label={t('rundowns.steps.table.wait_until')}
              className="mx-auto"
            />
          </span>
        ),
        meta: { columnClasses: 'w-[44px] text-center' },
        cell: ({ row }) =>
          row.original.waitUntil !== null && (
            <ListClock
              size={14}
              className="mx-auto text-muted-foreground"
              aria-label={t('rundowns.steps.table.wait_until')}
            />
          ),
      },
      {
        id: 'plannedPlayTime',
        header: t('rundowns.steps.table.planned_play_time'),
        meta: { columnClasses: 'w-[130px]' },
        cell: ({ row }) => <span className="font-mono">{row.original.plannedPlayTime}</span>,
      },
      {
        id: 'plannedDuration',
        header: t('rundowns.steps.table.planned_duration'),
        meta: { columnClasses: 'w-[110px]' },
        cell: ({ row }) => (
          <span className="font-mono">{formatDuration(row.original.plannedDuration)}</span>
        ),
      },
      {
        id: 'title',
        header: t('rundowns.steps.table.title'),
        cell: ({ row }) => <span className="block truncate font-medium">{row.original.title}</span>,
      },
      {
        id: 'type',
        header: t('rundowns.steps.table.type'),
        meta: { columnClasses: 'hidden md:table-cell w-[180px]' },
        cell: ({ row }) => row.original.stepType.name,
      },
      {
        id: 'autoNext',
        header: () => (
          <span title={t('rundowns.steps.table.auto_next')}>
            <Link2 />
          </span>
        ),
        meta: { columnClasses: 'w-[60px] text-center' },
        cell: ({ row }) =>
          row.original.autoNext && (
            <ArrowDownToLine
              size={14}
              className="mx-auto text-muted-foreground"
              aria-label={t('rundowns.steps.table.auto_next')}
            />
          ),
      },
      ...(canOperate
        ? [
            {
              id: 'play',
              meta: { columnClasses: 'w-[52px]' },
              cell: ({ row }) => (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title={t('rundowns.live.play_step')}
                  aria-label={t('rundowns.live.play_step')}
                  onClick={() =>
                    router.post(
                      urlFor('live.steps.play', { id: row.original.id }),
                      {},
                      { preserveScroll: true, preserveState: true }
                    )
                  }
                >
                  <Play className="size-4" />
                </Button>
              ),
            } satisfies ColumnDef<StepRow>,
          ]
        : []),
    ],
    [t, stepCount, canOperate]
  )

  return (
    <AuthenticatedLayout fullScreen breadcrumbs={[{ label: t('rundowns.live.title') }]}>
      <Main fixed>
        <Heading
          title={rundown?.name ?? t('rundowns.live.title')}
          description={
            rundown
              ? t('rundowns.show.starts_at', { time: rundown.startTime })
              : t('rundowns.live.description')
          }
        >
          {canOperate && (
            <Select
              value={live.rundownId === null ? NONE : String(live.rundownId)}
              onValueChange={(value) =>
                router.post(
                  urlFor('live.on_air.store'),
                  { rundownId: value === NONE ? null : Number(value) },
                  { preserveScroll: true }
                )
              }
            >
              <SelectTrigger className="w-64" aria-label={t('rundowns.live.select_placeholder')}>
                <Radio size={16} className={cn(live.rundownId !== null && 'text-destructive')} />
                <SelectValue placeholder={t('rundowns.live.select_placeholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t('rundowns.live.none')}</SelectItem>
                {rundowns.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Heading>

        <div className="flex min-h-0 flex-1 gap-4">
          {/* Positions the floating controls over the rundown, clear of the timers column. */}
          <div className="relative flex min-w-0 flex-1 flex-col">
            {rundown ? (
              // Bottom padding keeps the last rows clear of the floating controls.
              <div className="flex-1 overflow-auto px-1 pt-1 pb-28">
                <DataTable
                  columns={columns}
                  data={steps}
                  t={t}
                  pagination={false}
                  showEmptyRow={false}
                  getRowProps={(row) => {
                    const step = row.original
                    const isCurrent = step.id === current?.id
                    const tint = `color-mix(in srgb, ${step.stepType.color} 12%, transparent)`
                    return {
                      className: cn(
                        step.waitUntil !== null && 'border-t-2 border-t-primary',
                        // Dimmed so the wait bar drawn under it stands out.
                        step.id === wait?.stepId && 'border-t-primary/30',
                        // Already played or skipped: behind the current step, or the one up next.
                        row.index < (currentIndex === -1 ? upNextIndex : currentIndex) &&
                          'opacity-50',
                        isCurrent && 'font-semibold',
                        currentIndex === -1 &&
                          row.index === upNextIndex &&
                          'shadow-[inset_4px_0_0_var(--color-primary)]'
                      ),
                      style: {
                        backgroundColor: tint,
                        // Waiting for the next step's hard time is expected: no blink meanwhile.
                        ...(isCurrent &&
                          progressStyle(
                            step.stepType.color,
                            step.plannedDuration,
                            elapsed,
                            overrun && live.hardStart === null
                          )),
                        ...(step.id === wait?.stepId && waitStyle(wait)),
                      },
                    }
                  }}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                <Radio className="text-muted-foreground" size={32} />
                <p className="font-medium">{t('rundowns.live.empty')}</p>
                <p className="text-sm text-muted-foreground">
                  {t('rundowns.live.empty_description')}
                </p>
              </div>
            )}

            {canOperate && (
              <div className="absolute right-6 bottom-6 z-20 flex gap-4">
                <Button
                  variant="destructive"
                  size="lg"
                  className="h-16 px-8 text-lg"
                  disabled={live.currentStepId === null && live.hardStart === null}
                  onClick={() => post('live.stop.store')}
                >
                  <Square className="size-6" />
                  {t('rundowns.live.stop')}
                </Button>
                <Button
                  size="lg"
                  className="h-16 px-8 text-lg"
                  disabled={live.rundownId === null}
                  onClick={() => post('live.next.store')}
                >
                  <SkipForward className="size-6" />
                  {t('rundowns.live.next')}
                </Button>
              </div>
            )}
          </div>

          <TimersColumn
            timers={timers}
            engineUrl={engineUrl}
            canOperate={canOperate}
            className="hidden pt-1 lg:flex"
          />
        </div>
      </Main>
    </AuthenticatedLayout>
  )
}
