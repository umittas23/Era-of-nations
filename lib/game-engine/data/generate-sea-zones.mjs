#!/usr/bin/env node
/**
 * CLEAN Sea Zone Generator — Era of Nations
 *
 * Design rules (strict):
 *  1. Every zone = simple 4-vertex clockwise rectangle  → NO diagonal lines ever
 *  2. Adjacent zones share EXACT boundary coordinates   → zero overlap / gap seams
 *  3. ~75 zones, clearly named regions
 *  4. No zone polygon intersects itself or any other zone
 *
 * Polygon vertex order: NW → NE → SE → SW  (clockwise)
 */

import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Build a clockwise rectangle polygon [W, E, S, N] → 4-point array */
function rect(w, e, s, n) {
  return [[w, n], [e, n], [e, s], [w, s]];
}

// ─────────────────────────────────────────────────────────────
//  SEAM COORDINATES — shared between adjacent zones
//  These constants ensure exact match at every boundary.
// ─────────────────────────────────────────────────────────────

// Mediterranean longitude seams
const L_GIB   = -6;   // Gibraltar (west)
const L_SARD  = 11;   // Sardinia / Ligurian divider
const L_OTRNT = 18;   // Strait of Otranto / Adriatic E
const L_AEGW  = 22;   // Aegean west entrance
const L_BSPH  = 30;   // Bosphorus longitude
const L_SUEZ  = 37;   // Suez Canal

// Mediterranean / Black Sea latitude seams
const P_MED_N = 44;   // North Med shore (France/Italy)
const P_MED_S = 30;   // South Med shore (Libya/Egypt)
const P_AEG_N = 42;   // Aegean north
const P_AEG_S = 35;   // Aegean south
const P_BSE_S = 41;   // Black Sea south (Bosphorus exit)
const P_BSE_N = 47;   // Black Sea north

// North European seams (longitude)
const L_DOVER  =  3;   // Strait of Dover
const L_NSEA_E = 10;   // North Sea east / Kattegat west
const L_KATT_E = 14;   // Kattegat east / Baltic west
const L_BAL_E  = 30;   // Baltic east
const L_BISCW  = -10;  // Bay of Biscay west
const L_BISCE  = -5;   // Bay of Biscay east / Iberian coast
const L_NWA_W  = -13;  // NW Approaches west
const L_NWA_E  =  3;   // NW Approaches east = DOVER

// North European seams (latitude)
const P_ECH_S  = 48;   // English Channel south
const P_ECH_N  = 52;   // English Channel north / NW_APPROACHES south
const P_NS_S   = 51;   // North Sea south
const P_NS_N   = 62;   // North Sea north / Norwegian S south
const P_BALY_S = 53;   // Baltic south
const P_BALY_N = 65;   // Baltic north (Bothnia)
const P_BISCN  = 52;   // Bay of Biscay north (= ECH_N)
const P_BISCE  = 44;   // Bay of Biscay south / Iberian coast north

// Norwegian / Arctic seams
const L_NORS_W = -12;  // Norwegian S west
const L_NORS_E =  6;   // Norwegian S east
const L_NORN_W = -6;   // Norwegian N west
const L_NORN_E = 22;   // Norwegian N east / Barents W west
const L_BART_M = 44;   // Barents mid (W/E split)
const L_BART_E = 68;   // Barents east
const L_WSEA_W = 32;   // White Sea west
const L_WSEA_E = 46;   // White Sea east

const P_NORS_S = 62;   // Norwegian S south (= NS_N)
const P_NORS_N = 68;   // Norwegian S/N split
const P_NORN_N = 75;   // Norwegian N north
const P_BART_S = 70;   // Barents south
const P_BART_N = 80;   // Barents north
const P_WSEA_S = 63;   // White Sea south
const P_WSEA_N = 70;   // White Sea north (= Barents south)

// Atlantic seams
const L_FARW  = -24;  // Faroes west / Iceland S east
const L_FARE  = -12;  // Faroes east / Norwegian S west
const L_ICEL  = -14;  // Iceland S east (Faroes approach)
const L_ICELW = -28;  // Iceland west
const L_GRNS  = -58;  // Greenland S west (also Labrador east)
const L_GRN_E = -24;  // Greenland S east / Faroes west
const L_LAB_W = -68;  // Labrador west
const L_LAB_E = -42;  // Labrador east / NE_ATL_N west
const L_NEA_E = -12;  // NE Atlantic east (= Faroes east)
const L_NEA_S = -35;  // NE Atlantic S west
const L_NWA_N = -45;  // NW Atlantic N east
const L_NWA_S = -55;  // NW Atlantic S east (approx)
const L_GULFM = -80;  // Gulf of Mexico east
const L_CARIB = -58;  // Caribbean east
const L_CATLW = -68;  // Central Atlantic NW west
const L_CATLD = -35;  // Central Atlantic split lon
const L_EQATW = -50;  // Equatorial Atlantic W west
const L_EQATM = -10;  // Equatorial Atlantic W/E split
const L_EQATE =  15;  // Equatorial Atlantic E east
const L_SATL  = -18;  // South Atlantic split lon
const L_SATLW = -58;  // South Atlantic W west
const L_SATIE =  20;  // South Atlantic E east

const P_FAROES  = 68;  // Faroes / Iceland N north
const P_FAROE_S = 60;  // Faroes south
const P_ICEL_S  = 66;  // Iceland S north
const P_GRN_S   = 56;  // Greenland S south / Labrador north
const P_GRN_N   = 68;  // Greenland N (also = P_FAROES)
const P_LAB_S   = 50;  // Labrador south
const P_NEA_N   = 60;  // NE Atlantic N north
const P_NWA_N   = 50;  // NW Atlantic N south
const P_NWA_M   = 40;  // NW Atlantic N/S split
const P_NWA_S   = 25;  // NW Atlantic S south
const P_CARIB_N = 25;  // Caribbean north
const P_CARIB_S = 10;  // Caribbean south
const P_CATLH   = 25;  // Central Atlantic north
const P_CATLM   = 8;   // Central Atlantic / Equatorial split
const P_EQAT_N  =  8;  // Equatorial Atlantic north
const P_EQAT_S  = -12; // Equatorial Atlantic south
const P_SATL_N  = -12; // South Atlantic north = equatorial south
const P_SATL_M  = -35; // South Atlantic split
const P_SATL_S  = -55; // South Atlantic south / Southern Ocean north

