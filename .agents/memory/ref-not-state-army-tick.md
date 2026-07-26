---
name: Ref-not-state army tick pattern
description: Why armyTickMarker React state was replaced with lastTickAtRef, and what other high-frequency setState to watch for.
---

## Rule
Any value that canvas drawDynamic needs to read every rAF frame must live in a plain `useRef`, NOT React state. React state causes the full component tree to re-render on every write; a ref update costs nothing.

## What was replaced
`armyTickMarker: number` (useState) → `lastTickAtRef: React.RefObject<number>` (useRef).
Written with `lastTickAtRef.current = performance.now()` at every call site (7+ places).
`bumpArmyTickMarker()` helper function removed entirely.

**Why:** `setArmyTickMarker(v+1)` was firing 5-10 Hz in multiplayer (every delta with army changes, host movement substep, optimistic move). Each call re-rendered the full MultiplayerGame tree (1830 lines, many useMemo hooks) for a change that only the canvas rAF loop needed.

## Companion pattern: setDayOffset throttle
`setDayOffset` must only fire at ~1 Hz (gate: `lastDayOffsetUpdateRef`).  
`dayOffset` is a dep for `computeCountryStats` useMemo — at 5 Hz it adds unnecessary renders.  
The smooth clock (`smoothDayRef`) advances in real-time without React.

## Network arrival timestamp
`deltaReceiveTimestampRef.current = performance.now()` must be written SYNCHRONOUSLY in the message handler (before any startTransition / setState) so the entity-interpolation buffer timestamps in GameMap reflect true network arrival, not React-commit time.

**How to apply:** When adding any new setState call that fires at >1 Hz in multiplayer, ask whether the canvas can read a ref instead. If the value only drives the canvas (not HUD/JSX), use a ref.
