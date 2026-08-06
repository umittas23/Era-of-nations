---
name: Australian micro-island rendering
description: Tiny Australian province polygons need explicit display protection while remaining visually quiet.
---

Australian province records for Macquarie Island, Jervis Bay Territory, and Lord Howe Island exist in the admin-1 GeoJSON but are sub-pixel at normal world zoom.

**Why:** Relying only on the source polygon makes these valid provinces appear absent on the canvas, but adding visible labels or markers makes the map visually noisy.

**How to apply:** Keep `AUS-0`, `AUS-1`, and `AUS-9` protected from display merging and hidden from province labels and selected-province glow; use the actual polygon for picking, focus, and close-up rendering.