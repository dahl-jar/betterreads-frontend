import type { ReactNode } from 'react'

import { ReadIcon } from '@/components/icons'

type AuthStatusProps = {
  children: ReactNode
}

export function AuthStatus({ children }: AuthStatusProps) {
  return (
    <p role="status" className="flex items-start gap-2.5 text-sm font-medium text-read">
      <ReadIcon className="mt-0.5 size-[1.125rem] shrink-0" />
      <span>{children}</span>
    </p>
  )
}
