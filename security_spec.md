# Security Specification — DokanOS Multi-Shop SaaS

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every operational record (`products`, `sales`, `purchases`, `customers`, `suppliers`, `employees`, `expenses`, `payments`, `hrRecords`, `inventoryLogs`, `locationTransfers`, `smsLogs`, `notifications`, `staff`, `activityLogs`) lives under `/shops/{shopId}/...` and carries `shopId == path.shopId`. No user outside a shop's `ownerUid`, active `staff/{uid}` (`status == 'active'` and `shopId == path.shopId`), or the verified platform Developer can read or mutate that shop's documents.
2. **Verified Identity**: All Firestore reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Developer Admin Boundary**: Platform configuration (`/platformConfig/*`), platform admin users (`/platformUsers/*`), audit notifications (`/platformNotifications/*`), subscription billing (`/subscriptions/*`), and cross-shop listing are restricted to `isDeveloper()` (`request.auth.token.email == "foysolahmed1797@gmail.com"` with `email_verified == true`).
4. **Immutable Ownership & Tenant IDs**: `ownerUid`, `shopId`, `shopCode`, `username`, `isDemo`, and `createdAt` cannot be modified by non-developers after creation.
5. **PII & Staff Isolation**: Staff members cannot read other staff profiles/credentials inside `/shops/{shopId}/staff/{otherId}`, nor can staff modify shop-level profile/security settings on `/shops/{shopId}`. Inactive staff lose all subcollection access immediately.
6. **QR & Client Workspace Isolation**: Encrypted QR codes bind `shopCode` (`s`) and cannot resolve invoices inside another shop's workspace. Client context and storage guards block cross-shop reads, writes, and password-hash exports.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/shops/shop_1` (`request.auth == null`).
2. Unverified email claim spoofing `email: "foysolahmed1797@gmail.com"` with `email_verified: false`.
3. Cross-tenant product read: authenticated Shop A owner reading `/shops/shop_B/products/prod_1`.
4. Cross-tenant list query: authenticated Shop A owner listing `/shops` without `ownerUid == request.auth.uid`.
5. Deactivated staff read: `/shops/shop_A/staff/{uid}` has `status == "inactive"` attempting to read `/shops/shop_A/sales/s1`.
6. Shadow field injection on shop update: adding `isDemo: false`, `subscriptionStatus: "active"`, or `enabledModules` as a non-developer.
7. ID poisoning: creating `/shops/aaa...1500_chars` violating `isValidId(shopId)` (`<= 128` chars & regex).
8. Mismatched `shopId` payload: creating `/shops/shop_A/products/p1` with `data.shopId == "shop_B"`.
9. Non-developer reading `/platformConfig/developer_settings`, `/platformUsers/u1`, or `/platformNotifications/n1`.
10. Non-developer writing `/subscriptions/sub_1` or deleting `/platformConfig/developer_settings`.
11. Cross-staff PII snooping: Staff A reading `/shops/shop_A/staff/staff_B`.
12. Tampering with immutable shop fields (`ownerUid`, `shopCode`, `username`, `createdAt`) or uploading oversized payload (`> 200KB`).
