---
name: Gambia port override
description: Gambia uses Banjul and West Coast as the two current map records for the requested coastal areas.
---

Gambia port construction is allowed in GMB-2 (Banjul), GMB-3 (Lower River), GMB-4 (West Coast), and GMB-5 (North Bank). Kanifing has no separate map record and is represented by the West Coast record. GMB-2 has a coastal override, and all four records map to SEA_EQUAT_ATL_E for country/province sea checks.

**Why:** The current map combines the requested Kanifing coastal area into West Coast, while the generated country and province sea-zone metadata omitted Gambia.

**How to apply:** Keep GMB-2, GMB-3, GMB-4, and GMB-5 aligned across the port whitelist and sea-zone mappings; do not open the remaining inland GMB records.