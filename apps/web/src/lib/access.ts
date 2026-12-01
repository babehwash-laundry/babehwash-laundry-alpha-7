import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'

export type NavId = 'dashboard' | 'settings'

export type AppAction = 'dashboard.read' | 'users.manage' | 'audit.read' | 'profile.manage'

export type NavItem = {
  id: NavId
  label: string
  to: '/app' | '/app/settings/users'
  action: AppAction
}

export const navItems: readonly NavItem[] = [
  { id: 'dashboard', label: 'Rangkuman', to: '/app', action: 'dashboard.read' },
  { id: 'settings', label: 'Pengaturan', to: '/app/settings/users', action: 'users.manage' },
]

const roleActions: Record<RoleDTO, readonly AppAction[]> = {
  owner: ['dashboard.read', 'users.manage', 'audit.read', 'profile.manage'],
  admin: ['dashboard.read', 'profile.manage'],
  viewer: ['dashboard.read', 'profile.manage'],
}

export type RouteAccessDTO = 'allow' | 'no-organization' | 'forbidden'

export function activeMembership(me: MeResponseDTO | null | undefined) {
  if (!me?.activeOrganizationId) return null
  return (
    me.memberships.find((membership) => membership.organizationId === me.activeOrganizationId) ??
    null
  )
}

export function activeRole(me: MeResponseDTO | null | undefined): RoleDTO | null {
  return activeMembership(me)?.role ?? null
}

export function initials(fullName: string | null | undefined, email: string): string {
  const source = (fullName ?? '').trim()
  if (source.length > 0) {
    const parts = source.split(/\s+/).filter(Boolean)
    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
  }
  return (email.trim()[0] ?? 'U').toUpperCase()
}

export function can(role: RoleDTO | null | undefined, action: AppAction): boolean {
  if (!role) return false
  return roleActions[role].includes(action)
}

export function visibleNav(role: RoleDTO | null | undefined): NavItem[] {
  return navItems.filter((item) => can(role, item.action))
}

export function isNavActive(pathname: string, to: string): boolean {
  if (to === '/' || to === '/app') {
    return pathname === to || pathname === `${to}/`
  }
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function routeAccess(role: RoleDTO | null | undefined, pathname: string): RouteAccessDTO {
  if (!role) return 'no-organization'
  if (pathname.startsWith('/app/settings/users') || pathname.startsWith('/settings/users')) {
    return can(role, 'users.manage') ? 'allow' : 'forbidden'
  }
  if (
    pathname.startsWith('/app/settings/audit-logs') ||
    pathname.startsWith('/settings/audit-logs')
  ) {
    return can(role, 'audit.read') ? 'allow' : 'forbidden'
  }
  return 'allow'
}

export function roleLabel(role: RoleDTO | null | undefined): string {
  switch (role) {
    case 'owner':
      return 'Owner'
    case 'admin':
      return 'Admin'
    case 'viewer':
      return 'Viewer'
    default:
      return 'Tanpa peran'
  }
}

export function pageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '/app' || pathname === '/app/') return 'Rangkuman'
  if (pathname.startsWith('/app/pos')) return 'Kasir'
  if (pathname.startsWith('/app/orders')) return 'Pesanan'
  if (pathname.startsWith('/app/production')) return 'Produksi'
  if (pathname.startsWith('/app/courier')) return 'Antar-jemput'
  if (pathname.startsWith('/app/core-data')) return 'Data Inti'
  if (pathname.startsWith('/app/profile') || pathname.startsWith('/profile')) return 'Profil'
  if (pathname.startsWith('/app/settings/users') || pathname.startsWith('/settings/users')) {
    return 'Pengguna'
  }
  if (
    pathname.startsWith('/app/settings/audit-logs') ||
    pathname.startsWith('/settings/audit-logs')
  ) {
    return 'Riwayat audit'
  }
  return 'BabehWash Laundry'
}

/** Laundry operational staff profiles from `/me`. */
export type StaffProfileLike = {
  role: StaffRoleDTO
  outletId: string | null
  isActive: boolean
}

export type LaundryNavId =
  'home' | 'pos' | 'orders' | 'production' | 'courier' | 'core-data' | 'settings' | 'profile'

export type LaundryNavEntry = {
  id: LaundryNavId
  label: string
  shortLabel: string
  to: string
  roles: readonly StaffRoleDTO[]
}

