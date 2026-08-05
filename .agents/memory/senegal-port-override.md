---
name: Senegal port override
description: Senegal's port whitelist depends on both port-allowed and coastal override sets.
---

Senegal port permissions must be kept consistent across both data layers: a permitted province must be present in `port-allowed-provinces.json` and must not be listed in the coastal override `remove` array. The six permitted provinces are Saint-Louis, Dakar, Fatick, Louga, Thiès, and Ziguinchor.

**Why:** Ziguinchor was present in the port whitelist but was simultaneously removed by the coastal override, so the final `isPortAllowedProvince` check still rejected it.

**How to apply:** When changing Senegal port regions, update the whitelist and verify the coastal override add/remove sets together; the shared engine path covers single-player and multiplayer.