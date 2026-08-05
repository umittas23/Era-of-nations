---
name: Island country port scan
description: Island-country harbour coverage must combine sea-zone mappings with country-specific coastal and inland corrections.
---

Generated coastal-province data can mark inland administrative records as coastal, especially for fragmented island states and overseas territories. Do not make every generated coastal record port-capable automatically. ATF is a valid exception: its four island-group provinces are port-capable and span multiple southern Indian Ocean zones. Australia now explicitly includes Australian Capital Territory as requested.

**Why:** A broad country-level rule caused false port permissions for inland records in Australia, the United Kingdom, Ireland, Sri Lanka, Papua New Guinea, and Taiwan; country-specific requests can intentionally override geographic inland status.

**How to apply:** Preserve existing curated country rules, define explicit coastal/inland sets for mixed-data island countries, and verify every port-capable province has a province→sea-zone mapping plus country→sea-zone access. For ATF, keep Kerguelen/Crozet in the central-west southern Indian Ocean, Saint-Paul/Amsterdam in the central-east zone, and Éparses in the western zone. For Australia, keep `AUS-4` port-capable when applying the current user rule. Keep real islands out of the land adjacency graph.

Australia's current map source is state/territory-level rather than a 98-region dataset: eight main state/territory records plus three small external/island records. Its province populations use ABS 30 June 2024 state totals and must not use the same national fallback for every record.

**Why:** The source geometry contains 11 Australian features, while the previous population generation duplicated roughly 2.4 million across all of them.

**How to apply:** Do not invent 98 boundaries without new matching geometry. Keep the map's existing records aligned with the engine and update the Australian population seeds when the national population reference changes.