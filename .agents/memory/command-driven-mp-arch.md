---
name: Command-driven multiplayer army animation
description: Refactor from 10 Hz stepProgress broadcast to one-shot ARMY_MOVE_COMMAND + local wall-clock animation
---

## Rule
Non-host clients animate army movement using `clientArmyDeparturesRef` (Map armyId → {stepStartWallTime, stepDurationMs}) set when `ARMY_MOVE_COMMAND` is received. `drawDynamic` computes `stepProgress = (Date.now() - stepStartWallTime) / stepDurationMs` locally each rAF frame. The server does NOT broadcast stepProgress changes — only structural changes (province, composition, morale, etc.) appear in deltas.

**Why:** The old architecture included `stepProgress` in `armiesEqual`, so every moving army triggered inclusion in every 10 Hz delta. With many armies this caused a growing packet backlog = 10-20 second apparent lag. The fix drops stepProgress from armiesEqual and uses a single reliable command per step.

## How to apply

### armiesEqual (MultiplayerGame.tsx)
`stepProgress` is explicitly excluded from the equality check — comment explains why. Do not re-add it.

### ARMY_MOVE_COMMAND lifecycle
- **Host emits** it: (1) immediately after `moveArmy()` succeeds, (2) inside the 5 Hz movement loop for each army that changes province
- **Server routes** it via `socket.to(room).emit` (reliable, non-volatile — unlike `delta` which uses `volatile`)
- **Client receives** it: updates `armiesRef.current` with stepProgress=0, sets departure info in `clientArmyDeparturesRef`, triggers structural React setState so armyTargets recomputes province centroid
- **Full-state sync** reconstructs departure info from the received `stepProgress` value: `stepStartWallTime = Date.now() - stepProgress * stepDurationMs`
- **Optimistic moves** on non-host also set departure info immediately (no ARMY_MOVE_COMMAND needed, server confirms later)
- **Delta handler** clears departure info when army order.type !== "move" (arrived/stopped) or army is deleted
- **MOVE_REJECTED** clears departure info for the rolled-back army

### stepDurationMs formula
`Math.round(1000 / Math.max(0.01, armyEffectiveSpeed(army) * gameSpeed))`

### Socket transport
Force `transports: ["websocket"]` (no polling fallback) in socketClient.ts. HTTP polling was a secondary lag source.

### GameMap.tsx drawDynamic
The `dep` (departure info) path is checked FIRST before the liveIsMoving/stepProgress paths. On the host there is no departure info so it falls through to the existing stepProgress-from-armiesRef path (host still uses advanceArmyMovement in-place mutation).

### Entity interpolation buffer
With this architecture the buffer rarely has movement entries (armies only update React state on province changes). The buffer is kept as a fallback but the departure-time path is now primary for all non-host clients.
