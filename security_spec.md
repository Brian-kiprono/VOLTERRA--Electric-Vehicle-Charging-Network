# VOLTERRA Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched is denied (`allow read, write: if false;`).
2. **Identity & Anti-Privilege Escalation**: A user creating `/users/{userId}` can only assign themselves `role: 'driver'` or `role: 'owner'` (never `'admin'` or `'operator'` without admin approval), and cannot alter `role` or `status` on update unless `isAdmin()`.
3. **PII Isolation**: `/users/{userId}` and `/userProfiles/{userId}` contain emails and phone numbers; `get` and `list` are strictly restricted to `isOwner(userId)` or `isAdmin()`.
4. **Immutable Ownership & Temporal Integrity**: `ownerId`, `userId`, `ownerUid`, `reporterUid`, and `createdAt` cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **Station Approval Gate**: Station owners/operators creating a station must submit `approvalStatus: 'pending'`; only `isAdmin()` may transition `approvalStatus` to `'approved'` or `'rejected'`.
6. **Terminal State Locking**: Completed/cancelled/failed `reservations`, `chargingSessions`, and `payments` cannot be mutated by non-admins once in a terminal status.
7. **Audit Log Immutability**: `/auditLogs/{logId}` records cannot be updated or deleted by any client.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Role Escalation on Signup**: `CREATE /users/user_1` with `{ uid: "user_1", role: "admin", ... }` -> **PERMISSION_DENIED**.
2. **Role Escalation on Update**: `UPDATE /users/user_1` with `{ role: "admin" }` by `user_1` -> **PERMISSION_DENIED**.
3. **Cross-User PII Read**: `GET /users/other_user` by `user_1` -> **PERMISSION_DENIED**.
4. **Blanket User List Scrape**: `LIST /users` by non-admin `user_1` -> **PERMISSION_DENIED**.
5. **Vehicle Ownership Spoofing**: `CREATE /vehicles/v1` by `user_1` with `{ ownerId: "other_user", ... }` -> **PERMISSION_DENIED**.
6. **Station Self-Approval Bypass**: `CREATE /stations/st1` by non-admin with `{ approvalStatus: "approved", ... }` -> **PERMISSION_DENIED**.
7. **Shadow Ghost Field Injection**: `UPDATE /vehicles/v1` with `{ nickname: "My EV", isVerified: true }` -> **PERMISSION_DENIED**.
8. **ID Poisoning**: `CREATE /vehicles/<1500_char_junk_id>` -> **PERMISSION_DENIED**.
9. **Terminal Reservation Tampering**: `UPDATE /reservations/res_1` (currently `status: "completed"`) to `{ status: "confirmed" }` by driver -> **PERMISSION_DENIED**.
10. **Client Timestamp Forgery**: `CREATE /reservations/res_2` with backdated `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> **PERMISSION_DENIED**.
11. **Unverified Admin Email Spoof**: Request with `request.auth.token.email == "chleij69@gmail.com"` and `email_verified == false` -> **PERMISSION_DENIED**.
12. **Audit Log Tampering**: `DELETE /auditLogs/log_1` or `UPDATE /auditLogs/log_1` by any user -> **PERMISSION_DENIED**.
