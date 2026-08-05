---
name: Western Sahara port override
description: Western Sahara is represented by one map province and is explicitly enabled for port construction.
---

Western Sahara uses the single map record `SAH-0`. It is included in both the port whitelist and the coastal override, and its province/country is mapped to `SEA_CENT_ATL_NE` so both province-level and country-level port checks pass.

**Why:** The map has one Western Sahara province, while port construction requires province whitelist/coastal membership plus a country-level coastal sea-zone result.

**How to apply:** Keep `SAH-0` in both authoritative port data lists and keep its Atlantic sea-zone fallback aligned; do not add an alternate Western Sahara code unless the province registry changes.