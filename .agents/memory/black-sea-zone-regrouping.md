---
name: Black Sea zone regrouping
description: Runtime regrouping and numbering rule for the five visible Black Sea sea zones.
---

Karadeniz 03 is not a separate playable sea zone. The public sea-zone registry exposes the remaining Black Sea areas as Karadeniz 01–05: northwest, north, southwest, south, and merged eastern basin. Province-to-sea references formerly pointing to the removed north-eastern zone resolve to the merged eastern zone.

**Why:** The former Karadeniz 03 label and zone centre sat on the Russian coast, and removing that basin gives the map a cleaner five-zone layout without leaving an unroutable gap.

**How to apply:** Keep the merged eastern zone connected to the north, south, and Azov zones; keep the Bosphorus attached to the southwest zone. Any future Black Sea label placement should use the public `SEA_ZONES` registry rather than raw JSON entries.