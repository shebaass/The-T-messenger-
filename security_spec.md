# Security Specification — The T Messenger (Firebase Auth + Profiles)

## 1. Data Invariants
1. Every saved messenger profile at `/users/{userId}` MUST belong strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Private Google account PII (email address, Google display name, Google photo URL) MUST be isolated under `/users/{userId}/private/account` and readable/writable ONLY by `request.auth.uid == userId`.
3. No blanket `isSignedIn()` reads or collection `list` scraping is permitted on `/users` or `/users/{userId}/private`.
4. `uid` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
5. No shadow/ghost fields (such as `isAdmin`, `role`, or `isVerified`) are allowed on create or update (`keys().hasOnly(...)` + `affectedKeys().hasOnly(...)`).
6. Every string field is bounded with explicit `.size()` limits matching `firebase-blueprint.json`, and `color`, `status`, and document IDs are strictly validated.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: Read or write `/users/u1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified email write**: Create `/users/u1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-user profile hijack (read)**: User `u2` reads `/users/u1` -> `PERMISSION_DENIED`.
4. **Cross-user profile hijack (write)**: User `u2` creates `/users/u1` with `uid: "u1"` -> `PERMISSION_DENIED`.
5. **Identity spoofing**: User `u1` creates `/users/u1` with `uid: "u2"` -> `PERMISSION_DENIED`.
6. **Private PII leak**: User `u2` reads `/users/u1/private/account` -> `PERMISSION_DENIED`.
7. **Shadow field / role escalation (create)**: User `u1` creates `/users/u1` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
8. **Shadow field / role escalation (update)**: User `u1` updates `/users/u1` adding `role: "admin"` -> `PERMISSION_DENIED`.
9. **Collection list scraping**: User `u1` queries `collection("users")` -> `PERMISSION_DENIED`.
10. **Immutable field tampering**: User `u1` updates `/users/u1` changing `createdAt` or `uid` -> `PERMISSION_DENIED`.
11. **Value poisoning (oversized name / invalid hex / invalid status)**: User `u1` writes `name: "A".repeat(100)` or `color: "red"` or `status: "godmode"` -> `PERMISSION_DENIED`.
12. **Client-forged timestamp / poisoned document ID**: User `u1` writes `/users/bad!id` or `createdAt: new Date(2000, 0, 1)` -> `PERMISSION_DENIED`.

## 3. Master Source of Truth
- Firebase Authentication (`GoogleAuthProvider`) is the authoritative identity source.
- `/users/{userId}` holds only the owner's messenger preferences (no email).
- `/users/{userId}/private/account` holds the owner's isolated Google email metadata and requires the parent `/users/{userId}` doc to exist (or be created in the same batch).
