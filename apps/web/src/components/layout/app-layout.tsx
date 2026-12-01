import { useSelector } from '@legendapp/state/react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import {
  ChevronsUpDownIcon,
  HistoryIcon,
  LogOutIcon,
  MenuIcon,
  MoonIcon,
  StoreIcon,
  SunIcon,
  UserCogIcon,
  UsersIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Forbidden, NoOrganizationAccess } from '@/components/auth/access'
import { SessionWatch } from '@/components/auth/session-watch'
import { AppLogoMark } from '@/components/layout/app-logo'
import { AppShell } from '@/components/layout/app-shell'
import { AppShellSkeleton } from '@/components/layout/app-shell-skeleton'
import { laundryNavIconMap, MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useIsMobile } from '@/hooks/use-mobile'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import {
  activeRole,
  activeStaffOutletId,
  activeStaffRole,
  canAccessRoute,
  isMobileFirstRole,
  isNavActive,
  pageTitle,
  routeAccess,
  staffRoleLabel,
  visibleLaundryNav,
} from '@/lib/access'
import { isLogoutInProgress, restoreSession, signOut } from '@/lib/auth-client'
import { SessionExpiredError, meQueryOptions } from '@/lib/me'
import { clearClientSession, currentInternalPath } from '@/lib/session'
import { syncSessionCookie } from '@/lib/session-cookie'
import { useOptionalAppProfile } from '@/lib/use-app-profile'
import { cn } from '@/lib/utils'
import type { MeOutletDTO } from '@/services/laundry/me'
import { outletStore, resolveActiveOutletId, setActiveOutletId } from '@/stores/outlet'
import { profileStore } from '@/stores/profile'
import { uiStore } from '@/stores/ui'

const THEME_STORAGE_KEY = 'babehwash-laundry-alpha-7:theme'

