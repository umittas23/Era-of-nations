---
name: Western Sahara port override
description: Western Sahara is represented by one map province and is explicitly enabled for port construction.
---

Western Sahara uses the single map record `SAH-0`. It is included in both the port whitelist and the coastal override so port construction works despite generated coastal geometry gaps.

**Why:** The map has one Western Sahara province and the port check requires both whitelist membership and coastal-set membership.

**How to apply:** Keep `SAH-0` in both authoritative port data lists; do not add an alternate Western Sahara code unless the province registry changes.