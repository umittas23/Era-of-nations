---
name: Naval Panel & Harbour System
description: How the Liman (port) building gates ship deployment and how NavalPanel wires up.
---

## Rule
Ship deployment into a sea zone requires:
1. A **Tersane** (shipyard military factory) — any level ≥ 1 (pre-existing check).
2. A **Liman** (port economy building) at country level ≥ 1, AND the country must own at least one province whose `neighbors[]` array contains the target sea zone ID.

Cyprus exception: `CYP` and `CYN` are playable country codes but are absent from
the generated `sea-zones.json` coastal country lists. Their coastal sea zone
must be supplied by the shared `getCoastalSeaZones()` helper so port mode,
port construction, and naval recruitment agree.

**Why:** The port whitelist alone is not enough; the UI and engine first gate
construction on country-level coastal sea-zone discovery.

**How to apply:** Keep the Cyprus sea-zone mapping in `getCoastalSeaZones()`
and use that helper for any country-to-sea-zone eligibility check instead of
reading `seaZone.coastalCountries` directly.

Generated coastal-province data can omit a real coastal province (for example,
an island province such as Hainan). When that province is already in the port
whitelist, add it through the shared `COASTAL_PROVINCE_SET` override rather than
changing single-player or multiplayer UI logic.
**Why:** Port construction, naval deployment, and both game modes consume the
shared game-engine coastal predicate; a source-data omission otherwise makes
the whitelist entry unusable.
**How to apply:** Verify both `isPortAllowedProvince()` and
`isCoastalProvince()` for every newly requested port province, then fix missing
generated coastline entries in the engine data layer only.

Japan's port rule is intentionally explicit: only Tochigi, Gunma, Saitama,
Yamanashi, Nagano, Gifu, Shiga, and Nara remain inland; every other Japanese
province is port-enabled.
**Why:** The generated coastline dataset contains both false inland/coastal
classifications for Japan, so relying on it alone does not match the requested
game rule.
**How to apply:** Preserve the Japan inland ID set and derive the enabled set
from all other `JPN` provinces in the shared engine layer.

India's Andaman and Nicobar province (`IND-12`) is an explicit port exception;
it is coastal but omitted from the generated port whitelist.
**Why:** The province already passes the coastal check, so only the shared
port-eligibility override is needed.
**How to apply:** Keep `IND-12` in the engine port override and do not broaden
the port rule to other Indian provinces.

Indonesia's provinces are all port-enabled under the island-country rule.
West Java and West Sulawesi require shared coastal overrides because generated
coastline data omits them.
**Why:** The port whitelist already covered all Indonesian provinces, but the
coastal predicate blocked those two entries from actually accepting ports.
**How to apply:** Preserve the `IDN-2` and `IDN-16` coastal overrides and keep
the rule scoped to `IDN` provinces.

The Philippines uses the same island-country rule: all 118 `PHL` provinces are
port-enabled, including Metro Manila, Cebu, Davao, Iloilo, Batangas, Cavite,
and Pangasinan.
**Why:** The port whitelist already covered all Philippine provinces, while
17 generated coastline omissions prevented some of them from passing the
runtime coastal predicate.
**How to apply:** Keep the dynamic all-`PHL` coastal override in the shared
engine layer; do not add separate single-player or multiplayer exceptions.

The Philippines exception now removes 14 specified inland provinces from the
island-country rule: Abra, Apayao, Benguet, Ifugao, Kalinga, Mountain Province,
Nueva Vizcaya, Quirino, Nueva Ecija, Tarlac, Rizal, Bukidnon, Cotabato, and
Agusan del Sur. Maguindanao and Laguna are port-enabled.
**Why:** The user-defined inland list overrides the default assumption that
every Philippine province can host a port, while later corrections restored
Maguindanao and Laguna to the port-enabled set.
**How to apply:** Keep those province IDs removed from both coastal and port
sets, leave `PHL-56` (Maguindanao) and `PHL-48` (Laguna) enabled, treat the
dataset's `Maguindanao` name as Maguindanao del Sur, and leave the separate
Cotabato City record unchanged.

