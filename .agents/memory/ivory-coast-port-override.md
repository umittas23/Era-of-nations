---
name: Ivory Coast port override
description: Ivory Coast port regions use legacy map province proxies because modern region records are not separate.
---

For Ivory Coast port rules, the current map data represents the requested regions with four legacy records: Lagunes (CIV-14) for Grands-Ponts, Bas-Sassandra (CIV-9) for San-Pédro and Gbôklé, Sud-Comoé (CIV-18), and Sud-Bandama (CIV-8). All other CIV records are inland for port construction.

**Why:** The map dataset has 19 older Ivory Coast region records and does not contain separate Grands-Ponts, San-Pédro, or Gbôklé geometries.

**How to apply:** Keep the port whitelist and the shared engine country override aligned when changing Ivory Coast coastal permissions; both single-player and multiplayer use this same check.