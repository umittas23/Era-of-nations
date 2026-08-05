---
name: Multiplayer Network Architecture
description: MP tick loop, delta compression, send rate caps, AI staggering — after the July 2026 network optimization pass.
---

## Tick vs Send rate (decoupled)
- **Host tick loop**: `requestAnimationFrame`, now FIXED at 1000ms/tick regardless of game speed
  ("Tick Multiplier" architecture, July 2026 — see below). Do not reintroduce `1000/speed` tick
  scheduling in MultiplayerGame.tsx; that was the direct cause of CPU cost scaling with speed.
- **Delta send rate**: capped at **10 Hz (100 ms)** regardless of game speed — independent of tick rate.
- **Full-state send rate**: **1 Hz** to `liveGames/{room}/state` — serves reconnecting clients.
- **Slow fields** (countryRelations, warsByCountry, countryOverrides): sent every **500 ms**.

## Tick Multiplier architecture (fixed tick frequency + magnitude scaling)
Simulation ticks fire at a constant real-time rate (1 Hz) no matter the speed setting; `state.speed`
instead scales the SIZE of each tick's effect (population growth, treasury, army step progress,
factory/building queue countdown all do `* state.speed` or `-= state.speed` inside one tick call).
**Why:** the old model ran tickState() `speed` times/sec (tickMs = 1000/speed), so flat per-tick costs
(AI evaluation, province loops) scaled linearly with speed and directly caused main-thread stutter at
high speed in multiplayer (reported as "fine at 1x, unplayable at 5x-10x"). Singleplayer avoided this
by running tickState() in a Web Worker — masking the same underlying frequency-scaling issue rather
than fixing it; the multiplayer host still ticks on the main thread, so frequency itself must stay flat.
**How to apply:** ANY new per-tick accumulator/countdown added to tickState/tickMilitary/tickBuildings
must scale its own delta by `state.speed`, since it will no longer get called extra times per second at
higher speed. On the client, GameMap.tsx's `armyRenderData` interpolation must include `* gameSpeed` in
its per-tick glide distance to match, and uses a "last rendered position → new curve position" LERP
(`armyLastPosRef`, blended by `tickProgress`) to avoid visual teleports when a single tick moves an army
across multiple provinces at high speed (the renderer only knows start/end, not the intermediate hops).

## Firebase paths
- `liveGames/{roomId}/state` — full GameState JSON, written 1/sec by host. Clients get this on subscribe (reconnect support).
- `liveGames/{roomId}/tick`  — delta packet, written ≤10/sec by host. Clients apply incrementally.
- `gameRequests/{roomId}`    — player action requests (attack, moveArmy, recruit, etc.).

## Delta packet format (`GameChannelMessage type: "delta"`)
- `provinces?: Record<id, { army?, ownerCountryIso3? }>` — only changed provinces
- `armies, treasury` — always included (small, fast-changing)
- `buildingQueue, economyBuildings, researchBuildings, factoryQueue, militaryFactories, commanders, researchPoints` — always included
- `countryRelations, warsByCountry, countryOverrides` — only every 500 ms

