import { useState } from 'react'
import { useForm } from '@inertiajs/react'
import { Plus, Save, TrashIcon, XIcon } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'
import { Field, FieldDescription, FieldError, FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@workspace/ui/components/select'

import { useTranslation } from '#common/ui/hooks/use_translation'

import { ACTION_TYPES, type ActionType } from '#rundowns/enums/action_type'
import {
  ActionConfigFields,
  actionConfigToForm,
  defaultActionConfig,
  type ActionConfigForm,
  type CompanionServerOption,
} from '#rundowns/ui/components/action_config_fields'
import { DeleteDialog } from '#rundowns/ui/components/delete_dialog'

import type { Data } from '@generated/data'

type ActionRow = Data.Rundowns.Action

type ActionFormData = {
  type: ActionType
  delay: number | null
  config: ActionConfigForm
}

type Urls = {
  store: string
  action: (id: number) => string
}

function ActionEditor({
  action,
  urls,
  companionServers,
}: {
  action?: ActionRow
  urls: Urls
  companionServers: CompanionServerOption[]
}) {
  const { t } = useTranslation()
  const [openDelete, setOpenDelete] = useState(false)
  const initial: ActionFormData = action
    ? { type: action.type, delay: action.delay, config: actionConfigToForm(action) }
    : {
        type: ACTION_TYPES.contextWrite,
        delay: 0,
        config: defaultActionConfig(ACTION_TYPES.contextWrite),
      }
  const form = useForm<ActionFormData>(initial)
  const errors = form.errors as Record<string, string | undefined>

  const submit = () => {
    const options = { preserveScroll: true, preserveState: true }
    if (action) form.put(urls.action(action.id), options)
    else form.post(urls.store, { ...options, onSuccess: () => form.reset() })
  }

  return (
    // Fields keep the base background so they stand out on the muted card.
    <div
      className={cn(
        'flex flex-col gap-2 rounded-md border bg-muted p-3',
        '[&_[data-slot=input]]:bg-background! [&_[data-slot=textarea]]:bg-background! [&_[data-slot=select-trigger]]:bg-background!'
      )}
    >
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <Field data-invalid={!!errors.type}>
          <FieldLabel>{t('rundowns.actions_editor.type')}</FieldLabel>
          <Select
            value={form.data.type}
            onValueChange={(next) =>
              form.setData((data) => ({
                ...data,
                type: next as ActionType,
                config: defaultActionConfig(next as ActionType),
              }))
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(ACTION_TYPES).map((type) => (
                <SelectItem key={type} value={type}>
                  {t(`rundowns.actions_editor.types.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.type && <FieldError>{errors.type}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.delay}>
          <FieldLabel>{t('rundowns.actions_editor.delay')}</FieldLabel>
          <Input
            type="number"
            step={100}
            value={form.data.delay ?? ''}
            onChange={(e) =>
              form.setData('delay', e.target.value === '' ? null : Number(e.target.value))
            }
            className="font-mono"
          />
          {errors.delay && <FieldError>{errors.delay}</FieldError>}
        </Field>
      </div>

      <ActionConfigFields
        type={form.data.type}
        config={form.data.config}
        errors={errors}
        companionServers={companionServers}
        onChange={(patch) =>
          form.setData((data) => ({ ...data, config: { ...data.config, ...patch } }))
        }
      />

      <div className="flex justify-end gap-2">
        {action && (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => setOpenDelete(true)}
          >
            <TrashIcon size={16} />
            {t('rundowns.actions.delete')}
          </Button>
        )}
        <Button
          size="sm"
          onClick={submit}
          disabled={form.processing || (!!action && !form.isDirty)}
        >
          {action ? <Save size={16} /> : <Plus size={16} />}
          {action ? t('rundowns.actions.save') : t('rundowns.actions.add')}
        </Button>
      </div>

      {action && (
        <DeleteDialog
          open={openDelete}
          onOpenChange={setOpenDelete}
          url={urls.action(action.id)}
          name={t(`rundowns.actions_editor.types.${action.type}`)}
          titleKey="rundowns.actions_editor.delete.title"
          descriptionKey="rundowns.actions_editor.delete.description"
          preserveState
        />
      )}
    </div>
  )
}

// Small triangle on the left edge of the selected table row, drawn by CSS on its first cell so
// the memoized columns don't depend on the selection (and the row's own borders stay untouched).
export const SELECTED_ROW_MARKER =
  "[&>td:first-child]:relative [&>td:first-child]:before:absolute [&>td:first-child]:before:top-1/2 [&>td:first-child]:before:left-0 [&>td:first-child]:before:-translate-y-1/2 [&>td:first-child]:before:border-y-[6px] [&>td:first-child]:before:border-l-[8px] [&>td:first-child]:before:border-y-transparent [&>td:first-child]:before:border-l-primary [&>td:first-child]:before:content-['']"

/** Actions of the selected step or step type, rendered in the layout's `aside` column. */
export function ActionsPanel({
  title,
  actions,
  urls,
  companionServers,
  onClose,
}: {
  title: string
  actions: ActionRow[]
  urls: Urls
  companionServers: CompanionServerOption[]
  onClose: () => void
}) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          onClick={onClose}
          aria-label={t('rundowns.actions.cancel')}
        >
          <XIcon size={16} />
        </Button>
      </div>
      {actions.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('rundowns.actions_editor.empty')}</p>
      )}
      {actions.map((action) => (
        // Keyed on content so a saved server value resets the form.
        <ActionEditor
          key={`${action.id}-${JSON.stringify(action)}`}
          action={action}
          urls={urls}
          companionServers={companionServers}
        />
      ))}
      <FieldDescription>{t('rundowns.actions_editor.new')}</FieldDescription>
      <ActionEditor urls={urls} companionServers={companionServers} />
    </div>
  )
}
