---
name: Complete Province Coverage
description: Rule for keeping the game engine province registry aligned with the map's admin-1 geometries.
---

## Rule
The shared game-engine province registry must represent every province ID present in the public `world-admin1` map geometry. Both single-player and multiplayer consume this same registry.

**Why:** A province can be visibly drawn and selectable on the map while still missing from ownership, movement, population, or country-province indexes if the geometry and engine datasets drift apart.

**How to apply:** When updating administrative geography, compare map geometry IDs with the engine registry, preserve the map IDs and neighbour graph, and provide area data for any newly registered province so population fallback remains valid. Do not change port eligibility unless the user explicitly requests it.

For Cyprus, the visible Northern Cyprus polygon `CYN-0` is the single playable province and is displayed as `Lefkoşa`. `ESB-0` (Dhekelia) and `WSB-0` (Akrotiri) are separate visible British provinces and must use `GBR` ownership.

**Why:** A province listed in the panel but absent from the rendered feature collection cannot be selected or found on the map; sovereign-base-area polygons must also belong to their controlling country rather than Cyprus.

**How to apply:** Keep the engine province IDs aligned with the rendered map IDs, rename the visible `CYN-0` record to `Lefkoşa`, and map both `ESB-0` and `WSB-0` to `GBR` in the map normalizer and engine registry.

Tiny sovereign-base-area provinces need a dedicated protected outline and label layer; relying only on the general province LOD makes Dhekelia and Akrotiri look like one undivided British region.

**Why:** Their map areas are too small to pass the normal province label-area threshold, and country-select mode intentionally hides the general province border layer.

**How to apply:** Keep their separate feature paths and render their labels/outlines at the normal province visual style and zoom threshold, without changing the normal country fill behavior.

They must also be included in the map renderer's protected display-province set so the automatic sliver merge cannot absorb them into another GBR feature before the special layer is built.

**Why:** The special layer can only draw a province that survives `buildProvinceMergeMap`; tiny ESB/WSB geometries otherwise disappear from the merged feature collection.

**How to apply:** Protect `ESB-0` and `WSB-0` from automatic merges in addition to drawing their dedicated fills, borders, and labels.