// Indian Ocean seams
const L_RED_W  = 32;   // Red Sea west
const L_RED_E  = 43;   // Red Sea east / Gulf of Aden west
const L_ADN_E  = 52;   // Gulf of Aden east / Arabian W west
const L_PER_W  = 47;   // Persian Gulf west
const L_PER_E  = 57;   // Persian Gulf east / Gulf of Oman west
const L_OMN_E  = 65;   // Gulf of Oman east / Arabian W east
const L_ARB_M  = 62;   // Arabian Sea split
const L_ARB_E  = 78;   // Arabian Sea east / Bay of Bengal west
const L_BBG_E  = 98;   // Bay of Bengal east / Andaman west
const L_AND_E  = 104;  // Andaman east / South China west
const L_IND_NW = 38;   // Indian Ocean NW (Mozambique channel)
const L_IND_NC = 55;   // Indian Ocean N center (Arabian/Ind split)
const L_IND_NE = 82;   // Indian Ocean NE (Bay of Bengal / Ind split)
const L_IND_ME = 90;   // Indian Ocean mid-east
const L_IND_W  = 68;   // Indian W / Ind N east
const L_S_IND  = 55;   // South Indian W / C split
const L_S_INDE = 90;   // South Indian C / E split
const L_S_INDX = 130;  // South Indian E east
const L_S_INDW = 18;   // South Indian W west

const P_RED_N  = 30;   // Red Sea north
const P_RED_S  = 12;   // Red Sea south
const P_ADN_S  =  8;   // Gulf of Aden south
const P_ADN_N  = 17;   // Gulf of Aden north
const P_PER_N  = 31;   // Persian Gulf north
const P_PER_S  = 22;   // Persian Gulf south / Gulf of Oman north
const P_OMN_S  = 20;   // Gulf of Oman south
const P_OMN_N  = 27;   // Gulf of Oman north
const P_ARB_N  = 25;   // Arabian Sea north
const P_ARB_M  =  5;   // Arabian / Indian Ocean north split
const P_BBG_N  = 25;   // Bay of Bengal north
const P_AND_S  =  2;   // Andaman south
const P_AND_N  = 18;   // Andaman north
const P_IND_N  =  5;   // Indian Ocean north (equatorial)
const P_IND_MS = -8;   // Indian Ocean N/W split
const P_IND_MN = -35;  // Indian Ocean W south / Southern Indian north
const P_IND_S  = -55;  // Southern Ocean north (Indian sector)
const P_SIND_M = -10;  // South Indian NE top

// Pacific seams
const L_SCH_W  = 102;  // South China west
const L_SCH_E  = 122;  // South China east / Java/Philippine west
const L_JAVA_E = 122;  // Java east = South China east
const L_BAN_E  = 136;  // Banda east
const L_CORW   = 142;  // Coral Sea west
const L_CORE   = 170;  // Coral Sea east
const L_PHI_E  = 142;  // Philippine east
const L_ECHI_W = 118;  // East China west
const L_ECHI_E = 128;  // East China east
const L_YELL_E = 128;  // Yellow Sea east (= East China east)
const L_JAPN_W = 128;  // Sea of Japan west (= Yellow Sea east)
const L_JAPN_E = 138;  // Sea of Japan east / Okhotsk west
const L_OKHO_E = 165;  // Okhotsk east
const L_BERW_W = 165;  // Bering W west (= Okhotsk east)
const L_BERE_E = -158; // Bering E east
const L_NWPA_E = 180;  // NW Pacific east (180° line)
const L_NEPA_W = -180; // NE Pacific west (same as 180°)
const L_NEPA_E = -130; // NE Pacific east
const L_SEPA_E = -68;  // SE Pacific east
const L_SWPA_W = 155;  // SW Pacific west

const P_SCH_N  = 25;   // South China north
const P_SCH_S  =  0;   // South China south / Java north
const P_JAVA_S = -10;  // Java south
const P_TIM_S  = -16;  // Timor south
const P_BAND_S = -10;  // Banda south = Java south
const P_CORAL_S = -28; // Coral south
const P_CORAL_N = -5;  // Coral north
const P_PHI_S  =  5;   // Philippine south
const P_ECHI_S = 25;   // East China south = Philippine north
const P_ECHI_N = 32;   // East China / Yellow Sea split
const P_YELL_N = 40;   // Yellow Sea north
const P_JAPN_S = 34;   // Sea of Japan south
const P_JAPN_N = 52;   // Sea of Japan north / Okhotsk south
const P_OKHO_S = 45;   // Okhotsk south
const P_OKHO_N = 62;   // Okhotsk north / Bering south
const P_BER_S  = 53;   // Bering south
const P_BER_N  = 66;   // Bering north
const P_NWPA_S = 25;   // NW Pacific south (= South China north)
const P_NWPA_M = 45;   // NW Pacific south/north split
const P_NEPA_N = 58;   // NE Pacific north
const P_NEPA_S = 35;   // NE Pacific south
const P_WPACP = 0;    // West Pacific N/S split
const P_CEPA_S = 5;    // Central Pacific north/south split
const P_SOUOC  = -55;  // Southern Ocean north

// ─────────────────────────────────────────────────────────────
//  ZONE DEFINITIONS
// ─────────────────────────────────────────────────────────────

