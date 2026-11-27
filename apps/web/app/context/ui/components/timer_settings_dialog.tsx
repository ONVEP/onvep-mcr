import React from 'react'
import { useForm } from '@inertiajs/react'
import { Plus, X } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import { Checkbox } from '@workspace/ui/components/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@workspace/ui/components/dialog'
import { Field, FieldLabel } from '@workspace/ui/components/field'
import { FieldErrorBag } from '@workspace/ui/components/field-error-bag'
import { Input } from '@workspace/ui/components/input'

import { useTranslation } from '#common/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import type { TimerValue } from '#context/types/engine'
import { clockToIso, isoToClock } from '#context/ui/utils/durations'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Omitted: creates a timer */
  timer?: { key: string; path: string; value?: TimerValue }
}

type FormData = {
  path: string
  durations: string[]
  loop: boolean
  autoStop: boolean
}

function initialData(timer: Props['timer']): FormData {
  return {
    path: timer?.path ?? '',
    durations: timer?.value?.countdown_durations?.map(isoToClock) ?? [],
    loop: timer?.value?.loop ?? false,
    autoStop: timer?.value?.auto_stop ?? false,
  }
}

export function TimerSettingsDialog({ open, onOpenChange, timer }: Props) {
  const { t } = useTranslation()
  const form = useForm<FormData>(initialData(timer))
  const { data, setData, processing } = form
  const invalid = data.durations.map((clock) => clockToIso(clock) === null)
  const hasDurations = data.durations.length > 0

  form.transform(({ path, durations, loop, autoStop }) => ({
    path,
    countdownDurations: durations.length ? durations.map(clockToIso) : null,
    loop: durations.length > 0 && loop,
    autoStop: durations.length > 0 && !loop && autoStop,
  }))

  const setDuration = (index: number, value: string) =>
    setData(
      'durations',
      data.durations.map((clock, i) => (i === index ? value : clock))
    )

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (processing || invalid.some(Boolean)) return
    const options = { preserveScroll: true, onSuccess: () => onOpenChange(false) }
    if (timer) form.put(urlFor('context.timers.update', { key: timer.key }), options)
    else form.post(urlFor('context.timers.store'), options)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(state) => {
        onOpenChange(state)
        if (!state) form.setData(initialData(timer))
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>
            {timer ? t('context.timers.edit_title') : t('context.timers.create_title')}
          </DialogTitle>
          <DialogDescription>
            {timer?.path ?? t('context.timers.create_description')}
          </DialogDescription>
        </DialogHeader>

        <form id="timer-form" onSubmit={submit} className="grid gap-5">
          {!timer && (
            <Field>
              <FieldLabel htmlFor="timer-path">{t('context.timers.path')}</FieldLabel>
              <Input
                id="timer-path"
                value={data.path}
                onChange={(e) => setData('path', e.target.value)}
                placeholder="clocks.main"
                autoCapitalize="off"
                autoCorrect="off"
                className="font-mono"
                required
              />
              <FieldErrorBag errors={form.errors} field="path" />
            </Field>
          )}

          <Field>
            <FieldLabel>{t('context.timers.durations')}</FieldLabel>
            <p className="text-xs text-muted-foreground">{t('context.timers.durations_hint')}</p>
            <ol className="grid gap-2">
              {data.durations.map((clock, index) => (
                <li key={index} className="flex items-center gap-2">
                  <span className="w-5 text-right text-xs text-muted-foreground">{index + 1}.</span>
                  <Input
                    value={clock}
                    onChange={(e) => setDuration(index, e.target.value)}
                    placeholder="5:00"
                    inputMode="numeric"
                    aria-label={t('context.timers.duration', { index: index + 1 })}
                    aria-invalid={invalid[index]}
                    className="font-mono"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('context.timers.remove_duration')}
                    onClick={() =>
                      setData(
                        'durations',
                        data.durations.filter((_, i) => i !== index)
                      )
                    }
                  >
                    <X size={16} />
                  </Button>
                </li>
              ))}
            </ol>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() => setData('durations', [...data.durations, ''])}
            >
              <Plus size={16} />
              {t('context.timers.add_duration')}
            </Button>
          </Field>

          {hasDurations && (
            <div className="grid gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={data.loop}
                  onCheckedChange={(checked) => setData('loop', checked === true)}
                />
                {t('context.timers.loop_label')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={!data.loop && data.autoStop}
                  disabled={data.loop}
                  onCheckedChange={(checked) => setData('autoStop', checked === true)}
                />
                {t('context.timers.auto_stop_label')}
              </label>
            </div>
          )}
        </form>

        <DialogFooter className="gap-y-2">
          <DialogClose asChild>
            <Button variant="outline" disabled={processing}>
              {t('context.timers.cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form="timer-form" disabled={processing || invalid.some(Boolean)}>
            {timer ? t('context.timers.save') : t('context.timers.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