const ALL_STAFF: readonly StaffRoleDTO[] = ['owner', 'cashier', 'workshop', 'courier']

export const laundryNav: readonly LaundryNavEntry[] = [
  { id: 'home', label: 'Beranda', shortLabel: 'Beranda', to: '/app', roles: ALL_STAFF },
  { id: 'pos', label: 'Kasir', shortLabel: 'Kasir', to: '/app/pos', roles: ['owner', 'cashier'] },
  {
    id: 'orders',
    label: 'Pesanan',
    shortLabel: 'Pesanan',
    to: '/app/orders',
    roles: ['owner', 'cashier'],
  },
  {
    id: 'production',
    label: 'Produksi',
    shortLabel: 'Produksi',
    to: '/app/production',
    roles: ['owner', 'workshop'],
  },
  {
    id: 'courier',
    label: 'Antar-jemput',
    shortLabel: 'Kurir',
    to: '/app/courier',
    roles: ['owner', 'courier'],
  },
  {
    id: 'core-data',
    label: 'Data Inti',
    shortLabel: 'Data',
    to: '/app/core-data',
    roles: ['owner'],
  },
  {
    id: 'settings',
    label: 'Pengaturan',
    shortLabel: 'Atur',
    to: '/app/settings/users',
    roles: ['owner'],
  },
  { id: 'profile', label: 'Profil', shortLabel: 'Profil', to: '/app/profile', roles: ALL_STAFF },
]

/** Picks the active operational staff role; falls back to `owner` for organization owners. */
export function activeStaffRole(
  profiles: readonly StaffProfileLike[] | null | undefined,
  orgRole?: RoleDTO | null,
): StaffRoleDTO | null {
  const active = profiles?.filter((profile) => profile.isActive) ?? []
  if (active.some((profile) => profile.role === 'owner')) return 'owner'
  if (active[0]) return active[0].role
  return orgRole === 'owner' ? 'owner' : null
}

export function activeStaffOutletId(
  profiles: readonly StaffProfileLike[] | null | undefined,
): string | null {
  return profiles?.find((profile) => profile.isActive && profile.role !== 'owner')?.outletId ?? null
}

/** Mobile/tablet-first roles avoid the cramped desktop sidebar below 1024px. */
export function isMobileFirstRole(role: StaffRoleDTO | null | undefined): boolean {
  return role === 'cashier' || role === 'workshop' || role === 'courier'
}

export function visibleLaundryNav(role: StaffRoleDTO | null | undefined): LaundryNavEntry[] {
  if (!role) return []
  return laundryNav.filter((entry) => entry.roles.includes(role))
}

/** Bottom navigation displays 3 to 5 primary destinations per role. */
export function bottomNavEntries(role: StaffRoleDTO | null | undefined): LaundryNavEntry[] {
  if (!role) return []
  if (role === 'owner') {
    const ownerIds: readonly LaundryNavId[] = ['home', 'pos', 'orders', 'production', 'core-data']
    return ownerIds
      .map((id) => laundryNav.find((item) => item.id === id))
      .filter((item): item is LaundryNavEntry => Boolean(item))
  }
  return visibleLaundryNav(role).slice(0, 5)
}

export function canAccessRoute(role: StaffRoleDTO | null | undefined, path: string): boolean {
  if (!role) return false
  if (role === 'owner') return true
  if (
    path === '/app' ||
    path === '/app/' ||
    path === '/app/profile' ||
    path.startsWith('/app/profile/')
  ) {
    return true
  }
  const entry = laundryNav.find((item) => item.to !== '/app' && isNavActive(path, item.to))
  return entry ? entry.roles.includes(role) : false
}

export function canManageCoreData(role: StaffRoleDTO | null | undefined): boolean {
  return role === 'owner'
}

export function canApproveDeletion(role: StaffRoleDTO | null | undefined): boolean {
  return role === 'owner'
}

export function staffRoleLabel(role: StaffRoleDTO | null | undefined): string {
  switch (role) {
    case 'owner':
      return 'Owner'
    case 'cashier':
      return 'Kasir'
    case 'workshop':
      return 'Workshop'
    case 'courier':
      return 'Kurir'
    default:
      return 'Tanpa peran'
  }
}
