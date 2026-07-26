---
name: MP army interpolation buffer
description: Entity interpolation buffer in GameMap + 5Hz React HUD throttle; how optimistic-move fallback is triggered.
---

## Entity interpolation buffer (GameMap.tsx)

`armyPosBufferRef`: `Map<armyId, [{x, y, t}]>` — last 3 server-authoritative world
positions per army, each stamped with `performance.now()` at arrival.

**How it's populated:** `useEffect` on `armyTargets` (fires whenever new server state
lands and armyTargets recomputes). Pushes `baseX + (targetX - baseX) * stepProgress`
(no extrapolation). Deduplicates stationary armies (skips if position unchanged).
Buffer is pruned to 3 entries max; dead army IDs are removed.

**How it's read (drawDynamic):** Renders each army at `renderTime = performance.now() - 100ms`.
Finds the two bracketing buffer entries and lerps between them with `alpha = (renderTime - p0.t) / (p1.t - p0.t)`.
100ms ≈ one 10Hz inter-packet interval; armies at 5Hz (200ms interval) land midpoint.

**Optimistic-move fallback:** `bufferHasMovement` checks whether the last two buffer
entries differ by > 0.5 world units. If the buffer only has stationary snapshots
(army just started moving via client-side prediction), `useEntityInterp = false`
and the code falls back to tick-progress extrapolation from `liveArmy` in `armiesRef`.
This ensures optimistic moves animate immediately, not after the next server delta.

**Why:** Pure LERP chases a single latest position — late packets cause pop-then-catchup
lurches. Interpolation renders in the past between two *confirmed* positions, giving
constant-velocity motion regardless of ping jitter.

## 5Hz React HUD throttle (MultiplayerGame.tsx)

`lastHudUpdateRef` + `REACT_HUD_RATE_MS = 200` gate the Tier-1 `setState` in the
delta handler. The gate is bypassed immediately for:
- `armiesForReact !== null` (structural army change: new/removed army)
- `hasProvince` (any province ownership change in the delta)

Routine deltas (stepProgress / dayOffset only) wait until 200ms has elapsed.
Cuts React render rate from 10Hz to ~5Hz during typical gameplay without affecting
canvas fidelity (canvas reads `armiesRef` directly at 60fps).

**Why:** `bumpArmyTickMarker` at 5Hz + delta setState at 10Hz = 10+ React renders/sec.
Most of these carry zero visual changes to the React-owned UI (HUD panels, map colors).
Throttling saves ~50% React render work during busy multiplayer games.

## Pre-existing TS errors (unrelated)
Four tsc errors exist before and after this work:
- `tickAIBatch`, `tickProvincePopulation`, `tickTreasury` not exported from game-engine
- `skipEconomy` not in `TickStateOptions`
These are benign (Vite/HMR works fine); do not treat them as regressions.
