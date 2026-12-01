import { useSelector } from '@legendapp/state/react'
import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import {
  ChevronsUpDownIcon,
  HistoryIcon,
  LogOutIcon,
  MoonIcon,
  StoreIcon,
  SunIcon,
  UserCogIcon,
  UsersIcon,
} from 'lucide-react'
import { useState } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { laundryNavIconMap } from '@/components/layout/mobile-bottom-nav'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import {
  activeStaffOutletId,
  activeStaffRole,
  can,
  isNavActive,
  staffRoleLabel,
  visibleLaundryNav,
  type AppAction,
} from '@/lib/access'
import { signOut } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { outletStore, resolveActiveOutletId, setActiveOutletId } from '@/stores/outlet'
import { profileStore } from '@/stores/profile'
import { uiStore } from '@/stores/ui'

const THEME_STORAGE_KEY = 'babehwash-laundry-alpha-7:theme'

type SettingsNavLink = {
  to: '/app/settings/users' | '/app/settings/audit-logs'
  label: string
  icon: typeof UsersIcon
  action?: AppAction
}

const settingsNavList: readonly SettingsNavLink[] = [
  { to: '/app/settings/users', label: 'Pengguna', icon: UsersIcon, action: 'users.manage' },
  {
    to: '/app/settings/audit-logs',
    label: 'Riwayat audit',
    icon: HistoryIcon,
    action: 'audit.read',
  },
]

