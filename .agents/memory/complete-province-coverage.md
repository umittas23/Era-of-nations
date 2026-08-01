---
name: Complete Province Coverage
description: Rule for keeping the game engine province registry aligned with the map's admin-1 geometries.
---

## Rule
The shared game-engine province registry must represent every province ID present in the public `world-admin1` map geometry. Both single-player and multiplayer consume this same registry.

**Why:** A province can be visibly drawn and selectable on the map while still missing from ownership, movement, population, or country-province indexes if the geometry and engine datasets drift apart.

**How to apply:** When updating administrative geography, compare map geometry IDs with the engine registry, preserve the map IDs and neighbour graph, and provide area data for any newly registered province so population fallback remains valid. Do not change port eligibility unless the user explicitly requests it.