Vietnam uses an explicit 29-province coastal/port set, including Quang Ninh,
Hai Phong, Thanh Hoa, Da Nang, Khanh Hoa, Ba Ria - Vung Tau, Ho Chi Minh City,
and Đông Nam Bộ; the other 34 Vietnamese records are inland.
**Why:** The generated whitelist incorrectly marked all 63 Vietnam records as
port-eligible and the coastline data had omissions; Đông Nam Bộ was later
explicitly restored to the coastal set.
**How to apply:** Preserve the explicit `VNM` coastal set and remove every
other `VNM` ID from both coastal and port sets in the shared engine layer.

Thailand uses an explicit 25-province coastal/port set, including the
southern, eastern, central, and previously requested coastal provinces; the
other 52 Thai records are inland.
**Why:** The generated Thai port and coastline lists included extra provinces
and omitted several user-requested coastal entries; later requests expanded
the original set.
**How to apply:** Preserve the explicit `THA` coastal set and remove every
other `THA` ID from both coastal and port sets in the shared engine layer.

Malaysia uses an explicit 13-state coastal/port set: Selangor, Penang, Johor,
Sabah, Sarawak, Terengganu, Pahang, Malacca, Perak, Kedah, Kelantan, Perlis,
and Negeri Sembilan; Kuala Lumpur, Putrajaya, and Labuan remain inland.
**Why:** The user requested a specific Malaysian coastal-state list rather than
enabling every Malaysian province or territory, then added three more states.
**How to apply:** Preserve the explicit `MYS` coastal set and remove every
other `MYS` ID from both coastal and port sets in the shared engine layer.

Pakistan uses an explicit two-province coastal/port set: Sindh and Baluchistan;
the other six Pakistani records remain inland.
**Why:** The user requested only Pakistan's Sindh and Baluchistan provinces.
**How to apply:** Preserve the explicit `PAK` coastal set and remove every
other `PAK` ID from both coastal and port sets in the shared engine layer.

Bangladesh uses an explicit three-region coastal/port set: Chittagong, Khulna,
and Barisal; the other four Bangladeshi records remain inland.
**Why:** The user requested only these three Bangladesh regions.
**How to apply:** Preserve the explicit `BGD` coastal set and remove every
other `BGD` ID from both coastal and port sets in the shared engine layer.

Myanmar uses an explicit six-state coastal/port set: Rakhine, Ayeyarwady,
Yangon, Mon, Tanintharyi, and Bago; the other eight Myanmar records remain
inland.
**Why:** The user requested these five Myanmar states and later added Bago.
**How to apply:** Preserve the explicit `MMR` coastal set and remove every
other `MMR` ID from both coastal and port sets in the shared engine layer.

