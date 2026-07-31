---
name: Cyprus district geometry integration
description: Use verified Northern Cyprus district GeoJSON as real map features
---

When source TopoJSON has Cyprus as a single disputed-area geometry, load verified Northern Cyprus district GeoJSON as normal map features and filter the obsolete single-area records.

**Why:** Line overlays do not provide real province fills, picking, or ownership behavior, while synthetic rectangles distort the island. Verified district polygons preserve the existing map pipeline and support all province behavior.

**How to apply:** Keep the district GeoJSON IDs aligned with engine province IDs, append the features after loading world admin data, and remove obsolete single-area and Dhekelia features before merge, fill, border, label, and picking calculations.