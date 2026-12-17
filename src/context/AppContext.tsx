import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { hashPasswordOnServer, verifyPasswordOnServer } from '../lib/api';
import { clearFirebaseAuthSession } from '../lib/firebase';
import {
  getStoredSession,
  localGetPlatformConfig,
  localGetPlatformConfigForAuth,
  localListAllShops,
  localListAllShopsForAuth,
  localListPlatformNotifications,
  localListPlatformUsers,
  localListPlatformUsersForAuth,
  localListStaffForAuth,
  localListSubscriptions,
  localLoadFullShopSnapshot,
  localLogShopActivity,
  localSavePlatformConfig,
  localSeedIsolatedDemoShopData,
  localUpdateShopFields,
  localUpsertPlatformUser,
  localUpsertShopSubdoc,
  makeLocalId,
  saveStoredSession,
} from '../lib/localStore';
import {
  listAllShopsForDeveloper,
  listPlatformNotifications,
  listPlatformUsers,
  listSubscriptions,
  loadFullShopSnapshot,
  setFirebaseSyncEnabled,
} from '../lib/firestoreService';
import {
  canSessionAccessShop,
  sanitizeShopForClient,
  sanitizeStaffForClient,
} from '../lib/tenantSecurity';
import { ALL_PERMISSIONS } from '../lib/permissions';
import { doesProductBelongToCatalog, inferShopCatalogKey } from '../lib/shopCatalogTemplates';
import { ensureSampleTestShopsAndData, seedSampleTestDataForShop } from '../lib/testDataSeed';
import {
  ActivityLog,
  AppLanguage,
  AppNotification,
  AuthSession,
  Customer,
  Employee,
  Expense,
  HrRecord,
  InventoryLog,
  LocationTransfer,
  PaymentRecord,
  PlatformAdminUser,
  PlatformAuditNotification,
  PlatformConfig,
  Product,
  Purchase,
  Sale,
  Shop,
  SmsLog,
  StaffMember,
  SubscriptionRecord,
  Supplier,
} from '../types';

export interface ShopSnapshot {
  shop: Shop;
  products: Product[];
  inventoryLogs: InventoryLog[];
  locationTransfers: LocationTransfer[];
  suppliers: Supplier[];
  purchases: Purchase[];
  customers: Customer[];
  sales: Sale[];
  payments: PaymentRecord[];
  expenses: Expense[];
  employees: Employee[];
  hrRecords: HrRecord[];
  smsLogs: SmsLog[];
  notifications: AppNotification[];
  staff: StaffMember[];
  activityLogs: ActivityLog[];
}

