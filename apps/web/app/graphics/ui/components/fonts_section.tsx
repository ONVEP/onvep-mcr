import { useState } from 'react'
import { Link, router, useForm } from '@inertiajs/react'
import { Plus, TrashIcon } from 'lucide-react'
import { Trans } from 'react-i18next'

import { Button } from '@workspace/ui/components/button'
import { CopyButton } from '@workspace/ui/components/copy-button'
import { ColumnDef, DataTable } from '@workspace/ui/components/data-table'
import { Input } from '@workspace/ui/components/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@workspace/ui/components/select'
import { TableCell, TableRow } from '@workspace/ui/components/table'
import { toast } from '@workspace/ui/hooks/use-toast'

import { ConfirmDialog } from '#common/ui/components/confirm_dialog'
import { InlineInput } from '#common/ui/components/inline_fields'
import { useTranslation } from '#common/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import { FONT_STYLES, FONT_WEIGHTS, type FontStyle } from '#graphics/enums/font_style'

import type { Data } from '@generated/data'

type FontRow = Data.Graphics.Font.Variants['forList']
type FontAsset = Data.Graphics.Asset.Variants['forList']

type Payload = Pick<FontRow, 'family' | 'assetId' | 'weight' | 'style'>

// Prefixed so a family named like an admin UI font can't restyle this page.
const previewFamily = (family: string) => `cg-preview-${family}`

// The update validator needs the full face, so every inline edit resends it with one field patched.
function saveFont(row: FontRow, patch: Partial<Payload>, onError?: () => void) {
  router.put(
    urlFor('fonts.update', { id: row.id }),
    { family: row.family, assetId: row.assetId, weight: row.weight, style: row.style, ...patch },
    {
      preserveScroll: true,
      preserveState: true,
      onError: (errors) => {
        const first = Object.values(errors)[0]
        if (first) toast.error(first)
        onError?.()
      },
    }
  )
}

