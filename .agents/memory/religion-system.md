---
name: Religion & Sect System
description: Static religion data, engine bonus, and UI display locations for the religion feature.
---

## Rule
Religion is **static data** — it never changes during gameplay and is not stored in `GameState`. Read it from `lib/game-engine/src/religions.ts` at render/init time.

## Architecture
- **Data**: `lib/game-engine/src/religions.ts` — `COUNTRY_RELIGIONS` map (ISO3 → `{ religion, sect, icon }`), `getReligionForCountry(iso3)`, `religionRelationBonus(a, b)`.
- **Export**: re-exported from `lib/game-engine/src/index.ts`.
- **Engine bonus**: applied in `initGame()` inside `engine.ts` when seeding `countryRelations`. Same sect +15, same religion +8, clamped ±100.
- **ForeignCountryPanel**: BilgiTab receives `iso3` prop, calls `getReligionForCountry` directly; shown as a gold-bordered card at the bottom of the Bilgi tab.
- **CountryInfoPanel**: calls `getReligionForCountry` and renders a compact row between the flag/name and the leader section on the country-selection screen.
- **Translations**: `t.foreignInfo.religion` / `t.foreignInfo.sect` added to both `tr` and `en` in `translations.ts`.

**Why:** Religion is real-world fixed data so storing it in GameState would waste delta bandwidth and save file space. Lookup at render time is fast and always correct.

**How to apply:** When adding new religion-aware UI or gameplay (e.g. missionary mechanic, crusade wars), import `getReligionForCountry` from `@workspace/game-engine`; do not add religion fields to `GameState`.
