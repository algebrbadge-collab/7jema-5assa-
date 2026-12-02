/**
 * Super Admin "control a shop" mode.
 *
 * While set, every API call carries `x-act-as-shop`, and the backend serves the
 * admin the full owner experience of that shop (every action is still recorded
 * under the admin's own account). Stored per browser tab (sessionStorage), so
 * other tabs stay in the normal Super Admin view.
 */
export interface ActingShop {
  id: string
  name: string
}

const KEY = 'ajjem_act_as_shop'
export const ACT_AS_HEADER = 'x-act-as-shop'

export function getActingShop(): ActingShop | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed.id === 'string' ? parsed : null
  } catch {
    return null
  }
}

export function setActingShop(shop: ActingShop | null) {
  try {
    if (shop) sessionStorage.setItem(KEY, JSON.stringify(shop))
    else sessionStorage.removeItem(KEY)
  } catch { /* private mode */ }
}

/** Header object to spread into fetch() calls that bypass apiClient. */
export function actingShopHeaders(): Record<string, string> {
  const shop = getActingShop()
  return shop ? { [ACT_AS_HEADER]: shop.id } : {}
}
