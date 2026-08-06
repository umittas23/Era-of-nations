---
name: Fiji map label
description: Fiji country label uses a manual world-space center and compact bounds because the island group is near the antimeridian.
---

Fiji's country label is manually placed over the main island group and uses compact label bounds; the automatic centroid/bounding box is unreliable near the horizontal world-wrap seam and makes the label too large or misplaced.

**Why:** Fiji's scattered islands and antimeridian-adjacent position distort automatic country-label placement.

**How to apply:** Keep the Fiji override in the map label configuration when changing world scale, wrap behavior, or label sizing.