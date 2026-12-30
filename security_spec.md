# Security Spec — Suối Lặng

## 1. Data Invariants
- `/users/{userId}/saves/{slotId}`:
  - `slotId` must be one of `slot-1`, `slot-2`, `slot-3`.
  - Only the owning verified user (`request.auth.uid == userId` and `email_verified == true`) can read, create, update, or delete their own save slots.
  - `ownerId` must match `userId` and is immutable after creation.
  - `createdAt` is immutable and must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
  - `rodLevel` bounded to `[1, 4]`, `coins >= 0`, `totalCaught >= 0`, `timeOfDay` in `[0, 1]`, coordinates bounded to `[-1000000, 1000000]`.
  - `caughtCounts` and `bestWeights` are maps strictly capped at `<= 16` keys.
- `/rooms/{roomId}`:
  - `roomId` must match `^[A-Z0-9]{4,8}$`.
  - Only verified signed-in users can read a specific room document by ID (no unrestricted `list` scraping).
  - Creating a room sets `hostUid == request.auth.uid`, `guestUid == ""`, `status == "waiting"`.
  - Joining a room is only permitted when `existing().status == "waiting"` and `existing().guestUid == ""`, setting `guestUid == request.auth.uid` and `status == "connected"`.
  - Leaving a room by guest resets `guestUid == ""` and `status == "waiting"`.
  - Closing a room by host transitions `status` to `"closed"` (terminal state — no further updates allowed).
- `/rooms/{roomId}/signals/{signalId}`:
  - Master Gate: parent `/rooms/{roomId}` must exist and `request.auth.uid` must be either `hostUid` or `guestUid`.
  - `senderUid` must equal `request.auth.uid`; `targetUid` must be the other participant.
  - `list` rule strictly requires `request.auth.uid == resource.data.targetUid || request.auth.uid == resource.data.senderUid` plus parent room membership check.
  - `payload` string size capped at `<= 12000` chars.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Cross-user save read: User B reading `/users/userA/saves/slot-1`.
2. Invalid save slot ID: Creating `/users/userA/saves/slot-99`.
3. Shadow field injection on SaveSlot: Adding `isAdmin: true` on create/update.
4. Negative coins or invalid rod level: `coins: -500` or `rodLevel: 99`.
5. Spoofed `ownerId` on SaveSlot: User A creating save with `ownerId: "userB"`.
6. Client-forged timestamp: Setting `updatedAt` to a past timestamp instead of `request.time`.
7. Oversized `caughtCounts` map: 50 arbitrary keys (Denial of Wallet).
8. Unverified email write: `email_verified: false` writing a save slot or room.
9. Room hijack: User C overwriting `hostUid` or kicking existing `guestUid` when `status == "connected"`.
10. Update after terminal state: Updating a room whose `status == "closed"`.
11. Unauthorized signal eavesdropping: User C listing `/rooms/ROOM1/signals`.
12. Signal payload poisoning: Sending a 200KB string in `payload` or spoofing `senderUid`.