export function AppLayout() {
  const profile = useOptionalAppProfile()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activePathname = useRouterState({ select: (state) => state.location.pathname })
  const isMobile = useIsMobile()
  const { data: laundryMe } = useLaundryMe()
  const storedOutletId = useSelector(outletStore.activeOutletId)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (savedTheme === 'light' || savedTheme === 'dark') {
        uiStore.theme.set(savedTheme)
      }
    } catch {
      // Ignore storage access errors.
    }
  }, [])

  useEffect(() => {
    if (!profile) return
    const currentProfile = profileStore.current.peek()
    if (
      !currentProfile ||
      currentProfile.me.user.id !== profile.me.user.id ||
      currentProfile.me.activeOrganizationId !== profile.me.activeOrganizationId ||
      currentProfile.role !== profile.role ||
      currentProfile.access !== profile.access
    ) {
      profileStore.current.set(profile)
    }
  }, [profile])

  useEffect(() => {
    if (profile || isLogoutInProgress()) return
    let cancelled = false

    void (async () => {
      const restored = await restoreSession()
      if (cancelled || isLogoutInProgress()) return

      const redirectTo = currentInternalPath(activePathname) ?? undefined
      if (restored.session && !restored.expired) {
        try {
          const options = meQueryOptions()
          const me = await queryClient.ensureQueryData(options)
          if (cancelled || isLogoutInProgress()) return
          const role = activeRole(me)
          const targetPath = redirectTo ?? activePathname
          profileStore.current.set({
            me,
            role,
            access: routeAccess(role, targetPath),
          })
          void syncSessionCookie(restored.session, me.activeOrganizationId)

          const queryState = queryClient.getQueryState(options.queryKey)
          if (queryState?.dataUpdatedAt === 0) {
            const freshMe = await queryClient.fetchQuery(options)
            if (cancelled || isLogoutInProgress()) return
            const freshRole = activeRole(freshMe)
            profileStore.current.set({
              me: freshMe,
              role: freshRole,
              access: routeAccess(freshRole, targetPath),
            })
            void syncSessionCookie(restored.session, freshMe.activeOrganizationId)
          }
        } catch (error) {
          if (cancelled || isLogoutInProgress()) return
          if (!(error instanceof SessionExpiredError)) return
          clearClientSession()
          await navigate({
            to: '/login',
            search: {
              ...(redirectTo ? { redirect: redirectTo } : {}),
              reason: 'session-expired' as const,
            },
            replace: true,
          })
        }
        return
      }

      await navigate({
        to: '/login',
        search: {
          ...(redirectTo ? { redirect: redirectTo } : {}),
          ...(restored.expired ? { reason: 'session-expired' as const } : {}),
        },
        replace: true,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [activePathname, navigate, profile, queryClient])

  const staffRole = activeStaffRole(laundryMe?.staffProfiles, profile?.role ?? null)
  const assignedOutletId = activeStaffOutletId(laundryMe?.staffProfiles)
  const outlets = laundryMe?.outlets

  useEffect(() => {
    if (!laundryMe) return
    const resolved = resolveActiveOutletId({
      role: staffRole,
      assignedOutletId,
      outletIdList: (outlets ?? []).map((outlet) => outlet.id),
    })
    if (resolved !== outletStore.activeOutletId.peek()) {
      outletStore.activeOutletId.set(resolved)
    }
  }, [assignedOutletId, laundryMe, outlets, staffRole])

  if (!profile) {
    return <AppShellSkeleton />
  }

  const { me, role } = profile
  const orgAccess = routeAccess(role, activePathname)
  const staffAllowed = staffRole ? canAccessRoute(staffRole, activePathname) : true

  let routeContent: ReactNode = <Outlet />
  if (orgAccess === 'no-organization' && !staffRole) {
    routeContent = <NoOrganizationAccess />
  } else if (orgAccess === 'forbidden' || !staffAllowed) {
    routeContent = <Forbidden />
  }

  const outletList = outlets ?? []
  const currentOutlet =
    outletList.find((outlet) => outlet.id === storedOutletId) ?? outletList[0] ?? null

  const useDesktopSidebar = !isMobileFirstRole(staffRole) && !isMobile

  return (
    <>
      <SessionWatch />
      {useDesktopSidebar ? (
        <AppShell me={me} role={role}>
          {routeContent}
        </AppShell>
      ) : (
        <AdaptiveMobileFirstShell
          staffRole={staffRole}
          outlets={outletList}
          currentOutlet={currentOutlet}
          activePathname={activePathname}
          displayName={me.user.fullName?.trim() || me.user.email}
          email={me.user.email}
          avatarPreset={me.user.avatarPreset}
          avatarUrl={me.user.avatarUrl}
          hasCustomAvatar={me.user.hasCustomAvatar}
        >
          {routeContent}
        </AdaptiveMobileFirstShell>
      )}
    </>
  )
}

function AdaptiveMobileFirstShell({
  staffRole,
  outlets,
  currentOutlet,
  activePathname,
  displayName,
  email,
  avatarPreset,
  avatarUrl,
  hasCustomAvatar,
  children,
}: {
  staffRole: ReturnType<typeof activeStaffRole>
  outlets: readonly MeOutletDTO[]
  currentOutlet: MeOutletDTO | null
  activePathname: string
  displayName: string
  email: string
  avatarPreset: string
  avatarUrl: string | null
  hasCustomAvatar: boolean
  children: ReactNode
}) {
  const [outletSheetOpen, setOutletSheetOpen] = useState(false)
  const [accountSheetOpen, setAccountSheetOpen] = useState(false)
  const theme = useSelector(uiStore.theme)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const isOwner = staffRole === 'owner'
  const mobileFirst = isMobileFirstRole(staffRole)
  const railNavItems = visibleLaundryNav(staffRole).filter((entry) => entry.id !== 'profile')
  const title = pageTitle(activePathname)

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    uiStore.theme.set(next)
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark')
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    }
    setAccountSheetOpen(false)
  }

  const handleSignOut = async () => {
    setAccountSheetOpen(false)
    await signOut()
    profileStore.current.set(null)
    queryClient.clear()
    await navigate({ to: '/login', replace: true })
  }

  return (
    <div className="flex min-h-dvh w-full bg-background text-foreground">
      {mobileFirst ? (
        <aside
          aria-label="Navigasi staf"
          className="hidden w-56 shrink-0 flex-col border-r border-border bg-card lg:flex"
        >
          <div className="flex items-center gap-2.5 border-b border-border/60 px-4 py-3.5">
            <AppLogoMark size="md" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-display text-sm font-bold text-foreground">
                BabehWash Laundry
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {currentOutlet ? currentOutlet.name : staffRoleLabel(staffRole)}
              </p>
            </div>
          </div>

          <nav className="flex flex-1 flex-col gap-1 p-3">
            {railNavItems.map((item) => {
              const Icon = laundryNavIconMap[item.id]
              const active = isNavActive(activePathname, item.to)
              return (
                <Link
                  key={item.id}
                  to={item.to as '/app'}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
                    active
                      ? 'bg-secondary font-semibold text-secondary-foreground'
                      : 'font-medium text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="border-t border-border/60 p-3">
            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-muted"
            >
              <UserAvatar
                fullName={displayName}
                email={email}
                avatarPreset={avatarPreset as never}
                avatarUrl={avatarUrl}
                hasCustomAvatar={hasCustomAvatar}
                size="sm"
              />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {staffRoleLabel(staffRole)}
                </p>
              </div>
            </button>
          </div>
        </aside>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            'sticky top-0 z-30 border-b border-border/70 bg-card pt-safe',
            mobileFirst && 'lg:hidden',
          )}
        >
          <div className="flex h-14 items-center justify-between gap-2 px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link to="/app" className="touch-target inline-flex items-center gap-2">
                <AppLogoMark size="sm" />
                <span className="truncate font-display text-base font-bold text-foreground">
                  {title}
                </span>
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isOwner && outlets.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setOutletSheetOpen(true)}
                  className="touch-target inline-flex h-9 max-w-38 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm font-medium text-foreground shadow-[0_1px_2px_rgba(14,15,12,0.06)] active:scale-97"
                >
                  <StoreIcon
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate">{currentOutlet?.name ?? 'Outlet'}</span>
                  <ChevronsUpDownIcon
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              ) : currentOutlet ? (
                <span className="inline-flex h-8 max-w-36 items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs font-medium text-muted-foreground">
                  <StoreIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{currentOutlet.name}</span>
                </span>
              ) : null}

              <button
                type="button"
                aria-label="Menu akun dan navigasi"
                onClick={() => setAccountSheetOpen(true)}
                className="touch-target inline-flex size-11 cursor-pointer items-center justify-center rounded-xl text-foreground transition-transform duration-150 active:scale-95"
              >
                {isOwner ? (
                  <MenuIcon className="size-5" aria-hidden="true" />
                ) : (
                  <UserAvatar
                    fullName={displayName}
                    email={email}
                    avatarPreset={avatarPreset as never}
                    avatarUrl={avatarUrl}
                    hasCustomAvatar={hasCustomAvatar}
                    size="sm"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {mobileFirst ? (
          <header className="sticky top-0 z-30 hidden h-14 shrink-0 items-center justify-between border-b border-border/70 bg-card px-6 lg:flex">
            <h1 className="font-display text-base font-bold text-foreground">{title}</h1>
            <span className="text-sm text-muted-foreground">
              {currentOutlet ? currentOutlet.name : staffRoleLabel(staffRole)}
            </span>
          </header>
        ) : null}

        <main
          className={cn(
            'min-w-0 flex-1 px-5 py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))]',
            mobileFirst && 'lg:px-6 lg:py-6 lg:pb-6',
          )}
        >
          {children}
        </main>
      </div>

      <MobileBottomNav staffRole={staffRole} className={mobileFirst ? 'lg:hidden' : undefined} />

      <BottomSheet
        open={outletSheetOpen}
        onOpenChange={setOutletSheetOpen}
        title="Pilih outlet"
        description="Ganti outlet aktif untuk seluruh data operasional."
      >
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-[0_1px_2px_rgba(14,15,12,0.06)]">
          {outlets.map((outlet, index) => {
            const isSelected = outlet.id === currentOutlet?.id
            return (
              <button
                key={outlet.id}
                type="button"
                onClick={() => {
                  setActiveOutletId(outlet.id, staffRole)
                  setOutletSheetOpen(false)
                }}
                className={cn(
                  'flex min-h-12 w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-base transition-colors',
                  index > 0 && 'border-t border-border/60',
                  isSelected ? 'bg-accent font-semibold text-accent-foreground' : 'text-foreground',
                )}
              >
                <span className="min-w-0 truncate">{outlet.name}</span>
                <span className="ml-3 shrink-0 text-sm text-muted-foreground">{outlet.code}</span>
              </button>
            )
          })}
        </div>
      </BottomSheet>

      <BottomSheet
        open={accountSheetOpen}
        onOpenChange={setAccountSheetOpen}
        title={displayName}
        description={`${staffRoleLabel(staffRole)} · ${email}`}
      >
        <div className="flex flex-col gap-3">
          {isOwner ? (
            <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-[0_1px_2px_rgba(14,15,12,0.06)]">
              <Link
                to={'/app/courier' as '/app'}
                onClick={() => setAccountSheetOpen(false)}
                className="flex min-h-12 items-center gap-3 px-4 py-3 text-base font-medium text-foreground"
              >
                <StoreIcon className="size-4.5 text-muted-foreground" aria-hidden="true" />
                <span>Antar-jemput kurir</span>
              </Link>
              <Link
                to="/app/settings/users"
                onClick={() => setAccountSheetOpen(false)}
                className="flex min-h-12 items-center gap-3 border-t border-border/60 px-4 py-3 text-base font-medium text-foreground"
              >
                <UsersIcon className="size-4.5 text-muted-foreground" aria-hidden="true" />
                <span>Pengguna</span>
              </Link>
              <Link
                to="/app/settings/audit-logs"
                onClick={() => setAccountSheetOpen(false)}
                className="flex min-h-12 items-center gap-3 border-t border-border/60 px-4 py-3 text-base font-medium text-foreground"
              >
                <HistoryIcon className="size-4.5 text-muted-foreground" aria-hidden="true" />
                <span>Riwayat audit</span>
              </Link>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/app/profile" onClick={() => setAccountSheetOpen(false)}>
                <UserCogIcon className="size-4" aria-hidden="true" />
                <span>Edit profil</span>
              </Link>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={toggleTheme}
              className="w-full justify-start"
            >
              {theme === 'dark' ? (
                <SunIcon className="size-4" aria-hidden="true" />
              ) : (
                <MoonIcon className="size-4" aria-hidden="true" />
              )}
              <span>{theme === 'dark' ? 'Mode terang' : 'Mode gelap'}</span>
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={handleSignOut}
              className="w-full justify-start"
            >
              <LogOutIcon className="size-4" aria-hidden="true" />
              <span>Keluar</span>
            </Button>
          </div>
        </div>
      </BottomSheet>
    </div>
  )
}