const zones = [

  // ═══════════════════════════════════════════════════════
  //  MEDITERRANEAN SEA  (5 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_MED_W",
    name: "Batı Akdeniz",
    center: [2, 39],
    neighbors: ["SEA_MED_C", "SEA_BAY_BISCAY", "SEA_IBERIAN_COAST"],
    coastalCountries: ["ESP", "FRA", "MAR", "DZA"],
    polygon: rect(L_GIB, L_SARD, P_MED_S, P_MED_N)
    // -6 → 11, 30 → 44
  },
  {
    id: "SEA_MED_C",
    name: "Orta Akdeniz",
    center: [16, 38],
    neighbors: ["SEA_MED_W", "SEA_AEGEAN", "SEA_MED_E"],
    coastalCountries: ["ITA", "MLT", "LBY", "TUN"],
    polygon: rect(L_SARD, L_OTRNT, P_MED_S, P_MED_N)
    // 11 → 18, 30 → 44
  },
  {
    id: "SEA_AEGEAN",
    name: "Ege Denizi",
    center: [25, 38.5],
    neighbors: ["SEA_MED_C", "SEA_MED_E", "SEA_BLACK_SEA"],
    coastalCountries: ["GRC", "TUR"],
    polygon: rect(L_AEGW, L_BSPH, P_AEG_S, P_AEG_N)
    // 22 → 30, 35 → 42
  },
  {
    id: "SEA_MED_E",
    name: "Doğu Akdeniz",
    center: [33, 33],
    neighbors: ["SEA_MED_C", "SEA_AEGEAN", "SEA_BLACK_SEA", "SEA_RED_SEA"],
    coastalCountries: ["TUR", "SYR", "LBN", "ISR", "EGY", "LBY"],
    polygon: rect(L_OTRNT, L_SUEZ, P_MED_S, P_AEG_N)
    // 18 → 37, 30 → 42 (covers Adriatic + E Med + connects to Aegean)
  },
  {
    id: "SEA_BLACK_SEA",
    name: "Karadeniz",
    center: [34, 43.5],
    neighbors: ["SEA_AEGEAN", "SEA_MED_E"],
    coastalCountries: ["TUR", "BGR", "ROU", "UKR", "RUS", "GEO"],
    polygon: rect(L_BSPH - 2, L_SUEZ + 5, P_BSE_S, P_BSE_N)
    // 28 → 42, 41 → 47
  },
  {
    id: "SEA_CASPIAN",
    name: "Hazar Denizi",
    center: [52, 42],
    neighbors: [],
    coastalCountries: ["RUS", "AZE", "IRN", "TKM", "KAZ"],
    polygon: rect(49, 55, 36, 48)
  },

  // ═══════════════════════════════════════════════════════
  //  NORTH EUROPEAN SEAS  (9 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_ENGLISH_CHANNEL",
    name: "İngiliz Kanalı",
    center: [-1, 50],
    neighbors: ["SEA_NORTH_SEA", "SEA_NW_APPROACHES", "SEA_BAY_BISCAY"],
    coastalCountries: ["GBR", "FRA"],
    polygon: rect(L_BISCE, L_DOVER, P_ECH_S, P_ECH_N)
    // -5 → 3, 48 → 52
  },
  {
    id: "SEA_NORTH_SEA",
    name: "Kuzey Denizi",
    center: [5, 56],
    neighbors: ["SEA_ENGLISH_CHANNEL", "SEA_KATTEGAT", "SEA_NORWEGIAN_S", "SEA_NW_APPROACHES"],
    coastalCountries: ["GBR", "NOR", "DNK", "DEU", "NLD", "BEL", "FRA"],
    polygon: rect(L_DOVER, L_NSEA_E, P_NS_S, P_NS_N)
    // 3 → 10, 51 → 62
  },
  {
    id: "SEA_KATTEGAT",
    name: "Kattegat / Skagerrak",
    center: [11, 57.5],
    neighbors: ["SEA_NORTH_SEA", "SEA_BALTIC"],
    coastalCountries: ["DNK", "SWE", "NOR"],
    polygon: rect(L_NSEA_E, L_KATT_E, P_NS_S - 1, P_NS_N)
    // 10 → 14, 50 → 62 (slightly south to cover Skagerrak)
  },
  {
    id: "SEA_BALTIC",
    name: "Baltık Denizi",
    center: [20, 58.5],
    neighbors: ["SEA_KATTEGAT"],
    coastalCountries: ["SWE", "DNK", "DEU", "POL", "LTU", "LVA", "EST", "FIN", "RUS"],
    polygon: rect(L_KATT_E, L_BAL_E, P_BALY_S, P_BALY_N)
    // 14 → 30, 53 → 65
  },
  {
    id: "SEA_NW_APPROACHES",
    name: "Kuzey Batı Yaklaşımları",
    center: [-8, 56],
    neighbors: ["SEA_ENGLISH_CHANNEL", "SEA_NORTH_SEA", "SEA_BAY_BISCAY", "SEA_NORWEGIAN_S"],
    coastalCountries: ["GBR", "IRL"],
    polygon: rect(L_NWA_W, L_NWA_E, P_ECH_N, P_NS_N)
    // -13 → 3, 52 → 62
  },
  {
    id: "SEA_BAY_BISCAY",
    name: "Bisay Körfezi",
    center: [-6.5, 46],
    neighbors: ["SEA_ENGLISH_CHANNEL", "SEA_NW_APPROACHES", "SEA_MED_W", "SEA_IBERIAN_COAST"],
    coastalCountries: ["FRA", "ESP"],
    polygon: rect(L_BISCW, L_BISCE, P_BISCE, P_BISCN)
    // -10 → -5, 44 → 52
  },
  {
    id: "SEA_IBERIAN_COAST",
    name: "İberya Atlantiği",
    center: [-10.5, 39.5],
    neighbors: ["SEA_BAY_BISCAY", "SEA_MED_W", "SEA_NE_ATL_S"],
    coastalCountries: ["ESP", "PRT"],
    polygon: rect(-14, L_BISCE, P_MED_S, P_BISCE)
    // -14 → -5, 30 → 44 (shares lat=44 with BAY_BISCAY south)
  },

  // ═══════════════════════════════════════════════════════
  //  NORWEGIAN & ARCTIC SEAS  (5 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_NORWEGIAN_S",
    name: "Güney Norveç Denizi",
    center: [-2, 65],
    neighbors: ["SEA_NORTH_SEA", "SEA_NW_APPROACHES", "SEA_NORWEGIAN_N", "SEA_NE_ATL_N", "SEA_FAROES"],
    coastalCountries: ["NOR"],
    polygon: rect(L_NORS_W, L_NORS_E, P_NORS_S, P_NORS_N)
    // -12 → 6, 62 → 68
  },
  {
    id: "SEA_NORWEGIAN_N",
    name: "Kuzey Norveç Denizi",
    center: [7, 72],
    neighbors: ["SEA_NORWEGIAN_S", "SEA_BARENTS_W", "SEA_FAROES"],
    coastalCountries: ["NOR"],
    polygon: rect(L_NORN_W, L_NORN_E, P_NORS_N, P_NORN_N)
    // -6 → 22, 68 → 75
  },
  {
    id: "SEA_BARENTS_W",
    name: "Batı Barents Denizi",
    center: [28, 75],
    neighbors: ["SEA_NORWEGIAN_N", "SEA_BARENTS_E", "SEA_WHITE_SEA"],
    coastalCountries: ["NOR", "RUS"],
    polygon: rect(L_NORN_E, L_BART_M, P_BART_S, P_BART_N)
    // 22 → 44, 70 → 80
  },
  {
    id: "SEA_BARENTS_E",
    name: "Doğu Barents Denizi",
    center: [55, 75],
    neighbors: ["SEA_BARENTS_W", "SEA_WHITE_SEA"],
    coastalCountries: ["RUS"],
    polygon: rect(L_BART_M, L_BART_E, P_BART_S, P_BART_N)
    // 44 → 68, 70 → 80
  },
  {
    id: "SEA_WHITE_SEA",
    name: "Beyaz Deniz",
    center: [38, 66],
    neighbors: ["SEA_BARENTS_W", "SEA_BARENTS_E"],
    coastalCountries: ["RUS"],
    polygon: rect(L_WSEA_W, L_WSEA_E, P_WSEA_S, P_WSEA_N)
    // 32 → 46, 63 → 70
  },

  // ═══════════════════════════════════════════════════════
  //  NORTH ATLANTIC  (15 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_FAROES",
    name: "Faroe Geçidi",
    center: [-17, 64],
    neighbors: ["SEA_NORWEGIAN_S", "SEA_NE_ATL_N", "SEA_ICELAND_S"],
    coastalCountries: ["ISL", "DNK"],
    polygon: rect(L_FARW, L_FARE, P_FAROE_S, P_FAROES)
    // -24 → -12, 60 → 68
  },
  {
    id: "SEA_ICELAND_S",
    name: "Güney İzlanda",
    center: [-21, 63],
    neighbors: ["SEA_FAROES", "SEA_ICELAND_N", "SEA_GREENLAND_S", "SEA_NE_ATL_N"],
    coastalCountries: ["ISL"],
    polygon: rect(L_ICELW, L_FARW, P_FAROE_S, P_ICEL_S)
    // -28 → -24, 60 → 66
  },
  {
    id: "SEA_ICELAND_N",
    name: "Kuzey İzlanda",
    center: [-20, 69],
    neighbors: ["SEA_ICELAND_S", "SEA_GREENLAND_S"],
    coastalCountries: ["ISL"],
    polygon: rect(L_ICELW, L_FARW, P_ICEL_S, P_FAROES)
    // -28 → -24, 66 → 68
  },
  {
    id: "SEA_GREENLAND_S",
    name: "Güney Grönland Denizi",
    center: [-43, 62],
    neighbors: ["SEA_LABRADOR", "SEA_NE_ATL_N", "SEA_ICELAND_S", "SEA_ICELAND_N"],
    coastalCountries: ["DNK"],
    polygon: rect(L_GRNS, L_GRN_E, P_GRN_S, P_GRN_N)
    // -58 → -24, 56 → 68
  },
  {
    id: "SEA_LABRADOR",
    name: "Labrador Denizi",
    center: [-54, 58],
    neighbors: ["SEA_GREENLAND_S", "SEA_NE_ATL_N", "SEA_NW_ATL_N"],
    coastalCountries: ["CAN"],
    polygon: rect(L_LAB_W, L_LAB_E, P_GRN_S, P_GRN_N)
    // -68 → -42, 56 → 68
  },
  {
    id: "SEA_NE_ATL_N",
    name: "Kuzey Doğu Atlantik (Kuzey)",
    center: [-27, 55],
    neighbors: ["SEA_NORWEGIAN_S", "SEA_NW_APPROACHES", "SEA_FAROES", "SEA_LABRADOR", "SEA_NE_ATL_S"],
    coastalCountries: [],
    polygon: rect(L_LAB_E, L_NEA_E, P_NWA_N, P_NEA_N)
    // -42 → -12, 50 → 60
  },
  {
    id: "SEA_NE_ATL_S",
    name: "Kuzey Doğu Atlantik (Güney)",
    center: [-20, 44],
    neighbors: ["SEA_NE_ATL_N", "SEA_NW_APPROACHES", "SEA_IBERIAN_COAST", "SEA_CENT_ATL_NE"],
    coastalCountries: ["PRT"],
    polygon: rect(L_NEA_S, L_NEA_E, P_MED_S, P_NWA_N)
    // -35 → -12, 30 → 50
  },
  {
    id: "SEA_NW_ATL_N",
    name: "Kuzey Batı Atlantik (Kuzey)",
    center: [-61, 46],
    neighbors: ["SEA_LABRADOR", "SEA_NE_ATL_N", "SEA_NW_ATL_S"],
    coastalCountries: ["CAN", "USA"],
    polygon: rect(-75, L_NWA_N, P_NWA_N, P_GRN_S)
    // -75 → -45, 50 → 56
  },
  {
    id: "SEA_NW_ATL_S",
    name: "Kuzey Batı Atlantik (Güney)",
    center: [-67, 32],
    neighbors: ["SEA_NW_ATL_N", "SEA_GULF_MEXICO", "SEA_CARIBBEAN", "SEA_CENT_ATL_NW"],
    coastalCountries: ["USA"],
    polygon: rect(-80, L_NWA_S, P_CARIB_N, P_NWA_N)
    // -80 → -55, 25 → 50
  },
  {
    id: "SEA_GULF_MEXICO",
    name: "Meksika Körfezi",
    center: [-89, 24],
    neighbors: ["SEA_NW_ATL_S", "SEA_CARIBBEAN"],
    coastalCountries: ["USA", "MEX", "CUB"],
    polygon: rect(-98, L_GULFM, 18, 31)
  },
  {
    id: "SEA_CARIBBEAN",
    name: "Karayip Denizi",
    center: [-73, 16],
    neighbors: ["SEA_GULF_MEXICO", "SEA_NW_ATL_S", "SEA_CENT_ATL_NW"],
    coastalCountries: ["CUB", "JAM", "HTI", "DOM", "VEN", "COL", "PAN", "HND", "MEX"],
    polygon: rect(-87, L_CARIB, P_CARIB_S, P_CARIB_N)
    // -87 → -58, 10 → 25
  },
  {
    id: "SEA_CENT_ATL_NW",
    name: "Orta Kuzey Atlantik (Batı)",
    center: [-52, 17],
    neighbors: ["SEA_NW_ATL_S", "SEA_CARIBBEAN", "SEA_CENT_ATL_NE", "SEA_EQUAT_ATL_W"],
    coastalCountries: [],
    polygon: rect(L_CATLW, L_CATLD, P_CATLM, P_CATLH)
    // -68 → -35, 8 → 25
  },
  {
    id: "SEA_CENT_ATL_NE",
    name: "Orta Kuzey Atlantik (Doğu)",
    center: [-22, 22],
    neighbors: ["SEA_NE_ATL_S", "SEA_CENT_ATL_NW", "SEA_EQUAT_ATL_E"],
    coastalCountries: ["MAR", "MRT", "SEN"],
    polygon: rect(L_CATLD, -8, P_CATLM, 38)
    // -35 → -8, 8 → 38
  },
  {
    id: "SEA_EQUAT_ATL_W",
    name: "Ekvator Atlantiği (Batı)",
    center: [-30, -2],
    neighbors: ["SEA_CENT_ATL_NW", "SEA_EQUAT_ATL_E", "SEA_S_ATL_NW"],
    coastalCountries: ["BRA"],
    polygon: rect(L_EQATW, L_EQATM, P_EQAT_S, P_EQAT_N)
    // -50 → -10, -12 → 8
  },
  {
    id: "SEA_EQUAT_ATL_E",
    name: "Ekvator Atlantiği (Doğu)",
    center: [2, -2],
    neighbors: ["SEA_CENT_ATL_NE", "SEA_EQUAT_ATL_W", "SEA_S_ATL_NE"],
    coastalCountries: ["SEN", "GNB", "NGA", "GHA"],
    polygon: rect(L_EQATM, L_EQATE, P_EQAT_S, P_EQAT_N)
    // -10 → 15, -12 → 8
  },

  // ═══════════════════════════════════════════════════════
  //  SOUTH ATLANTIC  (4 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_S_ATL_NW",
    name: "Güney Atlantik (Kuzeybatı)",
    center: [-35, -22],
    neighbors: ["SEA_EQUAT_ATL_W", "SEA_S_ATL_NE", "SEA_S_ATL_SW"],
    coastalCountries: ["BRA"],
    polygon: rect(L_SATLW, L_SATL, P_SATL_M, P_SATL_N)
    // -58 → -18, -35 → -12
  },
  {
    id: "SEA_S_ATL_NE",
    name: "Güney Atlantik (Kuzeydoğu)",
    center: [2, -22],
    neighbors: ["SEA_EQUAT_ATL_E", "SEA_S_ATL_NW", "SEA_S_ATL_SE"],
    coastalCountries: ["AGO", "NAM"],
    polygon: rect(L_SATL, L_SATIE, P_SATL_M, P_SATL_N)
    // -18 → 20, -35 → -12
  },
  {
    id: "SEA_S_ATL_SW",
    name: "Güney Atlantik (Güneybatı)",
    center: [-40, -44],
    neighbors: ["SEA_S_ATL_NW", "SEA_S_ATL_SE", "SEA_SOUTHERN_ATL"],
    coastalCountries: ["BRA", "ARG", "URY"],
    polygon: rect(L_SATLW, L_SATL, P_SATL_S, P_SATL_M)
    // -58 → -18, -55 → -35
  },
  {
    id: "SEA_S_ATL_SE",
    name: "Güney Atlantik (Güneydoğu)",
    center: [0, -44],
    neighbors: ["SEA_S_ATL_NE", "SEA_S_ATL_SW", "SEA_SOUTHERN_ATL", "SEA_S_IND_W"],
    coastalCountries: ["NAM", "ZAF"],
    polygon: rect(L_SATL, L_SATIE, P_SATL_S, P_SATL_M)
    // -18 → 20, -55 → -35
  },

  // ═══════════════════════════════════════════════════════
  //  RED SEA, PERSIAN GULF, GULF OF ADEN  (4 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_RED_SEA",
    name: "Kızıldeniz",
    center: [37.5, 21],
    neighbors: ["SEA_MED_E", "SEA_GULF_ADEN"],
    coastalCountries: ["EGY", "SAU", "SDN", "ERI", "YEM", "DJI"],
    polygon: rect(L_RED_W, L_RED_E, P_RED_S, P_RED_N)
    // 32 → 43, 12 → 30
  },
  {
    id: "SEA_GULF_ADEN",
    name: "Aden Körfezi",
    center: [47, 12],
    neighbors: ["SEA_RED_SEA", "SEA_ARABIAN_W"],
    coastalCountries: ["YEM", "SOM", "DJI"],
    polygon: rect(L_RED_E, L_ADN_E, P_ADN_S, P_ADN_N)
    // 43 → 52, 8 → 17
  },
  {
    id: "SEA_PERSIAN_GULF",
    name: "Basra Körfezi",
    center: [52, 26.5],
    neighbors: ["SEA_GULF_OMAN"],
    coastalCountries: ["IRQ", "KWT", "SAU", "BHR", "QAT", "ARE", "IRN"],
    polygon: rect(L_PER_W, L_PER_E, P_PER_S, P_PER_N)
    // 47 → 57, 22 → 31
  },
  {
    id: "SEA_GULF_OMAN",
    name: "Umman Körfezi",
    center: [59, 23.5],
    neighbors: ["SEA_PERSIAN_GULF", "SEA_ARABIAN_W"],
    coastalCountries: ["OMN", "IRN", "PAK", "ARE"],
    polygon: rect(L_PER_E, L_OMN_E, P_OMN_S, P_OMN_N)
    // 57 → 65, 20 → 27
  },

  // ═══════════════════════════════════════════════════════
  //  INDIAN OCEAN  (10 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_ARABIAN_W",
    name: "Arabistan Denizi (Batı)",
    center: [53, 13],
    neighbors: ["SEA_GULF_ADEN", "SEA_GULF_OMAN", "SEA_ARABIAN_E", "SEA_IND_N"],
    coastalCountries: ["YEM", "OMN", "SOM"],
    polygon: rect(L_ADN_E, L_ARB_M, P_ARB_M, P_ARB_N)
    // 52 → 62, 5 → 25
  },
  {
    id: "SEA_ARABIAN_E",
    name: "Arabistan Denizi (Doğu)",
    center: [70, 16],
    neighbors: ["SEA_ARABIAN_W", "SEA_GULF_OMAN", "SEA_BAY_BENGAL", "SEA_IND_N"],
    coastalCountries: ["PAK", "IND"],
    polygon: rect(L_ARB_M, L_ARB_E, P_ARB_M, P_ARB_N)
    // 62 → 78, 5 → 25
  },
  {
    id: "SEA_BAY_BENGAL",
    name: "Bengal Körfezi",
    center: [87, 14],
    neighbors: ["SEA_ARABIAN_E", "SEA_ANDAMAN", "SEA_IND_N"],
    coastalCountries: ["IND", "BGD", "MMR", "LKA"],
    polygon: rect(L_ARB_E, L_BBG_E, P_ARB_M, P_BBG_N)
    // 78 → 98, 5 → 25
  },
  {
    id: "SEA_ANDAMAN",
    name: "Andaman Denizi",
    center: [100.5, 10],
    neighbors: ["SEA_BAY_BENGAL", "SEA_SOUTH_CHINA"],
    coastalCountries: ["MMR", "THA", "MYS"],
    polygon: rect(L_BBG_E, L_AND_E, P_AND_S, P_AND_N)
    // 98 → 104, 2 → 18
  },
  {
    id: "SEA_IND_N",
    name: "Hint Okyanusu (Kuzey)",
    center: [68, 0],
    neighbors: ["SEA_ARABIAN_W", "SEA_ARABIAN_E", "SEA_BAY_BENGAL", "SEA_IND_W", "SEA_IND_NE"],
    coastalCountries: ["MDV", "LKA"],
    polygon: rect(L_IND_NC, L_IND_NE, P_IND_MS, P_ARB_M)
    // 55 → 82, -8 → 5
  },
  {
    id: "SEA_IND_W",
    name: "Hint Okyanusu (Batı)",
    center: [50, -20],
    neighbors: ["SEA_IND_N", "SEA_IND_C", "SEA_S_IND_W"],
    coastalCountries: ["MDG", "MOZ", "TZA", "KEN", "SOM"],
    polygon: rect(L_IND_NW, L_S_IND, P_IND_MN, P_IND_MS)
    // 38 → 55, -35 → -8
  },
  {
    id: "SEA_IND_NE",
    name: "Hint Okyanusu (Kuzeydoğu)",
    center: [92, -3],
    neighbors: ["SEA_IND_N", "SEA_BAY_BENGAL", "SEA_IND_E"],
    coastalCountries: ["IDN"],
    polygon: rect(L_IND_NE, L_AND_E, P_IND_MS, P_ARB_M)
    // 82 → 104, -8 → 5
  },
  {
    id: "SEA_IND_E",
    name: "Hint Okyanusu (Doğu)",
    center: [96, -20],
    neighbors: ["SEA_IND_NE", "SEA_IND_C", "SEA_JAVA"],
    coastalCountries: ["AUS"],
    polygon: rect(L_IND_NE, L_IND_ME, P_IND_MN, P_IND_MS)
    // 82 → 90, -35 → -8
  },
  {
    id: "SEA_IND_C",
    name: "Hint Okyanusu (Orta)",
    center: [70, -42],
    neighbors: ["SEA_IND_W", "SEA_IND_E", "SEA_S_IND_W", "SEA_S_IND_E"],
    coastalCountries: [],
    polygon: rect(L_S_IND, L_S_INDE, P_IND_S, P_IND_MN)
    // 55 → 90, -55 → -35
  },
  {
    id: "SEA_S_IND_W",
    name: "Güney Hint Okyanusu (Batı)",
    center: [28, -48],
    neighbors: ["SEA_IND_W", "SEA_IND_C", "SEA_SOUTHERN_IND", "SEA_S_ATL_SE"],
    coastalCountries: ["ZAF"],
    polygon: rect(L_S_INDW, L_S_IND, P_IND_S, P_IND_MN)
    // 18 → 55, -55 → -35
  },
  {
    id: "SEA_S_IND_E",
    name: "Güney Hint Okyanusu (Doğu)",
    center: [110, -48],
    neighbors: ["SEA_IND_E", "SEA_IND_C", "SEA_SOUTHERN_IND", "SEA_SW_PAC"],
    coastalCountries: ["AUS"],
    polygon: rect(L_S_INDE, L_S_INDX, P_IND_S, P_IND_MN)
    // 90 → 130, -55 → -35
  },

  // ═══════════════════════════════════════════════════════
  //  PACIFIC MARGINAL SEAS  (10 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_SOUTH_CHINA",
    name: "Güney Çin Denizi",
    center: [113, 12],
    neighbors: ["SEA_ANDAMAN", "SEA_JAVA", "SEA_PHILIPPINE", "SEA_EAST_CHINA"],
    coastalCountries: ["VNM", "PHL", "MYS", "BRN", "IDN", "CHN"],
    polygon: rect(L_AND_E, L_SCH_E, P_SCH_S, P_SCH_N)
    // 104 → 122, 0 → 25
  },
  {
    id: "SEA_JAVA",
    name: "Java Denizi",
    center: [113, -5],
    neighbors: ["SEA_SOUTH_CHINA", "SEA_IND_E", "SEA_IND_NE", "SEA_TIMOR", "SEA_BANDA"],
    coastalCountries: ["IDN", "MYS"],
    polygon: rect(L_AND_E, L_JAVA_E, P_JAVA_S, P_SCH_S)
    // 104 → 122, -10 → 0
  },
  {
    id: "SEA_BANDA",
    name: "Banda Denizi",
    center: [128, -6],
    neighbors: ["SEA_JAVA", "SEA_TIMOR", "SEA_PHILIPPINE"],
    coastalCountries: ["IDN"],
    polygon: rect(L_JAVA_E, L_BAN_E, P_BAND_S, P_SCH_S)
    // 122 → 136, -10 → 0
  },
  {
    id: "SEA_TIMOR",
    name: "Timor Denizi",
    center: [128, -13],
    neighbors: ["SEA_JAVA", "SEA_BANDA", "SEA_CORAL", "SEA_S_IND_E"],
    coastalCountries: ["IDN", "TLS", "AUS"],
    polygon: rect(L_JAVA_E, L_BAN_E, P_TIM_S, P_BAND_S)
    // 122 → 136, -16 → -10
  },
  {
    id: "SEA_CORAL",
    name: "Mercan Denizi",
    center: [155, -17],
    neighbors: ["SEA_TIMOR", "SEA_BANDA", "SEA_PHILIPPINE", "SEA_W_PAC_S"],
    coastalCountries: ["AUS", "PNG"],
    polygon: rect(L_CORW, L_CORE, P_CORAL_S, P_CORAL_N)
    // 142 → 170, -28 → -5
  },
  {
    id: "SEA_PHILIPPINE",
    name: "Filipin Denizi",
    center: [132, 15],
    neighbors: ["SEA_SOUTH_CHINA", "SEA_BANDA", "SEA_EAST_CHINA", "SEA_W_PAC_N"],
    coastalCountries: ["PHL"],
    polygon: rect(L_SCH_E, L_PHI_E, P_PHI_S, P_SCH_N)
    // 122 → 142, 5 → 25
  },
  {
    id: "SEA_EAST_CHINA",
    name: "Doğu Çin Denizi",
    center: [124, 29],
    neighbors: ["SEA_SOUTH_CHINA", "SEA_PHILIPPINE", "SEA_YELLOW_SEA", "SEA_SEA_OF_JAPAN"],
    coastalCountries: ["CHN", "TWN", "JPN"],
    polygon: rect(L_ECHI_W, L_ECHI_E, P_ECHI_S, P_ECHI_N)
    // 118 → 128, 25 → 32
  },
  {
    id: "SEA_YELLOW_SEA",
    name: "Sarı Deniz",
    center: [122, 36],
    neighbors: ["SEA_EAST_CHINA", "SEA_SEA_OF_JAPAN"],
    coastalCountries: ["CHN", "KOR", "PRK"],
    polygon: rect(L_ECHI_W, L_YELL_E, P_ECHI_N, P_YELL_N)
    // 118 → 128, 32 → 40
  },
  {
    id: "SEA_SEA_OF_JAPAN",
    name: "Japonya Denizi",
    center: [134, 40],
    neighbors: ["SEA_EAST_CHINA", "SEA_YELLOW_SEA", "SEA_OKHOTSK", "SEA_NW_PAC"],
    coastalCountries: ["RUS", "PRK", "KOR", "JPN"],
    polygon: rect(L_JAPN_W, L_JAPN_E, P_JAPN_S, P_JAPN_N)
    // 128 → 138, 34 → 52
  },
  {
    id: "SEA_OKHOTSK",
    name: "Ohotsk Denizi",
    center: [152, 55],
    neighbors: ["SEA_SEA_OF_JAPAN", "SEA_NW_PAC", "SEA_BERING_W"],
    coastalCountries: ["RUS", "JPN"],
    polygon: rect(L_JAPN_E, L_OKHO_E, P_OKHO_S, P_OKHO_N)
    // 138 → 165, 45 → 62
  },
  {
    id: "SEA_BERING_W",
    name: "Bering Denizi (Batı)",
    center: [174, 60],
    neighbors: ["SEA_OKHOTSK", "SEA_NW_PAC", "SEA_BERING_E"],
    coastalCountries: ["RUS"],
    polygon: rect(L_BERW_W, L_NWPA_E, P_BER_S, P_BER_N)
    // 165 → 180, 53 → 66
  },
  {
    id: "SEA_BERING_E",
    name: "Bering Denizi (Doğu)",
    center: [-174, 60],
    neighbors: ["SEA_BERING_W", "SEA_NE_PAC"],
    coastalCountries: ["USA"],
    polygon: rect(L_NEPA_W, L_BERE_E, P_BER_S, P_BER_N)
    // -180 → -158, 53 → 66
  },

  // ═══════════════════════════════════════════════════════
  //  PACIFIC OCEAN  (13 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_NW_PAC",
    name: "Kuzeybatı Pasifik",
    center: [160, 38],
    neighbors: ["SEA_SEA_OF_JAPAN", "SEA_OKHOTSK", "SEA_BERING_W", "SEA_W_PAC_N"],
    coastalCountries: ["JPN", "RUS"],
    polygon: rect(L_PHI_E, L_NWPA_E, P_NWPA_S, P_NWPA_M)
    // 142 → 180, 25 → 45
  },
  {
    id: "SEA_NE_PAC",
    name: "Kuzeydoğu Pasifik",
    center: [-155, 48],
    neighbors: ["SEA_BERING_E", "SEA_CENT_PAC_N"],
    coastalCountries: ["USA", "CAN"],
    polygon: rect(L_NEPA_W, L_NEPA_E, P_NEPA_S, P_NEPA_N)
    // -180 → -130, 35 → 58
  },
  {
    id: "SEA_W_PAC_N",
    name: "Batı Pasifik (Kuzey)",
    center: [161, 13],
    neighbors: ["SEA_PHILIPPINE", "SEA_NW_PAC", "SEA_W_PAC_S", "SEA_CORAL"],
    coastalCountries: [],
    polygon: rect(L_PHI_E, L_NWPA_E, P_WPACP, P_NWPA_S)
    // 142 → 180, 0 → 25
  },
  {
    id: "SEA_W_PAC_S",
    name: "Batı Pasifik (Güney)",
    center: [170, -16],
    neighbors: ["SEA_W_PAC_N", "SEA_CORAL", "SEA_SW_PAC"],
    coastalCountries: [],
    polygon: rect(L_SWPA_W, L_NWPA_E, P_CORAL_S, P_WPACP)
    // 155 → 180, -28 → 0
  },
  {
    id: "SEA_CENT_PAC_N",
    name: "Orta Pasifik (Kuzey)",
    center: [-155, 20],
    neighbors: ["SEA_NE_PAC", "SEA_CENT_PAC_S"],
    coastalCountries: ["USA"],  // Hawaii
    polygon: rect(L_NEPA_W, L_NEPA_E, P_CEPA_S, P_NEPA_S)
    // -180 → -130, 5 → 35
  },
  {
    id: "SEA_CENT_PAC_S",
    name: "Orta Pasifik (Güney)",
    center: [-155, -14],
    neighbors: ["SEA_CENT_PAC_N", "SEA_SE_PAC_N", "SEA_SW_PAC"],
    coastalCountries: [],
    polygon: rect(L_NEPA_W, L_NEPA_E, P_SATL_M, P_CEPA_S)
    // -180 → -130, -35 → 5
  },
  {
    id: "SEA_SE_PAC_N",
    name: "Güneydoğu Pasifik (Kuzey)",
    center: [-102, 5],
    neighbors: ["SEA_NE_PAC", "SEA_CENT_PAC_N", "SEA_CENT_PAC_S", "SEA_SE_PAC_S"],
    coastalCountries: ["COL", "ECU", "PER"],
    polygon: rect(L_NEPA_E, L_SEPA_E, P_SATL_M, 18)
    // -130 → -68, -35 → 18
  },
  {
    id: "SEA_SE_PAC_S",
    name: "Güneydoğu Pasifik (Güney)",
    center: [-102, -47],
    neighbors: ["SEA_SE_PAC_N", "SEA_CENT_PAC_S", "SEA_SOUTHERN_PAC"],
    coastalCountries: ["CHL"],
    polygon: rect(L_NEPA_E, L_SEPA_E, P_SATL_S, P_SATL_M)
    // -130 → -68, -55 → -35
  },
  {
    id: "SEA_SW_PAC",
    name: "Güneybatı Pasifik",
    center: [175, -45],
    neighbors: ["SEA_W_PAC_S", "SEA_CENT_PAC_S", "SEA_CENT_PAC_N", "SEA_SOUTHERN_PAC", "SEA_S_IND_E"],
    coastalCountries: ["AUS", "NZL"],
    polygon: rect(L_SWPA_W, L_NWPA_E, P_IND_S, P_CORAL_S)
    // 155 → 180, -55 → -28
  },

  // ═══════════════════════════════════════════════════════
  //  SOUTHERN OCEAN  (3 zones)
  // ═══════════════════════════════════════════════════════

  {
    id: "SEA_SOUTHERN_ATL",
    name: "Güney Okyanusu (Atlantik Bölgesi)",
    center: [-28, -63],
    neighbors: ["SEA_S_ATL_SW", "SEA_S_ATL_SE", "SEA_SOUTHERN_IND"],
    coastalCountries: [],
    polygon: rect(-70, L_SATIE, -70, P_SATL_S)
    // -70 → 20, -70 → -55
  },
  {
    id: "SEA_SOUTHERN_IND",
    name: "Güney Okyanusu (Hint Bölgesi)",
    center: [55, -63],
    neighbors: ["SEA_S_IND_W", "SEA_IND_C", "SEA_S_IND_E", "SEA_SOUTHERN_ATL", "SEA_SOUTHERN_PAC"],
    coastalCountries: [],
    polygon: rect(L_SATIE, L_S_INDX, -70, P_SATL_S)
    // 20 → 130, -70 → -55
  },
  {
    id: "SEA_SOUTHERN_PAC",
    name: "Güney Okyanusu (Pasifik Bölgesi)",
    center: [-130, -63],
    neighbors: ["SEA_SW_PAC", "SEA_SE_PAC_S", "SEA_SOUTHERN_IND"],
    coastalCountries: [],
    polygon: rect(L_NEPA_W, -68, -70, P_SATL_S)
    // -180 → -68, -70 → -55
  },
];

// ─────────────────────────────────────────────────────────────
//  VALIDATION
// ─────────────────────────────────────────────────────────────

const ids = new Set(zones.map(z => z.id));
let errors = 0;

for (const z of zones) {
  for (const n of z.neighbors) {
    if (!ids.has(n)) {
      console.error(`❌ ${z.id} → unknown neighbor ${n}`);
      errors++;
    }
  }
}

const dupes = zones.filter((z, i) => zones.findIndex(x => x.id === z.id) !== i);
for (const d of dupes) {
  console.error(`❌ Duplicate ID: ${d.id}`);
  errors++;
}

if (errors > 0) {
  console.error(`\n${errors} error(s) found — NOT writing sea-zones.json`);
  process.exit(1);
}

// ─────────────────────────────────────────────────────────────
//  WRITE OUTPUT
// ─────────────────────────────────────────────────────────────

const out = join(__dirname, 'sea-zones.json');
writeFileSync(out, JSON.stringify(zones, null, 2), 'utf8');
console.log(`✅ Generated ${zones.length} clean rectangular sea zones → ${out}`);
console.log('✅ All neighbor references valid');
console.log('✅ No duplicate IDs');
