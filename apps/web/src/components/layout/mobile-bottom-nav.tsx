import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  ClipboardListIcon,
  DatabaseIcon,
  LayoutDashboardIcon,
  ReceiptTextIcon,
  SettingsIcon,
  TruckIcon,
  UserIcon,
  WashingMachineIcon,
  type LucideIcon,
} from 'lucide-react'
import { bottomNavEntries, isNavActive, type LaundryNavId } from '@/lib/access'
import { cn } from '@/lib/utils'

export const laundryNavIconMap: Record<LaundryNavId, LucideIcon> = {
  home: LayoutDashboardIcon,
  pos: ReceiptTextIcon,
  orders: ClipboardListIcon,
  production: WashingMachineIcon,
  courier: TruckIcon,
  'core-data': DatabaseIcon,
  settings: SettingsIcon,
  profile: UserIcon,
}

export function MobileBottomNav({
  staffRole,
  className,
}: {
  staffRole: StaffRoleDTO | null
  className?: string
}) {
  const activePathname = useRouterState({ select: (state) => state.location.pathname })
  const items = bottomNavEntries(staffRole)

  if (items.length === 0) return null

  return (
    <nav
      aria-label="Navigasi utama"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-safe shadow-[0_-1px_3px_rgba(14,15,12,0.06)]',
        className,
      )}
    >
      <div className="mx-auto flex max-w-xl items-stretch justify-around px-1">
        {items.map((item) => {
          const Icon = laundryNavIconMap[item.id]
          const active = isNavActive(activePathname, item.to)
          return (
            <Link
              key={item.id}
              to={item.to as '/app'}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'touch-target flex min-h-13 min-w-11 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center transition-transform duration-150 ease-out active:scale-95',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150',
                  active && 'bg-secondary text-secondary-foreground',
                )}
              >
                <Icon className="size-4.5 shrink-0" aria-hidden="true" />
              </span>
              <span
                className={cn(
                  'max-w-full truncate text-xs leading-4',
                  active ? 'font-semibold text-foreground' : 'font-medium',
                )}
              >
                {item.shortLabel}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
