---
name: River visual style
description: Rivers use layered dark keylines and brighter inner strokes for readable atlas-like water rendering.
---

Major rivers render with a dark outer keyline plus a brighter, thicker blue inner stroke; minor rivers use the same layered treatment at reduced widths and a darker blue.

**Why:** A single thin stroke disappeared against terrain and country fills, while the two-pass treatment keeps waterways visible without confusing them with borders.

**How to apply:** Keep river widths and colors in `mapPalette.ts`, and preserve the two-pass draw order in the map base renderer when changing terrain or water visuals.