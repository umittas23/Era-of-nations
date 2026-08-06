---
name: Australian micro-island rendering
description: Tiny Australian province polygons need explicit display protection and minimum-size markers.
---

Australian province records for Macquarie Island, Jervis Bay Territory, and Lord Howe Island exist in the admin-1 GeoJSON but are sub-pixel at normal world zoom.

**Why:** Relying only on the source polygon makes these valid provinces appear absent on the canvas and makes their labels unusable at normal zoom.

**How to apply:** Keep `AUS-0`, `AUS-1`, and `AUS-9` protected from display merging and render a minimum-size map marker from the projected centroid; use the actual polygon for picking and close-up rendering.