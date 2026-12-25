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

export interface TransferPeerShop {
  id: string;
  name: string;
}

export function sanitizeShopAsTransferPeer(shop: Shop): TransferPeerShop {
  return {
    id: shop.id,
    name: shop.name.trim(),
  };
}

export function listTransferPeerShopDirectory(
  allShops: Shop[],
  currentShopId: string
): TransferPeerShop[] {
  const current = allShops.find((s) => s.id === currentShopId);
  const currentIsDemo = Boolean(current?.isDemo);
  const seen = new Set<string>();
  const peers: TransferPeerShop[] = [];

  for (const candidate of allShops) {
    if (!candidate || !candidate.id || candidate.id === currentShopId) continue;
    if (candidate.status !== 'active') continue;
    // Keep demo workspaces strictly isolated from real shops
    if (Boolean(candidate.isDemo) !== currentIsDemo) continue;
    const cleanName = (candidate.name || '').trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    peers.push(sanitizeShopAsTransferPeer(candidate));
  }

  return peers.sort((a, b) => a.name.localeCompare(b.name));
}

export function maskLocationForNonTransferViews(
  locationName: string | undefined,
  ownLocations: string[],
  fallbackLabel = 'External Branch'
): string {
  const trimmed = (locationName || '').trim();
  if (!trimmed) return '—';
  const normalizedOwn = new Set(ownLocations.map((l) => l.trim().toLowerCase()).filter(Boolean));
  if (normalizedOwn.size === 0) return trimmed;
  if (normalizedOwn.has(trimmed.toLowerCase())) return trimmed;
  return fallbackLabel;
}

export function maskPeerShopNamesInText(
  text: string | undefined,
  peerShopNames: string[],
  replacement = 'External Branch'
): string {
  if (!text) return '';
  let result = text;
  const sortedNames = [...new Set(peerShopNames.map((n) => n.trim()).filter((n) => n.length > 0))]
    .sort((a, b) => b.length - a.length);
  for (const name of sortedNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(escaped, 'gi'), replacement);
  }
  return result;
}

