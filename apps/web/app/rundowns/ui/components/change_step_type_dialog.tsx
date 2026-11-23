import { Trans } from 'react-i18next'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@workspace/ui/components/alert-dialog'
import { Button } from '@workspace/ui/components/button'

import { useTranslation } from '#common/ui/hooks/use_translation'

/** Asked when a step with actions changes type: what to do with its actions. */
export function ChangeStepTypeDialog({
  open,
  onOpenChange,
  typeName,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  typeName: string
  onConfirm: (replaceActions: boolean) => void
}) {
  const { t } = useTranslation()

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {/* Twice the default width: the three choices don't fit on one row otherwise. */}
      <AlertDialogContent className="data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-3xl">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{t('rundowns.steps.change_type.title')}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              <Trans
                i18nKey="rundowns.steps.change_type.description"
                values={{ name: typeName }}
                components={{ strong: <span className="font-bold" /> }}
              />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('rundowns.steps.change_type.cancel')}</AlertDialogCancel>
          <Button variant="outline" onClick={() => onConfirm(false)}>
            {t('rundowns.steps.change_type.keep')}
          </Button>
          <Button variant="destructive" onClick={() => onConfirm(true)}>
            {t('rundowns.steps.change_type.replace')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
