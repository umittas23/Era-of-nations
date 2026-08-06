---
name: Population data standard
description: Country totals use the latest integrated UN WPP 2024 estimate table; province totals reconcile exactly to those totals.
---

The game uses the latest available integrated UN World Population Prospects 2024 country estimates, while province values preserve official/census seeds where available and use area-weighted estimates elsewhere. The generator forces the sum of every country's province values to equal its country total exactly.

**Why:** The map has thousands of administrative records but no single current official province dataset covering every country at the same administrative level.

**How to apply:** Update country totals and rerun `generate-province-populations.py` together; never edit province totals independently without rerunning the reconciliation check.