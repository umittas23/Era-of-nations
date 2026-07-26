---
name: Missile System Architecture
description: How the missile system is wired across game-engine, stores, Game.tsx, MultiplayerGame.tsx, and GameMap.tsx
---

## Core pattern

- `lib/game-engine/src/missiles.ts` — all missile logic: `MissileTypeId`, `MISSILE_DEFS`, `launchMissile()`, range BFS
- `launchMissile()` mutates state in-place (deducts gold+oil, damages armies+population, appends to `state.missileStrikes`)
- No pre-built stock — each launch is pay-as-you-fire

## Animation pattern
`missileImpactsRef` is a **plain useRef** (not state) in Game.tsx and MultiplayerGame.tsx.
- Written synchronously when a missile fires (no React re-render)
- Passed as `missileImpactsRef` prop to `GameMapTickDriver` → `GameMap`
- `drawDynamic()` reads `snap.missileImpactsRef?.current` on every rAF frame
- Entries < 2400ms old get explosion rings drawn; older entries are simply skipped (no cleanup needed)

## Multiplayer host flow
1. Non-host sends `{ type: "launchMissile", targetProvinceId, missileType, playerId }` via gameChannelRef
2. Host receives → looks up player's iso3 → calls `engineLaunchMissile()` → if ok: `commitState()` + broadcasts full state immediately
3. Non-host receives updated state → game continues normally
4. Non-host also adds optimistic explosion entry to its own `missileImpactsRef` immediately for zero-latency visual feedback

## Tab location
"Füzeler" tab in CountryGamePanel (between "Askeri" and "Binalar"), using Rocket icon from lucide-react.

**Why:**
Missiles are high-frequency visual events that must not cause React re-renders (same reason armies use refs). The plain-ref + canvas-draw pattern matches the army animation approach and avoids the 5-10Hz stutter problem.
