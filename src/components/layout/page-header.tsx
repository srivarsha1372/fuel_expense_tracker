import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MotorcycleSwitcher } from './motorcycle-switcher'

/** Large iOS-style page title with optional bike switcher and trailing action. */
export function PageHeader({
  title,
  subtitle,
  action,
  showSwitcher = true,
  className,
}: {
  title: string
  subtitle?: ReactNode
  action?: ReactNode
  showSwitcher?: boolean
  className?: string
}) {
  return (
    <header className={cn('pt-safe mb-4', className)}>
      <div className="flex min-h-12 items-center justify-between gap-3 pt-3">
        {showSwitcher ? <MotorcycleSwitcher /> : <span />}
        {action}
      </div>
      <h1 className="mt-1 text-[32px] font-bold leading-tight tracking-tight">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  )
}

/** Compact header for focused task screens (forms). */
export function TaskHeader({ title, trailing }: { title: string; trailing?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="pt-safe sticky top-0 z-20 -mx-4 mb-4 border-b bg-background/90 backdrop-blur-xl md:-mx-8">
      <div className="grid h-13 grid-cols-[1fr_auto_1fr] items-center px-2">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="flex h-11 items-center gap-0.5 justify-self-start rounded-md px-2 text-[15px] font-medium text-primary"
        >
          <ChevronLeft className="size-5" aria-hidden />
          Back
        </button>
        <h1 className="text-[17px] font-semibold">{title}</h1>
        <div className="justify-self-end">{trailing}</div>
      </div>
    </header>
  )
}
