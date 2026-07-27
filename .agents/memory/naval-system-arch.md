---
name: Naval Unit System Architecture
description: Sea zone virtual provinces, naval pathfinding, recruit, and map rendering for naval fleets.
---

## Rule
Sea domain units (submarine, destroyer, frigate, aircraft_carrier, landing_ship) only exist in virtual "sea zone" provinces. They are recruited at sea zones (not land provinces), move via sea adjacency graph, and render on the GameMap via injected centroids.

Sea routes must use only explicit reciprocal sea-zone links. Coordinate proximity is never enough to create a route; a land province is allowed only as the final owned port docking step. The route solver weights legal sea legs by nautical distance so it chooses sensible nearby alternatives without crossing land.

## Sea Zone Data
`lib/game-engine/data/sea-zones.json` — 21 sea zones (e.g. SEA_MEDITERRANEAN, SEA_NORTH_ATLANTIC). Each has:
- `id`: always starts with "SEA_" — used by `isSeaZone(id)` guard
- `center`: [lon, lat] for rendering fleet token on the map canvas
- `neighbors`: adjacent sea zone IDs for BFS pathfinding
- `coastalCountries`: ISO3 codes allowed to recruit/deploy here

## Engine Layer (lib/game-engine/src/provinces.ts)
- `SeaZone` interface, `SEA_ZONES[]`, `SEA_ZONES_BY_ID: Map`, `isSeaZone(id)`, `getCoastalSeaZones(iso3)`
- All exported from `index.ts` via `export * from "./provinces"`

## Engine Layer (lib/game-engine/src/military.ts)
- `findSeaPath(fromId, toId)`: BFS over sea adjacency — returns `string[] | null`
- `isNavalArmy(army)`: true when ALL composition units have domain === "sea"
- `recruitUnits`: sea zone branch — checks `isSeaZone(provinceId)`, requires `def.domain === "sea"`, country in `coastalCountries`, `shipyard >= 1`; land branch blocks `domain === "sea"` units
- `moveArmy`: naval branch — checks `isNavalArmy`, both from/to must be sea zones, routes via `findSeaPath`
- Supply: naval armies at sea zones get `inFriendlyTerritory = true` (no drain)
- `syncProvinceArmyTotals`: already safe — sea zone IDs not in `state.provinces`, skipped naturally

## GameMap (artifacts/era-of-nations/src/components/GameMap.tsx)
- Imports `SEA_ZONES` from `@workspace/game-engine`
- `provinceCentroidMap` useMemo: after land centroids, iterates `SEA_ZONES`, calls `projection(sz.center)` to get canvas coords, inserts into the map
- Sea zone armies then render fleet tokens at ocean positions

## MilitaryTab (artifacts/era-of-nations/src/components/MilitaryTab.tsx)
- Imports `SEA_ZONES_BY_ID`, `isSeaZone`, `getCoastalSeaZones` from game-engine
- ArmyCard: if `isSeaZone(army.provinceId)` → shows anchor icon + sea zone Turkish name
- RecruitPanel: separate `seaZoneId` / `landProvinceId` state; when `selectedDef.domain === "sea"` shows sea zone select with coastal zones; shows blue info bar; button label changes to "⚓ Gemi Konuşlandır"

## Why
Sea zones are virtual — they don't exist in `state.provinces`, have no `ownerCountryIso3`. The `isSeaZone()` prefix check (`id.startsWith("SEA_")`) is the single decision point throughout.

## How to Apply
- Any new feature touching province lookup must guard with `isSeaZone()` before accessing `state.provinces[id]`
- Naval AI movement is not implemented — AI won't use naval units (they hold at sea zones)
- Mixed armies can embark from a port, travel to a land province, then unload from the army popup; transport ships return as a separate fleet to the recorded origin port.

## Movement Geometry
The engine exports `getSeaZonePathPoints(fromId, toId)`, which returns the exact centre → optional transit waypoint → centre geometry for one sea leg. `advanceArmyMovement` and `GameMap` must both use this helper; never recreate sea-leg interpolation separately in the UI. Port departures keep `navPos` at the land-port position until movement advances, preventing an order-time teleport into the departure zone.

**Why:** Separate engine/canvas route calculations caused ships to move through one route while arrows showed another, especially at Gibraltar and other straits. Writing the departure sea centre into `navPos` at command time also made ships visibly jump from ports.

**How to apply:** For command-driven animation, use the live army's current `provinceId`, first path element, and current step progress with `getSeaZonePathPoints`; include the waypoint until the ship has passed it. Treat land as legal only for the final owned port docking step.
