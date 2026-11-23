import { useEffect, type ReactNode } from 'react'
import { router, usePage } from '@inertiajs/react'

import { Field, FieldError, FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@workspace/ui/components/select'
import { Textarea } from '@workspace/ui/components/textarea'

import { useTranslation } from '#common/ui/hooks/use_translation'

import {
  ACTION_TYPES,
  CONTEXT_WRITE_OPERATIONS,
  type ActionType,
} from '#rundowns/enums/action_type'
import type { ActionDefinition, MutatorOption } from '#rundowns/types/actions'
import type { CompanionButtonOption } from '#rundowns/types/companion'

import type { Data } from '@generated/data'

export type CompanionServerOption = Data.Rundowns.CompanionServer.Variants['forOption']

// Form-side config: context values are edited as JSON text, numbers may be blank while typing.
export type ActionConfigForm = Record<string, string | number | null>

export function defaultActionConfig(type: ActionType): ActionConfigForm {
  switch (type) {
    case ACTION_TYPES.contextWrite:
      return { path: '', operation: 'set', value: '' }
    case ACTION_TYPES.contextMutator:
      return { name: '' }
    case ACTION_TYPES.companionButton:
      return { companionServerId: null, pageId: '', row: null, column: null }
  }
}

export function actionConfigToForm(row: Data.Rundowns.Action): ActionConfigForm {
  // The generated data type flattens the union: restore the type ↔ config pairing.
  const action = row as unknown as ActionDefinition
  if (action.type === ACTION_TYPES.contextWrite) {
    const { path, operation, value } = action.config
    return {
      path: path ?? '',
      operation,
      value: value === null && operation === 'remove' ? '' : JSON.stringify(value, null, 2),
    }
  }
  return { ...action.config } as ActionConfigForm
}

type FieldsProps = {
  config: ActionConfigForm
  errors: Record<string, string | undefined>
  onChange: (patch: ActionConfigForm) => void
  companionServers: CompanionServerOption[]
}

function ConfigField({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      {children}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

const str = (value: string | number | null | undefined) => (value == null ? '' : String(value))

function ContextWriteFields({ config, errors, onChange }: FieldsProps) {
  const { t } = useTranslation()
  return (
    <>
      <ConfigField
        label={t('rundowns.actions_editor.context_write.path')}
        error={errors['config.path']}
      >
        <Input
          value={str(config.path)}
          placeholder={t('rundowns.actions_editor.context_write.path_placeholder')}
          onChange={(e) => onChange({ path: e.target.value })}
          className="font-mono"
        />
      </ConfigField>
      <ConfigField
        label={t('rundowns.actions_editor.context_write.operation')}
        error={errors['config.operation']}
      >
        <Select
          value={str(config.operation)}
          onValueChange={(next) => onChange({ operation: next })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CONTEXT_WRITE_OPERATIONS.map((operation) => (
              <SelectItem key={operation} value={operation}>
                {t(`rundowns.actions_editor.context_write.operations.${operation}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ConfigField>
      {config.operation !== 'remove' && (
        <ConfigField
          label={t('rundowns.actions_editor.context_write.value')}
          error={errors['config.value']}
        >
          <Textarea
            value={str(config.value)}
            placeholder='"text", 42, {"key": true}'
            onChange={(e) => onChange({ value: e.target.value })}
            className="min-h-20 font-mono"
          />
        </ConfigField>
      )}
    </>
  )
}

function ContextMutatorFields({ config, errors, onChange }: FieldsProps) {
  const { t } = useTranslation()
  // Null when the context engine is unreachable.
  const mutators = useOptionalProp<MutatorOption[] | null>('contextMutators')
  const name = str(config.name)
  // A saved mutator may have been deleted since: keep it selectable.
  const missing = name !== '' && !mutators?.some((m) => m.name === name)

  return (
    <ConfigField
      label={t('rundowns.actions_editor.context_mutator.name')}
      error={
        errors['config.name'] ??
        (mutators === null ? t('rundowns.actions_editor.context_mutator.unavailable') : undefined)
      }
    >
      <Select value={name} disabled={!mutators} onValueChange={(next) => onChange({ name: next })}>
        <SelectTrigger>
          <SelectValue
            placeholder={
              mutators === undefined
                ? t('rundowns.actions_editor.context_mutator.loading')
                : t('rundowns.actions_editor.context_mutator.choose')
            }
          />
        </SelectTrigger>
        <SelectContent>
          {missing && (
            <SelectItem value={name} className="font-mono text-muted-foreground">
              {t('rundowns.actions_editor.context_mutator.missing', { name })}
            </SelectItem>
          )}
          {mutators?.length === 0 && (
            <SelectItem value="__none" disabled>
              {t('rundowns.actions_editor.context_mutator.none')}
            </SelectItem>
          )}
          {mutators?.map((mutator) => (
            <SelectItem key={mutator.name} value={mutator.name}>
              <span className="font-mono">{mutator.name}</span>
              {!mutator.enabled && (
                <span className="text-muted-foreground">
                  {t('rundowns.actions_editor.context_mutator.disabled')}
                </span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ConfigField>
  )
}

// Shared by every editor on the page: a single reload per prop, however many fields need it.
const requested = new Set<string>()

/** Reads an optional page prop, asking the server for it on first use. */
function useOptionalProp<T>(name: string): T | undefined {
  const value = usePage<Record<string, unknown>>().props[name] as T | undefined

  useEffect(() => {
    if (value !== undefined || requested.has(name)) return
    requested.add(name)
    router.reload({ only: [name], onFinish: () => requested.delete(name) })
  }, [name, value])

  return value
}

const buttonKey = (b: { companionServerId: number; pageId: string; row: number; column: number }) =>
  `${b.companionServerId}:${b.pageId}/${b.row}/${b.column}`

function CompanionButtonFields({ config, errors, onChange, companionServers }: FieldsProps) {
  const { t } = useTranslation()
  const buttons = useOptionalProp<CompanionButtonOption[]>('companionButtons')

  const selected =
    config.companionServerId == null || config.pageId === ''
      ? ''
      : buttonKey({
          companionServerId: Number(config.companionServerId),
          pageId: str(config.pageId),
          row: Number(config.row),
          column: Number(config.column),
        })
  // A saved button may be missing from the list (server offline, button removed): keep it selectable.
  const missing = selected !== '' && !buttons?.some((b) => buttonKey(b) === selected)
  const groups = companionServers
    .map((server) => ({
      server,
      buttons: (buttons ?? []).filter((b) => b.companionServerId === server.id),
    }))
    .filter((group) => group.buttons.length > 0)

  return (
    <ConfigField
      label={t('rundowns.actions_editor.companion_button.button')}
      error={
        errors['config.companionServerId'] ??
        errors['config.pageId'] ??
        errors['config.row'] ??
        errors['config.column']
      }
    >
      <Select
        value={selected}
        disabled={!buttons}
        onValueChange={(key) => {
          const button = buttons?.find((b) => buttonKey(b) === key)
          if (!button) return
          onChange({
            companionServerId: button.companionServerId,
            pageId: button.pageId,
            row: button.row,
            column: button.column,
          })
        }}
      >
        <SelectTrigger>
          <SelectValue
            placeholder={
              buttons
                ? t('rundowns.actions_editor.companion_button.choose')
                : t('rundowns.actions_editor.companion_button.loading')
            }
          />
        </SelectTrigger>
        <SelectContent>
          {missing && (
            <SelectItem value={selected} className="text-muted-foreground">
              {t('rundowns.actions_editor.companion_button.missing', {
                position: `${config.row}/${config.column}`,
              })}
            </SelectItem>
          )}
          {groups.length === 0 && buttons && (
            <SelectItem value="__none" disabled>
              {t('rundowns.actions_editor.companion_button.none')}
            </SelectItem>
          )}
          {groups.map(({ server, buttons: serverButtons }) => (
            <SelectGroup key={server.id}>
              {companionServers.length > 1 && <SelectLabel>{server.name}</SelectLabel>}
              {serverButtons.map((button) => (
                <SelectItem key={buttonKey(button)} value={buttonKey(button)}>
                  <span className="font-mono text-muted-foreground">
                    {button.page}/{button.row}/{button.column}
                  </span>
                  <span className="truncate">{button.text}</span>
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </ConfigField>
  )
}

// One fields component per action type: adding a type means adding an entry here.
const FIELDS: Record<ActionType, (props: FieldsProps) => ReactNode> = {
  [ACTION_TYPES.contextWrite]: ContextWriteFields,
  [ACTION_TYPES.contextMutator]: ContextMutatorFields,
  [ACTION_TYPES.companionButton]: CompanionButtonFields,
}

export function ActionConfigFields({ type, ...props }: FieldsProps & { type: ActionType }) {
  const Fields = FIELDS[type]
  return <Fields {...props} />
}
