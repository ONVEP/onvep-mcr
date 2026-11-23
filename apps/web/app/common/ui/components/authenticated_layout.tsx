import React from 'react'

import { ModalRoot } from 'adonis-inertia-modal/react'
import { Toaster } from '@workspace/ui/components/sonner'
import { cn } from '@workspace/ui/lib/utils'

import { AppHeader } from '#common/ui/components/app_header'
import { AsideColumn } from '#common/ui/components/aside_column'
import Breadcrumb from '#common/ui/components/breadcrumbs'

import useUser from '#auth/ui/hooks/use_user'
import useFlashToasts from '#common/ui/hooks/use_flash_toasts'

interface BreadcrumbItemProps {
  label: string
  href?: string
}

interface AuthenticatedLayoutProps extends React.PropsWithChildren {
  breadcrumbs?: BreadcrumbItemProps[]
  // Drops the max-width and fills the viewport height: the page handles its own scrolling.
  fullScreen?: boolean
  // Right column beside the main one, scrolling on its own (e.g. an editor for the selection).
  aside?: React.ReactNode
}

const EMPTY_BREADCRUMBS: BreadcrumbItemProps[] = []

export default function AuthenticatedLayout({
  children,
  breadcrumbs = EMPTY_BREADCRUMBS,
  fullScreen = false,
  aside,
}: AuthenticatedLayoutProps) {
  const user = useUser()

  useFlashToasts()

  if (!user) {
    return null
  }

  return (
    <>
      <Toaster />
      <div className="h-svh flex flex-col overflow-hidden">
        <AppHeader />

        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <div className="border-sidebar-border/70 flex w-full border-b shrink-0">
              <div
                className={cn(
                  'mx-auto flex h-12 w-full items-center justify-start px-6',
                  !fullScreen && 'max-w-7xl'
                )}
              >
                <Breadcrumb breadcrumbs={breadcrumbs} />
              </div>
            </div>

            <main
              className={cn(
                'mx-auto flex w-full flex-col gap-4 px-6',
                fullScreen ? 'min-h-0 flex-1' : 'h-full max-w-7xl'
              )}
            >
              {children}
            </main>
          </div>
          {aside && <AsideColumn>{aside}</AsideColumn>}
        </div>
      </div>
      <ModalRoot />
    </>
  )
}
