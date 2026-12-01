import { observable } from '@legendapp/state'
import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'

export const OUTLET_STORAGE_KEY = 'babehwash-laundry-alpha-7:active-outlet'

function readStoredOutletId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(OUTLET_STORAGE_KEY)
  } catch {
    return null
  }
}

export const outletStore = observable<{ activeOutletId: string | null }>({
  activeOutletId: readStoredOutletId(),
})

export type ResolveOutletInput = {
  role: StaffRoleDTO | null
  assignedOutletId: string | null
  outletIdList: readonly string[]
}

/**
 * Owners keep a persisted selection (falls back to the first outlet); outlet staff are always
 * locked to their assigned outlet.
 */
export function resolveActiveOutletId({
  role,
  assignedOutletId,
  outletIdList,
}: ResolveOutletInput): string | null {
  if (role && role !== 'owner') return assignedOutletId
  const stored = outletStore.activeOutletId.peek()
  if (stored && outletIdList.includes(stored)) return stored
  return outletIdList[0] ?? null
}

export function setActiveOutletId(outletId: string | null, role: StaffRoleDTO | null) {
  if (role && role !== 'owner') return
  outletStore.activeOutletId.set(outletId)
  if (typeof window === 'undefined') return
  try {
    if (outletId) window.localStorage.setItem(OUTLET_STORAGE_KEY, outletId)
    else window.localStorage.removeItem(OUTLET_STORAGE_KEY)
  } catch {
    // Ignore storage access errors.
  }
}

/** Header value for owner-selected outlets; the API locks outlet staff regardless. */
export function outletHeaders(): Record<string, string> {
  const outletId = outletStore.activeOutletId.peek()
  return outletId ? { 'X-Outlet-Id': outletId } : {}
}
