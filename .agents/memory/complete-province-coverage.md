---
name: Complete Province Coverage
description: Rule for keeping the game engine province registry aligned with the map's admin-1 geometries.
---

## Rule
The shared game-engine province registry must represent every province ID present in the public `world-admin1` map geometry. Both single-player and multiplayer consume this same registry.

**Why:** A province can be visibly drawn and selectable on the map while still missing from ownership, movement, population, or country-province indexes if the geometry and engine datasets drift apart.

**How to apply:** When updating administrative geography, compare map geometry IDs with the engine registry, preserve the map IDs and neighbour graph, and provide area data for any newly registered province so population fallback remains valid. Do not change port eligibility unless the user explicitly requests it.

Cyprus is a special case: the base admin-1 TopoJSON has a single `CYN-0` polygon, while the playable Northern Cyprus provinces are the five externally supplied geometries `CYN-1` through `CYN-5`. The old `CYN-0`/`ESB-0` display features must be excluded when those district geometries are loaded.

**Why:** Keeping the single source polygon in the visible feature collection makes Northern Cyprus appear as one undivided province even though the engine has five district records.

**How to apply:** Load the verified Northern Cyprus district GeoJSON alongside the world TopoJSON, use the five district IDs for rendering and picking, and keep the special district file outside the TopoJSON merge pipeline.