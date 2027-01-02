# StudyMate AI — Firestore Security Specification

## Data Invariants
1. Every document lives strictly inside `/users/{userId}` and is readable/writable only by that authenticated, email-verified user.
2. `ownerId` (or `uid` on the profile doc) must equal `request.auth.uid` on create and remain immutable on update.
3. Messages under `/users/{userId}/conversations/{conversationId}/messages/{messageId}` require the parent conversation document to exist and belong to `request.auth.uid` (Master Gate).
4. Timestamps (`createdAt`, `updatedAt`) must strictly match `request.time`.
5. Quiz results are immutable outcome logs (`allow update: if false;`).
6. No ghost/shadow fields allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## Adversarial Test Cases ("Dirty Dozen")
1. Unauthenticated read of `/users/u1/studyTasks/t1` -> DENIED.
2. Cross-user read of `/users/u2/conversations/c1` by `u1` -> DENIED.
3. Unverified email user writing a study task -> DENIED.
4. Creating a conversation with `ownerId: "victim"` as `attacker` -> DENIED.
5. Creating a conversation with extra ghost field `isAdmin: true` -> DENIED.
6. Injecting a 2KB invalid document ID into `studyTasks/{taskId}` -> DENIED.
7. Client spoofing `createdAt` to a past timestamp instead of `request.time` -> DENIED.
8. Updating `ownerId` or `createdAt` on an existing `studyTask` -> DENIED.
9. Updating an immutable `quizResults` document -> DENIED.
10. Creating a `message` with `content` > 20,000 characters or `followUps` array > 5 items -> DENIED.
11. Creating a `message` under a non-existent parent conversation ID -> DENIED.
12. Listing `/users/u2/studyTasks` as `u1` -> DENIED.
