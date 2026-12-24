import { AuthSession, Shop, StaffMember } from '../types';
import { isRootDeveloperSession } from './shopModules';

const SESSION_KEY = 'dokanos_active_session';

export class TenantIsolationError extends Error {
  readonly code = 'TENANT_ACCESS_DENIED';
  constructor(message: string) {
    super(message);
    this.name = 'TenantIsolationError';
  }
}

export function readActiveAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function canSessionAccessShop(session: AuthSession | null, shopId: string): boolean {
  if (!session || !shopId) return false;
  if (session.portal === 'shop') {
    return session.shopId === shopId;
  }
  if (session.portal === 'developer') {
    if (isRootDeveloperSession(session)) return true;
    if (session.assignedShopIds === 'ALL') return true;
    return Array.isArray(session.assignedShopIds) && session.assignedShopIds.includes(shopId);
  }
  return false;
}

export function assertShopReadAllowed(shopId: string): void {
  const session = readActiveAuthSession();
  // During initial login/app boot before a session is persisted, auth flow handles explicit checks.
  // Once any session is active, enforce strict tenant boundary on every single read.
  if (!session) return;
  if (!canSessionAccessShop(session, shopId)) {
    throw new TenantIsolationError(
      `Access denied: Your account (${session.actorUsername}) is isolated to its own workspace and cannot view data for shop "${shopId}".`
    );
  }
}

export function assertShopWriteAllowed(shopId: string): void {
  const session = readActiveAuthSession();
  if (!session) return;
  if (!canSessionAccessShop(session, shopId)) {
    throw new TenantIsolationError(
      `Access denied: Cross-shop write blocked for shop "${shopId}".`
    );
  }
}

export function assertDeveloperPortalAllowed(): void {
  const session = readActiveAuthSession();
  if (!session) return;
  if (session.portal !== 'developer' || session.isDemo) {
    throw new TenantIsolationError(
      'Access denied: Shop accounts cannot list or inspect other shops or platform settings.'
    );
  }
}

export function assertShopRecordMatchesTenant<T extends { shopId?: string }>(
  shopId: string,
  record: T
): T & { shopId: string } {
  if (record.shopId && record.shopId !== shopId) {
    throw new TenantIsolationError(
      `Tenant mismatch blocked: Record shopId "${record.shopId}" does not match target shop "${shopId}".`
    );
  }
  return { ...record, shopId };
}

export function sanitizeShopForClient(shop: Shop): Shop {
  const { passwordHash: _omit, ...safeShop } = shop;
  return safeShop;
}

export function sanitizeStaffForClient(member: StaffMember): StaffMember {
  const { passwordHash: _omit, ...safeMember } = member;
  return safeMember;
}

const SHOP_OWNER_PROTECTED_KEYS = new Set<keyof Shop>([
  'id',
  'shopCode',
  'ownerUid',
  'username',
  'isDemo',
  'demoExpiresAt',
  'subscriptionStart',
  'subscriptionEnd',
  'subscriptionStatus',
  'subscriptionPlan',
  'shopModel',
  'businessType',
  'enabledModules',
  'productPermissions',
  'warehouses',
  'createdAt',
]);

export function sanitizeShopPatchForSession(patch: Partial<Shop>): Partial<Shop> {
  const session = readActiveAuthSession();
  if (!session || session.portal === 'developer') {
    return patch;
  }
  const filtered: Partial<Shop> = {};
  for (const [k, v] of Object.entries(patch) as [keyof Shop, unknown][]) {
    if (!SHOP_OWNER_PROTECTED_KEYS.has(k)) {
      (filtered as Record<string, unknown>)[k] = v;
    }
  }
  return filtered;
}
