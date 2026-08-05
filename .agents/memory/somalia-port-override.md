---
name: Somalia port override
description: Somalia's requested coastal regions use SOM records plus one combined Somaliland record.
---

Somalia port construction is allowed in SOL-0 (the combined Somaliland record for Adal, Maroodi Jeex, Sahil, and Sanaag), plus Bari SOM-0, Mudug SOM-10, Nugaal SOM-11, Galguduud SOM-7, Shabeellaha Dhexe SOM-9, Banaadir SOM-6, Shabeellaha Hoose SOM-5, Jubbada Dhexe SOM-4, and Jubbada Hoose SOM-12.

**Why:** The map data does not separate the four Somaliland regions; it represents them as one SOL-0 geometry.

**How to apply:** Keep these IDs in both the port whitelist and coastal override add set; remove all other SOM/SOL IDs from the port set.

Somaliland uses the separate `SOL` country code, so `SOL-0` also needs a `SEA_GULF_ADEN` province mapping and country-level sea-zone fallback.
**Why:** The shared Somalia whitelist and coastal override already included `SOL-0`, but port construction still failed because `getCoastalSeaZones("SOL")` returned no zones and `PROVINCE_SEA_ZONES["SOL-0"]` was missing.
**How to apply:** Preserve `SOL-0` in the whitelist/override and map both the province and country to `SEA_GULF_ADEN`.