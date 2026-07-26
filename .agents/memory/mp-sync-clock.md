---
name: Multiplayer sync clock rules
description: Root causes and fixes for MP time regression and delta latency bugs.
---

## Rules

### dayOffset must advance by `speed` per tick, not 1
`SmoothGameDate` formula: `base + (elapsed / 1000) * speed`.  
Host tick is fixed at 1 Hz. If tick increments dayOffset by 1 but the smooth clock
advances at `speed` days/second, the clock drifts ahead, then snaps back on the next
state sync.  
**Fix:** `dayOffsetRef.current += Math.max(1, current.speed ?? 1)` each tick.

### smoothDayRef must be forward-only (never regress)
Both the state handler and delta handler must use:
```javascript
if (msg.dayOffset > smoothDayRef.current.base) {
  smoothDayRef.current = { base: msg.dayOffset, time: performance.now() };
}
```
The old unconditional assignment in the state handler caused visible backward jumps
(e.g. 3→4→5→6→4→5→6) every 12-second state checkpoint.

### Deltas must be processed immediately (no rAF coalescer)
The rAF coalescer in `joinGameChannel` (multiplayerApi.ts) added a guaranteed ~16 ms
to every delta, making friend actions appear delayed. Deltas at 10 Hz are cheap
(O(changed armies/provinces)) — no backlog risk. The seq guard already drops stale ones.
Keep rAF coalescing only for full `state` messages (heavy full-state diffing).

**Why:** Adding `requestAnimationFrame(flushDelta)` meant every delta — including
`forceNow` action-triggered ones — waited a full frame before processing. For a game
at 60 fps, this added 16 ms of unnecessary latency on top of network RTT.
