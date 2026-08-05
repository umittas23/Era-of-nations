---
name: Mauritania port override
description: Mauritania uses an explicit four-region port whitelist with a coastal correction for Dakhlet Nouadhibou.
---

Mauritania port construction is allowed only in MRT-2 (Dakhlet Nouadhibou), MRT-3 (Inchiri), MRT-4 (Nouakchott), and MRT-5 (Trarza). MRT-2 is also present in the coastal override because its generated coastal set entry was missing.

**Why:** The requested regions are the Atlantic-facing Mauritanian areas, and port construction requires both the regional whitelist and coastal membership.

**How to apply:** Keep the four-region whitelist and MRT-2 coastal override aligned; all other MRT records remain blocked.