Saudi Arabia uses an explicit seven-region coastal/port set: Makkah, Al Madinah,
Tabuk, Jizan, `Asir, Ash Sharqiyah, and Al Jawf; the other six Saudi records
remain inland.
**Why:** The user requested the Red Sea regions plus Ash Sharqiyah on the
Persian Gulf, then added Al Jawf.
**How to apply:** Preserve the explicit `SAU` coastal set and remove every
other `SAU` ID from both coastal and port sets in the shared engine layer.

The United Arab Emirates uses an explicit seven-emirate coastal/port set:
Abu Dhabi, Dubai, Sharjah, Ajman, Umm Al Qaywayn, Ras Al Khaymah, and Fujayrah;
the two Neutral Zone records remain inland.
**Why:** The user requested ports only for these seven named emirates in both
single-player and multiplayer.
**How to apply:** Preserve the explicit `ARE` set in the shared engine layer
and remove every other `ARE` ID from both coastal and port sets.

The UAE country code is `ARE`, but older generated sea-zone data may contain
`UAE`; the shared sea-zone lookup accepts this alias so country-level coastal
checks do not reject the UAE.
**Why:** Port construction gates on `getCoastalSeaZones(countryIso3)` before it
checks the selected emirate.
**How to apply:** Keep the alias normalization in the shared province helper
until the generated sea-zone JSON is refreshed everywhere.

Colombia uses an explicit 11-department coastal/port set: La Guajira,
Magdalena, Atlántico, Bolívar, Sucre, Córdoba, Antioquia, Chocó, Valle del
Cauca, Cauca, and Nariño. The first eight use the Caribbean/Venezuela Gulf
sea zone; the last three use the southeast Pacific zone.
**Why:** Generated Colombia coast data included inland departments and mapped
Pacific departments to the wrong sea zone, which could make port construction
and naval deployment inconsistent with the requested geography.
**How to apply:** Keep the Colombia coastal and port overrides in the shared
engine. A port must match the target sea zone, so Caribbean and Pacific
harbours are not interchangeable.

Venezuela uses an explicit 11-state coastal/port set: Zulia, Falcón,
Carabobo, Aragua, La Guaira (`VEN-17`, source name `Vargas`), Miranda,
Anzoátegui, Sucre, Monagas, Delta Amacuro, and Nueva Esparta. Zulia and
Falcón use the Venezuela Gulf sea zone; the other requested states use the
Caribbean sea zone.
**Why:** The generated Venezuela lists included inland states and an unnamed
record, while the requested state set is authoritative.
**How to apply:** Keep the Venezuela coastal and port overrides in the shared
engine and keep each port matched to its province's sea zone.

Ecuador uses an explicit six-province coastal/port set: Esmeraldas (`ECU-18`),
Manabí (`ECU-10`, source name `Manabi`), Guayas (`ECU-8`), Santa Elena
(`ECU-22`), El Oro (`ECU-1`), and Galápagos (`ECU-4`). All six use the
southeast Pacific sea zone.
**Why:** Generated Ecuador coast data included inland provinces and the port
whitelist omitted several requested coastal provinces, including Galápagos.
**How to apply:** Keep the Ecuador coastal and port overrides in the shared
engine and keep all six matched to the southeast Pacific zone.

Uruguay uses an explicit six-department coastal/port set: Colonia (`URY-13`),
San José (`URY-14`), Montevideo (`URY-11`), Canelones (`URY-7`), Maldonado
(`URY-10`), and Rocha (`URY-12`). All six use the southwest South Atlantic
sea zone.
**Why:** Generated Uruguay coast data included non-requested inland and
river-facing departments, while the requested list is authoritative.
**How to apply:** Keep the Uruguay coastal and port overrides in the shared
engine and keep the six departments matched to `SEA_S_ATL_SW`.

Guyana uses an explicit seven-region coastal/port set: Barima-Waini (`GUY-4`),
Pomeroon-Supenaam (`GUY-5`), Essequibo Islands-West Demerara (`GUY-8`),
Demerara-Mahaica (`GUY-7`), Mahaica-Berbice (`GUY-0`), and East
Berbice-Corentyne (`GUY-6`), plus Cuyuni-Mazaruni (`GUY-9`). All seven use
`SEA_CENT_ATL_NW_S`; the other three Guyana regions remain inland.
**Why:** Guyana had no generated coastal or sea-zone metadata, while its port
whitelist incorrectly enabled every region.
**How to apply:** Keep the Guyana province and country sea-zone overrides in
the shared engine, with only the seven requested northern coastal regions
eligible for ports.

Suriname uses an explicit seven-district coastal/port set: Nickerie
(`SUR-0`), Coronie (`SUR-6`), Saramacca (`SUR-8`), Paramaribo (`SUR-7`),
Wanica (`SUR-9`), Commewijne (`SUR-5`), and Marowijne (`SUR-2`). All seven
use `SEA_CENT_ATL_NW_S`; Brokopondo, Para, and Sipaliwini remain inland.
**Why:** Suriname had no generated coastal or sea-zone metadata, while its
port whitelist incorrectly enabled every district.
**How to apply:** Keep the Suriname province and country sea-zone overrides in
the shared engine, with only the seven requested northern coastal districts
eligible for ports.

French Guiana (`FRA-1`, `Guyane française`) is an additional French
coastal/port province on the northern South American coast. It uses
`SEA_CENT_ATL_NW_S`, alongside Guyana and Suriname.
**Why:** French Guiana is represented inside France, but its generated French
port/coast lists and sea-zone mapping did not enable its South American coast.
**How to apply:** Keep `FRA-1` in the shared coastal and port sets without
changing France's European coastal rules.

Egypt uses an explicit 13-governorate coastal/port set: Alexandria
(`EGY-13`), Beheira (`EGY-11`), Kafr El-Sheikh (`EGY-17`), Dakahlia
(`EGY-7`), Damietta (`EGY-9`), Port Said (`EGY-8`), Ash Sharqiyah (`EGY-5`),
North Sinai (`EGY-25`),
South Sinai (`EGY-24`), Suez (`EGY-6`), Ismailia (`EGY-1`), Red Sea
(`EGY-23`), and Matruh (`EGY-10`). Mediterranean governorates use
`SEA_MED_FE_S`; Ash Sharqiyah and Ismailia use `SEA_SUEZ`; South Sinai uses
`SEA_GULF_AQABA`; Suez uses
`SEA_GULF_SUEZ`; Ismailia uses `SEA_SUEZ`; and Red Sea uses `SEA_RED_SEA`.
**Why:** Generated Egypt coast data included non-requested inland records and
the port list omitted several requested governorates, while the sea-zone
metadata mixed Mediterranean, canal, Gulf, Sinai, and Red Sea access.
**How to apply:** Keep only the 13 requested governorates in Egypt's shared
coastal/port sets, with each port matched to its specific sea zone.

South Africa uses an explicit four-province coastal/port set: Northern Cape
(`ZAF-0`), Western Cape (`ZAF-1`), Eastern Cape (`ZAF-8`), and KwaZulu-Natal
(`ZAF-7`). Northern, Western, and Eastern Cape use `SEA_S_ATL_SE`;
KwaZulu-Natal uses `SEA_MOZAMBIQUE`.
**Why:** The generated South African coast data only marked Western Cape,
while the requested port whitelist needed all four user-specified provinces.
**How to apply:** Keep only these four South African provinces in the shared
coastal/port sets, with KwaZulu-Natal separated into the Mozambique Channel.

Morocco's requested nine modern regions map to thirteen legacy province
records: Tanger-Tetouan-Al Hoceima (`MAR-0`, `MAR-2`), L'Oriental
(`MAR-9`), Rabat-Sale-Kenitra (`MAR-3`, `MAR-6`), Casablanca-Settat
(`MAR-4`, `MAR-5`), Marrakech-Safi (`MAR-11`, `MAR-12`), Souss-Massa
(`MAR-10`), Guelmim-Oued Noun (`MAR-14`), Laayoune-Sakia El Hamra
(`MAR-13`), and Dakhla-Oued Ed-Dahab (`MAR-15`). `MAR-0` uses
`SEA_GIBRALTAR`; `MAR-2` and `MAR-9` use `SEA_ALBORAN`; the remaining
requested records use `SEA_CENT_ATL_NE`.
**Why:** The game data predates Morocco's current regional boundaries, so a
modern-region whitelist must include the corresponding legacy records while
excluding Fes, Meknes-Tafilalet, and Tadla-Azilal.
**How to apply:** Keep only these thirteen `MAR` records in the shared
coastal/port sets and preserve their province-specific sea-zone mappings.

Algeria uses an explicit 14-wilaya coastal/port set: El Tarf (`DZA-9`),
Annaba (`DZA-8`), Skikda (`DZA-11`), Jijel (`DZA-10`), Bejaia (`DZA-32`),
Tizi Ouzou (`DZA-21`), Boumerdes (`DZA-20`), Algiers (`DZA-19`), Tipaza
(`DZA-22`), Chlef (`DZA-24`), Mostaganem (`DZA-26`), Oran (`DZA-2`), Aïn
Temouchent (`DZA-1`), and Tlemcen (`DZA-4`). The eastern and central wilayas
use `SEA_MED_W_S` or `SEA_ALGERIAN_N`; Mostaganem, Oran, Aïn Temouchent, and
Tlemcen use `SEA_ALBORAN`.
**Why:** Generated Algerian coast and port metadata included non-requested
inland records and omitted several requested Mediterranean wilayas.
**How to apply:** Keep only these 14 `DZA` records in the shared coastal/port
sets and preserve their province-specific sea-zone mappings.

Tunisia uses 13 requested governorate records: Médenine (`TUN-20`), Gabès
(`TUN-10`), Sfax (`TUN-13`), Mahdia (`TUN-15`), Monastir (`TUN-16`), Sousse
(`TUN-18`), Nabeul (`TUN-6`), Ben Arous (`TUN-3`), Tunis (`TUN-7`), Ariana,
Bizerte (`TUN-4`), Béja (`TUN-2`), and Jendouba (`TUN-5`). Ariana has no
separate legacy record, so `TUN-1` (Manubah/Greater Tunis) is its province
proxy. All requested records use `SEA_MED_C_S`.
**Why:** The requested Ariana governorate is absent from the legacy province
registry, while `TUN-1` is the closest represented Greater Tunis record.
**How to apply:** Keep these 13 records in the shared coastal/port sets and
remove all other Tunisian records from both sets.

Libya uses 12 requested coastal city/region records: Nuqat al Khams
(`LBY-10`), Zawiya (`LBY-11`), Tripoli (`LBY-13` proxy), Al Marqab (`LBY-3`),
Misrata (`LBY-7`), Sirte (`LBY-18`), Ajdabiya (`LBY-16`), Benghazi (`LBY-17`),
Al Marj (`LBY-14`), Jabal al Akhdar (`LBY-15`), Derna (`LBY-19` proxy), and
Tobruk (`LBY-20` proxy). Western Libya uses
`SEA_MED_C_S`, the Misrata/Sirte area uses `SEA_GULF_SIRTE`, and the eastern
records use their existing Gulf of Sirte or eastern Mediterranean mappings.
**Why:** Tripoli and Derna are not separate records in the legacy province
registry, so their represented regional records must serve as province-level
proxies without opening Libya's inland regions.
**How to apply:** Keep only these 12 `LBY` records in the shared coastal/port
sets and preserve their province-specific sea-zone mappings.

Nigeria uses an explicit eight-state coastal/port set: Lagos (`NGA-10`),
Ogun (`NGA-12`), Ondo (`NGA-13`), Delta (`NGA-20`), Bayelsa (`NGA-5`),
Rivers (`NGA-4`), Akwa Ibom (`NGA-2`), and Cross River (`NGA-7`). All use
`SEA_GULF_GUINEA`.
**Why:** The requested state list is authoritative; generated metadata
included some non-requested coastal-looking records and omitted requested
states such as Lagos and Akwa Ibom.
**How to apply:** Keep only these eight `NGA` records in the shared
coastal/port sets and remove all other Nigerian records from both sets.

Kenya's requested coastal counties—Mombasa, Kwale, Kilifi, Tana River, and
Lamu—are combined in the legacy province registry's `KEN-0` Coast record.
`KEN-0` is the shared coastal/port proxy and uses `SEA_IND_W`; all other
Kenyan records remain inland.
**Why:** The source data has no separate province IDs for the five modern
coastal counties, so opening `KEN-0` is the only way to represent their
requested harbour access without enabling inland Kenya.
**How to apply:** Keep only `KEN-0` in Kenya's shared coastal/port sets and
preserve its western Indian Ocean sea-zone mapping.

Tanzania's requested coastal set covers mainland Tanga (`TZA-25`), Pwani
(`TZA-12`), Dar es Salaam (`TZA-8`), Lindi (`TZA-17`), Mtwara (`TZA-18`),
both Pemba records (`TZA-10`, `TZA-11`), and all represented Zanzibar/Unguja
records (`TZA-2`, `TZA-13`, `TZA-14`). All use `SEA_MOZAMBIQUE`.
**Why:** The source splits Pemba and Zanzibar into multiple island records,
while its generated coastal list incorrectly includes inland Ruvuma and
Morogoro.
**How to apply:** Keep only these 10 `TZA` records in the shared coastal/port
sets and remove all other Tanzanian records from both sets.

Angola's requested coastal provinces are Cabinda (`AGO-9`), Zaire (`AGO-8`),
Bengo (`AGO-3`), Luanda (`AGO-6`), Cuanza Sul (`AGO-5`), Benguela
(`AGO-11`), and Namibe (`AGO-17`). All use `SEA_S_ATL_NE`.
**Why:** The generated Angola coastal and port lists include incorrect inland
records such as Uíge and Cunene, while omitting some requested Atlantic
provinces.
**How to apply:** Keep only these seven `AGO` records in the shared
coastal/port sets and remove every other Angolan record from both sets.

Mozambique's requested coastal provinces are Maputo (`MOZ-9`, `MOZ-10`),
Gaza (`MOZ-5`), Inhambane (`MOZ-8`), Sofala (`MOZ-6`), Zambezia (`MOZ-7`),
Nampula (`MOZ-4`), and Cabo Delgado (`MOZ-2`). Both Maputo records are
enabled because the legacy registry splits that province into two records.
All use `SEA_MOZAMBIQUE`.
**Why:** The generated lists include inland Tete, Manica, and Niassa while
omitting or inconsistently covering the requested Maputo representation.
**How to apply:** Keep only these eight `MOZ` records in the shared
coastal/port sets and remove every other Mozambican record from both sets.

Mozambique's domestic army graph is authoritative rather than generated:
`MOZ-0..10` use the explicit symmetric province table, while generated
cross-border neighbours are preserved. It connects the previously isolated
Nampula and Inhambane records and keeps Maputo Province/City linked through
the Gaza–Maputo route.
**Why:** The generated graph omitted real internal borders, causing army
orders to fall into naval transport or stop at isolated provinces.
**How to apply:** When changing Mozambique movement, replace only `MOZ-*`
neighbours with the authoritative table; do not remove valid `TZA`, `MWI`,
`ZWE`, `SWZ`, or `ZAF` border edges.

Antarctica has two represented land records, `ATA-0` and `ATA-1`; both are
coastal and port-eligible and use `SEA_SOUTHERN_ATL_W`.
**Why:** The requested Antarctic port rule needs an explicit province and
country sea-zone override because the records have no generated sea mapping
and the port whitelist omitted them.
**How to apply:** Keep both Antarctic records in the shared coastal/port sets
and expose the southern Atlantic zone for `ATA`.

Oman uses six named coastal/port regions: Muscat, Al Batinah, Musandam, Ash
Sharqiyah, Dhofar, and Al Wusta. Because the source splits Al Batinah and Ash
Sharqiyah into North/South records, the rule enables eight Oman province IDs.
**Why:** The requested region list maps to split administrative records in the
shared map and engine data, with Al Wusta added afterward.
**How to apply:** Keep both North/South records for Al Batinah and Ash
Sharqiyah plus Al Wusta in the shared coastal and port sets; remove the other
Oman records.

Yemen uses nine named coastal/port governorates: Aden, Al Hudaydah, Taizz,
Lahij, Hajjah, Abyan, Shabwah, Hadramawt, and Al Mahrah.
**Why:** The requested governorate list defines which Yemen provinces may host
ports in both game modes, with Lahij and Hajjah added afterward.
**How to apply:** Keep only those nine `YEM` IDs in the shared coastal and
port sets; remove the other Yemen records.

Israel uses five named coastal/port regions: Tel Aviv, Haifa, Central District,
Southern District (including Eilat), and Northern District (HaZafon).
Jerusalem remains outside the requested port set.
**Why:** The requested region list defines which Israeli provinces may host
ports in both game modes, with HaZafon added afterward.
**How to apply:** Keep `ISR-4`, `ISR-1`, `ISR-2`, `ISR-0`, and `ISR-3` in the
shared coastal and port sets; remove the other `ISR` records.

Lebanon uses four named coastal/port governorates: Beirut, Mount Lebanon,
North Lebanon, and South Lebanon. Beqaa and An Nabatiyah remain inland.
**Why:** The requested governorate list defines which Lebanese provinces may
host ports in both game modes.
**How to apply:** Keep `LBN-2`, `LBN-3`, `LBN-1`, and `LBN-5` in the shared
coastal and port sets; remove the other `LBN` records.

Syria uses two named coastal/port governorates: Lattakia and Tartus.
**Why:** The requested governorate list defines which Syrian provinces may host
ports in both game modes.
**How to apply:** Keep `SYR-0` and `SYR-1` in the shared coastal and port sets;
remove the other `SYR` records.

Iraq uses only Basra (`IRQ-8`) as a coastal/port province because it is the
country's sole Gulf-facing governorate.
**Why:** The requested geography limits Iraqi port construction to Basra.
**How to apply:** Keep `IRQ-8` in the shared coastal and port sets; remove the
other `IRQ` records.

Georgia uses four named coastal/port regions: Ajaria (including Batumi), Guria,
Samegrelo-Zemo Svaneti, and Abkhazia. The remaining Georgian regions stay
outside the requested port set.
**Why:** The requested region list defines which Georgian provinces may host
ports in both game modes.
**How to apply:** Keep `GEO-1`, `GEO-2`, `GEO-3`, and `GEO-0` in the shared
coastal and port sets; remove the other `GEO` records.

Singapore, Maldives, Bahrain, Qatar, Kuwait, Brunei, and Timor-Leste use a
fully coastal rule: every province record is eligible for ports. Maldives also
uses the northern Indian Ocean sea zone because generated sea-zone metadata
does not list the country.
**Why:** These compact island or coastal states were explicitly identified as
having all main administrative centers on the sea.
**How to apply:** Add every province for `SGP`, `MDV`, `BHR`, `QAT`, `KWT`,
`BRN`, and `TLS` to both shared coastal and port sets; map `MDV` to
`SEA_IND_N` for country-level naval access.

Jordan uses only Aqaba (`JOR-0`) as a coastal/port province.
**Why:** Aqaba is Jordan's sole outlet to the Gulf of Aqaba.
**How to apply:** Keep only `JOR-0` in Jordan's shared coastal and port rules;
all other Jordanian provinces remain inland.

The United States uses an explicit 23-state coastal/port whitelist: Maine, New
Hampshire, Massachusetts, Rhode Island, Connecticut, New York, New Jersey,
Delaware, Maryland, Virginia, North Carolina, South Carolina, Georgia, Florida,
Alabama, Mississippi, Louisiana, Texas, California, Oregon, Washington, Alaska,
and Hawaii.
**Why:** The requested state list is authoritative; source coastal data also
contains non-requested states that must be removed.
**How to apply:** Keep only the corresponding 23 `USA` province IDs in the
shared coastal and port sets; remove every other USA province.

## Helper
`countryHasPortForSeaZone(state, iso3, seaZoneId)` in `lib/game-engine/src/military.ts`:
- Reads `state.economyBuildings[iso3].port` (country-level, not per-province).
- Filters `PROVINCES` to find owned provinces adjacent to the sea zone.

**Why:** The spec required a harbour gate; economy port building was already country-level so province-level detection goes through `PROVINCES.neighbors` (static data).

## UI wiring
- `GameHeader.tsx` has `onOpenNaval?: () => void` prop → "Gemi / donanma" button with `Anchor` icon (sky-blue).
- `NavalPanel.tsx` — full naval management modal:
  - Lists harbour provinces (owned + portLevel ≥ 1, has sea-zone neighbor).
  - Shows available sea zones across all harbour provinces.
  - Deploys: destroyer (Savaş Gemisi), frigate (Fırkateyn), landing_ship (Taşıma Gemisi), submarine (Denizaltı).
  - Shows existing fleet per sea zone using `isNavalArmy()`.
- Both `Game.tsx` and `MultiplayerGame.tsx` have `showNavalPanel` state; pass `onRecruit` via `militaryActions.recruit(seaZoneId, unitType, count)`.

## Canvas visual
`drawArmyToken` in `GameMap.tsx`:
- Detects naval army via `isNavalArmy(army)`.
- Uses teal/blue border instead of gold/red.
- Draws a translucent wave strip at bottom of token box.
- Draws ⚓ emoji at the right edge of the token in matching accent colour.
- `isNavalArmy` and `UNIT_TYPES` imported from `@workspace/game-engine`.
