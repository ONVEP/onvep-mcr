import React from 'react'

/** Right column of a layout: full height, scrolls independently of the main column. */
export function AsideColumn({ children }: React.PropsWithChildren) {
  return (
    <aside className="w-[26rem] max-w-full shrink-0 overflow-y-auto border-l bg-background">
      {children}
    </aside>
  )
}