export function AppSidebar({ me, role }: { me: MeResponseDTO; role: RoleDTO | null }) {
  const activePathname = useRouterState({ select: (state) => state.location.pathname })
  const { isMobile: isMobileViewport, setOpenMobile } = useSidebar()
  const { data: laundryMe } = useLaundryMe()
  const [outletOpen, setOutletOpen] = useState(false)
  const storedOutletId = useSelector(outletStore.activeOutletId)

  const staffRole = activeStaffRole(laundryMe?.staffProfiles, role)
  const assignedOutletId = activeStaffOutletId(laundryMe?.staffProfiles)
  const outlets = laundryMe?.outlets ?? []
  const currentOutletId =
    storedOutletId ??
    resolveActiveOutletId({
      role: staffRole,
      assignedOutletId,
      outletIdList: outlets.map((outlet) => outlet.id),
    })
  const currentOutlet =
    outlets.find((outlet) => outlet.id === currentOutletId) ?? outlets[0] ?? null

  const mainNavList = visibleLaundryNav(staffRole).filter(
    (navEntry) => navEntry.id !== 'settings' && navEntry.id !== 'profile',
  )
  const visibleSettingsNavList = settingsNavList.filter(
    (settingsEntry) => !settingsEntry.action || can(role, settingsEntry.action),
  )

  const organizationName =
    me.memberships.find((membership) => membership.organizationId === me.activeOrganizationId)
      ?.organizationName ?? 'Tanpa organisasi'

  const hideMobileSidebar = () => {
    if (isMobileViewport) setOpenMobile(false)
  }

  const canSwitchOutlet = staffRole === 'owner' && outlets.length > 0

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-2">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-2xl px-1.5 py-1.5',
            'group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0',
          )}
        >
          <AppLogoMark size="md" />
          <div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-display text-sm font-bold tracking-tight text-sidebar-foreground">
              BabehWash Laundry
            </span>
            <span className="truncate text-sm text-muted-foreground">{organizationName}</span>
          </div>
        </div>

        {outlets.length > 0 ? (
          <SidebarMenu>
            <SidebarMenuItem>
              {canSwitchOutlet ? (
                <Popover open={outletOpen} onOpenChange={setOutletOpen}>
                  <PopoverTrigger asChild>
                    <SidebarMenuButton
                      tooltip={currentOutlet ? currentOutlet.name : 'Pilih outlet'}
                      className="w-full cursor-pointer border border-sidebar-border/80 bg-card/70 text-sidebar-foreground hover:bg-sidebar-accent"
                    >
                      <StoreIcon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-left text-sm font-medium group-data-[collapsible=icon]:hidden">
                        {currentOutlet?.name ?? 'Pilih outlet'}
                      </span>
                      <ChevronsUpDownIcon
                        className="ml-auto size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
                        aria-hidden="true"
                      />
                    </SidebarMenuButton>
                  </PopoverTrigger>
                  <PopoverContent align="start" side="bottom" className="w-60 p-1.5">
                    <PopoverHeader className="px-2 py-1">
                      <PopoverTitle className="text-sm font-semibold">Outlet aktif</PopoverTitle>
                    </PopoverHeader>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {outlets.map((outlet) => {
                        const isSelected = outlet.id === currentOutlet?.id
                        return (
                          <button
                            key={outlet.id}
                            type="button"
                            onClick={() => {
                              setActiveOutletId(outlet.id, staffRole)
                              setOutletOpen(false)
                            }}
                            className={cn(
                              'flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                              isSelected
                                ? 'bg-accent font-semibold text-accent-foreground'
                                : 'text-foreground hover:bg-muted',
                            )}
                          >
                            <span className="min-w-0 truncate">{outlet.name}</span>
                            <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                              {outlet.code}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              ) : (
                <SidebarMenuButton
                  tooltip={currentOutlet?.name ?? 'Outlet'}
                  className="cursor-default border border-sidebar-border/60 bg-muted/40"
                >
                  <StoreIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-left text-sm font-medium group-data-[collapsible=icon]:hidden">
                    {currentOutlet?.name ?? 'Outlet'}
                  </span>
                </SidebarMenuButton>
              )}
            </SidebarMenuItem>
          </SidebarMenu>
        ) : null}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Utama</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavList.map((item) => {
                const Icon = laundryNavIconMap[item.id]
                const active = isNavActive(activePathname, item.to)
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                      <Link to={item.to as '/app'} onClick={hideMobileSidebar}>
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {visibleSettingsNavList.length > 0 ? (
          <SidebarGroup>
            <SidebarGroupLabel>Pengaturan</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleSettingsNavList.map((item) => {
                  const Icon = item.icon
                  const active = isNavActive(activePathname, item.to)
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                        <Link to={item.to} onClick={hideMobileSidebar}>
                          <Icon className="size-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        <NavUser me={me} role={role} staffRoleLabelText={staffRoleLabel(staffRole)} />
      </SidebarFooter>
    </Sidebar>
  )
}

function NavUser({
  me,
  role,
  staffRoleLabelText,
}: {
  me: MeResponseDTO
  role: RoleDTO | null
  staffRoleLabelText: string
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const theme = useSelector(uiStore.theme)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { state, isMobile } = useSidebar()

  const displayName = me.user.fullName?.trim() || me.user.email
  const roleText = staffRoleLabelText || (role ? staffRoleLabelText : 'Tanpa peran')

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    uiStore.theme.set(next)
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark')
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    }
    setMenuOpen(false)
  }

  const handleSignOut = async () => {
    setMenuOpen(false)
    await signOut()
    profileStore.current.set(null)
    queryClient.clear()
    await navigate({ to: '/login', replace: true })
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="w-full cursor-pointer data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <UserAvatar
                fullName={me.user.fullName}
                email={me.user.email}
                avatarPreset={me.user.avatarPreset}
                avatarUrl={me.user.avatarUrl}
                hasCustomAvatar={me.user.hasCustomAvatar}
                size="sm"
              />
              <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-semibold">{displayName}</span>
                <span className="truncate text-sm text-muted-foreground">{roleText}</span>
              </div>
              <ChevronsUpDownIcon
                className="ml-auto size-4 shrink-0 group-data-[collapsible=icon]:hidden"
                aria-hidden="true"
              />
            </SidebarMenuButton>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side={isMobile ? 'top' : state === 'collapsed' ? 'right' : 'top'}
            className="w-60 p-2"
          >
            <PopoverHeader className="px-2 py-1.5">
              <PopoverTitle className="truncate text-sm font-semibold">{displayName}</PopoverTitle>
              <PopoverDescription className="truncate text-sm">{me.user.email}</PopoverDescription>
            </PopoverHeader>
            <Separator className="my-1.5" />
            <div className="flex flex-col gap-1">
              <Link
                to="/app/profile"
                onClick={() => setMenuOpen(false)}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent"
              >
                <UserCogIcon className="size-4" aria-hidden="true" />
                <span>Edit profil</span>
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent"
              >
                {theme === 'dark' ? (
                  <SunIcon className="size-4" aria-hidden="true" />
                ) : (
                  <MoonIcon className="size-4" aria-hidden="true" />
                )}
                <span>{theme === 'dark' ? 'Mode terang' : 'Mode gelap'}</span>
              </button>
              <Separator className="my-1" />
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-destructive hover:bg-destructive/10"
              >
                <LogOutIcon className="size-4" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