interface AppContextValue {
  firebaseUser: { uid: string; email: string | null } | null;
  authReady: boolean;
  isDeveloperIdentity: boolean;
  session: AuthSession | null;
  setSession: (session: AuthSession | null) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  platformConfig: PlatformConfig | null;
  allShops: Shop[];
  subscriptions: SubscriptionRecord[];
  platformUsers: PlatformAdminUser[];
  platformNotifications: PlatformAuditNotification[];
  activeShopData: ShopSnapshot | null;
  loadingData: boolean;
  disconnectAccount: () => Promise<void>;
  refreshDeveloperWorkspace: () => Promise<void>;
  loadShopWorkspace: (shopId: string) => Promise<ShopSnapshot | null>;
  refreshActiveShop: () => Promise<void>;
  ensureDefaultPlatformConfig: (uidEmail?: string) => Promise<PlatformConfig>;
  loginWithCredentials: (username: string, password: string) => Promise<AuthSession>;
  launchDemoWorkspace: (existingDemoId?: string) => Promise<AuthSession>;
  resetLocalAccountPassword: (username: string, newPassword: string, verificationValue: string) => Promise<string>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady] = useState(true);
  const [session, setSessionState] = useState<AuthSession | null>(() => getStoredSession());
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);
  const [allShops, setAllShops] = useState<Shop[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [platformUsers, setPlatformUsers] = useState<PlatformAdminUser[]>([]);
  const [platformNotifications, setPlatformNotifications] = useState<PlatformAuditNotification[]>([]);
  const [activeShopData, setActiveShopData] = useState<ShopSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const seedPromiseRef = useRef<Promise<void> | null>(null);

  const clearInMemoryWorkspace = useCallback(() => {
    setActiveShopData(null);
    setPlatformConfig(null);
    setAllShops([]);
    setSubscriptions([]);
    setPlatformUsers([]);
    setPlatformNotifications([]);
  }, []);

  const setSession = useCallback(
    (nextSession: AuthSession | null) => {
      saveStoredSession(nextSession);
      setSessionState(nextSession);
      if (!nextSession) {
        clearInMemoryWorkspace();
      } else if (nextSession.portal === 'shop') {
        // Ensure shop users never retain cross-shop developer data in React state
        setPlatformConfig(null);
        setAllShops([]);
        setSubscriptions([]);
        setPlatformUsers([]);
        setPlatformNotifications([]);
      }
    },
    [clearInMemoryWorkspace]
  );

  const ensureDefaultPlatformConfig = useCallback(async (uidEmail?: string): Promise<PlatformConfig> => {
    const existing = localGetPlatformConfig();
    if (uidEmail && existing.developerEmail !== uidEmail) {
      const updated = localSavePlatformConfig({ ...existing, developerEmail: uidEmail });
      const { developerPasswordHash: _omit, ...safeCfg } = updated;
      setPlatformConfig(safeCfg);
      return safeCfg;
    }
    const { developerPasswordHash: _omit, ...safeCfg } = existing;
    setPlatformConfig(safeCfg);
    return safeCfg;
  }, []);

  const refreshDeveloperWorkspace = useCallback(async () => {
    const active = getStoredSession();
    if (!active || active.portal !== 'developer' || active.isDemo) {
      return;
    }
    setLoadingData(true);
    try {
      const [cfg, shops, subs, pUsers, pNotifs] = await Promise.all([
        Promise.resolve(localGetPlatformConfig()),
        listAllShopsForDeveloper(),
        listSubscriptions(),
        listPlatformUsers(),
        listPlatformNotifications(),
      ]);
      const { developerPasswordHash: _omitCfg, ...safeCfg } = cfg;
      setPlatformConfig(safeCfg);
      setAllShops(shops.map(sanitizeShopForClient));
      setSubscriptions(subs);
      setPlatformUsers(
        pUsers.map((u) => {
          const { passwordHash: _omitU, ...safeU } = u;
          return safeU;
        })
      );
      setPlatformNotifications(pNotifs);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadShopWorkspace = useCallback(async (shopId: string): Promise<ShopSnapshot | null> => {
    const active = getStoredSession();
    if (active && !canSessionAccessShop(active, shopId)) {
      throw new Error('Access denied: You are not authorized to open another shop workspace.');
    }
    setLoadingData(true);
    try {
      const data = await loadFullShopSnapshot(shopId);
      if (!data.shop || data.shop.id !== shopId) return null;
      const activeCatalogKey = inferShopCatalogKey(data.shop);
      const snap: ShopSnapshot = {
        shop: sanitizeShopForClient(data.shop),
        products: data.products.filter(
          (r) => (!r.shopId || r.shopId === shopId) && doesProductBelongToCatalog(r, activeCatalogKey)
        ),
        inventoryLogs: data.inventoryLogs.filter((r) => !r.shopId || r.shopId === shopId),
        locationTransfers: (data.locationTransfers || []).filter((r) => !r.shopId || r.shopId === shopId),
        suppliers: data.suppliers.filter((r) => !r.shopId || r.shopId === shopId),
        purchases: data.purchases.filter((r) => !r.shopId || r.shopId === shopId),
        customers: data.customers.filter((r) => !r.shopId || r.shopId === shopId),
        sales: data.sales.filter((r) => !r.shopId || r.shopId === shopId),
        payments: data.payments.filter((r) => !r.shopId || r.shopId === shopId),
        expenses: data.expenses.filter((r) => !r.shopId || r.shopId === shopId),
        employees: data.employees.filter((r) => !r.shopId || r.shopId === shopId),
        hrRecords: data.hrRecords.filter((r) => !r.shopId || r.shopId === shopId),
        smsLogs: data.smsLogs.filter((r) => !r.shopId || r.shopId === shopId),
        notifications: data.notifications.filter((r) => !r.shopId || r.shopId === shopId),
        staff: data.staff
          .filter((r) => !r.shopId || r.shopId === shopId)
          .map(sanitizeStaffForClient),
        activityLogs: data.activityLogs.filter((r) => !r.shopId || r.shopId === shopId),
      };
      setActiveShopData(snap);
      if (data.shop.defaultLanguage) {
        setLanguage(data.shop.defaultLanguage);
      }
      return snap;
    } finally {
      setLoadingData(false);
    }
  }, []);

  // Ensure local credential mode never triggers stale Firebase Auth / Firestore permission errors
  useEffect(() => {
    setFirebaseSyncEnabled(false);
    clearFirebaseAuthSession();

    const seedFlag = 'dokanos_auto_test_seed_v3';
    if (!localStorage.getItem(seedFlag)) {
      seedPromiseRef.current = ensureSampleTestShopsAndData()
        .then(() => {
          localStorage.setItem(seedFlag, '1');
        })
        .catch(() => {});
    }
  }, []);

  // Hydrate persisted workspace on reload strictly scoped to the active session
  useEffect(() => {
    if (session?.portal === 'shop' && session.shopId && !activeShopData) {
      loadShopWorkspace(session.shopId)
        .then((snap) => {
          if (!snap || snap.shop.status !== 'active') {
            setSession(null);
          }
        })
        .catch(() => {
          setSession(null);
        });
    } else if (session?.portal === 'developer' && !session.isDemo && !platformConfig) {
      refreshDeveloperWorkspace().catch(() => {});
    }
  }, [session, activeShopData, platformConfig, loadShopWorkspace, refreshDeveloperWorkspace, setSession]);

  const refreshActiveShop = useCallback(async () => {
    if (!activeShopData?.shop?.id) return;
    if (session?.portal === 'shop' && session.shopId && session.shopId !== activeShopData.shop.id) {
      setSession(null);
      return;
    }
    await loadShopWorkspace(activeShopData.shop.id);
  }, [activeShopData?.shop?.id, session, loadShopWorkspace, setSession]);

  const disconnectAccount = useCallback(async () => {
    setSession(null);
  }, [setSession]);

  const launchDemoWorkspace = useCallback(
    async (existingDemoId?: string): Promise<AuthSession> => {
      const currentShops = localListAllShopsForAuth();
      const demoShops = currentShops.filter((s) => s.isDemo);
      let targetDemo = existingDemoId ? demoShops.find((d) => d.id === existingDemoId) : demoShops[0];

      const defaultHours = localGetPlatformConfigForAuth().defaultDemoHours || 24;
      if (targetDemo && targetDemo.demoExpiresAt && Date.now() > targetDemo.demoExpiresAt) {
        const { shop } = await localSeedIsolatedDemoShopData(
          targetDemo.id,
          targetDemo.shopCode,
          targetDemo.name,
          'local-demo',
          defaultHours
        );
        targetDemo = shop;
      }

      if (!targetDemo) {
        const newId = makeLocalId('demo');
        const { shop } = await localSeedIsolatedDemoShopData(
          newId,
          'DEMO001',
          'Dhaka Central Mart (Demo)',
          'local-demo',
          defaultHours
        );
        targetDemo = shop;
      }

      if (targetDemo.status !== 'active') {
        throw new Error('This demo account has been deactivated by the Developer.');
      }

      const nextSession: AuthSession = {
        portal: 'shop',
        shopId: targetDemo.id,
        actorName: 'Demo Store Manager',
        actorUsername: targetDemo.username,
        role: 'Shop Owner',
        permissions: ALL_PERMISSIONS.map((p) => p.key),
        isDemo: true,
        loggedInAt: new Date().toISOString(),
      };
      saveStoredSession(nextSession);
      seedSampleTestDataForShop(targetDemo.id);
      const snap = localLoadFullShopSnapshot(targetDemo.id);
      if (snap.shop) {
        const demoCatalogKey = inferShopCatalogKey(snap.shop);
        setActiveShopData({
          shop: sanitizeShopForClient(snap.shop),
          products: snap.products.filter(
            (r) => (!r.shopId || r.shopId === targetDemo.id) && doesProductBelongToCatalog(r, demoCatalogKey)
          ),
          inventoryLogs: snap.inventoryLogs,
          locationTransfers: snap.locationTransfers || [],
          suppliers: snap.suppliers,
          purchases: snap.purchases,
          customers: snap.customers,
          sales: snap.sales,
          payments: snap.payments,
          expenses: snap.expenses,
          employees: snap.employees,
          hrRecords: snap.hrRecords,
          smsLogs: snap.smsLogs,
          notifications: snap.notifications,
          staff: snap.staff.map(sanitizeStaffForClient),
          activityLogs: snap.activityLogs,
        });
      }

      setSession(nextSession);
      return nextSession;
    },
    [setSession]
  );

  const loginWithCredentials = useCallback(
    async (rawUsername: string, password: string): Promise<AuthSession> => {
      const uname = rawUsername.trim().toLowerCase();
      if (!uname || !password) {
        throw new Error('Enter both username and password.');
      }

      const cfg = localGetPlatformConfigForAuth();
      const devUsername = (cfg.developerUsername || 'developer').toLowerCase();

      // 1. Developer portal authentication (local + Express scrypt verification, zero Firebase)
      if (uname === devUsername || uname === 'developer') {
        if (uname !== devUsername) {
          throw new Error('Developer username does not match.');
        }
        if (!cfg.developerPasswordHash) {
          if (password.length < 6) {
            throw new Error('Set a Developer password (at least 6 characters).');
          }
          const hash = await hashPasswordOnServer(password);
          saveStoredSession({
            portal: 'developer',
            actorName: cfg.developerName,
            actorUsername: cfg.developerUsername,
            role: 'Developer',
            permissions: ALL_PERMISSIONS.map((p) => p.key),
            isDemo: false,
            loggedInAt: new Date().toISOString(),
          });
          localSavePlatformConfig({ ...cfg, developerPasswordHash: hash });
        } else {
          const valid = await verifyPasswordOnServer(password, cfg.developerPasswordHash);
          if (!valid) {
            throw new Error('Incorrect Developer password.');
          }
        }
        const devSession: AuthSession = {
          portal: 'developer',
          actorName: cfg.developerName,
          actorUsername: cfg.developerUsername,
          role: 'Developer',
          permissions: ALL_PERMISSIONS.map((p) => p.key),
          isDemo: false,
          loggedInAt: new Date().toISOString(),
        };
        setSession(devSession);
        await refreshDeveloperWorkspace();
        return devSession;
      }

      // Ensure initial sample shops (shop001/shop002) finish seeding before checking accounts
      if (seedPromiseRef.current) {
        await seedPromiseRef.current;
      } else if (!localStorage.getItem('dokanos_auto_test_seed_v3')) {
        try {
          await ensureSampleTestShopsAndData();
          localStorage.setItem('dokanos_auto_test_seed_v3', '1');
        } catch {
          // Proceed even if sample seeding fails
        }
      }

      // 1b. Platform Manager / Platform HR authentication
      const pUsers = localListPlatformUsersForAuth();
      const matchedAdmin = pUsers.find((u) => u.username.toLowerCase() === uname);
      if (matchedAdmin) {
        if (matchedAdmin.status !== 'active') {
          throw new Error('This Platform Manager / HR account is deactivated by the Developer.');
        }
        const ok = matchedAdmin.passwordHash
          ? await verifyPasswordOnServer(password, matchedAdmin.passwordHash)
          : false;
        if (!ok) {
          throw new Error('Incorrect password for Platform Manager / HR account.');
        }
        const mgrSession: AuthSession = {
          portal: 'developer',
          actorName: matchedAdmin.name,
          actorUsername: matchedAdmin.username,
          role: matchedAdmin.role,
          permissions: ALL_PERMISSIONS.map((p) => p.key),
          platformAdminId: matchedAdmin.id,
          platformPermissions: matchedAdmin.permissions,
          assignedShopIds: matchedAdmin.assignedShopIds,
          isDemo: false,
          loggedInAt: new Date().toISOString(),
        };
        setSession(mgrSession);
        await refreshDeveloperWorkspace();
        return mgrSession;
      }

      const shops = localListAllShopsForAuth();
      const demoShops = shops.filter((s) => s.isDemo);
      const realShops = shops.filter((s) => !s.isDemo);

      // 2. Demo account shortcut
      if (uname === 'demo' || demoShops.some((d) => d.username.toLowerCase() === uname)) {
        const matchedDemo = demoShops.find((d) => d.username.toLowerCase() === uname);
        return launchDemoWorkspace(matchedDemo?.id);
      }

      // 3. Shop owner authentication
      const matchedShop = realShops.find((s) => s.username.toLowerCase() === uname);
      if (matchedShop) {
        if (matchedShop.status !== 'active') {
          throw new Error(`This shop account is currently ${matchedShop.status}. Contact Platform Developer.`);
        }
        if (matchedShop.subscriptionStatus === 'expired' || matchedShop.subscriptionStatus === 'suspended') {
          throw new Error(`Subscription is ${matchedShop.subscriptionStatus}. Contact Platform Developer to renew.`);
        }
        const ok = matchedShop.passwordHash
          ? await verifyPasswordOnServer(password, matchedShop.passwordHash)
          : false;
        if (!ok) {
          saveStoredSession(null);
          localLogShopActivity(
            matchedShop.id,
            'FAILED_LOGIN',
            'Security',
            uname,
            'Unauthenticated',
            'Invalid password attempt recorded on login portal'
          );
          throw new Error('Invalid shop username or password.');
        }

        const shopSession: AuthSession = {
          portal: 'shop',
          shopId: matchedShop.id,
          actorName: matchedShop.ownerName,
          actorUsername: matchedShop.username,
          role: 'Shop Owner',
          permissions: ALL_PERMISSIONS.map((p) => p.key),
          isDemo: false,
          loggedInAt: new Date().toISOString(),
        };
        setSession(shopSession);
        await loadShopWorkspace(matchedShop.id);
        localLogShopActivity(
          matchedShop.id,
          'LOGIN_SUCCESS',
          'Authentication',
          matchedShop.ownerName,
          'Shop Owner',
          `Signed in as Shop Owner (${uname})`
        );
        return shopSession;
      }

      // 4. Staff authentication across active real shops
      for (const shop of realShops) {
        if (shop.status !== 'active') continue;
        const staffList = localListStaffForAuth(shop.id);
        const staffMatch = staffList.find((st) => st.username.toLowerCase() === uname);
        if (staffMatch) {
          if (staffMatch.status !== 'active') {
            throw new Error('This staff account is deactivated.');
          }
          const ok = staffMatch.passwordHash
            ? await verifyPasswordOnServer(password, staffMatch.passwordHash)
            : false;
          if (!ok) {
            saveStoredSession(null);
            localLogShopActivity(
              shop.id,
              'FAILED_LOGIN',
              'Security',
              uname,
              'Unauthenticated',
              'Invalid password attempt recorded on login portal'
            );
            throw new Error('Invalid staff password.');
          }
          const staffSession: AuthSession = {
            portal: 'shop',
            shopId: shop.id,
            actorName: staffMatch.name,
            actorUsername: staffMatch.username,
            role: staffMatch.role,
            permissions: staffMatch.permissions,
            isDemo: false,
            loggedInAt: new Date().toISOString(),
          };
          setSession(staffSession);
          await loadShopWorkspace(shop.id);
          localLogShopActivity(
            shop.id,
            'STAFF_LOGIN_SUCCESS',
            'Authentication',
            staffMatch.name,
            staffMatch.role,
            `Signed in as ${staffMatch.role} (${uname})`
          );
          return staffSession;
        }
      }

      throw new Error('No matching account found. Check your username or use "demo" to explore.');
    },
    [launchDemoWorkspace, loadShopWorkspace, refreshDeveloperWorkspace, setSession]
  );

  const resetLocalAccountPassword = useCallback(
    async (rawUsername: string, newPassword: string, verificationValue: string): Promise<string> => {
      const target = rawUsername.trim().toLowerCase();
      const verify = verificationValue.trim().toLowerCase();
      if (!target) {
        throw new Error('Enter a valid username.');
      }
      if (!verify) {
        throw new Error('Enter your registered mobile number or shop code to verify ownership.');
      }
      if (newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters.');
      }

      const cfg = localGetPlatformConfigForAuth();
      const devUname = (cfg.developerUsername || 'developer').toLowerCase();
      if (target === devUname || target === 'developer') {
        const matchesDev =
          verify === (cfg.supportMobile || '').trim().toLowerCase() ||
          verify === (cfg.developerEmail || '').trim().toLowerCase() ||
          verify === 'foysolahmed1797@gmail.com';
        if (!matchesDev) {
          throw new Error('Verification failed: Developer support mobile or email does not match.');
        }
        const newHash = await hashPasswordOnServer(newPassword);
        localSavePlatformConfig({
          ...cfg,
          developerUsername: devUname,
          developerPasswordHash: newHash,
        });
        return `Developer credentials updated for "${devUname}". You may now sign in.`;
      }

      const realShops = localListAllShopsForAuth().filter((s) => !s.isDemo);
      const matched = realShops.find((s) => s.username.toLowerCase() === target);
      if (matched) {
        const matchesShop =
          verify === (matched.mobile || '').trim().toLowerCase() ||
          verify === (matched.shopCode || '').trim().toLowerCase();
        if (!matchesShop) {
          throw new Error('Verification failed: Registered mobile number or shop code does not match this shop.');
        }
        const newHash = await hashPasswordOnServer(newPassword);
        localUpdateShopFields(matched.id, { passwordHash: newHash });
        localLogShopActivity(
          matched.id,
          'PASSWORD_RESET',
          'Security',
          matched.ownerName,
          'Shop Owner',
          `Password updated via Verified Reset Portal for ${matched.username}`
        );
        return `Password reset completed for "${matched.username}". You may now sign in.`;
      }

      for (const shop of realShops) {
        const staffList = localListStaffForAuth(shop.id);
        const staffMatch = staffList.find((st) => st.username.toLowerCase() === target);
        if (staffMatch) {
          const matchesStaff =
            verify === (staffMatch.mobile || '').trim().toLowerCase() ||
            verify === (shop.shopCode || '').trim().toLowerCase();
          if (!matchesStaff) {
            throw new Error('Verification failed: Registered staff mobile number or shop code does not match.');
          }
          const newHash = await hashPasswordOnServer(newPassword);
          localUpsertShopSubdoc(shop.id, 'staff', { ...staffMatch, passwordHash: newHash });
          localLogShopActivity(
            shop.id,
            'STAFF_PASSWORD_RESET',
            'Security',
            staffMatch.name,
            staffMatch.role,
            `Staff password updated via Verified Reset Portal for ${staffMatch.username}`
          );
          return `Password reset completed for staff "${staffMatch.username}". You may now sign in.`;
        }
      }

      const pUsers = localListPlatformUsersForAuth();
      const matchedAdmin = pUsers.find((u) => u.username.toLowerCase() === target);
      if (matchedAdmin) {
        const matchesAdmin =
          verify === (matchedAdmin.mobile || '').trim().toLowerCase() ||
          verify === (matchedAdmin.email || '').trim().toLowerCase();
        if (!matchesAdmin) {
          throw new Error('Verification failed: Registered mobile or email does not match.');
        }
        const newHash = await hashPasswordOnServer(newPassword);
        const list = localListPlatformUsersForAuth();
        const nextList = list.map((u) =>
          u.id === matchedAdmin.id
            ? { ...u, passwordHash: newHash, updatedAt: new Date().toISOString() }
            : u
        );
        localStorage.setItem('dokanos_local_platform_users', JSON.stringify(nextList));
        return `Password reset completed for "${matchedAdmin.username}" (${matchedAdmin.role}).`;
      }

      throw new Error('No active shop, platform manager, or staff account found with that username.');
    },
    []
  );

  return (
    <AppContext.Provider
      value={{
        firebaseUser: null,
        authReady,
        isDeveloperIdentity: session?.portal === 'developer',
        session,
        setSession,
        language,
        setLanguage,
        platformConfig,
        allShops,
        subscriptions,
        platformUsers,
        platformNotifications,
        activeShopData,
        loadingData,
        disconnectAccount,
        refreshDeveloperWorkspace,
        loadShopWorkspace,
        refreshActiveShop,
        ensureDefaultPlatformConfig,
        loginWithCredentials,
        launchDemoWorkspace,
        resetLocalAccountPassword,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
