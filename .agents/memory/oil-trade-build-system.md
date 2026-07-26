---
name: Oil Well & Trade System
description: Per-province oil wells, province-level build UX, and bilateral oil/gold trade system.
---

## Oil Wells (per-province buildings)
- `oilWells?: Record<provinceId, number>` on GameState — separate from `economyBuildings` (country-level).
- **Province-level oil realism**: Only provinces in `OIL_PROVINCES` (exported Set, sourced from `lib/game-engine/data/oil-provinces.json`) can have wells. ~100 specific province IDs mapped to real-world oil fields — not all provinces of an oil country.
- `OIL_PROVINCES` is exported from engine.ts (via `export * from "./engine"` in index.ts). `OIL_PRODUCING_COUNTRIES` is still exported (country-level check, used for BuildingsTab section visibility).
- `buildOilWell(state, countryIso3, provinceId)` validates `OIL_PROVINCES.has(provinceId)` — engine-level guard.
- `tickOil` only iterates `OIL_PROVINCES`; divides country production by `OIL_PROVINCE_COUNT_BY_COUNTRY[iso3]` (pre-computed at module load).
- `createInitialState` pre-seeds `oilWells` with level-1 wells for every province in `OIL_PROVINCES` (all real oil provinces start with 1 well).
- `refreshState` in singlePlayerStore must shallow-copy `oilWells` and `oil`.

**Why:** Oil is geologically tied to provinces, not country-wide. Per-province storage lets players build wells on conquered oil territories without rewriting the country-level economy building system.

## Province-based Build UX
- ProvinceInfoPopup: `onBuild?: () => void` prop → "İnşa Et" button for own provinces.
- ProvinceBuildPanel: floating bottom panel, shows oil well (conditional) + all economy buildings.
- Economy buildings in ProvinceBuildPanel still call the country-level `buildEconomyBuilding` (unchanged mechanics, province selection is purely UX).
- Oil well in ProvinceBuildPanel calls `buildOilWell(provinceId)` store action.

## Oil/Gold Trade
- `OIL_GOLD_RATE = 5` (1 oil = 5 gold); `tradeOil(state, playerIso3, targetIso3, sellOil, buyOil)`.
- Immediate trade in single-player (AI always accepts).
- `"trade"` added to `DiplomacyAction` union; `trade: 0` in ACTION_DELTA in both Game.tsx and MultiplayerGame.tsx.
- TradeModal: separate `sellOil` and `buyOil` sliders (mutually exclusive — zero out the other if changed).
- ForeignCountryPanel diplomacy list: `"trade"` button with `peaceOnly: true`.

## OIL_PRODUCING_COUNTRIES placement gotcha
- Must be declared AFTER `OIL_PRODUCTION`'s closing `};` (temporal dead zone).
- Constants `OIL_WELL_BASE_COST`, `OIL_GOLD_RATE` are declared BEFORE `OIL_PRODUCTION` const — that's fine.
- `OIL_PRODUCING_COUNTRIES` MUST be after the `OIL_PRODUCTION` close brace (around line 597 in engine.ts).
