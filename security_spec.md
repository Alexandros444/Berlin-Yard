# Security Specification — Scotland Yard Berlin

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` and `/users/{userId}/myRooms/{roomId}` are strictly accessible only to `request.auth.uid == userId`.
2. **Mr. X Secret Integrity**: `/rooms/{roomId}/secrets/mrx` and `/rooms/{roomId}/secrets/mrx/log/{entryId}` are strictly readable and writable ONLY by the room's designated `mrXUid` (`get(/databases/$(database)/documents/rooms/$(roomId)).data.mrXUid == request.auth.uid`). Detectives and even the room host cannot read Mr. X's secret state or secret travel log.
3. **Detective Radio Channel Isolation**: `/rooms/{roomId}/messages/{messageId}` with `channel == 'detectives'` can only be read or created by players whose `/rooms/{roomId}/players/{uid}` document has `role == 'detective'`. Mr. X cannot read or list Detective radio messages.
4. **Terminal State Locking**: Once a room reaches `status == 'finished'`, no further gameplay mutations or public/secret log entries are permitted unless the host resets the room back to `'lobby'`.
5. **Identity & Ownership**: `actorUid`, `senderUid`, `playerId` must match `request.auth.uid` on create. `hostUid` and `createdAt` are immutable.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## 2. The Dirty Dozen Adversarial Payloads
1. Detective reads `/rooms/{roomId}/secrets/mrx` -> `PERMISSION_DENIED`.
2. Detective lists `/rooms/{roomId}/secrets/mrx/log` -> `PERMISSION_DENIED`.
3. Mr. X reads or lists `/rooms/{roomId}/messages` where `channel == 'detectives'` -> `PERMISSION_DENIED`.
4. Mr. X creates a message with `channel: 'detectives'` -> `PERMISSION_DENIED`.
5. Non-member user lists `/rooms` -> `PERMISSION_DENIED` (only host-owned rooms can be listed).
6. User A reads `/users/userB` -> `PERMISSION_DENIED`.
7. Player injects ghost field `isAdmin: true` on `/rooms/{roomId}/players/{uid}` -> `PERMISSION_DENIED` (`keys().hasOnly` rejects).
8. Player A updates Player B's position or tickets in `/rooms/{roomId}/players/{playerB}` -> `PERMISSION_DENIED`.
9. Client sends fake `createdAt` timestamp in `messages` -> `PERMISSION_DENIED` (`createdAt == request.time`).
10. Non-host player changes `config.totalTurns` on `/rooms/{roomId}` -> `PERMISSION_DENIED`.
11. Player sends oversized 2KB ID string in `roomId` or `playerId` -> `PERMISSION_DENIED` (`isValidId`).
12. Player creates a `publicLog` entry with `actorUid` set to another user's UID -> `PERMISSION_DENIED`.
