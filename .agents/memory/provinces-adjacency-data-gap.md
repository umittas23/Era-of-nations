---
name: Province Adjacency Data Gap
description: 457 provinces in provinces.json had empty neighbors[], making them unreachable by land pathfinding. Fixed via centroid proximity.
---

## Rule
Any time `findDiplomacyAwarePath` / `findLandPath` returns null for same-country movement, the first suspect is empty `neighbors[]` in provinces.json — NOT a bug in pathfinding logic.

## What Happened
457 out of 4584 provinces had `neighbors: []` in `lib/game-engine/data/provinces.json`. This caused `findDiplomacyAwarePath` to fail (BFS finds no adjacent nodes from the stranded province), falling through to the "no_land_route" → "ship required" toast. Affected landlocked/coastal provinces like ARM-5 (Gegharkunik), AUT-6 (Tirol), AZE-8, BEL-1, and many others.

## Why It Happened
The TopoJSON shared-arc detection approach failed: these provinces' polygon arcs don't share vertices with adjacent provinces (data quality gap in the source cartography). The `neighbors` field was simply never populated for these provinces during initial data generation.

## Fix Applied
Script (`python3`) using TopoJSON centroid proximity (1.2° Euclidean threshold):
1. Decoded centroid for each of 4594 TopoJSON geometries via arc delta-decoding
2. For each of 457 stranded provinces, found all provinces within 1.2° centroid distance
3. Added bidirectional connections

**Result**: 294 provinces fixed, 163 remain with empty neighbors (true isolated islands — correct). ARM-5 now has 6 ARM + 19 AZE neighbors.

## How to Apply
- If a future province update resets neighbors[], re-run the centroid proximity script
- 163 true-island provinces legitimately have empty neighbors — do not try to fix them
- The 1.2° threshold was calibrated for Armenia's province sizes; may be too loose for very small countries (adds many neighbors) but doesn't break gameplay

## Brazil-specific note
Brazil's generated state graph can contain multiple disconnected domestic fragments even when most
states have non-empty `neighbors[]`. If same-country Brazilian movement reports `no_land_route`,
check the explicit symmetric Brazil state-border override before changing transport or sea logic.

**Why:** The misleading ship-required fallback is triggered by missing land connectivity, not by
the destination state's coastal or port status.

Argentina's generated graph also left Buenos Aires isolated; keep its explicit symmetric links to
La Pampa, Córdoba, Santa Fe, Entre Ríos, and Ciudad de Buenos Aires when maintaining Argentina.

## Disconnected-component repair

Some provinces had neighbours of their own but still belonged to a disconnected
same-country component because a border was missed by the source topology. The
shared engine now applies a repair edge set generated from the admin-1
TopoJSON: only the nearest boundary pair within a 0.1° gap is used to join
otherwise disconnected components. This repairs Chile's mainland chain and
the same class of gaps in other countries without turning genuine islands into
land provinces.

**Why:** A same-country `no_land_route` can come from a split land graph, not
from coastal eligibility or naval pathfinding. Connecting every nearby
component would incorrectly let armies march across open water.

**How to apply:** Keep repair edges in the shared `PROVINCES` graph so
single-player and multiplayer use the same result. Leave true islands,
overseas territories, foreign-land enclaves, and sea zones out of the repair
list; those must continue to use a valid naval or transport route.

Egypt has an explicit land-graph correction layer: restore missing symmetric
links around Alexandria, Damietta, Port Said, Suez, and the Red Sea, while
removing the invalid Cize–Red Sea shortcut.
**Why:** One-way or missing Egyptian borders caused routes to break or take a
visually nonsensical direct jump across the desert.
**How to apply:** Keep Egyptian movement on these shared land edges; do not
reintroduce `EGY-14` ↔ `EGY-23` as a land connection.

Guinea-Bissau's `GNB-2` (Bolama) is a genuine island and must remain disconnected from all land provinces in the land graph. It is reachable only through the shared naval transport path, with a port at the destination.
**Why:** The generated adjacency data incorrectly connected Bolama to mainland provinces, allowing armies without landing ships to walk across open water.
**How to apply:** Preserve the explicit invalid-edge removals for `GNB-2`; do not repair these edges from centroid proximity or add them back to `provinces.json`.

Sierra Leone's requested port regions map directly to `SLE-0` Southern, `SLE-1` Western, and `SLE-2` Northern; `SLE-3` is Eastern and remains excluded.
**Why:** The province registry uses numeric IDs rather than the modern region names, while all four Sierra Leone records already have valid coastal and sea-zone data.
**How to apply:** Keep only `SLE-0`, `SLE-1`, and `SLE-2` in the port whitelist when maintaining Sierra Leone.

Liberia's requested port regions map to `LBR-8` Grand Cape Mount, `LBR-5` Bomi, `LBR-10` Montserrado, `LBR-11` Margibi, `LBR-7` Grand Bassa, `LBR-13` River Cess, `LBR-4` Sinoe, `LBR-2` Grand Kru, and `LBR-3` Maryland.
**Why:** The province registry uses numeric IDs; `LBR-3`, `LBR-10`, and `LBR-13` also need coastal overrides even though all requested regions are valid port targets.
**How to apply:** Keep only those nine `LBR` IDs in the port whitelist; leave River Gee, Gbapolu, Bong, Lofa, Nimba, and Grand Gedeh excluded.