function AssetSelect({
  assets,
  value,
  onChange,
}: {
  assets: FontAsset[]
  value: number | null
  onChange: (assetId: number) => void
}) {
  const { t } = useTranslation()
  return (
    <Select value={value ? String(value) : undefined} onValueChange={(id) => onChange(Number(id))}>
      <SelectTrigger size="sm" aria-label={t('graphics.fonts.table.file')} className="w-56">
        <SelectValue placeholder={t('graphics.fonts.new.file_placeholder')} />
      </SelectTrigger>
      <SelectContent>
        {assets.map((asset) => (
          <SelectItem key={asset.id} value={String(asset.id)} className="font-mono">
            {asset.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function WeightSelect({ value, onChange }: { value: number; onChange: (weight: number) => void }) {
  const { t } = useTranslation()
  return (
    <Select value={String(value)} onValueChange={(weight) => onChange(Number(weight))}>
      <SelectTrigger size="sm" aria-label={t('graphics.fonts.table.weight')} className="w-24">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FONT_WEIGHTS.map((weight) => (
          <SelectItem key={weight} value={String(weight)}>
            {weight}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function StyleSelect({ value, onChange }: { value: FontStyle; onChange: (style: FontStyle) => void }) {
  const { t } = useTranslation()
  return (
    <Select value={value} onValueChange={(style) => onChange(style as FontStyle)}>
      <SelectTrigger size="sm" aria-label={t('graphics.fonts.table.style')} className="w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FONT_STYLES.map((style) => (
          <SelectItem key={style} value={style}>
            {t(`graphics.fonts.styles.${style}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function DeleteAction({ row }: { row: FontRow }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        className="h-8 w-8 p-0 text-destructive"
        onClick={() => setOpen(true)}
        aria-label={t('graphics.fonts.actions.delete')}
        title={t('graphics.fonts.actions.delete')}
      >
        <TrashIcon size={16} />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('graphics.fonts.delete.title')}
        desc={
          <Trans
            i18nKey="graphics.fonts.delete.description"
            values={{ name: `${row.family} ${row.weight} ${row.style}` }}
            components={{ strong: <strong /> }}
          />
        }
        destructive
        confirmText={t('graphics.fonts.actions.delete')}
        handleConfirm={() =>
          router.delete(urlFor('fonts.destroy', { id: row.id }), {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
          })
        }
      />
    </>
  )
}

function NewFontRow({ assets, columnCount }: { assets: FontAsset[]; columnCount: number }) {
  const { t } = useTranslation()

  const form = useForm<Omit<Payload, 'assetId'> & { assetId: number | null }>({
    family: '',
    assetId: null,
    weight: 400,
    style: 'normal',
  })

  const submit = () =>
    form.post(urlFor('fonts.store'), {
      preserveScroll: true,
      onSuccess: () => form.reset('assetId'),
    })

  const error = Object.values(form.errors)[0]

  return (
    <>
      <TableRow className="hover:bg-transparent">
        <TableCell>
          <Input
            aria-label={t('graphics.fonts.table.family')}
            placeholder={t('graphics.fonts.new.family_placeholder')}
            value={form.data.family}
            onChange={(e) => form.setData('family', e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                submit()
              }
            }}
            aria-invalid={!!form.errors.family}
            className="h-7 font-mono"
          />
        </TableCell>
        <TableCell>
          <AssetSelect
            assets={assets}
            value={form.data.assetId}
            onChange={(assetId) => form.setData('assetId', assetId)}
          />
        </TableCell>
        <TableCell>
          <WeightSelect value={form.data.weight} onChange={(w) => form.setData('weight', w)} />
        </TableCell>
        <TableCell>
          <StyleSelect value={form.data.style} onChange={(s) => form.setData('style', s)} />
        </TableCell>
        <TableCell />
        <TableCell>
          <Button
            size="icon"
            className="size-8"
            onClick={submit}
            disabled={form.processing}
            aria-label={t('graphics.fonts.actions.add')}
            title={t('graphics.fonts.actions.add')}
          >
            <Plus size={16} />
          </Button>
        </TableCell>
      </TableRow>
      {error && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columnCount} className="text-sm text-destructive">
            {error}
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

export function FontsSection({ fonts, assets }: { fonts: FontRow[]; assets: FontAsset[] }) {
  const { t } = useTranslation()
  const urlOf = (assetId: number) => assets.find((asset) => asset.id === assetId)?.url

  const columns: ColumnDef<FontRow>[] = [
    {
      id: 'family',
      header: t('graphics.fonts.table.family'),
      cell: ({ row }) => (
        <InlineInput
          aria-label={t('graphics.fonts.table.family')}
          value={row.original.family}
          onCommit={(family, revert) => saveFont(row.original, { family }, revert)}
          className="font-mono"
        />
      ),
    },
    {
      id: 'file',
      header: t('graphics.fonts.table.file'),
      cell: ({ row }) => (
        <AssetSelect
          assets={assets}
          value={row.original.assetId}
          onChange={(assetId) => saveFont(row.original, { assetId })}
        />
      ),
    },
    {
      id: 'weight',
      header: t('graphics.fonts.table.weight'),
      meta: { columnClasses: 'w-[112px]' },
      cell: ({ row }) => (
        <WeightSelect
          value={row.original.weight}
          onChange={(weight) => saveFont(row.original, { weight })}
        />
      ),
    },
    {
      id: 'style',
      header: t('graphics.fonts.table.style'),
      meta: { columnClasses: 'w-[136px]' },
      cell: ({ row }) => (
        <StyleSelect
          value={row.original.style}
          onChange={(style) => saveFont(row.original, { style })}
        />
      ),
    },
    {
      id: 'usage',
      header: t('graphics.fonts.table.usage'),
      cell: ({ row }) => {
        const usage = `font-${row.original.family}`
        return (
          <span className="flex items-center gap-2">
            <span
              className="text-base"
              style={{
                fontFamily: `'${previewFamily(row.original.family)}'`,
                fontWeight: row.original.weight,
                fontStyle: row.original.style,
              }}
            >
              Aa
            </span>
            <span className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
              {usage}
              <CopyButton
                content={usage}
                variant="ghost"
                size="sm"
                aria-label={t('graphics.fonts.actions.copy')}
              />
            </span>
          </span>
        )
      },
    },
    {
      id: 'actions',
      meta: { columnClasses: 'w-[52px]' },
      cell: ({ row }) => <DeleteAction row={row.original} />,
    },
  ]

  return (
    <section className="grid gap-2">
      <style>
        {fonts
          .map(
            (font) =>
              `@font-face { font-family: '${previewFamily(font.family)}'; src: url('${urlOf(font.assetId)}'); font-weight: ${font.weight}; font-style: ${font.style}; }`
          )
          .join('\n')}
      </style>
      <div>
        <h2 className="text-base font-medium">{t('graphics.fonts.section.title')}</h2>
        <p className="text-sm text-muted-foreground">
          <Trans
            i18nKey="graphics.fonts.section.description"
            components={{ link: <Link href={urlFor('assets.index')} className="underline" /> }}
          />
        </p>
      </div>
      <div className="overflow-auto px-1 py-1">
        <DataTable
          columns={columns}
          data={fonts}
          t={t}
          footer={<NewFontRow assets={assets} columnCount={columns.length} />}
        />
      </div>
    </section>
  )
}
