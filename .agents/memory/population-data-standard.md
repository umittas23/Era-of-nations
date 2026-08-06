---
name: Population data standard
description: Country totals use the latest integrated UN WPP 2024 estimate table; province totals reconcile exactly to those totals.
---

The game uses the latest available integrated UN World Population Prospects 2024 country estimates, while province values preserve official/census seeds where available and use sub-linear area-weighted estimates elsewhere. Reviewed province-ID/name corrections are kept separately from the legacy seed table, and unreviewed fallback countries receive a modest capital concentration. The generator forces the sum of every country's province values to equal its country total exactly. Türkiye is an explicit exception: use official TÜİK/ADNKS 2024 province values and the matching 85,664,944 country total, rather than mixing in the later 2025 table.

**Why:** The map has thousands of administrative records but no single current official province dataset covering every country at the same administrative level. Fractional normalized areas must not be clamped to 1, and legacy numeric IDs can be paired with the wrong province names.

**How to apply:** Update country totals and rerun `generate-province-populations.py` together; never edit province totals independently without rerunning the reconciliation check. Review province seeds by province name before trusting numeric IDs, and keep the province seed year and country total on the same release. For Türkiye, use the ADNKS exception above.