Togo's requested port region maps to `TGO-1` Maritime; the other Togo records (`TGO-0`, `TGO-2`, `TGO-3`, `TGO-4`) remain excluded.
**Why:** Togo's generated coastal list omitted Maritime even though its sea-zone mapping exists, so `TGO-1` needs an explicit coastal override as well as the port whitelist entry.
**How to apply:** Keep only `TGO-1` enabled for Togo port construction.

Benin's requested port regions map to `BEN-9` Mono, `BEN-3` Atlantique, and `BEN-6` Ouémé; all three already have valid coastal geometry.
**Why:** The province registry uses numeric IDs and includes other Benin coastal records such as Littoral, but only the three requested regions should build ports.
**How to apply:** Keep only `BEN-3`, `BEN-6`, and `BEN-9` enabled in the Benin port whitelist.

Cameroon's requested port regions map to `CMR-8` Sud-Ouest, `CMR-1` Littoral, and `CMR-9` Sud; the other Cameroon records remain excluded.
**Why:** The province registry uses numeric IDs; `CMR-1` and `CMR-9` needed coastal overrides while `CMR-8` was already in the generated coastal list.
**How to apply:** Keep only `CMR-1`, `CMR-8`, and `CMR-9` enabled in the Cameroon port whitelist.

Equatorial Guinea's requested port regions map to `GNQ-3` Litoral, `GNQ-5` Bioko Norte, and `GNQ-6` Bioko Sur; Annobón and the mainland interior records remain excluded.
**Why:** The province registry uses numeric IDs; `GNQ-3` needed a coastal override while both Bioko records were already in the generated coastal list.
**How to apply:** Keep only `GNQ-3`, `GNQ-5`, and `GNQ-6` enabled in the Equatorial Guinea port whitelist.

Equatorial Guinea's capital/start province is `GNQ-3` Litoral; `GNQ-5` Bioko Norte and `GNQ-6` Bioko Sur stay disconnected from the mainland land graph.
**Why:** Without an explicit capital mapping, the starting army fell back to isolated `GNQ-0` Annobón and incorrectly surfaced the ship-required message even for mainland movement.
**How to apply:** Keep Bioko reachable only through transport-ship sea routes; after unloading, preserve the `GNQ-5` ↔ `GNQ-6` land link for movement within Bioko.

Gabon's requested port regions map to `GAB-0` Estuaire, `GAB-6` Ogooué-Maritime, and `GAB-5` Nyanga; the other Gabon records remain excluded.
**Why:** The province registry uses numeric IDs, and all three requested regions already have valid coastal geometry.
**How to apply:** Keep only `GAB-0`, `GAB-5`, and `GAB-6` enabled in the Gabon port whitelist.

The Republic of the Congo's requested port region maps to `COG-6` Kouilou; all other Republic of the Congo records remain excluded.
**Why:** The province registry uses numeric IDs, and `COG-6` already has valid coastal geometry.
**How to apply:** Keep only `COG-6` enabled in the Republic of the Congo port whitelist.

The Democratic Republic of the Congo's requested port region maps to `COD-4` Bas-Congo; only this province is port-enabled.
**Why:** `COD-4` was missing from generated coastal and province-sea-zone data, while `COD-5` Kinshasa City also needed the same `SEA_S_ATL_NE` departure mapping for port-to-port transport routes.
**How to apply:** Keep `COD-4` in the coastal override and port whitelist, map `COD-4`/`COD-5` to `SEA_S_ATL_NE`, and leave other `COD` records excluded.

Namibia's requested port regions map to `NAM-3` Kunene, `NAM-4` Erongo, `NAM-1` Hardap, and `NAM-0` Karas; the other Namibian records remain excluded.
**Why:** The province registry uses numeric IDs, and all four requested regions already have valid coastal geometry.
**How to apply:** Keep only `NAM-0`, `NAM-1`, `NAM-3`, and `NAM-4` enabled in the Namibia port whitelist.

Djibouti's requested port regions map to `DJI-2` Arta, `DJI-5` Tadjourah, and `DJI-4` Obock; the other Djibouti records remain excluded.
**Why:** Arta and Tadjourah were already coastal, while Obock required a coastal override; all three use the existing `SEA_GULF_ADEN` mapping.
**How to apply:** Keep only `DJI-2`, `DJI-4`, and `DJI-5` enabled in the Djibouti port whitelist, with `DJI-4` in the coastal override add set.

Eritrea's requested port regions map to `ERI-5` Debubawi Keyih Bahri and `ERI-2` Debub; the other Eritrean records remain excluded.
**Why:** Both requested regions already have valid coastal geometry and `SEA_RED_SEA` province mappings.
**How to apply:** Keep only `ERI-2` and `ERI-5` enabled in the Eritrea port whitelist.

Sudan's requested port region maps to `SDN-1` Red Sea; all other Sudanese records remain excluded.
**Why:** `SDN-1` already has valid coastal geometry and a `SEA_RED_SEA` province mapping.
**How to apply:** Keep only `SDN-1` enabled in the Sudan port whitelist.

France's represented island provinces now support ports: `FRA-0` Martinique, `FRA-2` La Réunion, `FRA-3` Mayotte, and `FRA-4` Guadeloupe; Corsica remains enabled through `FRA-24` and `FRA-40`.
**Why:** The overseas island records were coastal but absent from the port whitelist, and their generated sea-zone mappings pointed to mainland French waters instead of their actual Caribbean or Indian Ocean zones.
**How to apply:** Keep the four overseas island IDs in the port whitelist, map Martinique/Guadeloupe to `SEA_CARIBBEAN`, La Réunion/Mayotte to `SEA_MOZAMBIQUE`, and do not broaden this change to mainland France or French Guiana.
