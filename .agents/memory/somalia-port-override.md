---
name: Somalia port override
description: Somalia's requested coastal regions use SOM records plus one combined Somaliland record.
---

Somalia port construction is allowed in SOL-0 (the combined Somaliland record for Adal, Maroodi Jeex, Sahil, and Sanaag), plus Bari SOM-0, Mudug SOM-10, Nugaal SOM-11, Galguduud SOM-7, Shabeellaha Dhexe SOM-9, Banaadir SOM-6, Shabeellaha Hoose SOM-5, Jubbada Dhexe SOM-4, and Jubbada Hoose SOM-12.

**Why:** The map data does not separate the four Somaliland regions; it represents them as one SOL-0 geometry.

**How to apply:** Keep these IDs in both the port whitelist and coastal override add set; remove all other SOM/SOL IDs from the port set.