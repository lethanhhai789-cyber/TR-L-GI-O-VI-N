# Security Specification & Invariants

## 1. Data Invariants
1. **User Identity & Role Integrity**: A user document at `/users/{userId}` can only be created or read by the authenticated owner whose `request.auth.uid == userId` and verified email (`email_verified == true`). Users may only initialize `role` as `'teacher'` or `'student'` with `teacherVerified == false`, and cannot elevate `teacherVerified` or swap `role` on update.
2. **Sub-resource Master Gate**: Every subcollection document (`examAttempts`, `lessonPlans`, `examItems`) under `/users/{userId}` requires both `request.auth.uid == userId`, verified email, valid path IDs (`^[a-zA-Z0-9_\-]+$`), and an existing parent `/users/{userId}` document.
3. **Strict Timestamps & Immutability**: `createdAt`, `uid`, and `ownerId` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
4. **Teacher-Only Authoring**: `lessonPlans` and `examItems` can only be written if the parent user document has `role == 'teacher'`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Verify Teacher Escalation**: Create `/users/u1` with `{ role: 'teacher', teacherVerified: true, ... }`.
2. **Role Tampering on Update**: Update `/users/u1` changing `role` from `'student'` to `'teacher'`.
3. **Shadow Ghost Field**: Create `/users/u1` with extra `{ isAdmin: true }` key.
4. **UID Spoofing**: Create `/users/u1` with `{ uid: 'u2' }` while authenticated as `u1`.
5. **Unverified Email Spoof**: Write `/users/u1` with `request.auth.token.email_verified == false`.
6. **Cross-User PII Read**: Read `/users/u2` while authenticated as `u1`.
7. **ID Poisoning**: Create `/users/u1/lessonPlans/invalid$id..` with characters outside `^[a-zA-Z0-9_\-]+$` or length > 128.
8. **Client-Forged Timestamp**: Create `/users/u1/examAttempts/a1` with `createdAt` set to a client string instead of `request.time`.
9. **Student Authoring Lesson Plan**: Student (`role == 'student'`) attempts to create `/users/u1/lessonPlans/p1`.
10. **Payload Size Exhaustion**: Create `/users/u1/lessonPlans/p1` with `activities` > 4000 chars or `options` array != 4 items.
11. **Orphaned Subcollection Write**: Write `/users/u1/examAttempts/a1` when `/users/u1` does not exist.
12. **Mutate Immutable Exam Attempt**: Update `/users/u1/examAttempts/a1` after creation (attempts are append-only/deletable, never altered).