## Client delta merge
- Non-host clients listen to BOTH `state` (full) and `tick` (delta) paths.
- Host ignores its own `state` and `delta` messages (it's the source of truth).
- If `provinces` in delta is empty/undefined, province map is untouched (no copy).
- Missing optional fields in delta → keep previous value (`?? prev.field`).

## AI staggering (engine.ts)
- `runAiForCountry(state, iso3)` — evaluates one AI country.
- In `tickState`: `tick % AI_STAGGER === countryIndex % AI_STAGGER` with `AI_STAGGER=10`.
- ~200 countries → ~20 evaluated per tick instead of all 200 at once → ~10x CPU reduction per tick.
- `runAiTurn` (all countries at once) still exists but is not called during normal ticking.

## Client-side smoothing (from previous session)
- `displayDayOffset` interpolated at 60 fps via rAF — smooth date header regardless of Firebase latency.
- `smoothDayRef` anchors to authoritative `dayOffset` on each Firebase update.

## Army movement decoupled from the heavy tick (July 2026)
Army position stepping (`advanceArmyMovement` in military.ts) was split out of `tickMilitary`/`tickState`
so the MP host can drive it on its own **fixed 5 Hz** cadence (`ARMY_MOVE_RATE_MS`), separate from the
1 Hz heavy simulation tick (population/AI/economy). `tickState(state, { skipMovement: true })` lets a
caller opt out; singleplayer omits the option and keeps movement folded into its own tick as before.
**Why:** at 1 Hz, a whole second's movement (which can span several provinces at high speed) landed in
one lump, and the client LERP could only draw one straight glide per second — much choppier than
singleplayer's up-to-5 Hz ticking. A fixed 5 Hz movement-only loop (cheap: just iterating armies, not
provinces/AI) gives 5x finer position updates without reintroducing the old "frequency scales with
speed" CPU problem, since 5 Hz is constant regardless of `state.speed` (speed instead scales the
per-step *distance*, via `speedFraction = state.speed * elapsedSec`).
**Gotcha — `gameSpeed` prop in GameMap.tsx is a per-window distance multiplier, NOT the raw speed
setting:** the army-glide formula (`extra = tickProgress * armyEffectiveSpeed * gameSpeed`) predicts how
far an army moves *within the current interpolation window*. If you pass the raw game-speed setting
(e.g. 5) instead of the actual fraction of a province-crossing that happens per window, the glide
overshoots, clamps to the target early, holds there, then snaps backward when the next (smaller)
authoritative update lands — a repeating "stop-go-stop" stutter, worse at higher speed and at higher
update frequency. Correct values: singleplayer passes a constant `1` (each worker tick already runs
with speed normalised to 1, and `tickDurationMs` shrinks to match that tick's real cadence); multiplayer
passes `state.speed * (movementWindowMs / 1000)` (movement is stepped on a fixed cadence independent of
speed, so the per-window distance scales by speed and by the window's own fraction of a second).

**Gotcha — `state`/`delta` have no cross-path ordering, causing date/army rollback (fixed July 2026):**
`liveGames/{room}/state` and `liveGames/{room}/tick` are two independent Firebase `onValue` listeners.
Firebase only orders events *within* one listener's stream — never across two different paths. A full
`state` checkpoint captured slightly earlier can arrive at a client after a newer `delta` already
advanced things further, and the old handlers wrote `dayOffsetRef`/`smoothDayRef`/`armiesRef` from
network messages unconditionally — visible as the game date/army/treasury snapping backward then
forward again ("10 Ocak → 9 Ocak → 10 Ocak"). Fix: `joinGameChannel().send()` now stamps every `state`/
`delta` write with a single shared, ever-increasing `seq` (assigned at send time, not by the caller);
non-host clients keep a `lastSeqRef` and drop any incoming message whose `seq` isn't strictly newer
(except the very first sync after joining, and reset to `-1` on every reconnect so a fresh connection's
own restarted counter isn't blocked forever). Any new network message type carrying authoritative state
must carry this `seq` too, or it's exempt from the ordering guarantee and can regress state.

**Gotcha — request queue race let actions silently vanish for non-host players (fixed July 2026):**
`gameRequests/{roomId}` (attack/moveArmy/recruit/etc.) was subscribed to by ALL clients, not just the
host — every client's `onValue` callback raced to `remove()` the same pushed key. A non-host's own
listener (or another non-host's) could delete a request before the host's listener even fired, so the
host never processed it — the player's action just disappeared with no error ("arkadaşım hiçbir şey
yapamıyor"). Fix: only the host subscribes to `requestsRef`; non-host clients only ever `push()`. Also
guard against reprocessing: `onValue` redelivers the *entire* current node on every child change
(including while earlier `remove()` calls are still in flight), so track in-flight keys in a `Set` and
skip any key already being removed, or the same request gets applied twice.

**Gotcha — request-driven mutations (attack/setPaused/setSpeed/moveArmy/etc.) could sit unbroadcast
for up to 12s (fixed July 2026):** the host's send loop only sets its `pendingSend` flag from its own
tick/AI/movement code paths; the request-handler's shared `commitState()` (used by every mutating
message type) never did. A pause toggle or attack applied while nothing else happened to tick (e.g.
already paused, or between 1 Hz ticks) had no other trigger to broadcast until the 12 s full-state
safety net — the dominant cause of "actions/pause reach other clients very late". Fix: `commitState()`
now flags a shared `sendCoordRef` (`{ pendingSend, forceNow }`) that the tick-loop effect (a separate
`useEffect`, can't share plain closure vars) checks each frame; `forceNow` also bypasses the 100ms delta
throttle so the change goes out on the very next animation frame. Any new mutating request type must
go through `commitState()` (or otherwise flag this ref) or it inherits the same up-to-12s latency.

**Gotcha — `paused`/`speed` inside the merged `GameState` lag behind low-priority transitions:** non-host
`setState` calls for armies/provinces are wrapped in `startTransition` (intentionally low priority, since
they fire at ~10 Hz). Reading `state.paused`/`state.speed` for anything time-sensitive (the clock display,
freezing army interpolation) means that value only updates when React actually commits that transition —
which a constant stream of army-movement updates can starve for seconds, so "host pauses" doesn't visibly
stop the client. Fix: dedicated `pausedRef`/`speedRef` (mirroring the existing `dayOffsetRef`/`smoothDayRef`
pattern) written synchronously the instant a network message arrives, outside any transition; consumers
that must react within a frame (SmoothGameDate, GameMapTickDriver) read these refs / a fast `livePaused`/
`liveSpeed` state instead of the merged `GameState`.

**Gotcha — Firebase `onValue` delivers every burst event individually, causing compounding lag under load:**
the SDK does not collapse rapid successive writes to a ref into one callback — if the previous `onMessage`
call (diffing armies/provinces, React setState) takes longer than the host's ~100ms write cadence, events
queue in the JS task queue and fire back-to-back once the main thread frees up, each doing full processing
again; under sustained load this backlog grows and never catches up (a client "sees everything late" by
a growing number of seconds). Fix: `joinGameChannel`'s `onValue` callbacks for `state`/`delta` no longer
call `onMessage` directly — they stash only the latest value and dispatch via `requestAnimationFrame`;
any events superseded before that frame runs are dropped outright, so processing is always working from
the freshest snapshot and lag cannot accumulate. Apply the same "stash latest, dispatch on next frame"
pattern to any new high-frequency network message type.

**Gotcha — stale `armies` reference blocks re-render:** GameMap.tsx's army-position `useMemo`s depend on
referential identity of the `armies` prop, but `state.armies` is mutated in place by the engine (never
reassigned). A host doing `setState({ ...current })` without also giving `armies` a new top-level object
(`{ ...current.armies }`) will silently freeze army visuals — the component re-renders but the memo
returns stale positions since React sees no dependency change. Every `setState` after any army-mutating
action must shallow-copy `armies`. Also gate the map's interpolation window (`tickDurationMs` /
`tickMarker` props) off the same event that changes `armies`, not off an unrelated counter like a day
counter — otherwise the glide window and the actual update cadence drift apart.

**Gotcha — optimistic land paths must use diplomacy-aware routing:** client-side
prediction must call the shared `findDiplomacyAwarePath`, not generic
`findLandPath`; missing province snapshots are blocked rather than treated as
unclaimed land.
**Why:** A stale or partial multiplayer state previously let the client animate
Mozambique armies through neutral Malawi or Zimbabwe before the host rejected
the order.
**How to apply:** Keep client prediction and host `moveArmy` on the same
ownership/war/border-pass rules, and never draw a fallback path when the
diplomacy-aware search returns `null`.

**Gotcha — replicated army orders can outlive a pathfinding fix:** validating
only new move requests is insufficient; old `order.path` arrays can arrive in
full-state/delta messages and be drawn or consumed by the client.
**Why:** Mozambique routes created before diplomacy-aware pathfinding could
still visibly cross Malawi even after new requests were fixed.
**How to apply:** Normalize incoming land orders and revalidate them during
movement; prefer paths with zero foreign provinces before comparing hop count.

**Visual topology rule:** Do not connect province centroids directly when that
segment crosses a foreign polygon; remove the misleading direct edge and route
through a domestic corridor province instead.
**Why:** Tete–Zambezia are both Mozambican, but their centroid-to-centroid line
passes through Malawi.
**How to apply:** Keep movement graph edges safe for both simulation and canvas
visualization; use Sofala as the Tete–Zambezia corridor.
