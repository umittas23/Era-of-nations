---
name: Suez Canal visual
description: Suez is rendered as a highlighted navigable canal over Egypt's country fill.
---

The Suez Canal uses a Port Said → Ismailia → Great Bitter Lake → Suez polyline, with a dark outer keyline, bright cyan inner water stroke, and a zoom-gated Turkish label. The Gulf of Suez gets its own slightly left-leaning vertical label anchored in geographic coordinates inside the gulf, the Gulf of Aqaba gets a separate vertical label following the Aqaba/Eilat → Strait of Tiran axis, the Red Sea label uses a slightly eastern geographic anchor, Messina uses a dedicated vertical label inside the Sicily–Calabria water gap, Gibraltar uses a dedicated visible label just south of the zone centre, and Balear/Ligurian labels use lower open-water anchors to avoid land-fill overlap; generic sea-zone labels skip these narrow-waterway names.

At world view, sea-zone, strait, canal, and gulf labels are hidden below map zoom 5; once visible, they use their full intended opacity instead of fading in gradually. Any moved label anchor must also be the shared `SeaZone.center`, so fleet tokens, route endpoints, ocean click targets, and labels stay aligned.

**Why:** The Mediterranean–Red Sea naval connection already exists in the sea-zone graph, but the narrow land crossing was visually hidden by Egypt's country fill.

**How to apply:** Keep the canal pass after country fills and before overlays; preserve the existing `SEA_MED_FE_S` ↔ `SEA_SUEZ` ↔ `SEA_RED_SEA` transit data for fleet movement. Put future geographic label offsets in the engine's shared sea-zone center map rather than adding a GameMap-only projection override.