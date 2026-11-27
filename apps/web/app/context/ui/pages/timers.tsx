import { useMemo, useState } from 'react'
import { router } from '@inertiajs/react'
import { EllipsisVertical, ExternalLink, KeyRound, Pencil, Plus, TrashIcon } from 'lucide-react'
import { Trans } from 'react-i18next'

import { Button } from '@workspace/ui/components/button'
import { CopyButton } from '@workspace/ui/components/copy-button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@workspace/ui/components/dropdown-menu'
import { toast } from '@workspace/ui/hooks/use-toast'

import type { InertiaProps } from '#core/ui/types'

import AdminLayout from '#common/ui/components/admin_layout'
import { ConfirmDialog } from '#common/ui/components/confirm_dialog'
import Heading from '#common/ui/components/heading'
import { Main } from '#common/ui/components/main'
import { useTranslation } from '#common/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import type { ContextTimer, TimerValue } from '#context/types/engine'
import { useLiveValues } from '#context/ui/hooks/use_live_values'
import {
  LiveDot,
  TimerButtons,
  TimerFace,
  TimerSummary,
} from '#context/ui/components/timer_controls'
import { TimerSettingsDialog } from '#context/ui/components/timer_settings_dialog'

type Timer = ContextTimer & { key: string }

type PageProps = InertiaProps<{
  /** null when the engine is unreachable */
  timers: Timer[] | null
  engineUrl: string
}>

function TimerCard({ timer, value }: { timer: Timer; value?: TimerValue }) {
  const { t } = useTranslation()
  const [dialog, setDialog] = useState<'edit' | 'key' | 'delete' | null>(null)
  const controlPath = urlFor('timers.show', { key: timer.key })
  const controlUrl = `${window.location.origin}${controlPath}`
  const current = { ...timer, value }

  return (
    <article className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-mono text-sm font-medium">{timer.path}</h3>
          <TimerSummary value={value} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('context.timers.actions')}>
              <EllipsisVertical size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog('edit')} disabled={!value}>
              <Pencil size={16} />
              {t('context.timers.edit')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog('key')}>
              <KeyRound size={16} />
              {t('context.timers.new_link')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onSelect={() => setDialog('delete')}>
              <TrashIcon size={16} />
              {t('context.timers.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <TimerFace value={value} className="text-6xl" />
      <TimerButtons controlKey={timer.key} value={value} />

      <div className="flex items-center gap-1 rounded-md bg-muted py-1 pr-1 pl-3">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          {controlPath}
        </span>
        <CopyButton
          content={controlUrl}
          variant="ghost"
          size="md"
          onCopy={() => toast.success(t('context.timers.link_copied'))}
        />
        <Button variant="ghost" size="icon" asChild>
          <a
            href={controlPath}
            target="_blank"
            rel="noreferrer"
            aria-label={t('context.timers.open_link')}
            title={t('context.timers.open_link')}
          >
            <ExternalLink size={16} />
          </a>
        </Button>
      </div>

      {dialog === 'edit' && (
        <TimerSettingsDialog open onOpenChange={() => setDialog(null)} timer={current} />
      )}
      <ConfirmDialog
        open={dialog === 'key'}
        onOpenChange={() => setDialog(null)}
        title={t('context.timers.new_link_title')}
        desc={t('context.timers.new_link_description')}
        confirmText={t('context.timers.new_link')}
        handleConfirm={() => {
          setDialog(null)
          router.put(
            urlFor('context.timers.key.update', { key: timer.key }),
            {},
            { preserveScroll: true }
          )
        }}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={() => setDialog(null)}
        title={t('context.timers.delete_title')}
        desc={
          <Trans
            i18nKey="context.timers.delete_description"
            values={{ path: timer.path }}
            components={{ strong: <strong /> }}
          />
        }
        destructive
        confirmText={t('context.timers.delete')}
        handleConfirm={() =>
          router.delete(urlFor('context.timers.destroy', { key: timer.key }), {
            preserveScroll: true,
          })
        }
      />
    </article>
  )
}

export default function ContextTimersPage({ timers, engineUrl }: PageProps) {
  const { t } = useTranslation()
  const [creating, setCreating] = useState(false)
  const initial = useMemo(
    () => Object.fromEntries((timers ?? []).map((timer) => [timer.path, timer.value])),
    [timers]
  )
  const { values, status } = useLiveValues<TimerValue>(engineUrl, initial, 'timers')

  return (
    <AdminLayout
      breadcrumbs={[
        { label: t('common.layout.navMain.context') },
        { label: t('context.timers.title') },
      ]}
    >
      <Main>
        <Heading title={t('context.timers.title')} description={t('context.timers.description')}>
          <div className="flex items-center gap-3">
            {timers && timers.length > 0 && <LiveDot status={status} />}
            <Button onClick={() => setCreating(true)} disabled={!timers}>
              <Plus size={16} />
              {t('context.timers.add')}
            </Button>
          </div>
        </Heading>

        {!timers ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {t('context.explorer.unavailable')}
          </p>
        ) : timers.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {t('context.timers.empty')}
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {timers.map((timer) => (
              <TimerCard key={timer.key} timer={timer} value={values[timer.path]} />
            ))}
          </div>
        )}

        {creating && <TimerSettingsDialog open onOpenChange={() => setCreating(false)} />}
      </Main>
    </AdminLayout>
  )
}
