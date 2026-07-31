---
name: Cyprus map boundary overlay
description: Safe rendering approach for Cyprus sub-province boundaries when source TopoJSON lacks split geometries
---

When source TopoJSON has Cyprus as a single disputed-area geometry, render requested northern-district boundaries as a separate base-canvas line overlay rather than injecting synthetic polygons into the feature collection.

**Why:** Synthetic polygons alter country fills, centroids, picking, and world-wrap behavior; a line-only overlay preserves the existing map pipeline while making the boundaries visible.

**How to apply:** Keep the overlay independent from province features and picking data. Draw it after province borders, using the same projection and world-wrap loop, and hide obsolete single-area labels separately.