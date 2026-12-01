import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type PublicPageShellProps = {
  children: ReactNode
  currentRoute?: 'home' | 'track' | 'register'
  className?: string
}

/**
 * Mobile-first single-column shell for public pages (20px gutters, 440px column, >=44px targets).
 */
export function PublicPageShell({
  children,
  currentRoute = 'home',
  className,
}: PublicPageShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card pt-safe">
        <div className="mx-auto flex h-14 w-full max-w-110 items-center justify-between gap-3 px-5">
          <Link
            to="/"
            className="-ml-1.5 inline-flex min-h-11 items-center gap-2.5 rounded-xl px-1.5 transition-transform active:scale-[0.98]"
          >
            <AppLogoMark size="sm" />
            <span className="font-display text-base font-extrabold tracking-tight text-foreground">
              BabehWash
            </span>
          </Link>

          <nav aria-label="Navigasi publik" className="flex items-center gap-2">
            {currentRoute !== 'home' ? (
              <Link
                to="/"
                className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-11 px-3')}
              >
                Lacak
              </Link>
            ) : null}
            <Link
              to="/login"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-11 px-4')}
            >
              Masuk
            </Link>
          </nav>
        </div>
      </header>

      <main className={cn('mx-auto w-full max-w-110 flex-1 px-5 py-6 sm:py-8', className)}>
        {children}
      </main>

      <footer className="border-t border-border/70 bg-card/60 pb-safe">
        <div className="mx-auto flex w-full max-w-110 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
          <span className="text-sm font-medium text-muted-foreground">BabehWash Laundry</span>
          <div className="flex flex-wrap items-center gap-1">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Lacak cucian
            </Link>
            <Link
              to="/register"
              className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Daftar owner
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Masuk staf
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
