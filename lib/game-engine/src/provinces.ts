import provincesData from "../data/provinces.json";
import provinceAreasData from "../data/provinceAreas.json";
import countryPopulationsData from "../data/populations.json";
import provincePopulationsData from "../data/province-populations.json";
import provincePopulationOverridesData from "../data/province-population-overrides.json";
import seaZonesData from "../data/sea-zones.json";
import provinceSeaZonesData from "../data/province-sea-zones.json";
import coastalProvincesData from "../data/coastal-provinces.json";
import coastalOverridesData from "../data/coastal-provinces-overrides.json";
import portAllowedProvincesData from "../data/port-allowed-provinces.json";

export interface ProvinceStatic {
  id: string;
  name: string;
  nameLocal: string | null;
  country: string;
  countryIso3: string;
  neighbors: string[];
}

// ── Sea Zones ─────────────────────────────────────────────────────────────────

export interface SeaZone {
  id: string;
  /** Turkish display name */
  name: string;
  /** [longitude, latitude] center for rendering the fleet token */
  center: [number, number];
  /** Adjacent sea zone IDs */
  neighbors: string[];
  /** ISO3 country codes with a coast on this sea zone */
  coastalCountries: string[];
  /**
   * Approximate boundary polygon as [longitude, latitude] pairs.
   * Used to draw visible sea zone borders on the map canvas.
   */
  polygon?: [number, number][];
}

const RAW_SEA_ZONES = seaZonesData as SeaZone[];
const REMOVED_BLACK_SEA_ZONE_ID = "SEA_BLACK_NE";
const BLACK_SEA_ZONE_REMAP: Record<string, string> = {
  [REMOVED_BLACK_SEA_ZONE_ID]: "SEA_BLACK_SE",
};
const BLACK_SEA_NAMES: Record<string, string> = {
  SEA_BLACK_NW: "Karadeniz 01",
  SEA_BLACK_N: "Karadeniz 02",
  SEA_BLACK_SW: "Karadeniz 03",
  SEA_BLACK_S: "Karadeniz 04",
  SEA_BLACK_SE: "Karadeniz 05",
};
// Shared visual/navigation anchors for sea zones whose labels were moved into
// open water. Keeping these in the engine makes fleet tokens, route endpoints,
// ocean click targets, and labels resolve to the same geographic position.
const SEA_ZONE_DISPLAY_CENTERS: Record<string, [number, number]> = {
  SEA_RED_SEA: [38.2, 21],
  SEA_GIBRALTAR: [-5.5, 35.94],
  SEA_MED_W_N: [2, 40.65],
  SEA_LIGURIAN: [8.5, 43.35],
  SEA_BOSPHORUS: [29.07, 41.10],
  SEA_MESSINA: [15.64, 38.12],
  SEA_SUEZ: [32.52, 30.62],
  SEA_GULF_SUEZ: [33.05, 28.7],
  SEA_GULF_AQABA: [34.68, 28.7],
  SEA_BLACK_NW: [30.65, 45.65],
  SEA_BLACK_SE: [39.3, 42.9],
};
// Merge the removed north-eastern basin into the eastern Black Sea zone so
// there is no unlabeled/unroutable gap after Karadeniz 03 is removed.
const EASTERN_BLACK_SEA_MERGED_POLYGON: [number, number][] = [
  [38, 47], [42, 47], [42, 41], [38, 41],
  [38.8, 41.9], [37.4, 42.7], [38.9, 43.4],
  [37.4, 45.3], [38.9, 46.1],
];

export const SEA_ZONES: SeaZone[] = RAW_SEA_ZONES
  .filter((zone) => zone.id !== REMOVED_BLACK_SEA_ZONE_ID)
  .map((zone) => {
    const isMergedEasternZone = zone.id === "SEA_BLACK_SE";
    const remappedNeighbors = isMergedEasternZone
      ? ["SEA_BLACK_N", "SEA_BLACK_S", "SEA_AZOV"]
      : zone.neighbors
        .map((neighborId) => BLACK_SEA_ZONE_REMAP[neighborId] ?? neighborId)
        .filter((neighborId, index, all) =>
          neighborId !== zone.id && all.indexOf(neighborId) === index,
        );
    return {
      ...zone,
      center: SEA_ZONE_DISPLAY_CENTERS[zone.id] ?? zone.center,
      ...(BLACK_SEA_NAMES[zone.id] ? { name: BLACK_SEA_NAMES[zone.id] } : {}),
      neighbors: remappedNeighbors,
      ...(isMergedEasternZone
        ? {
            coastalCountries: ["TUR", "GEO", "RUS", "UKR"],
            polygon: EASTERN_BLACK_SEA_MERGED_POLYGON,
          }
        : {}),
    };
  });

/**
 * Pre-computed mapping: province ID → nearest sea zone ID.
 * Used to route naval fleets from/to land harbors via the geographically
 * closest sea zone instead of an arbitrary country-level coastal zone.
 * Generated from province centroids × sea zone centers.
 */
/**
 * A few small/island countries are absent from the generated province → sea
 * lookup because their source coast metadata has no matching country record.
 * Keep these corrections in the shared engine layer so naval movement works
 * identically in single-player and multiplayer.
 */
const PROVINCE_SEA_ZONE_OVERRIDES: Record<string, string> = {
  // Singapore sits at the eastern end of the Malacca/South China route.
  "SGP-0": "SEA_SOUTH_CHINA",
  "SGP-1": "SEA_SOUTH_CHINA",
  "SGP-2": "SEA_SOUTH_CHINA",
  "SGP-3": "SEA_SOUTH_CHINA",
  "SGP-4": "SEA_SOUTH_CHINA",
  // Maldives are represented by atoll-level records; the generated map has
  // no country-level sea-zone entry for them.
  ...Object.fromEntries(
    (provincesData as ProvinceStatic[])
      .filter((province) => province.countryIso3 === "MDV")
      .map((province) => [province.id, "SEA_IND_N"]),
  ),
  // Jordan's only coast is Aqaba.
  "JOR-0": "SEA_GULF_AQABA",
  // Costa Rica's Caribbean and Pacific coasts.
  "CRI-2": "SEA_CARIBBEAN", // Limón
  "CRI-3": "SEA_SE_PAC_NE",  // Puntarenas
  "CRI-6": "SEA_SE_PAC_NE",  // Guanacaste
  // Panama's Caribbean and Pacific coasts.
  "PAN-0": "SEA_SE_PAC_NE", // Chiriquí
  "PAN-1": "SEA_SE_PAC_NE", // Coclé
  "PAN-2": "SEA_CARIBBEAN", // Colón
  "PAN-4": "SEA_SE_PAC_NE", // Los Santos
  "PAN-5": "SEA_SE_PAC_NE", // Panama
  "PAN-6": "SEA_SE_PAC_NE", // Veraguas
  "PAN-7": "SEA_SE_PAC_NE", // Darién
  "PAN-3": "SEA_CARIBBEAN", // Herrera
  "PAN-8": "SEA_CARIBBEAN", // Kuna Yala
  "PAN-9": "SEA_CARIBBEAN", // Bocas del Toro
  "PAN-10": "SEA_CARIBBEAN", // Ngöbe Buglé
  "PAN-11": "SEA_CARIBBEAN", // Emberá
  // Guatemala's Caribbean and Pacific coasts.
  "GTM-16": "SEA_CARIBBEAN", // Izabal
  "GTM-5": "SEA_SE_PAC_NE", // San Marcos
  "GTM-4": "SEA_SE_PAC_NE", // Retalhuleu
  "GTM-10": "SEA_SE_PAC_NE", // Suchitepéquez
  "GTM-8": "SEA_SE_PAC_NE", // Escuintla
  "GTM-15": "SEA_SE_PAC_NE", // Santa Rosa
  "GTM-19": "SEA_SE_PAC_NE", // Jutiapa
  // Honduras's Caribbean and Pacific coasts.
  "HND-9": "SEA_CARIBBEAN", // Cortés
  "HND-0": "SEA_CARIBBEAN", // Atlántida
  "HND-1": "SEA_CARIBBEAN", // Colón
  "HND-3": "SEA_CARIBBEAN", // Gracias a Dios
  "HND-4": "SEA_CARIBBEAN", // Islas de la Bahía
  "HND-16": "SEA_SE_PAC_NE", // Choluteca
  "HND-7": "SEA_SE_PAC_NE", // Valle
  // Nicaragua's Caribbean and Pacific coasts.
  "NIC-6": "SEA_CARIBBEAN", // Costa Caribe Norte / Atlántico Norte
  "NIC-2": "SEA_CARIBBEAN", // Costa Caribe Sur / Atlántico Sur
  "NIC-1": "SEA_CARIBBEAN", // Rio San Juan
  "NIC-10": "SEA_SE_PAC_NE", // Chinandega
  "NIC-7": "SEA_SE_PAC_NE", // León
  "NIC-8": "SEA_SE_PAC_NE", // Managua
  "NIC-3": "SEA_SE_PAC_NE", // Carazo
  "NIC-0": "SEA_SE_PAC_NE", // Rivas
  // El Salvador's Pacific coast.
  "SLV-0": "SEA_SE_PAC_NE", // Ahuachapán
  "SLV-5": "SEA_SE_PAC_NE", // Sonsonate
  "SLV-3": "SEA_SE_PAC_NE", // La Libertad
  "SLV-4": "SEA_SE_PAC_NE", // La Paz
  "SLV-10": "SEA_SE_PAC_NE", // San Vicente
  "SLV-11": "SEA_SE_PAC_NE", // Usulután
  "SLV-9": "SEA_SE_PAC_NE", // San Miguel
  "SLV-7": "SEA_SE_PAC_NE", // La Unión
  // Belize's Caribbean coast.
  "BLZ-0": "SEA_CARIBBEAN", // Belize
  "BLZ-2": "SEA_CARIBBEAN", // Corozal
  "BLZ-4": "SEA_CARIBBEAN", // Stann Creek
  "BLZ-5": "SEA_CARIBBEAN", // Toledo
  // Colombia's Caribbean and Pacific coasts.
  "COL-6": "SEA_GULF_VENEZUELA", // La Guajira
  "COL-24": "SEA_GULF_VENEZUELA", // Magdalena
  "COL-20": "SEA_GULF_VENEZUELA", // Atlántico
  "COL-21": "SEA_GULF_VENEZUELA", // Bolívar
  "COL-25": "SEA_GULF_VENEZUELA", // Sucre
  "COL-4": "SEA_GULF_VENEZUELA", // Córdoba
  "COL-2": "SEA_GULF_VENEZUELA", // Antioquia
  "COL-23": "SEA_GULF_VENEZUELA", // Chocó (Caribbean)
  "COL-19": "SEA_SE_PAC_NE", // Valle del Cauca
  "COL-15": "SEA_SE_PAC_NE", // Cauca
  "COL-17": "SEA_SE_PAC_NE", // Nariño
  // Venezuela's requested coastal states.
  "VEN-7": "SEA_GULF_VENEZUELA", // Zulia
  "VEN-1": "SEA_GULF_VENEZUELA", // Falcón
  "VEN-9": "SEA_CARIBBEAN", // Carabobo
  "VEN-16": "SEA_CARIBBEAN", // Aragua
  "VEN-17": "SEA_CARIBBEAN", // La Guaira / Vargas
  "VEN-22": "SEA_CARIBBEAN", // Miranda
  "VEN-15": "SEA_CARIBBEAN", // Anzoátegui
  "VEN-24": "SEA_CARIBBEAN", // Sucre
  "VEN-21": "SEA_CARIBBEAN", // Monagas
  "VEN-25": "SEA_CARIBBEAN", // Delta Amacuro
  "VEN-23": "SEA_CARIBBEAN", // Nueva Esparta
  // Guyana's requested northern coastal regions.
  "GUY-4": "SEA_CENT_ATL_NW_S", // Barima-Waini
  "GUY-5": "SEA_CENT_ATL_NW_S", // Pomeroon-Supenaam
  "GUY-8": "SEA_CENT_ATL_NW_S", // Essequibo Islands-West Demerara
  "GUY-7": "SEA_CENT_ATL_NW_S", // Demerara-Mahaica
  "GUY-0": "SEA_CENT_ATL_NW_S", // Mahaica-Berbice
  "GUY-6": "SEA_CENT_ATL_NW_S", // East Berbice-Corentyne
  "GUY-9": "SEA_CENT_ATL_NW_S", // Cuyuni-Mazaruni
  // Suriname's requested northern coastal districts.
  "SUR-0": "SEA_CENT_ATL_NW_S", // Nickerie
  "SUR-6": "SEA_CENT_ATL_NW_S", // Coronie
  "SUR-8": "SEA_CENT_ATL_NW_S", // Saramacca
  "SUR-7": "SEA_CENT_ATL_NW_S", // Paramaribo
  "SUR-9": "SEA_CENT_ATL_NW_S", // Wanica
  "SUR-5": "SEA_CENT_ATL_NW_S", // Commewijne
  "SUR-2": "SEA_CENT_ATL_NW_S", // Marowijne
  // French Guiana's northern Atlantic coast.
  "FRA-1": "SEA_CENT_ATL_NW_S", // Guyane française
  // Antarctica's southern Atlantic coast.
  "ATA-0": "SEA_SOUTHERN_ATL_W", // Antarctica
  "ATA-1": "SEA_SOUTHERN_ATL_W", // Antarctica auxiliary record
  // French Southern and Antarctic Lands: the island groups span three
  // southern Indian Ocean sea zones.
  "ATF-0": "SEA_IND_CW", // Kerguelen
  "ATF-1": "SEA_IND_CW", // Crozet
  "ATF-2": "SEA_IND_CE", // Saint-Paul and Amsterdam
  "ATF-3": "SEA_IND_W", // Éparses islands
  // Egypt's requested Mediterranean, canal, Gulf, Red Sea, and Sinai coasts.
  "EGY-13": "SEA_MED_FE_S", // Alexandria
  "EGY-11": "SEA_MED_FE_S", // Beheira
  "EGY-17": "SEA_MED_FE_S", // Kafr El-Sheikh
  "EGY-7": "SEA_MED_FE_S", // Dakahlia
  "EGY-9": "SEA_MED_FE_S", // Damietta
  "EGY-8": "SEA_MED_FE_S", // Port Said
  "EGY-5": "SEA_SUEZ", // Ash Sharqiyah
  "EGY-25": "SEA_MED_FE_S", // North Sinai
  "EGY-24": "SEA_GULF_AQABA", // South Sinai
  "EGY-6": "SEA_GULF_SUEZ", // Suez
  "EGY-1": "SEA_SUEZ", // Ismailia
  "EGY-23": "SEA_RED_SEA", // Red Sea
  "EGY-10": "SEA_MED_FE_S", // Matruh
  // South Africa's requested coastal provinces.
  "ZAF-0": "SEA_S_ATL_SE", // Northern Cape
  "ZAF-1": "SEA_S_ATL_SE", // Western Cape
  "ZAF-8": "SEA_S_ATL_SE", // Eastern Cape
  "ZAF-7": "SEA_MOZAMBIQUE", // KwaZulu-Natal
  // Morocco's requested Mediterranean and Atlantic regions.
  "MAR-0": "SEA_GIBRALTAR", // Tanger-Tetouan
  "MAR-2": "SEA_ALBORAN", // Al Hoceima
  "MAR-9": "SEA_ALBORAN", // L'Oriental
  "MAR-3": "SEA_CENT_ATL_NE", // Gharb / Rabat-Sale-Kenitra
  "MAR-6": "SEA_CENT_ATL_NE", // Rabat-Sale-Kenitra
  "MAR-4": "SEA_CENT_ATL_NE", // Chaouia / Casablanca-Settat
  "MAR-5": "SEA_CENT_ATL_NE", // Grand Casablanca
  "MAR-11": "SEA_CENT_ATL_NE", // Marrakech-Safi
  "MAR-12": "SEA_CENT_ATL_NE", // Safi / Doukkala-Abda
  "MAR-10": "SEA_CENT_ATL_NE", // Souss-Massa
  "MAR-14": "SEA_CENT_ATL_NE", // Guelmim-Oued Noun
  "MAR-13": "SEA_CENT_ATL_NE", // Laayoune-Sakia El Hamra
  "MAR-15": "SEA_CENT_ATL_NE", // Dakhla-Oued Ed-Dahab
  // Western Sahara's Atlantic coast.
  "SAH-0": "SEA_CENT_ATL_NE",
  // Gambia's Atlantic coast: Banjul and the West Coast record.
  "GMB-2": "SEA_EQUAT_ATL_E", // Banjul
  "GMB-4": "SEA_EQUAT_ATL_E", // West Coast / Kanifing proxy
  // Algeria's requested Mediterranean wilayas.
  "DZA-9": "SEA_MED_W_S", // El Tarf
  "DZA-8": "SEA_MED_W_S", // Annaba
  "DZA-11": "SEA_MED_W_S", // Skikda
  "DZA-10": "SEA_MED_W_S", // Jijel
  "DZA-32": "SEA_MED_W_S", // Bejaia
  "DZA-21": "SEA_ALGERIAN_N", // Tizi Ouzou
  "DZA-20": "SEA_ALGERIAN_N", // Boumerdes
  "DZA-19": "SEA_ALGERIAN_N", // Algiers
  "DZA-22": "SEA_ALGERIAN_N", // Tipaza
  "DZA-24": "SEA_ALGERIAN_N", // Chlef
  "DZA-26": "SEA_ALBORAN", // Mostaganem
  "DZA-2": "SEA_ALBORAN", // Oran
  "DZA-1": "SEA_ALBORAN", // Aïn Temouchent
  "DZA-4": "SEA_ALBORAN", // Tlemcen
  // Tunisia's requested coastal governorates.
  "TUN-20": "SEA_MED_C_S", // Médenine
  "TUN-10": "SEA_MED_C_S", // Gabès
  "TUN-13": "SEA_MED_C_S", // Sfax
  "TUN-15": "SEA_MED_C_S", // Mahdia
  "TUN-16": "SEA_MED_C_S", // Monastir
  "TUN-18": "SEA_MED_C_S", // Sousse
  "TUN-6": "SEA_MED_C_S", // Nabeul
  "TUN-3": "SEA_MED_C_S", // Ben Arous
  "TUN-7": "SEA_MED_C_S", // Tunis
  "TUN-1": "SEA_MED_C_S", // Ariana / Greater Tunis proxy
  "TUN-4": "SEA_MED_C_S", // Bizerte
  "TUN-2": "SEA_MED_C_S", // Béja
  "TUN-5": "SEA_MED_C_S", // Jendouba
  // Libya's requested coastal cities and regions.
  "LBY-10": "SEA_MED_C_S", // Nuqat al Khams
  "LBY-11": "SEA_MED_C_S", // Zawiya
  "LBY-13": "SEA_MED_C_S", // Tripoli / Tajura proxy
  "LBY-3": "SEA_MED_C_S", // Al Marqab
  "LBY-7": "SEA_GULF_SIRTE", // Misrata
  "LBY-18": "SEA_GULF_SIRTE", // Sirte
  "LBY-16": "SEA_MED_EC_S", // Ajdabiya
  "LBY-17": "SEA_GULF_SIRTE", // Benghazi
  "LBY-14": "SEA_MED_EC_S", // Al Marj
  "LBY-15": "SEA_MED_EC_S", // Jabal al Akhdar
  "LBY-19": "SEA_MED_EC_S", // Derna / Al Qubbah proxy
  "LBY-20": "SEA_MED_EC_S", // Tobruk / Al Butnan
  // Nigeria's requested coastal states.
  "NGA-10": "SEA_GULF_GUINEA", // Lagos
  "NGA-12": "SEA_GULF_GUINEA", // Ogun
  "NGA-13": "SEA_GULF_GUINEA", // Ondo
  "NGA-20": "SEA_GULF_GUINEA", // Delta
  "NGA-5": "SEA_GULF_GUINEA", // Bayelsa
  "NGA-4": "SEA_GULF_GUINEA", // Rivers
  "NGA-2": "SEA_GULF_GUINEA", // Akwa Ibom
  "NGA-7": "SEA_GULF_GUINEA", // Cross River
  // Kenya's requested coastal counties are represented by the legacy
  // aggregate Coast record.
  "KEN-0": "SEA_IND_W", // Mombasa, Kwale, Kilifi, Tana River, Lamu proxy
  // Tanzania's requested mainland coast and Zanzibar/Pemba islands.
  "TZA-25": "SEA_MOZAMBIQUE", // Tanga
  "TZA-12": "SEA_MOZAMBIQUE", // Pwani
  "TZA-8": "SEA_MOZAMBIQUE", // Dar es Salaam
  "TZA-17": "SEA_MOZAMBIQUE", // Lindi
  "TZA-18": "SEA_MOZAMBIQUE", // Mtwara
  "TZA-10": "SEA_MOZAMBIQUE", // North Pemba
  "TZA-11": "SEA_MOZAMBIQUE", // South Pemba
  "TZA-2": "SEA_MOZAMBIQUE", // South/Central Zanzibar
  "TZA-13": "SEA_MOZAMBIQUE", // North Unguja
  "TZA-14": "SEA_MOZAMBIQUE", // West Zanzibar
  // Angola's requested Atlantic provinces.
  "COD-4": "SEA_S_ATL_NE", // Bas-Congo / Kongo Central
  "COD-5": "SEA_S_ATL_NE", // Kinshasa City / lower Congo coast proxy
  "AGO-9": "SEA_S_ATL_NE", // Cabinda
  "AGO-8": "SEA_S_ATL_NE", // Zaire
  "AGO-3": "SEA_S_ATL_NE", // Bengo
  "AGO-6": "SEA_S_ATL_NE", // Luanda
  "AGO-5": "SEA_S_ATL_NE", // Cuanza Sul
  "AGO-11": "SEA_S_ATL_NE", // Benguela
  "AGO-17": "SEA_S_ATL_NE", // Namibe
  // Mozambique's requested coastal provinces.
  "MOZ-9": "SEA_MOZAMBIQUE", // Maputo
  "MOZ-10": "SEA_MOZAMBIQUE", // Maputo legacy companion record
  "MOZ-5": "SEA_MOZAMBIQUE", // Gaza
  "MOZ-8": "SEA_MOZAMBIQUE", // Inhambane
  "MOZ-6": "SEA_MOZAMBIQUE", // Sofala
  "MOZ-7": "SEA_MOZAMBIQUE", // Zambezia
  // Somaliland's combined coastal map record.
  "SOL-0": "SEA_GULF_ADEN",
  // France's overseas island departments.
  "FRA-0": "SEA_CARIBBEAN", // Martinique
  "FRA-2": "SEA_MOZAMBIQUE", // La Réunion
  "FRA-3": "SEA_MOZAMBIQUE", // Mayotte
  "FRA-4": "SEA_CARIBBEAN", // Guadeloupe
  "MOZ-4": "SEA_MOZAMBIQUE", // Nampula
  "MOZ-2": "SEA_MOZAMBIQUE", // Cabo Delgado
  // Brazil's Atlantic coast.
  "BRA-26": "SEA_EQUAT_ATL_W", // Amapá
  "BRA-6": "SEA_EQUAT_ATL_W", // Pará
  "BRA-5": "SEA_EQUAT_ATL_W", // Maranhão
  "BRA-17": "SEA_EQUAT_ATL_W", // Piauí
  "BRA-16": "SEA_EQUAT_ATL_W", // Ceará
  "BRA-23": "SEA_EQUAT_ATL_W", // Rio Grande do Norte
  "BRA-21": "SEA_EQUAT_ATL_W", // Paraíba
  "BRA-2": "SEA_EQUAT_ATL_W", // Pernambuco
  "BRA-18": "SEA_EQUAT_ATL_W", // Alagoas
  "BRA-24": "SEA_EQUAT_ATL_W", // Sergipe
  "BRA-19": "SEA_S_ATL_NW", // Bahia
  "BRA-20": "SEA_S_ATL_NW", // Espírito Santo
  "BRA-22": "SEA_S_ATL_NW", // Rio de Janeiro
  "BRA-1": "SEA_S_ATL_NW", // São Paulo
  "BRA-14": "SEA_S_ATL_NW", // Paraná
  "BRA-15": "SEA_S_ATL_NW", // Santa Catarina
  "BRA-13": "SEA_S_ATL_SW", // Rio Grande do Sul
};

/**
 * The generated sea-zone metadata does not list most small island countries
 * and overseas territories. Keep a shared country → sea-zone fallback so
 * harbour construction and naval recruitment do not report "no coast" for
 * islands whose province geometry is already coastal.
 */
const ISLAND_COUNTRY_SEA_ZONE_OVERRIDES: Record<string, string> = {
  // Caribbean Sea and nearby island administrations
  ABW: "SEA_CARIBBEAN", AIA: "SEA_CARIBBEAN", ATG: "SEA_CARIBBEAN",
  BLM: "SEA_CARIBBEAN", BRB: "SEA_CARIBBEAN", CUW: "SEA_CARIBBEAN",
  CYM: "SEA_CARIBBEAN", DMA: "SEA_CARIBBEAN", GRD: "SEA_CARIBBEAN",
  KNA: "SEA_CARIBBEAN", LCA: "SEA_CARIBBEAN", MAF: "SEA_CARIBBEAN",
  MSR: "SEA_CARIBBEAN", PRI: "SEA_CARIBBEAN", SXM: "SEA_CARIBBEAN",
  TCA: "SEA_CARIBBEAN", TTO: "SEA_CARIBBEAN", VCT: "SEA_CARIBBEAN",
  VGB: "SEA_CARIBBEAN", VIR: "SEA_CARIBBEAN",
  // North/South Atlantic islands
  BMU: "SEA_CENT_ATL_NW_N", FLK: "SEA_S_ATL_SW",
  SHN: "SEA_S_ATL_NW", SPM: "SEA_NW_ATL_N",
  // Indian Ocean islands and territories
  COM: "SEA_IND_W", HMD: "SEA_IND_E", IOA: "SEA_IND_E",
  IOT: "SEA_IND_E",
  ATC: "SEA_CORAL",
  // Pacific island countries and territories
  ASM: "SEA_CENT_PAC_SW", CLP: "SEA_CENT_PAC_NE",
  COK: "SEA_CENT_PAC_SW", FJI: "SEA_SW_PAC",
  FSM: "SEA_W_PAC_NW", GUM: "SEA_W_PAC_NW",
  KIR: "SEA_CENT_PAC_NW", MHL: "SEA_CENT_PAC_NW",
  MNP: "SEA_W_PAC_NW", NIU: "SEA_CENT_PAC_SW",
  NFK: "SEA_CORAL", NRU: "SEA_CENT_PAC_SW",
  PCN: "SEA_CENT_PAC_SW", PLW: "SEA_PHILIPPINE",
  PYF: "SEA_CENT_PAC_SW", SLB: "SEA_SOLOMON",
  STP: "SEA_GULF_GUINEA", TON: "SEA_SW_PAC", TUV: "SEA_CENT_PAC_SW",
  UMI: "SEA_CENT_PAC_SW", VUT: "SEA_SW_PAC",
  WLF: "SEA_CENT_PAC_SW", WSM: "SEA_CENT_PAC_SW",
};

export const PROVINCE_SEA_ZONES: Record<string, string> = Object.fromEntries(
  Object.entries({
    ...(provinceSeaZonesData as Record<string, string>),
    ...PROVINCE_SEA_ZONE_OVERRIDES,
  }).map(([provinceId, seaZoneId]) => [
    provinceId,
    BLACK_SEA_ZONE_REMAP[seaZoneId] ?? seaZoneId,
  ]),
);

export const SEA_ZONES_BY_ID: Map<string, SeaZone> = new Map(
  SEA_ZONES.map((sz) => [sz.id, sz]),
);

/** Returns true for IDs that belong to a sea zone (not a land province). */
export function isSeaZone(id: string): boolean {
  return id.startsWith("SEA_");
}

/** Returns the sea zones that border the given country. */
export function getCoastalSeaZones(countryIso3: string): SeaZone[] {
  // Cyprus is represented by a small island split between CYP/CYN province
  // records, while the generated sea-zone country list predates those codes.
  // Both playable Cyprus countries border the Eastern Levant sea zone.
  const cyprusSeaZone = countryIso3 === "CYP" || countryIso3 === "CYN"
    ? "SEA_MED_FE_S"
    : null;
  // The Maldives are not listed in the generated sea-zone country metadata.
  // Use the northern Indian Ocean zone for their atoll provinces.
  const maldivesSeaZone = countryIso3 === "MDV"
    ? "SEA_IND_N"
    : null;
  const singaporeSeaZone = countryIso3 === "SGP"
    ? "SEA_SOUTH_CHINA"
    : null;
  const jordanSeaZone = countryIso3 === "JOR"
    ? "SEA_GULF_AQABA"
    : null;
  const costaRicaSeaZones = countryIso3 === "CRI"
    ? new Set(["SEA_CARIBBEAN", "SEA_SE_PAC_NE"])
    : null;
  const guatemalaSeaZones = countryIso3 === "GTM"
    ? new Set(["SEA_CARIBBEAN", "SEA_SE_PAC_NE"])
    : null;
  const hondurasSeaZones = countryIso3 === "HND"
    ? new Set(["SEA_CARIBBEAN", "SEA_SE_PAC_NE"])
    : null;
  const nicaraguaSeaZones = countryIso3 === "NIC"
    ? new Set(["SEA_CARIBBEAN", "SEA_SE_PAC_NE"])
    : null;
  const elSalvadorSeaZones = countryIso3 === "SLV"
    ? new Set(["SEA_SE_PAC_NE"])
    : null;
  const belizeSeaZones = countryIso3 === "BLZ"
    ? new Set(["SEA_CARIBBEAN"])
    : null;
  const guyanaSeaZone = countryIso3 === "GUY"
    ? "SEA_CENT_ATL_NW_S"
    : null;
  const surinameSeaZone = countryIso3 === "SUR"
    ? "SEA_CENT_ATL_NW_S"
    : null;
  const frenchGuianaSeaZone = countryIso3 === "FRA"
    ? "SEA_CENT_ATL_NW_S"
    : null;
  const frenchOverseasSeaZones = countryIso3 === "FRA"
    ? new Set(["SEA_CARIBBEAN", "SEA_MOZAMBIQUE"])
    : null;
  const antarcticaSeaZone = countryIso3 === "ATA"
    ? "SEA_SOUTHERN_ATL_W"
    : null;
  const frenchSouthernLandsSeaZones = countryIso3 === "ATF"
    ? new Set(["SEA_IND_W", "SEA_IND_CW", "SEA_IND_CE"])
    : null;
  const westernSaharaSeaZone = countryIso3 === "SAH"
    ? "SEA_CENT_ATL_NE"
    : null;
  const gambiaSeaZone = countryIso3 === "GMB"
    ? "SEA_EQUAT_ATL_E"
    : null;
  const somalilandSeaZone = countryIso3 === "SOL"
    ? "SEA_GULF_ADEN"
    : null;
  const democraticCongoSeaZone = countryIso3 === "COD"
    ? "SEA_S_ATL_NE"
    : null;
  const islandSeaZone = ISLAND_COUNTRY_SEA_ZONE_OVERRIDES[countryIso3] ?? null;
  // Country data uses ISO3 `ARE` for the United Arab Emirates, while older
  // generated sea-zone data used the alternate `UAE` code. Accept both until
  // all generated data is refreshed.
  const seaZoneCountryCode = countryIso3 === "ARE" ? "UAE" : countryIso3;
  return SEA_ZONES.filter((sz) =>
    sz.coastalCountries.includes(seaZoneCountryCode) ||
    sz.id === cyprusSeaZone ||
    sz.id === maldivesSeaZone ||
    sz.id === singaporeSeaZone ||
    sz.id === jordanSeaZone ||
    costaRicaSeaZones?.has(sz.id) ||
    guatemalaSeaZones?.has(sz.id) ||
    hondurasSeaZones?.has(sz.id) ||
    nicaraguaSeaZones?.has(sz.id) ||
    elSalvadorSeaZones?.has(sz.id) ||
    belizeSeaZones?.has(sz.id) ||
    sz.id === guyanaSeaZone ||
    sz.id === surinameSeaZone ||
    sz.id === frenchGuianaSeaZone ||
    frenchOverseasSeaZones?.has(sz.id) ||
    sz.id === antarcticaSeaZone ||
    frenchSouthernLandsSeaZones?.has(sz.id) ||
    sz.id === westernSaharaSeaZone ||
    sz.id === gambiaSeaZone ||
    sz.id === somalilandSeaZone ||
    sz.id === democraticCongoSeaZone ||
    sz.id === islandSeaZone,
  );
}

/**
 * Returns sea zones accessible from a specific province.
 * Uses the province's country to find relevant sea zones.
 */
export function getSeaZonesForProvince(provinceId: string): SeaZone[] {
  const province = PROVINCES_BY_ID.get(provinceId);
  if (!province) return [];
  return getCoastalSeaZones(province.countryIso3);
}

/**
 * Pre-computed set of provinces that directly border the ocean.
 * Generated from TopoJSON arc analysis: a province with at least one arc
 * not shared with any land neighbor has an ocean-facing boundary.
 * Manual corrections are applied from coastal-provinces-overrides.json.
 */
const _overrides = coastalOverridesData as { add: string[]; remove: string[] };
// The public admin-1 geometry contains these provinces, but the original
// engine export omitted them. Keep the IDs and neighbour graph identical to
// the geometry data so map picking, province ownership and both game modes
// operate on the same complete province set.
const GEODATA_ONLY_PROVINCES: ProvinceStatic[] = [
  { id: "EGY-0", name: "Al Gharbiyah", nameLocal: null, country: "Egypt", countryIso3: "EGY", neighbors: ["EGY-11", "EGY-4", "EGY-17", "EGY-2"] },
  { id: "EGY-13", name: "Al Iskandariyah", nameLocal: null, country: "Egypt", countryIso3: "EGY", neighbors: ["EGY-11", "EGY-10"] },
  { id: "EGY-16", name: "Bani Suwayf", nameLocal: null, country: "Egypt", countryIso3: "EGY", neighbors: ["EGY-12", "EGY-14", "EGY-15"] },
  { id: "EGY-4", name: "Al Qalyubiyah", nameLocal: null, country: "Egypt", countryIso3: "EGY", neighbors: ["EGY-3", "EGY-14", "EGY-0", "EGY-2"] },
  { id: "EGY-8", name: "Bur Sa`id", nameLocal: null, country: "Egypt", countryIso3: "EGY", neighbors: ["EGY-1"] },
  { id: "EGY-9", name: "Dumyat", nameLocal: null, country: "Egypt", countryIso3: "EGY", neighbors: [] },
  { id: "JOR-6", name: "Ajlun", nameLocal: null, country: "Jordan", countryIso3: "JOR", neighbors: ["JOR-5", "JOR-7", "JOR-8"] },
  { id: "JOR-7", name: "Jarash", nameLocal: null, country: "Jordan", countryIso3: "JOR", neighbors: ["JOR-1", "JOR-5", "JOR-6", "JOR-8", "JOR-11"] },
  { id: "SYR-11", name: "Quneitra", nameLocal: null, country: "Syria", countryIso3: "SYR", neighbors: ["SYR-14", "SYR-10", "SYR-12"] },
  { id: "SYR-14", name: "UNDOF", nameLocal: null, country: "Syria", countryIso3: "SYR", neighbors: ["ISR-3", "SYR-10", "SYR-11", "SYR-12", "JOR-5", "LBN-0", "LBN-4"] },
];
const ALL_DATA_PROVINCES = [
  ...(provincesData as ProvinceStatic[])
    .map((province) =>
      province.id === "CYN-0"
        ? {
            ...province,
            name: "Lefkoşa",
            nameLocal: "Lefkoşa",
          }
        : province.id === "ESB-0"
          ? {
              ...province,
              country: "United Kingdom",
              countryIso3: "GBR",
            }
          : province.id === "WSB-0"
            ? {
                ...province,
                country: "United Kingdom",
                countryIso3: "GBR",
              }
        : {
            ...province,
          },
    ),
  ...GEODATA_ONLY_PROVINCES,
];
const GEODATA_ONLY_PROVINCE_AREAS: Record<string, number> = {
  "EGY-0": 0.00004834788572686391,
  "EGY-4": 0.00002325716837657383,
  "EGY-8": 0.00001013307601014915,
  "EGY-9": 0.000016960252138981894,
  "EGY-13": 0.00005520893970893258,
  "EGY-16": 0.00011769387875350945,
  "JOR-6": 0.00000979429847989909,
  "JOR-7": 0.000010460927881942618,
  "SYR-11": 0.000006368200660033976,
  "SYR-14": 0.000006748338509906626,
};
// Japan has eight explicitly inland provinces in the game rules. Every other
// Japanese province should be eligible for a port in both game modes.
const JAPAN_INLAND_PROVINCE_IDS = new Set([
  "JPN-18", // Nagano
  "JPN-15", // Gifu
  "JPN-25", // Nara
  "JPN-27", // Shiga
  "JPN-32", // Saitama
  "JPN-33", // Tochigi
  "JPN-35", // Yamanashi
  "JPN-46", // Gunma
]);
const JAPAN_PORT_PROVINCE_IDS = (provincesData as ProvinceStatic[])
  .filter((province) => province.countryIso3 === "JPN" && !JAPAN_INLAND_PROVINCE_IDS.has(province.id))
  .map((province) => province.id);
const INDIA_PORT_OVERRIDE_IDS = new Set(["IND-12"]); // Andaman and Nicobar
const INDONESIA_COASTAL_OVERRIDE_IDS = new Set(["IDN-2", "IDN-16"]); // West Java, West Sulawesi
const AUSTRALIA_COASTAL_PROVINCE_IDS = new Set([
  "AUS-0", // Macquarie Island
  "AUS-1", // Jervis Bay Territory
  "AUS-2", // Northern Territory
  "AUS-3", // Western Australia
  "AUS-4", // Australian Capital Territory
  "AUS-5", // New South Wales
  "AUS-6", // South Australia
  "AUS-7", // Victoria
  "AUS-8", // Queensland
  "AUS-9", // Lord Howe Island
  "AUS-10", // Tasmania
]);
const AUSTRALIA_INLAND_PROVINCE_IDS = new Set<string>();
const UNITED_KINGDOM_COASTAL_PORT_PROVINCE_IDS = new Set([
  "GBR-36", // Gloucestershire / Severn estuary
  "GBR-40", // Bristol
  "GBR-42", // South Gloucestershire
  "GBR-45", // Bournemouth
  "GBR-56", // Bexley
  "GBR-109", // Cardiff
  "GBR-125", // Monmouthshire
  "GBR-126", // Newport
  "GBR-134", // Plymouth
  "GBR-135", // Torbay
  "GBR-139", // Brighton and Hove
  "GBR-143", // Medway
  "GBR-144", // Southend-on-Sea
  "GBR-160", // Portsmouth
  "GBR-183", // Newcastle upon Tyne
  "GBR-185", // South Tyneside
  "GBR-186", // Sunderland
  "GBR-188", // Knowsley / Mersey estuary
  "GBR-190", // Liverpool
  "GBR-231", // Isles of Scilly
]);
const UNITED_KINGDOM_INLAND_PROVINCE_IDS = new Set([
  "GBR-6", // North Lanarkshire
  "GBR-9", // South Lanarkshire
  "GBR-15", // Stirling
  "GBR-17", // Perthshire and Kinross
  "GBR-26", // Darlington
  "GBR-35", // Milton Keynes
  "GBR-48", // Cambridgeshire
  "GBR-53", // Derby
  "GBR-56", // Bexley
  "GBR-58", // Bromley
  "GBR-79", // Omagh
  "GBR-98", // Castlereagh
  "GBR-102", // Halton
  "GBR-104", // Powys
  "GBR-113", // York
  "GBR-120", // Wrexham
  "GBR-124", // Blaenau Gwent
  "GBR-129", // Fermanagh
  "GBR-156", // Surrey
  "GBR-164", // Nottingham
  "GBR-175", // Warrington
  "GBR-183", // Newcastle upon Tyne
  "GBR-193", // Kirklees
]);
const IRELAND_INLAND_PROVINCE_IDS = new Set([
  "IRL-6", // South Tipperary
  "IRL-15", // Offaly
  "IRL-20", // Kilkenny
  "IRL-25", // Roscommon
  "IRL-29", // Longford
]);
const SRI_LANKA_COASTAL_PROVINCE_IDS = new Set([
  "LKA-3", // Ampara
  "LKA-4", // Batticaloa
  "LKA-6", // Trincomalee
  "LKA-9", // Mannar
  "LKA-10", // Mullaitivu
  "LKA-11", // Jaffna
  "LKA-12", // Kilinochchi
  "LKA-14", // Puttalam
  "LKA-16", // Galle
  "LKA-17", // Hambantota
  "LKA-18", // Matara
  "LKA-22", // Colombo
  "LKA-23", // Gampaha
  "LKA-24", // Kalutara
]);
const SRI_LANKA_INLAND_PROVINCE_IDS = new Set([
  "LKA-0", // Kandy
  "LKA-1", // Matale
  "LKA-2", // Nuwara Eliya
  "LKA-5", // Polonnaruwa
  "LKA-7", // Anuradhapura
  "LKA-8", // Vavuniya
  "LKA-13", // Kurunegala
  "LKA-15", // Ratnapura
  "LKA-19", // Badulla
  "LKA-20", // Monaragala
  "LKA-21", // Kegalle
]);
const TAIWAN_COASTAL_PROVINCE_IDS = new Set([
  "TWN-0", // Kaohsiung City
  "TWN-1", // Pingtung
  "TWN-2", // Tainan City
  "TWN-3", // Hsinchu City
  "TWN-4", // Hsinchu
  "TWN-5", // Yilan
  "TWN-6", // Keelung City
  "TWN-7", // Miaoli
  "TWN-9", // New Taipei City
  "TWN-10", // Taoyuan
  "TWN-11", // Changhua
  "TWN-12", // Chiayi
  "TWN-14", // Hualien
  "TWN-16", // Taichung City
  "TWN-17", // Yunlin
  "TWN-18", // Taitung
  "TWN-19", // Penghu
  "TWN-20", // Kinmen
]);
const TAIWAN_INLAND_PROVINCE_IDS = new Set(["TWN-8", "TWN-13", "TWN-15"]);
const PAPUA_NEW_GUINEA_COASTAL_PROVINCE_IDS = new Set([
  "PNG-3", // Sandaun
  "PNG-7", // North Solomons / Bougainville
  "PNG-16", // National Capital District
  "PNG-18", // Northern
]);
const PAPUA_NEW_GUINEA_INLAND_PROVINCE_IDS = new Set([
  "PNG-0", // Enga
  "PNG-4", // Chimbu
  "PNG-5", // Eastern Highlands
  "PNG-8", // Southern Highlands
]);
const PHILIPPINES_INLAND_PROVINCE_IDS = new Set([
  "PHL-25", // Abra
  "PHL-28", // Apayao
  "PHL-41", // Benguet
  "PHL-33", // Ifugao
  "PHL-78", // Kalinga
  "PHL-34", // Mountain Province
  "PHL-35", // Nueva Vizcaya
  "PHL-36", // Quirino
  "PHL-39", // Nueva Ecija
  "PHL-38", // Tarlac
  "PHL-49", // Rizal
  "PHL-67", // Bukidnon
  "PHL-66", // Agusan del Sur
  "PHL-57", // Cotabato
]);
const PHILIPPINES_COASTAL_OVERRIDE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "PHL" &&
      !PHILIPPINES_INLAND_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
); // Island-country rule: all Philippine provinces are port-capable
const VIETNAM_COASTAL_PROVINCE_IDS = new Set([
  "VNM-0", // Quang Ninh
  "VNM-13", // Hai Phong
  "VNM-23", // Thai Binh
  "VNM-20", // Nam Dinh
  "VNM-18", // Ninh Binh
  "VNM-8", // Thanh Hoa
  "VNM-25", // Nghe An
  "VNM-24", // Ha Tinh
  "VNM-26", // Quang Binh
  "VNM-41", // Quang Tri
  "VNM-42", // Thua Thien - Hue
  "VNM-43", // Da Nang
  "VNM-39", // Quang Nam
  "VNM-40", // Quang Ngai
  "VNM-37", // Binh Dinh
  "VNM-32", // Phu Yen
  "VNM-29", // Khanh Hoa
  "VNM-31", // Ninh Thuan
  "VNM-45", // Binh Thuan
  "VNM-44", // Ba Ria - Vung Tau
  "VNM-46", // Southeast
  "VNM-50", // Ho Chi Minh City
  "VNM-34", // Tien Giang
  "VNM-53", // Ben Tre
  "VNM-58", // Tra Vinh
  "VNM-57", // Soc Trang
  "VNM-55", // Bac Lieu
  "VNM-56", // Ca Mau
  "VNM-51", // Kien Giang
]);
const VIETNAM_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "VNM" &&
      !VIETNAM_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const THAILAND_COASTAL_PROVINCE_IDS = new Set([
  "THA-40", // Bangkok Metropolis
  "THA-3", // Phuket
  "THA-4", // Phangnga
  "THA-2", // Nakhon Si Thammarat
  "THA-75", // Pattani
  "THA-53", // Chon Buri
  "THA-57", // Rayong
  "THA-54", // Chachoengsao
  "THA-46", // Samut Prakan
  "THA-48", // Samut Songkhram
  "THA-43", // Phetchaburi
  "THA-6", // Surat Thani
  "THA-7", // Krabi
  "THA-10", // Songkhla
  "THA-12", // Yala
  "THA-74", // Narathiwat
  "THA-11", // Trang
  "THA-9", // Satun
  "THA-8", // Phatthalung
  "THA-5", // Ranong
  "THA-1", // Chumphon
  "THA-44", // Prachuap Khiri Khan
  "THA-47", // Samut Sakhon
  "THA-55", // Chanthaburi
  "THA-58", // Trat
]);
const THAILAND_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "THA" &&
      !THAILAND_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const MALAYSIA_COASTAL_PROVINCE_IDS = new Set([
  "MYS-9", // Selangor
  "MYS-1", // Pulau Pinang (Penang)
  "MYS-4", // Johor
  "MYS-11", // Sabah
  "MYS-12", // Sarawak
  "MYS-10", // Trengganu (Terengganu)
  "MYS-8", // Pahang
  "MYS-6", // Melaka (Malacca)
  "MYS-0", // Perak
  "MYS-2", // Kedah
  "MYS-5", // Kelantan
  "MYS-3", // Perlis
  "MYS-7", // Negeri Sembilan
]);
const MALAYSIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "MYS" &&
      !MALAYSIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const PAKISTAN_COASTAL_PROVINCE_IDS = new Set([
  "PAK-6", // Sindh
  "PAK-0", // Baluchistan
]);
const PAKISTAN_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "PAK" &&
      !PAKISTAN_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const BANGLADESH_COASTAL_PROVINCE_IDS = new Set([
  "BGD-3", // Chittagong
  "BGD-1", // Khulna
  "BGD-2", // Barisal
]);
const BANGLADESH_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "BGD" &&
      !BANGLADESH_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const MYANMAR_COASTAL_PROVINCE_IDS = new Set([
  "MMR-6", // Rakhine
  "MMR-8", // Ayeyarwady
  "MMR-4", // Yangon
  "MMR-5", // Mon
  "MMR-11", // Tanintharyi
  "MMR-3", // Bago
]);
const MYANMAR_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "MMR" &&
      !MYANMAR_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const SAUDI_ARABIA_COASTAL_PROVINCE_IDS = new Set([
  "SAU-12", // Makkah (Mekke)
  "SAU-3", // Al Madinah (Medine)
  "SAU-6", // Tabuk (Tebük)
  "SAU-11", // Jizan (Cizan)
  "SAU-10", // `Asir (Asir)
  "SAU-2", // Ash Sharqiyah (Doğu Bölgesi)
  "SAU-8", // Al Jawf
]);
const SAUDI_ARABIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "SAU" &&
      !SAUDI_ARABIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// The UAE port rule is explicit: only the seven named emirates may host a
// Liman. Neutral Zone records and any other UAE province remain inland.
const UAE_PORT_PROVINCE_IDS = new Set([
  "ARE-7", // Abu Dhabi
  "ARE-8", // Dubai (source name: Dubay)
  "ARE-6", // Sharjah
  "ARE-4", // Ajman
  "ARE-1", // Umm Al Qaywayn
  "ARE-0", // Ras Al Khaymah
  "ARE-2", // Fujayrah
]);
const UAE_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "ARE" &&
      !UAE_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Oman is represented by split North/South records for Al Batinah and Ash
// Sharqiyah. Keep both halves enabled for those named regions.
const OMAN_PORT_PROVINCE_IDS = new Set([
  "OMN-7",  // Muscat
  "OMN-5",  // Al Batinah North
  "OMN-10", // Al Batinah South
  "OMN-6",  // Musandam
  "OMN-9",  // Ash Sharqiyah North
  "OMN-2",  // Ash Sharqiyah South
  "OMN-1",  // Al Wusta
  "OMN-3",  // Dhofar
]);
const OMAN_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "OMN" &&
      !OMAN_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Yemen's requested coastal/port governorates.
const YEMEN_PORT_PROVINCE_IDS = new Set([
  "YEM-19", // Aden
  "YEM-1",  // Al Hudaydah
  "YEM-8",  // Taizz
  "YEM-7",  // Lahij
  "YEM-4",  // Hajjah
  "YEM-20", // Abyan
  "YEM-13", // Shabwah
  "YEM-16", // Hadramawt
  "YEM-9",  // Al Mahrah
]);
const YEMEN_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "YEM" &&
      !YEMEN_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Israel's requested coastal/port regions. The Southern District record
// includes Eilat in the source administrative data.
const ISRAEL_PORT_PROVINCE_IDS = new Set([
  "ISR-4", // Tel Aviv
  "ISR-1", // Haifa
  "ISR-2", // Central District
  "ISR-0", // Southern District (Eilat)
  "ISR-3", // Northern District (HaZafon)
]);
const ISRAEL_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "ISR" &&
      !ISRAEL_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Lebanon's requested coastal/port governorates.
const LEBANON_PORT_PROVINCE_IDS = new Set([
  "LBN-2", // Beirut
  "LBN-3", // Mount Lebanon
  "LBN-1", // North Lebanon
  "LBN-5", // South Lebanon
]);
const LEBANON_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "LBN" &&
      !LEBANON_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Syria's requested coastal/port governorates.
const SYRIA_PORT_PROVINCE_IDS = new Set([
  "SYR-0", // Lattakia
  "SYR-1", // Tartus
]);
const SYRIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "SYR" &&
      !SYRIA_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Iraq's only Gulf-facing province is Basra.
const IRAQ_PORT_PROVINCE_IDS = new Set([
  "IRQ-8", // Al-Basrah
]);
const IRAQ_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "IRQ" &&
      !IRAQ_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Georgia's requested coastal/port regions, including Batumi in Ajaria.
const GEORGIA_PORT_PROVINCE_IDS = new Set([
  "GEO-1", // Ajaria (Batumi)
  "GEO-2", // Guria
  "GEO-3", // Samegrelo-Zemo Svaneti
  "GEO-0", // Abkhazia
]);
const GEORGIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "GEO" &&
      !GEORGIA_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Jordan's only port-capable province is Aqaba on the Gulf of Aqaba.
const JORDAN_PORT_PROVINCE_IDS = new Set([
  "JOR-0", // Aqaba
]);
const JORDAN_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "JOR" &&
      !JORDAN_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// The requested United States coastal states.
const UNITED_STATES_COASTAL_PROVINCE_IDS = new Set([
  "USA-48", // Maine
  "USA-25", // New Hampshire
  "USA-0",  // Massachusetts
  "USA-26", // Rhode Island
  "USA-24", // Connecticut
  "USA-46", // New York
  "USA-45", // New Jersey
  "USA-42", // Delaware
  "USA-44", // Maryland
  "USA-39", // Virginia
  "USA-36", // North Carolina
  "USA-32", // South Carolina
  "USA-30", // Georgia
  "USA-29", // Florida
  "USA-28", // Alabama
  "USA-31", // Mississippi
  "USA-22", // Louisiana
  "USA-23", // Texas
  "USA-8",  // California
  "USA-12", // Oregon
  "USA-6",  // Washington
  "USA-50", // Alaska
  "USA-4",  // Hawaii
]);
const UNITED_STATES_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "USA" &&
      !UNITED_STATES_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Canada's requested coastal provinces:
// Pacific: British Columbia
// Atlantic: New Brunswick, Nova Scotia, Prince Edward Island,
//           Newfoundland and Labrador, Québec
// Arctic: Nunavut, Northwest Territories, Yukon
// Hudson Bay: Manitoba, Ontario
const CANADA_COASTAL_PROVINCE_IDS = new Set([
  "CAN-0",  // Manitoba
  "CAN-3",  // British Columbia
  "CAN-9",  // New Brunswick
  "CAN-10", // Nova Scotia
  "CAN-12", // Prince Edward Island
  "CAN-11", // Newfoundland and Labrador
  "CAN-8",  // Québec
  "CAN-4",  // Nunavut
  "CAN-5",  // Northwest Territories
  "CAN-6",  // Yukon
  "CAN-7",  // Ontario
]);
const CANADA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "CAN" &&
      !CANADA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Costa Rica's requested coastal provinces:
// Caribbean: Limón
// Pacific: Puntarenas, Guanacaste
const COSTA_RICA_COASTAL_PROVINCE_IDS = new Set([
  "CRI-2", // Limón
  "CRI-3", // Puntarenas
  "CRI-6", // Guanacaste
]);
const COSTA_RICA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "CRI" &&
      !COSTA_RICA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Panama's requested coastal provinces:
// Caribbean: Colón, Bocas del Toro
// Pacific: Chiriquí, Coclé, Los Santos, Panama, Veraguas, Darién
const PANAMA_COASTAL_PROVINCE_IDS = new Set([
  "PAN-0", // Chiriquí
  "PAN-1", // Coclé
  "PAN-2", // Colón
  "PAN-4", // Los Santos
  "PAN-5", // Panama
  "PAN-6", // Veraguas
  "PAN-7", // Darién
  "PAN-3", // Herrera
  "PAN-8", // Kuna Yala
  "PAN-9", // Bocas del Toro
  "PAN-10", // Ngöbe Buglé
  "PAN-11", // Emberá
]);
const PANAMA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "PAN" &&
      !PANAMA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Guatemala's requested coastal departments:
// Caribbean: Izabal
// Pacific: San Marcos, Retalhuleu, Suchitepéquez, Escuintla, Santa Rosa
const GUATEMALA_COASTAL_PROVINCE_IDS = new Set([
  "GTM-16", // Izabal
  "GTM-5", // San Marcos
  "GTM-4", // Retalhuleu
  "GTM-10", // Suchitepéquez
  "GTM-8", // Escuintla
  "GTM-15", // Santa Rosa
  "GTM-19", // Jutiapa
]);
const GUATEMALA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "GTM" &&
      !GUATEMALA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Honduras's requested coastal departments:
// Caribbean: Cortés, Atlántida, Colón, Gracias a Dios, Islas de la Bahía
// Pacific: Choluteca, Valle
const HONDURAS_COASTAL_PROVINCE_IDS = new Set([
  "HND-9", // Cortés
  "HND-0", // Atlántida
  "HND-1", // Colón
  "HND-3", // Gracias a Dios
  "HND-4", // Islas de la Bahía
  "HND-16", // Choluteca
  "HND-7", // Valle
]);
const HONDURAS_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "HND" &&
      !HONDURAS_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Nicaragua's requested coastal regions/departments:
// Caribbean: Costa Caribe Norte (Atlántico Norte), Costa Caribe Sur (Atlántico Sur)
// Pacific: Chinandega, León, Managua, Carazo, Rivas
const NICARAGUA_COASTAL_PROVINCE_IDS = new Set([
  "NIC-6", // Costa Caribe Norte / Atlántico Norte
  "NIC-2", // Costa Caribe Sur / Atlántico Sur
  "NIC-1", // Rio San Juan
  "NIC-10", // Chinandega
  "NIC-7", // León
  "NIC-8", // Managua
  "NIC-3", // Carazo
  "NIC-0", // Rivas
]);
const NICARAGUA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "NIC" &&
      !NICARAGUA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// El Salvador's requested Pacific coastal departments:
// Ahuachapán, Sonsonate, La Libertad, La Paz, San Vicente, Usulután,
// San Miguel, La Unión
const EL_SALVADOR_COASTAL_PROVINCE_IDS = new Set([
  "SLV-0", // Ahuachapán
  "SLV-5", // Sonsonate
  "SLV-3", // La Libertad
  "SLV-4", // La Paz
  "SLV-10", // San Vicente
  "SLV-11", // Usulután
  "SLV-9", // San Miguel
  "SLV-7", // La Unión
]);
const EL_SALVADOR_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "SLV" &&
      !EL_SALVADOR_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Belize's requested coastal districts:
// Belize, Corozal, Stann Creek, Toledo
const BELIZE_COASTAL_PROVINCE_IDS = new Set([
  "BLZ-0", // Belize
  "BLZ-2", // Corozal
  "BLZ-4", // Stann Creek
  "BLZ-5", // Toledo
]);
const BELIZE_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "BLZ" &&
      !BELIZE_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Brazil's requested Atlantic coastal states:
// Amapá, Pará, Maranhão, Piauí, Ceará, Rio Grande do Norte, Paraíba,
// Pernambuco, Alagoas, Sergipe, Bahia, Espírito Santo, Rio de Janeiro,
// São Paulo, Paraná, Santa Catarina, Rio Grande do Sul
const BRAZIL_COASTAL_PROVINCE_IDS = new Set([
  "BRA-26", // Amapá
  "BRA-6", // Pará
  "BRA-5", // Maranhão
  "BRA-17", // Piauí
  "BRA-16", // Ceará
  "BRA-23", // Rio Grande do Norte
  "BRA-21", // Paraíba
  "BRA-2", // Pernambuco
  "BRA-18", // Alagoas
  "BRA-24", // Sergipe
  "BRA-19", // Bahia
  "BRA-20", // Espírito Santo
  "BRA-22", // Rio de Janeiro
  "BRA-1", // São Paulo
  "BRA-14", // Paraná
  "BRA-15", // Santa Catarina
  "BRA-13", // Rio Grande do Sul
]);
const BRAZIL_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "BRA" &&
      !BRAZIL_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Argentina's requested Atlantic coastal provinces:
// Buenos Aires, Ciudad de Buenos Aires, Río Negro, Chubut, Santa Cruz,
// Tierra del Fuego
const ARGENTINA_COASTAL_PROVINCE_IDS = new Set([
  "ARG-6", // Buenos Aires
  "ARG-23", // Ciudad de Buenos Aires
  "ARG-8", // Río Negro
  "ARG-3", // Chubut
  "ARG-0", // Santa Cruz
  "ARG-1", // Tierra del Fuego
]);
const ARGENTINA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "ARG" &&
      !ARGENTINA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Chile's requested rule: every represented region has sea/port access except
// Región Metropolitana de Santiago.
const CHILE_INLAND_PROVINCE_IDS = new Set(["CHL-7"]);
const CHILE_COASTAL_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "CHL" &&
      !CHILE_INLAND_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Peru's requested Pacific coastal regions:
// Tumbes, Piura, Lambayeque, La Libertad, Ancash, Lima, Ica, Arequipa,
// Moquegua, Tacna
const PERU_COASTAL_PROVINCE_IDS = new Set([
  "PER-3", // Tumbes
  "PER-2", // Piura
  "PER-1", // Lambayeque
  "PER-14", // La Libertad
  "PER-11", // Ancash
  "PER-25", // Lima
  "PER-23", // Ica
  "PER-5", // Arequipa
  "PER-9", // Moquegua
  "PER-10", // Tacna
]);
const PERU_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "PER" &&
      !PERU_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Colombia's requested coastal/port departments:
// Caribbean: La Guajira, Magdalena, Atlántico, Bolívar, Sucre, Córdoba,
//            Antioquia, Chocó
// Pacific: Valle del Cauca, Cauca, Nariño
const COLOMBIA_COASTAL_PROVINCE_IDS = new Set([
  "COL-6",  // La Guajira
  "COL-24", // Magdalena
  "COL-20", // Atlántico
  "COL-21", // Bolívar
  "COL-25", // Sucre
  "COL-4",  // Córdoba
  "COL-2",  // Antioquia
  "COL-23", // Chocó
  "COL-19", // Valle del Cauca
  "COL-15", // Cauca
  "COL-17", // Nariño
]);
const COLOMBIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "COL" &&
      !COLOMBIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Venezuela's requested coastal/port states:
// Zulia, Falcón, Carabobo, Aragua, La Guaira (source name: Vargas),
// Miranda, Anzoátegui, Sucre, Monagas, Delta Amacuro, Nueva Esparta.
const VENEZUELA_COASTAL_PROVINCE_IDS = new Set([
  "VEN-7",  // Zulia
  "VEN-1",  // Falcón
  "VEN-9",  // Carabobo
  "VEN-16", // Aragua
  "VEN-17", // La Guaira (Vargas)
  "VEN-22", // Miranda
  "VEN-15", // Anzoátegui
  "VEN-24", // Sucre
  "VEN-21", // Monagas
  "VEN-25", // Delta Amacuro
  "VEN-23", // Nueva Esparta
]);
const VENEZUELA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "VEN" &&
      !VENEZUELA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Ecuador's requested coastal/port provinces:
// Esmeraldas, Manabí, Guayas, Santa Elena, El Oro, and Galápagos.
const ECUADOR_COASTAL_PROVINCE_IDS = new Set([
  "ECU-18", // Esmeraldas
  "ECU-10", // Manabí
  "ECU-8",  // Guayas
  "ECU-22", // Santa Elena
  "ECU-1",  // El Oro
  "ECU-4",  // Galápagos
]);
const ECUADOR_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "ECU" &&
      !ECUADOR_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Uruguay's requested coastal/port departments:
// Colonia, San José, Montevideo, Canelones, Maldonado, and Rocha.
const URUGUAY_COASTAL_PROVINCE_IDS = new Set([
  "URY-13", // Colonia
  "URY-14", // San José
  "URY-11", // Montevideo
  "URY-7",  // Canelones
  "URY-10", // Maldonado
  "URY-12", // Rocha
]);
const URUGUAY_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "URY" &&
      !URUGUAY_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Guyana's requested coastal/port regions:
// Barima-Waini, Pomeroon-Supenaam, Essequibo Islands-West Demerara,
// Demerara-Mahaica, Mahaica-Berbice, East Berbice-Corentyne, and
// Cuyuni-Mazaruni.
const GUYANA_COASTAL_PROVINCE_IDS = new Set([
  "GUY-4", // Barima-Waini
  "GUY-5", // Pomeroon-Supenaam
  "GUY-8", // Essequibo Islands-West Demerara
  "GUY-7", // Demerara-Mahaica
  "GUY-0", // Mahaica-Berbice
  "GUY-6", // East Berbice-Corentyne
  "GUY-9", // Cuyuni-Mazaruni
]);
const GUYANA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "GUY" &&
      !GUYANA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Suriname's requested coastal/port districts:
// Nickerie, Coronie, Saramacca, Paramaribo, Wanica, Commewijne, and Marowijne.
const SURINAME_COASTAL_PROVINCE_IDS = new Set([
  "SUR-0", // Nickerie
  "SUR-6", // Coronie
  "SUR-8", // Saramacca
  "SUR-7", // Paramaribo
  "SUR-9", // Wanica
  "SUR-5", // Commewijne
  "SUR-2", // Marowijne
]);
const SURINAME_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "SUR" &&
      !SURINAME_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// France's French Guiana region is a South American Atlantic port province.
const FRENCH_GUIANA_COASTAL_PROVINCE_IDS = new Set(["FRA-1"]);
// Antarctica's represented land records can host a southern Atlantic port.
const ANTARCTICA_COASTAL_PROVINCE_IDS = new Set(["ATA-0", "ATA-1"]);
// Egypt's requested coastal governorates:
// Alexandria, Beheira, Kafr El-Sheikh, Dakahlia, Damietta, Port Said,
// Ash Sharqiyah, North Sinai, South Sinai, Suez, Ismailia, Red Sea, and Matruh.
const EGYPT_COASTAL_PROVINCE_IDS = new Set([
  "EGY-13", // Alexandria
  "EGY-11", // Beheira
  "EGY-17", // Kafr El-Sheikh
  "EGY-7",  // Dakahlia
  "EGY-9",  // Damietta
  "EGY-8",  // Port Said
  "EGY-5",  // Ash Sharqiyah
  "EGY-25", // North Sinai
  "EGY-24", // South Sinai
  "EGY-6",  // Suez
  "EGY-1",  // Ismailia
  "EGY-23", // Red Sea
  "EGY-10", // Matruh
]);
const EGYPT_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "EGY" &&
      !EGYPT_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// South Africa's requested coastal/port provinces:
// Western Cape, Eastern Cape, KwaZulu-Natal, and Northern Cape.
const SOUTH_AFRICA_COASTAL_PROVINCE_IDS = new Set([
  "ZAF-1", // Western Cape
  "ZAF-8", // Eastern Cape
  "ZAF-7", // KwaZulu-Natal
  "ZAF-0", // Northern Cape
]);
const SOUTH_AFRICA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "ZAF" &&
      !SOUTH_AFRICA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Morocco's requested coastal/port regions. The source uses older
// administrative records, so some modern regions map to multiple MAR IDs.
const MOROCCO_COASTAL_PROVINCE_IDS = new Set([
  "MAR-0",  // Tanger-Tetouan-Al Hoceima
  "MAR-2",  // Tanger-Tetouan-Al Hoceima
  "MAR-9",  // L'Oriental
  "MAR-3",  // Rabat-Sale-Kenitra
  "MAR-6",  // Rabat-Sale-Kenitra
  "MAR-4",  // Casablanca-Settat
  "MAR-5",  // Casablanca-Settat
  "MAR-11", // Marrakech-Safi
  "MAR-12", // Marrakech-Safi / Safi
  "MAR-10", // Souss-Massa
  "MAR-14", // Guelmim-Oued Noun
  "MAR-13", // Laayoune-Sakia El Hamra
  "MAR-15", // Dakhla-Oued Ed-Dahab
]);
const MOROCCO_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "MAR" &&
      !MOROCCO_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Algeria's requested coastal/port wilayas:
// El Tarf, Annaba, Skikda, Jijel, Bejaia, Tizi Ouzou, Boumerdes, Algiers,
// Tipaza, Chlef, Mostaganem, Oran, Aïn Temouchent, and Tlemcen.
const ALGERIA_COASTAL_PROVINCE_IDS = new Set([
  "DZA-9",  // El Tarf
  "DZA-8",  // Annaba
  "DZA-11", // Skikda
  "DZA-10", // Jijel
  "DZA-32", // Bejaia
  "DZA-21", // Tizi Ouzou
  "DZA-20", // Boumerdes
  "DZA-19", // Algiers
  "DZA-22", // Tipaza
  "DZA-24", // Chlef
  "DZA-26", // Mostaganem
  "DZA-2",  // Oran
  "DZA-1",  // Aïn Temouchent
  "DZA-4",  // Tlemcen
]);
const ALGERIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "DZA" &&
      !ALGERIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Tunisia's requested coastal/port governorates. Ariana has no separate
// record in the legacy province data, so TUN-1 (Manubah/Greater Tunis) is
// the province-level proxy for that requested governorate.
const TUNISIA_COASTAL_PROVINCE_IDS = new Set([
  "TUN-20", // Médenine
  "TUN-10", // Gabès
  "TUN-13", // Sfax
  "TUN-15", // Mahdia
  "TUN-16", // Monastir
  "TUN-18", // Sousse
  "TUN-6",  // Nabeul
  "TUN-3",  // Ben Arous
  "TUN-7",  // Tunis
  "TUN-1",  // Ariana / Greater Tunis proxy
  "TUN-4",  // Bizerte
  "TUN-2",  // Béja
  "TUN-5",  // Jendouba
]);
const TUNISIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "TUN" &&
      !TUNISIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Libya's requested coastal cities/regions. Tripoli and Derna do not have
// separate records in the legacy registry, so their represented regional
// records are used as province-level proxies.
const LIBYA_COASTAL_PROVINCE_IDS = new Set([
  "LBY-10", // Nuqat al Khams
  "LBY-11", // Zawiya
  "LBY-13", // Tripoli / Tajura proxy
  "LBY-3",  // Al Marqab
  "LBY-7",  // Misrata
  "LBY-18", // Sirte
  "LBY-16", // Ajdabiya
  "LBY-17", // Benghazi
  "LBY-14", // Al Marj
  "LBY-15", // Jabal al Akhdar
  "LBY-19", // Derna / Al Qubbah proxy
  "LBY-20", // Tobruk / Al Butnan
]);
const LIBYA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "LBY" &&
      !LIBYA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Nigeria's requested coastal states:
// Lagos, Ogun, Ondo, Delta, Bayelsa, Rivers, Akwa Ibom, and Cross River.
const NIGERIA_COASTAL_PROVINCE_IDS = new Set([
  "NGA-10", // Lagos
  "NGA-12", // Ogun
  "NGA-13", // Ondo
  "NGA-20", // Delta
  "NGA-5",  // Bayelsa
  "NGA-4",  // Rivers
  "NGA-2",  // Akwa Ibom
  "NGA-7",  // Cross River
]);
const NIGERIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "NGA" &&
      !NIGERIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Kenya's modern coastal counties are combined in the legacy KEN-0 Coast
// record; use it as the shared province-level proxy for all five.
const KENYA_COASTAL_PROVINCE_IDS = new Set(["KEN-0"]);
const KENYA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "KEN" &&
      !KENYA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Tanzania's requested coastal regions and islands:
// Tanga, Pwani, Dar es Salaam, Lindi, Mtwara, Pemba, and Zanzibar.
const TANZANIA_COASTAL_PROVINCE_IDS = new Set([
  "TZA-25", // Tanga
  "TZA-12", // Pwani
  "TZA-8",  // Dar es Salaam
  "TZA-17", // Lindi
  "TZA-18", // Mtwara
  "TZA-10", // North Pemba
  "TZA-11", // South Pemba
  "TZA-2",  // South/Central Zanzibar
  "TZA-13", // North Unguja
  "TZA-14", // West Zanzibar
]);
const TANZANIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "TZA" &&
      !TANZANIA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const ANGOLA_COASTAL_PROVINCE_IDS = new Set([
  "AGO-9", // Cabinda
  "AGO-8", // Zaire
  "AGO-3", // Bengo
  "AGO-6", // Luanda
  "AGO-5", // Cuanza Sul
  "AGO-11", // Benguela
  "AGO-17", // Namibe
]);
const ANGOLA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "AGO" &&
      !ANGOLA_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const MOZAMBIQUE_COASTAL_PROVINCE_IDS = new Set([
  "MOZ-9", // Maputo
  "MOZ-10", // Maputo legacy companion record
  "MOZ-5", // Gaza
  "MOZ-8", // Inhambane
  "MOZ-6", // Sofala
  "MOZ-7", // Zambezia
  "MOZ-4", // Nampula
  "MOZ-2", // Cabo Delgado
]);
const MOZAMBIQUE_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "MOZ" &&
      !MOZAMBIQUE_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Senegal: only these six coastal/atlantic-facing regions may host ports.
// SEN-3 (Saint-Louis) and SEN-12 (Ziguinchor) are also added to the
// coastal override file so they pass the COASTAL_PROVINCE_SET check.
const SENEGAL_PORT_PROVINCE_IDS = new Set([
  "SEN-3",  // Saint-Louis  (Atlantik kıyısı + Senegal nehri ağzı)
  "SEN-4",  // Dakar        (yarımada, ana liman şehri)
  "SEN-6",  // Fatick        (Saloum deltası kıyısı)
  "SEN-8",  // Louga         (Kuzey Atlantik kıyısı)
  "SEN-10", // Thiès         (Atlantik kıyı şeridi)
  "SEN-12", // Ziguinchor    (Casamance nehri / Atlantik)
]);
const SENEGAL_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "SEN" &&
      !SENEGAL_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// These compact island or coastal states expose all of their main
// administrative centers to the sea for port construction.
const FULLY_COASTAL_COUNTRY_CODES = new Set([
  "SGP", // Singapore
  "MDV", // Maldives
  "BHR", // Bahrain
  "QAT", // Qatar
  "KWT", // Kuwait
  "BRN", // Brunei
  "TLS", // Timor-Leste
  "CUB", // Cuba
  "JAM", // Jamaica
  "BHS", // Bahamas
  "HTI", // Haiti
  "ATG", // Antigua and Barbuda
  "BRB", // Barbados
  "DMA", // Dominica
  "GRD", // Grenada
  "KNA", // Saint Kitts and Nevis
  "LCA", // Saint Lucia
  "TTO", // Trinidad and Tobago
  "VCT", // Saint Vincent and the Grenadines
  "PRI", // Puerto Rico
  // African island countries: every represented island region can host a port.
  "CPV", // Cabo Verde
  "COM", // Comoros
  "MUS", // Mauritius
  "SYC", // Seychelles
  "STP", // São Tomé and Príncipe
  // Small island countries and island administrations: every represented
  // administrative unit has direct sea access for harbour construction.
  "ABW", // Aruba
  "AIA", // Anguilla
  "ASM", // American Samoa
  "ATC", // Ashmore and Cartier Islands
  "BLM", // Saint Barthélemy
  "BMU", // Bermuda
  "CLP", // Clipperton Island
  "COK", // Cook Islands
  "CUW", // Curaçao
  "CYM", // Cayman Islands
  "FJI", // Fiji
  "FLK", // Falkland Islands
  "FSM", // Micronesia
  "GUM", // Guam
  "HMD", // Heard Island and McDonald Islands
  "IOA", // Cocos (Keeling) Islands and Christmas Island
  "IOT", // British Indian Ocean Territory
  "KIR", // Kiribati
  "MAF", // Saint Martin
  "MHL", // Marshall Islands
  "MNP", // Northern Mariana Islands
  "MSR", // Montserrat
  "NIU", // Niue
  "NFK", // Norfolk Island
  "NRU", // Nauru
  "PCN", // Pitcairn Islands
  "PLW", // Palau
  "PYF", // French Polynesia
  "SHN", // Saint Helena, Ascension and Tristan da Cunha
  "SLB", // Solomon Islands
  "SPM", // Saint Pierre and Miquelon
  "SXM", // Sint Maarten
  "TCA", // Turks and Caicos Islands
  "TON", // Tonga
  "TUV", // Tuvalu
  "UMI", // United States Minor Outlying Islands
  "VGB", // British Virgin Islands
  "VIR", // U.S. Virgin Islands
  "VUT", // Vanuatu
  "WLF", // Wallis and Futuna
  "WSM", // Samoa
  "ATF", // French Southern and Antarctic Lands
]);
const FULLY_COASTAL_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) => FULLY_COASTAL_COUNTRY_CODES.has(province.countryIso3))
    .map((province) => province.id),
);
// Haiti's Centre department is inland and must not host a port.
const HAITI_INLAND_PROVINCE_IDS = new Set(["HTI-5"]);
// Dominican Republic coastal provinces requested by region:
// North Atlantic: Monte Cristi, Puerto Plata, Espaillat,
//                 María Trinidad Sánchez, Samaná
// East/Northeast: Hato Mayor, El Seibo, La Altagracia
// South Caribbean: La Romana, San Pedro de Macorís, Santo Domingo,
//                  Distrito Nacional, San Cristóbal, Peravia, Azua,
//                  Barahona, Pedernales
const DOMINICAN_REPUBLIC_COASTAL_PROVINCE_IDS = new Set([
  "DOM-7",  // Monte Cristi
  "DOM-8",  // Puerto Plata
  "DOM-10", // Espaillat
  "DOM-25", // María Trinidad Sánchez
  "DOM-26", // Samaná
  "DOM-23", // Hato Mayor
  "DOM-29", // El Seibo
  "DOM-30", // La Altagracia
  "DOM-31", // La Romana
  "DOM-6",  // San Pedro de Macorís
  "DOM-4",  // Santo Domingo
  "DOM-28", // Distrito Nacional
  "DOM-27", // San Cristóbal
  "DOM-20", // Peravia
  "DOM-17", // Azua
  "DOM-13", // Barahona
  "DOM-16", // Pedernales
]);
const DOMINICAN_REPUBLIC_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "DOM" &&
      !DOMINICAN_REPUBLIC_COASTAL_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Ivory Coast's requested coastal regions are represented by the available
// legacy province records: Lagunes covers Grands-Ponts, Bas-Sassandra covers
// San-Pédro and Gbôklé, and Sud-Comoé remains its own record.
const IVORY_COAST_PORT_PROVINCE_IDS = new Set([
  "CIV-14", // Lagunes / Grands-Ponts
  "CIV-9",  // Bas-Sassandra / San-Pédro + Gbôklé
  "CIV-18", // Sud-Comoé
  "CIV-8",  // Sud-Bandama
]);
const IVORY_COAST_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "CIV" &&
      !IVORY_COAST_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Ghana's requested coastal regions.
const GHANA_PORT_PROVINCE_IDS = new Set([
  "GHA-5", // Central
  "GHA-7", // Western
  "GHA-8", // Greater Accra
  "GHA-9", // Volta
]);
const GHANA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "GHA" &&
      !GHANA_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Mauritania's requested Atlantic regions.
const MAURITANIA_PORT_PROVINCE_IDS = new Set([
  "MRT-2", // Dakhlet Nouadhibou
  "MRT-3", // Inchiri
  "MRT-4", // Nouakchott
  "MRT-5", // Trarza
]);
const MAURITANIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "MRT" &&
      !MAURITANIA_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Somalia's requested coastal regions. The current map combines the
// Somaliland regions (Adal, Maroodi Jeex, Sahil, Sanaag) into SOL-0.
const SOMALIA_PORT_PROVINCE_IDS = new Set([
  "SOL-0", // Adal + Maroodi Jeex + Sahil + Sanaag
  "SOM-0", // Bari
  "SOM-10", // Mudug
  "SOM-11", // Nugaal
  "SOM-7", // Galguduud
  "SOM-9", // Shabeellaha Dhexe
  "SOM-6", // Banaadir
  "SOM-5", // Shabeellaha Hoose
  "SOM-4", // Jubbada Dhexe
  "SOM-12", // Jubbada Hoose
]);
const SOMALIA_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      ["SOM", "SOL"].includes(province.countryIso3) &&
      !SOMALIA_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
// Madagascar's requested coastal regions. The map uses the legacy
// Vatovavy-Fitovinany record for both Vatovavy and Fitovinany, and
// Analanjirofo for the northern Analanjirofo/Ambatosoa coastline.
const MADAGASCAR_PORT_PROVINCE_IDS = new Set([
  "MDG-12", // Diana
  "MDG-18", // Sava
  "MDG-19", // Sofia
  "MDG-10", // Boeny
  "MDG-16", // Melaky
  "MDG-17", // Menabe
  "MDG-6",  // Atsimo-Andrefana
  "MDG-4",  // Androy
  "MDG-5",  // Anosy
  "MDG-7",  // Atsimo-Atsinanana
  "MDG-21", // Vatovavy-Fitovinany
  "MDG-8",  // Atsinanana
  "MDG-3",  // Analanjirofo + Ambatosoa
]);
const MADAGASCAR_INLAND_PROVINCE_IDS = new Set(
  (provincesData as ProvinceStatic[])
    .filter((province) =>
      province.countryIso3 === "MDG" &&
      !MADAGASCAR_PORT_PROVINCE_IDS.has(province.id)
    )
    .map((province) => province.id),
);
const COASTAL_PROVINCE_SET: Set<string> = (() => {
  const s = new Set(coastalProvincesData as string[]);
  for (const id of _overrides.add) s.add(id);
  for (const id of _overrides.remove) s.delete(id);
  // Hainan is a coastal Chinese province but has no usable coastline entry
  // in the generated source list. Keep the port whitelist and coastal check
  // aligned so single-player and multiplayer share the same port rules.
  s.add("CHN-11");
  for (const id of INDONESIA_COASTAL_OVERRIDE_IDS) s.add(id);
  for (const id of AUSTRALIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of AUSTRALIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of UNITED_KINGDOM_COASTAL_PORT_PROVINCE_IDS) s.add(id);
  for (const id of UNITED_KINGDOM_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of IRELAND_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of SRI_LANKA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of SRI_LANKA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of TAIWAN_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of TAIWAN_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of PAPUA_NEW_GUINEA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of PHILIPPINES_COASTAL_OVERRIDE_IDS) s.add(id);
  for (const id of PHILIPPINES_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of VIETNAM_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of VIETNAM_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of THAILAND_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of THAILAND_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of MALAYSIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of MALAYSIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of PAKISTAN_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of PAKISTAN_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of BANGLADESH_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of BANGLADESH_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of MYANMAR_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of MYANMAR_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of SAUDI_ARABIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of SAUDI_ARABIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of UAE_PORT_PROVINCE_IDS) s.add(id);
  for (const id of UAE_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of OMAN_PORT_PROVINCE_IDS) s.add(id);
  for (const id of OMAN_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of YEMEN_PORT_PROVINCE_IDS) s.add(id);
  for (const id of YEMEN_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of ISRAEL_PORT_PROVINCE_IDS) s.add(id);
  for (const id of ISRAEL_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of LEBANON_PORT_PROVINCE_IDS) s.add(id);
  for (const id of LEBANON_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of SYRIA_PORT_PROVINCE_IDS) s.add(id);
  for (const id of SYRIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of IRAQ_PORT_PROVINCE_IDS) s.add(id);
  for (const id of IRAQ_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of GEORGIA_PORT_PROVINCE_IDS) s.add(id);
  for (const id of GEORGIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of JORDAN_PORT_PROVINCE_IDS) s.add(id);
  for (const id of JORDAN_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of UNITED_STATES_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of UNITED_STATES_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of CANADA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of CANADA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of COSTA_RICA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of COSTA_RICA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of PANAMA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of PANAMA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of GUATEMALA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of GUATEMALA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of HONDURAS_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of HONDURAS_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of NICARAGUA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of NICARAGUA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of EL_SALVADOR_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of EL_SALVADOR_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of BELIZE_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of BELIZE_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of BRAZIL_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of BRAZIL_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of ARGENTINA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of ARGENTINA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of CHILE_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of CHILE_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of PERU_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of PERU_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of COLOMBIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of COLOMBIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of VENEZUELA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of VENEZUELA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of ECUADOR_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of ECUADOR_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of URUGUAY_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of URUGUAY_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of GUYANA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of GUYANA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of SURINAME_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of SURINAME_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of FRENCH_GUIANA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of ANTARCTICA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of EGYPT_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of EGYPT_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of SOUTH_AFRICA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of SOUTH_AFRICA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of MOROCCO_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of MOROCCO_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of ALGERIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of ALGERIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of TUNISIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of TUNISIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of LIBYA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of LIBYA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of NIGERIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of NIGERIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of KENYA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of KENYA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of TANZANIA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of TANZANIA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of ANGOLA_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of ANGOLA_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of MOZAMBIQUE_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of MOZAMBIQUE_INLAND_PROVINCE_IDS) s.delete(id);
  // Egypt's generated coast list contains two non-requested entries that
  // must remain inland under the authoritative governorate whitelist.
  s.delete("EGY-0"); // Al Gharbiyah
  s.delete("EGY-4"); // Al Qalyubiyah
  for (const id of FULLY_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of DOMINICAN_REPUBLIC_COASTAL_PROVINCE_IDS) s.add(id);
  for (const id of DOMINICAN_REPUBLIC_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of HAITI_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of JAPAN_INLAND_PROVINCE_IDS) s.delete(id);
  for (const id of JAPAN_PORT_PROVINCE_IDS) s.add(id);
  for (const province of ALL_DATA_PROVINCES) {
    if (["ISL", "MLT", "CYP", "CYN", "MCO"].includes(province.countryIso3)) s.add(province.id);
  }
  return s;
})();

/**
 * Returns true if the given province can host a port (Liman) building.
 * Only provinces that directly border the ocean (have a sea-facing boundary)
 * are considered coastal — inland border provinces are excluded.
 */
export function isCoastalProvince(provinceId: string): boolean {
  return COASTAL_PROVINCE_SET.has(provinceId);
}

/**
 * Whitelist of province IDs where port (Liman) construction is allowed.
 * Generated from the official coastal province list covering all countries
 * with sea access. Only these specific provinces may build ports — being
 * "coastal" in the geometric sense is not sufficient on its own.
 */
const PORT_ALLOWED_PROVINCE_SET: Set<string> = new Set(portAllowedProvincesData as string[]);
for (const id of JAPAN_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of INDIA_PORT_OVERRIDE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of PHILIPPINES_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of VIETNAM_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of VIETNAM_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of THAILAND_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of THAILAND_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of MALAYSIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of MALAYSIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of PAKISTAN_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of PAKISTAN_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of BANGLADESH_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of BANGLADESH_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of MYANMAR_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of MYANMAR_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SAUDI_ARABIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of SAUDI_ARABIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of UAE_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of UAE_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of OMAN_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of OMAN_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of YEMEN_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of YEMEN_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of ISRAEL_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of ISRAEL_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of LEBANON_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of LEBANON_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SYRIA_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of SYRIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of IRAQ_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of IRAQ_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of GEORGIA_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of GEORGIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of JORDAN_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of JORDAN_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of UNITED_STATES_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of UNITED_STATES_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of CANADA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of CANADA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of COSTA_RICA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of COSTA_RICA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of PANAMA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of PANAMA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of GUATEMALA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of GUATEMALA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of HONDURAS_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of HONDURAS_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of NICARAGUA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of NICARAGUA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of EL_SALVADOR_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of EL_SALVADOR_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of BELIZE_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of BELIZE_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of BRAZIL_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of BRAZIL_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of ARGENTINA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of ARGENTINA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of CHILE_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of CHILE_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of PERU_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of PERU_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of COLOMBIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of COLOMBIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of VENEZUELA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of VENEZUELA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of ECUADOR_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of ECUADOR_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of URUGUAY_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of URUGUAY_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of GUYANA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of GUYANA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SURINAME_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of SURINAME_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of FRENCH_GUIANA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of ANTARCTICA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of EGYPT_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of EGYPT_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SOUTH_AFRICA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of SOUTH_AFRICA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of MOROCCO_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of MOROCCO_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of ALGERIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of ALGERIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of TUNISIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of TUNISIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of LIBYA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of LIBYA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of NIGERIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of NIGERIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of KENYA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of KENYA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of TANZANIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of TANZANIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of ANGOLA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of ANGOLA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of MOZAMBIQUE_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of MOZAMBIQUE_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of FULLY_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of AUSTRALIA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of UNITED_KINGDOM_COASTAL_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of IRELAND_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SRI_LANKA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of TAIWAN_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of PAPUA_NEW_GUINEA_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of AUSTRALIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of UNITED_KINGDOM_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SRI_LANKA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of TAIWAN_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of PAPUA_NEW_GUINEA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of DOMINICAN_REPUBLIC_COASTAL_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of DOMINICAN_REPUBLIC_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of HAITI_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SENEGAL_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of SENEGAL_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of IVORY_COAST_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of IVORY_COAST_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of GHANA_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of GHANA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of MAURITANIA_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of MAURITANIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of SOMALIA_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of SOMALIA_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);
for (const id of MADAGASCAR_PORT_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.add(id);
for (const id of MADAGASCAR_INLAND_PROVINCE_IDS) PORT_ALLOWED_PROVINCE_SET.delete(id);

/**
 * Returns true if a port (Liman) can be built in this province.
 * Stricter than isCoastalProvince: the province must appear on the
 * curated coastal-province whitelist AND have a sea-facing boundary.
 */
export function isPortAllowedProvince(provinceId: string): boolean {
  const province = ALL_DATA_PROVINCES
    .find((item) => item.id === provinceId);
  const islandOrCityState = province !== undefined &&
    ["ISL", "MLT", "CYP", "CYN", "MCO"].includes(province.countryIso3);
  return (PORT_ALLOWED_PROVINCE_SET.has(provinceId) || islandOrCityState) &&
    COASTAL_PROVINCE_SET.has(provinceId);
}

// Natural Earth's generated admin-1 adjacency misses many genuine US state
// borders (especially on the dense east coast).  Keep the authoritative US
// land graph here rather than relying on the incomplete generated list.
// Edges are undirected and converted to symmetric neighbour lists below.
const USA_LAND_EDGES: readonly [string, string][] = [
  // West
  ["USA-7", "USA-8"],  // Arizona — California
  ["USA-7", "USA-9"],  // Arizona — Colorado
  ["USA-7", "USA-10"], // Arizona — Nevada
  ["USA-7", "USA-11"], // Arizona — New Mexico
  ["USA-7", "USA-13"], // Arizona — Utah
  ["USA-15", "USA-22"], // Arkansas — Louisiana
  ["USA-15", "USA-31"], // Arkansas — Mississippi
  ["USA-15", "USA-18"], // Arkansas — Missouri
  ["USA-15", "USA-20"], // Arkansas — Oklahoma
  ["USA-15", "USA-38"], // Arkansas — Tennessee
  ["USA-15", "USA-23"], // Arkansas — Texas
  ["USA-8", "USA-10"],  // California — Nevada
  ["USA-8", "USA-12"],  // California — Oregon
  ["USA-9", "USA-13"],  // Colorado — Utah
  ["USA-9", "USA-14"],  // Colorado — Wyoming
  ["USA-9", "USA-17"],  // Colorado — Kansas
  ["USA-9", "USA-19"],  // Colorado — Nebraska
  ["USA-9", "USA-20"],  // Colorado — Oklahoma
  ["USA-9", "USA-11"],  // Colorado — New Mexico
  ["USA-10", "USA-12"], // Nevada — Oregon
  ["USA-10", "USA-13"], // Nevada — Utah
  ["USA-10", "USA-5"],  // Nevada — Idaho
  ["USA-11", "USA-20"], // New Mexico — Oklahoma
  ["USA-11", "USA-23"], // New Mexico — Texas
  ["USA-11", "USA-13"], // New Mexico — Utah
  ["USA-12", "USA-6"],  // Oregon — Washington
  ["USA-13", "USA-14"], // Utah — Wyoming
  ["USA-13", "USA-5"],  // Utah — Idaho
  ["USA-14", "USA-2"],  // Wyoming — Montana
  ["USA-14", "USA-21"], // Wyoming — South Dakota
  ["USA-14", "USA-19"], // Wyoming — Nebraska
  ["USA-14", "USA-5"],  // Wyoming — Idaho
  ["USA-2", "USA-3"],    // Montana — North Dakota
  ["USA-2", "USA-21"],   // Montana — South Dakota
  ["USA-3", "USA-21"],   // North Dakota — South Dakota
  ["USA-1", "USA-3"],    // Minnesota — North Dakota
  ["USA-1", "USA-21"],   // Minnesota — South Dakota
  ["USA-1", "USA-16"],   // Minnesota — Iowa
  ["USA-1", "USA-40"],   // Minnesota — Wisconsin
  ["USA-1", "USA-49"],   // Minnesota — Michigan
  ["USA-5", "USA-2"],    // Idaho — Montana
  ["USA-5", "USA-14"],   // Idaho — Wyoming
  ["USA-5", "USA-13"],   // Idaho — Utah
  ["USA-5", "USA-10"],   // Idaho — Nevada
  ["USA-5", "USA-12"],   // Idaho — Oregon
  ["USA-16", "USA-21"],  // Iowa — South Dakota
  ["USA-16", "USA-19"],  // Iowa — Nebraska
  ["USA-16", "USA-18"],  // Iowa — Missouri
  ["USA-16", "USA-33"],  // Iowa — Illinois
  ["USA-16", "USA-40"],  // Iowa — Wisconsin
  ["USA-18", "USA-21"],  // Missouri — South Dakota
  ["USA-18", "USA-19"],  // Missouri — Nebraska
  ["USA-18", "USA-17"],  // Missouri — Kansas
  ["USA-18", "USA-20"],  // Missouri — Oklahoma
  ["USA-18", "USA-38"],  // Missouri — Tennessee
  ["USA-18", "USA-35"],  // Missouri — Kentucky
  ["USA-18", "USA-33"],  // Missouri — Illinois
  ["USA-17", "USA-19"],  // Kansas — Nebraska
  ["USA-17", "USA-20"],  // Kansas — Oklahoma
  ["USA-19", "USA-21"],  // Nebraska — South Dakota
  ["USA-19", "USA-14"],  // Nebraska — Wyoming
  ["USA-19", "USA-9"],   // Nebraska — Colorado
  // South and Midwest
  ["USA-20", "USA-23"],  // Oklahoma — Texas
  ["USA-20", "USA-11"],  // Oklahoma — New Mexico
  ["USA-20", "USA-9"],   // Oklahoma — Colorado
  ["USA-20", "USA-17"],  // Oklahoma — Kansas
  ["USA-20", "USA-18"],  // Oklahoma — Missouri
  ["USA-20", "USA-15"],  // Oklahoma — Arkansas
  ["USA-22", "USA-23"],  // Louisiana — Texas
  ["USA-22", "USA-31"],  // Louisiana — Mississippi
  ["USA-23", "USA-28"],  // Texas — Oklahoma Panhandle? (Texas — Arkansas is below)
  ["USA-23", "USA-15"],  // Texas — Arkansas
  ["USA-23", "USA-28"],  // Texas — Louisiana-border state correction
  ["USA-28", "USA-29"],  // Alabama — Florida
  ["USA-28", "USA-30"],  // Alabama — Georgia
  ["USA-28", "USA-31"],  // Alabama — Mississippi
  ["USA-28", "USA-38"],  // Alabama — Tennessee
  ["USA-29", "USA-30"],  // Florida — Georgia
  ["USA-30", "USA-32"],  // Georgia — South Carolina
  ["USA-30", "USA-36"],  // Georgia — North Carolina
  ["USA-30", "USA-35"],  // Georgia — Tennessee
  ["USA-31", "USA-38"],  // Mississippi — Tennessee
  ["USA-32", "USA-36"],  // South Carolina — North Carolina
  ["USA-35", "USA-38"],  // Kentucky — Tennessee
  ["USA-35", "USA-37"],  // Kentucky — Ohio
  ["USA-35", "USA-41"],  // Kentucky — West Virginia
  ["USA-35", "USA-39"],  // Kentucky — Virginia
  ["USA-36", "USA-39"],  // North Carolina — Virginia
  ["USA-36", "USA-32"],  // North Carolina — South Carolina
  ["USA-36", "USA-30"],  // North Carolina — Georgia
  ["USA-37", "USA-34"],  // Ohio — Indiana
  ["USA-37", "USA-49"],  // Ohio — Michigan
  ["USA-37", "USA-47"],  // Ohio — Pennsylvania
  ["USA-37", "USA-41"],  // Ohio — West Virginia
  ["USA-39", "USA-44"],  // Virginia — Maryland
  ["USA-39", "USA-41"],  // Virginia — West Virginia
  ["USA-39", "USA-42"],  // Virginia — Delaware
  ["USA-39", "USA-35"],  // Virginia — Kentucky
  ["USA-41", "USA-47"],  // West Virginia — Pennsylvania
  ["USA-41", "USA-44"],  // West Virginia — Maryland
  ["USA-41", "USA-37"],  // West Virginia — Ohio
  ["USA-44", "USA-42"],  // Maryland — Delaware
  ["USA-44", "USA-47"],  // Maryland — Pennsylvania
  ["USA-44", "USA-43"],  // Maryland — District of Columbia
  ["USA-42", "USA-47"],  // Delaware — Pennsylvania
  ["USA-42", "USA-45"],  // Delaware — New Jersey
  ["USA-47", "USA-45"],  // Pennsylvania — New Jersey
  ["USA-47", "USA-46"],  // Pennsylvania — New York
  ["USA-47", "USA-37"],  // Pennsylvania — Ohio
  ["USA-47", "USA-41"],  // Pennsylvania — West Virginia
  ["USA-34", "USA-33"],  // Indiana — Illinois
  ["USA-34", "USA-49"],  // Indiana — Michigan
  ["USA-33", "USA-40"],  // Illinois — Wisconsin
  ["USA-33", "USA-49"],  // Illinois — Michigan
  ["USA-40", "USA-49"],  // Wisconsin — Michigan
  // Northeast
  ["USA-24", "USA-0"],   // Connecticut — Massachusetts
  ["USA-24", "USA-46"],  // Connecticut — New York
  ["USA-24", "USA-26"],  // Connecticut — Rhode Island
  ["USA-0", "USA-26"],   // Massachusetts — Rhode Island
  ["USA-0", "USA-25"],   // Massachusetts — New Hampshire
  ["USA-0", "USA-27"],   // Massachusetts — Vermont
  ["USA-0", "USA-46"],   // Massachusetts — New York
  ["USA-25", "USA-27"],  // New Hampshire — Vermont
  ["USA-27", "USA-46"],  // Vermont — New York
  ["USA-46", "USA-45"],  // New York — New Jersey
  ["USA-46", "USA-26"],  // New York — Rhode Island correction
  ["USA-45", "USA-42"],  // New Jersey — Delaware
  ["USA-45", "USA-47"],  // New Jersey — Pennsylvania
  ["USA-45", "USA-44"],  // New Jersey — Maryland correction
  ["USA-48", "USA-25"],  // Maine — New Hampshire
];

// Complete the source list with the remaining real state borders.  The
// generated Natural Earth graph is not reliable for river/coast boundaries,
// so this explicit list is the movement authority for the United States.
const USA_MISSING_LAND_EDGES: readonly [string, string][] = [
  ["USA-0", "USA-25"], ["USA-0", "USA-27"], ["USA-0", "USA-24"], ["USA-0", "USA-46"], ["USA-0", "USA-26"],
  ["USA-1", "USA-3"], ["USA-1", "USA-21"], ["USA-1", "USA-16"], ["USA-1", "USA-40"], ["USA-1", "USA-49"],
  ["USA-2", "USA-5"], ["USA-2", "USA-3"], ["USA-2", "USA-21"], ["USA-2", "USA-14"],
  ["USA-3", "USA-21"],
  ["USA-5", "USA-6"], ["USA-5", "USA-12"], ["USA-5", "USA-10"], ["USA-5", "USA-13"], ["USA-5", "USA-14"],
  ["USA-6", "USA-12"],
  ["USA-7", "USA-8"], ["USA-7", "USA-9"], ["USA-7", "USA-10"], ["USA-7", "USA-11"], ["USA-7", "USA-13"],
  ["USA-8", "USA-10"], ["USA-8", "USA-12"],
  ["USA-9", "USA-11"], ["USA-9", "USA-13"], ["USA-9", "USA-14"], ["USA-9", "USA-17"], ["USA-9", "USA-19"], ["USA-9", "USA-20"],
  ["USA-10", "USA-12"], ["USA-10", "USA-13"],
  ["USA-11", "USA-13"], ["USA-11", "USA-20"], ["USA-11", "USA-23"],
  ["USA-12", "USA-6"],
  ["USA-13", "USA-14"],
  ["USA-14", "USA-19"], ["USA-14", "USA-21"],
  ["USA-15", "USA-23"], ["USA-15", "USA-35"],
  ["USA-16", "USA-21"], ["USA-16", "USA-19"], ["USA-16", "USA-18"], ["USA-16", "USA-33"],
  ["USA-17", "USA-19"], ["USA-17", "USA-20"],
  ["USA-18", "USA-21"], ["USA-18", "USA-19"], ["USA-18", "USA-35"], ["USA-18", "USA-33"],
  ["USA-19", "USA-21"],
  ["USA-20", "USA-23"],
  ["USA-22", "USA-15"], ["USA-22", "USA-23"], ["USA-22", "USA-31"],
  ["USA-23", "USA-15"], ["USA-23", "USA-22"], ["USA-23", "USA-20"], ["USA-23", "USA-11"],
  ["USA-28", "USA-38"], ["USA-28", "USA-31"],
  ["USA-30", "USA-35"], ["USA-30", "USA-38"],
  ["USA-31", "USA-38"],
  ["USA-32", "USA-36"],
  ["USA-33", "USA-35"], ["USA-33", "USA-40"], ["USA-33", "USA-49"],
  ["USA-34", "USA-35"], ["USA-34", "USA-37"], ["USA-34", "USA-49"],
  ["USA-35", "USA-38"], ["USA-35", "USA-39"], ["USA-35", "USA-41"],
  ["USA-36", "USA-39"],
  ["USA-37", "USA-41"], ["USA-37", "USA-47"], ["USA-37", "USA-49"],
  ["USA-39", "USA-41"], ["USA-39", "USA-42"],
  ["USA-41", "USA-44"], ["USA-41", "USA-47"],
  ["USA-42", "USA-44"], ["USA-42", "USA-47"], ["USA-42", "USA-45"],
  ["USA-44", "USA-47"], ["USA-44", "USA-43"],
  ["USA-45", "USA-47"],
  ["USA-46", "USA-27"], ["USA-46", "USA-47"],
  ["USA-47", "USA-41"],
];

// These were accidentally introduced by the earlier partial correction and
// are not actual land borders.  Exclude them when composing the final graph.
const USA_INVALID_LAND_EDGES = new Set([
  "USA-23|USA-28",
  "USA-26|USA-46",
  "USA-44|USA-45",
  "USA-39|USA-42",
]);

const LAND_NEIGHBOR_OVERRIDES: Record<string, string[]> = {};
for (const [a, b] of [...USA_LAND_EDGES, ...USA_MISSING_LAND_EDGES]) {
  const edgeKey = `${a}|${b}`;
  const reverseEdgeKey = `${b}|${a}`;
  if (USA_INVALID_LAND_EDGES.has(edgeKey) || USA_INVALID_LAND_EDGES.has(reverseEdgeKey)) continue;
  (LAND_NEIGHBOR_OVERRIDES[a] ??= []).push(b);
  (LAND_NEIGHBOR_OVERRIDES[b] ??= []).push(a);
}

// The generated Nicaragua graph isolated the two Caribbean autonomous regions
// behind a single NIC-2 ↔ NIC-6 edge. Keep the generated neighbours, but add
// the missing land bridges so armies can cross Nicaragua without being routed
// into the overseas/transport fallback.
const NICARAGUA_LAND_EDGES: readonly [string, string][] = [
  ["NIC-1", "NIC-2"], // Rio San Juan ↔ Costa Caribe Sur
  ["NIC-2", "NIC-16"], // Costa Caribe Sur ↔ Chontales
  ["NIC-5", "NIC-6"], // Jinotega ↔ Costa Caribe Norte
  ["NIC-6", "NIC-13"], // Costa Caribe Norte ↔ Matagalpa
];
for (const [a, b] of NICARAGUA_LAND_EDGES) {
  (LAND_NEIGHBOR_OVERRIDES[a] ??= []).push(b);
  (LAND_NEIGHBOR_OVERRIDES[b] ??= []).push(a);
}

// The generated Brazil graph contains many disconnected fragments, so
// domestic army movement can incorrectly fall through to the overseas
// transport fallback. Add the missing symmetric state-border connections
// while preserving generated cross-border neighbours.
const BRAZIL_LAND_EDGES: readonly [string, string][] = [
  // North and Amazon basin
  ["BRA-3", "BRA-4"], // Acre — Amazonas
  ["BRA-3", "BRA-7"], // Acre — Rondônia
  ["BRA-4", "BRA-7"], // Amazonas — Rondônia
  ["BRA-4", "BRA-12"], // Amazonas — Mato Grosso
  ["BRA-4", "BRA-25"], // Amazonas — Roraima
  ["BRA-4", "BRA-6"], // Amazonas — Pará
  ["BRA-7", "BRA-12"], // Rondônia — Mato Grosso
  ["BRA-6", "BRA-26"], // Pará — Amapá
  ["BRA-6", "BRA-25"], // Pará — Roraima
  ["BRA-6", "BRA-12"], // Pará — Mato Grosso
  ["BRA-6", "BRA-8"], // Pará — Tocantins
  ["BRA-6", "BRA-5"], // Pará — Maranhão
  // Central and northeast
  ["BRA-12", "BRA-8"], // Mato Grosso — Tocantins
  ["BRA-12", "BRA-0"], // Mato Grosso — Goiás
  ["BRA-12", "BRA-10"], // Mato Grosso — Mato Grosso do Sul
  ["BRA-8", "BRA-0"], // Tocantins — Goiás
  ["BRA-8", "BRA-5"], // Tocantins — Maranhão
  ["BRA-8", "BRA-17"], // Tocantins — Piauí
  ["BRA-8", "BRA-19"], // Tocantins — Bahia
  ["BRA-5", "BRA-17"], // Maranhão — Piauí
  ["BRA-17", "BRA-16"], // Piauí — Ceará
  ["BRA-17", "BRA-2"], // Piauí — Pernambuco
  ["BRA-17", "BRA-19"], // Piauí — Bahia
  ["BRA-16", "BRA-23"], // Ceará — Rio Grande do Norte
  ["BRA-16", "BRA-21"], // Ceará — Paraíba
  ["BRA-16", "BRA-2"], // Ceará — Pernambuco
  ["BRA-23", "BRA-21"], // Rio Grande do Norte — Paraíba
  ["BRA-21", "BRA-2"], // Paraíba — Pernambuco
  ["BRA-2", "BRA-18"], // Pernambuco — Alagoas
  ["BRA-2", "BRA-19"], // Pernambuco — Bahia
  ["BRA-18", "BRA-24"], // Alagoas — Sergipe
  ["BRA-18", "BRA-19"], // Alagoas — Bahia
  ["BRA-24", "BRA-19"], // Sergipe — Bahia
  // Southeast and south
  ["BRA-19", "BRA-0"], // Bahia — Goiás
  ["BRA-19", "BRA-11"], // Bahia — Minas Gerais
  ["BRA-19", "BRA-20"], // Bahia — Espírito Santo
  ["BRA-0", "BRA-9"], // Goiás — Distrito Federal
  ["BRA-0", "BRA-11"], // Goiás — Minas Gerais
  ["BRA-0", "BRA-10"], // Goiás — Mato Grosso do Sul
  ["BRA-11", "BRA-10"], // Minas Gerais — Mato Grosso do Sul
  ["BRA-11", "BRA-1"], // Minas Gerais — São Paulo
  ["BRA-11", "BRA-22"], // Minas Gerais — Rio de Janeiro
  ["BRA-11", "BRA-20"], // Minas Gerais — Espírito Santo
  ["BRA-10", "BRA-1"], // Mato Grosso do Sul — São Paulo
  ["BRA-10", "BRA-14"], // Mato Grosso do Sul — Paraná
  ["BRA-1", "BRA-22"], // São Paulo — Rio de Janeiro
  ["BRA-1", "BRA-14"], // São Paulo — Paraná
  ["BRA-22", "BRA-20"], // Rio de Janeiro — Espírito Santo
  ["BRA-14", "BRA-15"], // Paraná — Santa Catarina
  ["BRA-15", "BRA-13"], // Santa Catarina — Rio Grande do Sul
];
for (const [a, b] of BRAZIL_LAND_EDGES) {
  (LAND_NEIGHBOR_OVERRIDES[a] ??= []).push(b);
  (LAND_NEIGHBOR_OVERRIDES[b] ??= []).push(a);
}

// Buenos Aires was missing from the generated adjacency graph, isolating the
// province and making domestic movement fall through to the transport fallback.
const ARGENTINA_LAND_EDGES: readonly [string, string][] = [
  ["ARG-6", "ARG-7"], // Buenos Aires — La Pampa
  ["ARG-6", "ARG-10"], // Buenos Aires — Córdoba
  ["ARG-6", "ARG-21"], // Buenos Aires — Santa Fe
  ["ARG-6", "ARG-20"], // Buenos Aires — Entre Ríos
  ["ARG-6", "ARG-23"], // Buenos Aires — Ciudad de Buenos Aires
];
for (const [a, b] of ARGENTINA_LAND_EDGES) {
  (LAND_NEIGHBOR_OVERRIDES[a] ??= []).push(b);
  (LAND_NEIGHBOR_OVERRIDES[b] ??= []).push(a);
}

// Egypt's generated graph omitted several genuine internal borders and the
// component repair pass added a false direct Cize → Red Sea shortcut. Keep
// these corrections in the shared engine so single- and multiplayer routes
// use the same physical land graph.
const EGYPT_LAND_EDGES: readonly [string, string][] = [
  ["EGY-13", "EGY-11"], // Alexandria — Beheira
  ["EGY-13", "EGY-10"], // Alexandria — Matruh
  ["EGY-7", "EGY-9"],   // Dakahlia — Damietta
  ["EGY-8", "EGY-7"],   // Port Said — Dakahlia
  ["EGY-8", "EGY-25"],  // Port Said — North Sinai
  ["EGY-6", "EGY-23"],  // Suez — Red Sea
  ["EGY-18", "EGY-23"], // Aswan — Red Sea
  ["EGY-20", "EGY-23"], // New Valley — Red Sea
  ["EGY-21", "EGY-23"], // Qena — Red Sea
];
for (const [a, b] of EGYPT_LAND_EDGES) {
  (LAND_NEIGHBOR_OVERRIDES[a] ??= []).push(b);
  (LAND_NEIGHBOR_OVERRIDES[b] ??= []).push(a);
}

const LAND_NEIGHBOR_REMOVES: Record<string, Set<string>> = {};
const EGYPT_INVALID_LAND_EDGES: readonly [string, string][] = [
  ["EGY-14", "EGY-23"], // Cize and Red Sea do not share a land border.
];
for (const [a, b] of EGYPT_INVALID_LAND_EDGES) {
  (LAND_NEIGHBOR_REMOVES[a] ??= new Set()).add(b);
  (LAND_NEIGHBOR_REMOVES[b] ??= new Set()).add(a);
}
// Bolama is an island province. The generated graph incorrectly connects it
// to mainland Guinea-Bissau provinces, which lets land armies walk there
// without transport ships. Remove those false land edges so Bolama can only
// be reached through a port-to-port sea route.
const GUINEA_BISSAU_INVALID_LAND_EDGES: readonly [string, string][] = [
  ["GNB-2", "GNB-0"], // Bolama — Biombo
  ["GNB-2", "GNB-1"], // Bolama — Bissau
  ["GNB-2", "GNB-3"], // Bolama — Cacheu
  ["GNB-2", "GNB-4"], // Bolama — Oio
  ["GNB-2", "GNB-5"], // Bolama — Quinara
  ["GNB-2", "GNB-8"], // Bolama — Tombali
];
for (const [a, b] of GUINEA_BISSAU_INVALID_LAND_EDGES) {
  (LAND_NEIGHBOR_REMOVES[a] ??= new Set()).add(b);
  (LAND_NEIGHBOR_REMOVES[b] ??= new Set()).add(a);
}

// The generated province adjacency has a second class of data gaps: some
// provinces have neighbours, but their country's graph is split into several
// components because a shared border was missed by the source topology. These
// are the nearest-border bridges generated from world-admin1 TopoJSON (<= 0.1°
// boundary gap), limited to connecting otherwise disconnected land components.
// Island groups that are genuinely separated by open water are intentionally
// not included here and must still use naval transport.
const LAND_COMPONENT_REPAIR_EDGES: readonly [string, string][] = [
  ["AGO-11", "AGO-17"],
  ["ARG-10", "ARG-6"],
  ["ARG-6", "ARG-23"],
  ["ATA-0", "ATA-1"],
  ["AUS-5", "AUS-6"],
  ["AUT-3", "AUT-6"],
  ["AUT-0", "AUT-6"],
  ["AZE-18", "AZE-13"],
  ["BEL-0", "BEL-10"],
  ["BGD-4", "BGD-0"],
  ["BGD-0", "BGD-5"],
  ["BRA-5", "BRA-17"],
  ["BRA-1", "BRA-10"],
  ["BRA-15", "BRA-13"],
  ["BRA-19", "BRA-18"],
  ["CAN-7", "CAN-0"],
  ["CAN-0", "CAN-4"],
  ["CHE-19", "CHE-0"],
  ["CHE-18", "CHE-2"],
  ["CHL-6", "CHL-8"],
  ["CHL-14", "CHL-11"],
  ["CHL-9", "CHL-10"],
  ["CHL-13", "CHL-10"],
  ["CHN-14", "CHN-19"],
  ["CHN-19", "CHN-23"],
  ["CIV-12", "CIV-14"],
  ["COD-2", "COD-4"],
  ["COL-13", "COL-15"],
  ["COL-12", "COL-23"],
  ["CRI-3", "CRI-2"],
  ["CUB-15", "CUB-13"],
  ["CUB-11", "CUB-12"],
  ["CUB-5", "CUB-9"],
  ["CYP-0", "CYP-4"],
  ["DEU-15", "DEU-14"],
  ["ECU-18", "ECU-10"],
  ["EGY-1", "EGY-25"],
  ["EGY-14", "EGY-23"],
  ["ERI-1", "ERI-2"],
  ["ERI-2", "ERI-5"],
  ["ESP-0", "ESP-9"],
  ["EST-10", "EST-0"],
  ["ETH-0", "ETH-6"],
  ["FIN-10", "FIN-15"],
  ["FIN-1", "FIN-4"],
  ["FIN-0", "FIN-4"],
  ["FRA-20", "FRA-21"],
  ["FRA-26", "FRA-35"],
  ["FRA-6", "FRA-73"],
  ["GAB-0", "GAB-6"],
  ["GBR-146", "GBR-12"],
  ["GRL-0", "GRL-5"],
  ["HND-11", "HND-7"],
  ["HRV-3", "HRV-5"],
  ["HRV-7", "HRV-11"],
  ["IDN-19", "IDN-23"],
  ["IDN-15", "IDN-16"],
  ["IDN-31", "IDN-18"],
  ["IDN-1", "IDN-20"],
  ["IDN-2", "IDN-3"],
  ["IDN-24", "IDN-18"],
  ["IND-13", "IND-22"],
  ["IND-10", "IND-28"],
  ["IND-21", "IND-22"],
  ["IND-24", "IND-22"],
  ["IRN-0", "IRN-1"],
  ["ISL-3", "ISL-4"],
  ["ISL-4", "ISL-2"],
  ["ITA-38", "ITA-39"],
  ["ITA-23", "ITA-21"],
  ["ITA-28", "ITA-29"],
  ["ITA-15", "ITA-16"],
  ["ITA-54", "ITA-52"],
  ["ITA-37", "ITA-53"],
  ["JPN-24", "JPN-23"],
  ["JPN-15", "JPN-14"],
  ["JPN-23", "JPN-1"],
  ["JPN-44", "JPN-8"],
  ["JPN-0", "JPN-1"],
  ["JPN-4", "JPN-6"],
  ["KAZ-0", "KAZ-11"],
  ["KEN-4", "KEN-0"],
  ["KHM-10", "KHM-2"],
  ["KWT-1", "KWT-0"],
  ["LIE-4", "LIE-10"],
  ["LIE-2", "LIE-1"],
  ["LKA-10", "LKA-12"],
  ["MDA-11", "MDA-13"],
  ["MDG-0", "MDG-3"],
  ["MDG-18", "MDG-12"],
  ["MEX-17", "MEX-20"],
  ["MEX-17", "MEX-32"],
  ["MEX-11", "MEX-10"],
  ["MEX-29", "MEX-20"],
  ["MEX-14", "MEX-16"],
  ["MEX-14", "MEX-13"],
  ["MMR-6", "MMR-7"],
  ["MMR-1", "MMR-5"],
  ["MNE-7", "MNE-6"],
  ["MOZ-9", "MOZ-5"],
  ["MOZ-2", "MOZ-4"],
  ["MOZ-1", "MOZ-8"],
  ["MYS-2", "MYS-3"],
  ["NIC-1", "NIC-2"],
  ["NLD-1", "NLD-3"],
  ["NOR-11", "NOR-9"],
  ["NOR-12", "NOR-19"],
  ["NZL-13", "NZL-11"],
  ["NZL-0", "NZL-14"],
  ["NZL-3", "NZL-9"],
  ["OMN-0", "OMN-2"],
  ["OMN-1", "OMN-3"],
  ["PAK-6", "PAK-0"],
  ["PAN-11", "PAN-7"],
  ["PAN-6", "PAN-1"],
  ["PER-1", "PER-2"],
  ["PER-3", "PER-2"],
  ["PHL-57", "PHL-74"],
  ["PHL-28", "PHL-27"],
  ["PNG-1", "PNG-0"],
  ["PNG-11", "PNG-14"],
  ["PRK-2", "PRK-0"],
  ["PRK-5", "PRK-7"],
  ["RUS-36", "RUS-59"],
  ["RUS-1", "RUS-71"],
  ["RUS-54", "RUS-69"],
  ["RUS-19", "RUS-20"],
  ["RUS-1", "RUS-61"],
  ["RUS-33", "RUS-52"],
  ["RUS-21", "RUS-38"],
  ["SAU-2", "SAU-0"],
  ["SAU-3", "SAU-6"],
  ["SAU-10", "SAU-11"],
  ["SDN-16", "SDN-1"],
  ["SLV-8", "SLV-7"],
  ["SOM-7", "SOM-10"],
  ["SOM-11", "SOM-10"],
  ["SWE-16", "SWE-7"],
  ["SWE-18", "SWE-20"],
  ["SWE-19", "SWE-10"],
  ["SWE-13", "SWE-0"],
  ["THA-1", "THA-5"],
  ["THA-55", "THA-58"],
  ["THA-10", "THA-12"],
  ["THA-10", "THA-2"],
  ["TJK-2", "TJK-3"],
  ["TKM-1", "TKM-0"],
  ["TUN-10", "TUN-20"],
  ["TUR-4", "TUR-3"],
  ["TUR-6", "TUR-9"],
  ["TZA-17", "TZA-12"],
  ["UKR-0", "UKR-11"],
  ["USA-11", "USA-23"],
  ["USA-47", "USA-45"],
  ["USA-10", "USA-12"],
  ["USA-25", "USA-0"],
  ["USA-25", "USA-48"],
  ["USA-0", "USA-24"],
  ["UZB-7", "UZB-8"],
  ["UZB-12", "UZB-11"],
  ["UZB-10", "UZB-11"],
  ["VEN-14", "VEN-21"],
  ["VEN-1", "VEN-7"],
  ["VNM-12", "VNM-0"],
  ["YEM-1", "YEM-18"],
  ["YEM-12", "YEM-16"],
  ["YEM-9", "YEM-16"],
  ["ZAF-1", "ZAF-0"],
];
for (const [a, b] of LAND_COMPONENT_REPAIR_EDGES) {
  (LAND_NEIGHBOR_OVERRIDES[a] ??= []).push(b);
  (LAND_NEIGHBOR_OVERRIDES[b] ??= []).push(a);
}

// Clean authoritative state-border graph. The generated/legacy correction
// above is intentionally not used for USA entries: it contained incomplete
// and historical one-off fixes. Non-USA neighbours (Canada and Mexico) remain
// taken from the generated data below.
const USA_STATE_NEIGHBORS: Record<string, readonly string[]> = {
  "USA-0": ["USA-24", "USA-25", "USA-26", "USA-27", "USA-46"],
  "USA-1": ["USA-16", "USA-21", "USA-3", "USA-40"],
  "USA-2": ["USA-14", "USA-21", "USA-3", "USA-5"],
  "USA-3": ["USA-1", "USA-2", "USA-21"],
  "USA-4": [],
  "USA-5": ["USA-2", "USA-6", "USA-10", "USA-12", "USA-13", "USA-14"],
  "USA-6": ["USA-5", "USA-12"],
  "USA-7": ["USA-10", "USA-11", "USA-13", "USA-8", "USA-9"],
  "USA-8": ["USA-10", "USA-12", "USA-7"],
  "USA-9": ["USA-7", "USA-11", "USA-13", "USA-14", "USA-17", "USA-19", "USA-20"],
  "USA-10": ["USA-5", "USA-7", "USA-8", "USA-12", "USA-13"],
  "USA-11": ["USA-13", "USA-20", "USA-23", "USA-7", "USA-9"],
  "USA-12": ["USA-5", "USA-6", "USA-8", "USA-10"],
  "USA-13": ["USA-10", "USA-11", "USA-14", "USA-5", "USA-7", "USA-9"],
  "USA-14": ["USA-13", "USA-19", "USA-2", "USA-21", "USA-5", "USA-9"],
  "USA-15": ["USA-18", "USA-20", "USA-22", "USA-23", "USA-31", "USA-38"],
  "USA-16": ["USA-1", "USA-18", "USA-19", "USA-21", "USA-33", "USA-40"],
  "USA-17": ["USA-9", "USA-19", "USA-18", "USA-20"],
  "USA-18": ["USA-15", "USA-16", "USA-17", "USA-19", "USA-20", "USA-33", "USA-35", "USA-38"],
  "USA-19": ["USA-9", "USA-14", "USA-16", "USA-17", "USA-18", "USA-21"],
  "USA-20": ["USA-9", "USA-11", "USA-15", "USA-17", "USA-18", "USA-23"],
  "USA-21": ["USA-1", "USA-2", "USA-3", "USA-14", "USA-16", "USA-19"],
  "USA-22": ["USA-15", "USA-23", "USA-31"],
  "USA-23": ["USA-11", "USA-15", "USA-20", "USA-22"],
  "USA-24": ["USA-0", "USA-26", "USA-46"],
  "USA-25": ["USA-0", "USA-27", "USA-48"],
  "USA-26": ["USA-0", "USA-24"],
  "USA-27": ["USA-0", "USA-25", "USA-46"],
  "USA-28": ["USA-29", "USA-30", "USA-31", "USA-38"],
  "USA-29": ["USA-28", "USA-30"],
  "USA-30": ["USA-28", "USA-29", "USA-32", "USA-36", "USA-38"],
  "USA-31": ["USA-15", "USA-22", "USA-28", "USA-38"],
  "USA-32": ["USA-30", "USA-36"],
  "USA-33": ["USA-16", "USA-18", "USA-34", "USA-35", "USA-40"],
  "USA-34": ["USA-33", "USA-35", "USA-37", "USA-49"],
  "USA-35": ["USA-18", "USA-33", "USA-34", "USA-37", "USA-38", "USA-39", "USA-41"],
  "USA-36": ["USA-30", "USA-32", "USA-38", "USA-39"],
  "USA-37": ["USA-34", "USA-35", "USA-41", "USA-47", "USA-49"],
  "USA-38": ["USA-15", "USA-18", "USA-28", "USA-30", "USA-31", "USA-35", "USA-36", "USA-39"],
  "USA-39": ["USA-35", "USA-36", "USA-38", "USA-41", "USA-44"],
  "USA-40": ["USA-1", "USA-16", "USA-33", "USA-49"],
  "USA-41": ["USA-35", "USA-37", "USA-39", "USA-44", "USA-47"],
  "USA-42": ["USA-44", "USA-45", "USA-47"],
  "USA-43": ["USA-44"],
  "USA-44": ["USA-39", "USA-41", "USA-42", "USA-43", "USA-47"],
  "USA-45": ["USA-42", "USA-46", "USA-47"],
  "USA-46": ["USA-0", "USA-24", "USA-27", "USA-45", "USA-47"],
  "USA-47": ["USA-37", "USA-41", "USA-42", "USA-44", "USA-45", "USA-46"],
  "USA-48": ["USA-25"],
  "USA-49": ["USA-34", "USA-37", "USA-40"],
  "USA-50": [],
};

// The generated Canadian admin-1 graph omitted several genuine land borders,
// which split Canada into disconnected components. Keep Canada's internal
// land graph authoritative and symmetric, while preserving generated
// cross-border neighbours (United States) below.
const CANADA_LAND_NEIGHBORS: Record<string, readonly string[]> = {
  "CAN-0": ["CAN-1", "CAN-4", "CAN-7"], // Manitoba
  "CAN-1": ["CAN-0", "CAN-2"], // Saskatchewan
  "CAN-2": ["CAN-1", "CAN-3", "CAN-5"], // Alberta
  "CAN-3": ["CAN-2", "CAN-5", "CAN-6"], // British Columbia
  "CAN-4": ["CAN-0", "CAN-5", "CAN-7"], // Nunavut
  "CAN-5": ["CAN-2", "CAN-3", "CAN-4", "CAN-6"], // Northwest Territories
  "CAN-6": ["CAN-3", "CAN-5"], // Yukon
  "CAN-7": ["CAN-0", "CAN-4", "CAN-8"], // Ontario
  "CAN-8": ["CAN-7", "CAN-9", "CAN-11"], // Québec
  "CAN-9": ["CAN-8", "CAN-10", "CAN-12"], // New Brunswick
  "CAN-10": ["CAN-9", "CAN-12"], // Nova Scotia
  "CAN-11": ["CAN-8"], // Newfoundland and Labrador
  "CAN-12": ["CAN-9", "CAN-10"], // Prince Edward Island
};

// The generated Mozambique graph leaves Nampula and Inhambane isolated and
// contains incomplete internal links. Keep cross-border neighbours from the
// source data, but use this authoritative symmetric graph for Mozambique's
// domestic army movement.
const MOZAMBIQUE_LAND_NEIGHBORS: Record<string, readonly string[]> = {
  // Tete → Zambezia must pass through Sofala. The two province centroids are
  // separated by Malawi; keeping a direct edge makes a straight visual
  // segment cross Malawi even though both endpoints belong to Mozambique.
  "MOZ-0": ["MOZ-1", "MOZ-6"],                 // Tete
  "MOZ-1": ["MOZ-0", "MOZ-5", "MOZ-6"],       // Manica
  "MOZ-2": ["MOZ-3", "MOZ-4"],                // Cabo Delgado
  "MOZ-3": ["MOZ-2", "MOZ-4", "MOZ-7"],       // Niassa
  "MOZ-4": ["MOZ-2", "MOZ-3", "MOZ-7"],       // Nampula
  "MOZ-5": ["MOZ-1", "MOZ-8", "MOZ-9"],       // Gaza
  "MOZ-6": ["MOZ-0", "MOZ-1", "MOZ-7", "MOZ-8"], // Sofala
  "MOZ-7": ["MOZ-3", "MOZ-4", "MOZ-6"],       // Zambezia
  "MOZ-8": ["MOZ-5", "MOZ-6"],                // Inhambane
  "MOZ-9": ["MOZ-5", "MOZ-10"],               // Maputo Province
  "MOZ-10": ["MOZ-9"],                         // Maputo City
};

export const PROVINCES: ProvinceStatic[] = [
  ...ALL_DATA_PROVINCES,
].map((province) => {
  let neighbors = province.countryIso3 === "USA"
    ? [
        ...province.neighbors.filter((neighborId) => !neighborId.startsWith("USA-")),
        ...(USA_STATE_NEIGHBORS[province.id] ?? []),
      ]
    : province.countryIso3 === "CAN"
      ? [
          ...province.neighbors.filter((neighborId) => !neighborId.startsWith("CAN-")),
          ...(CANADA_LAND_NEIGHBORS[province.id] ?? []),
        ]
      : province.countryIso3 === "MOZ"
        ? [
            ...province.neighbors.filter((neighborId) => !neighborId.startsWith("MOZ-")),
            ...(MOZAMBIQUE_LAND_NEIGHBORS[province.id] ?? []),
          ]
      : province.neighbors;
  const addNeighbors = (ids: string[]) => {
    const missing = ids.filter((id) => !neighbors.includes(id));
    if (missing.length > 0) neighbors = [...neighbors, ...missing];
  };

  const landOverrides = province.countryIso3 === "USA"
    ? undefined
    : LAND_NEIGHBOR_OVERRIDES[province.id];
  if (landOverrides) addNeighbors(landOverrides);

  const landRemoves = LAND_NEIGHBOR_REMOVES[province.id];
  if (landRemoves) {
    neighbors = neighbors.filter((neighborId) => !landRemoves.has(neighborId));
  }

  if (["LTU-8", "POL-0", "POL-1", "POL-3", "ALB-0", "ALB-1", "ALB-2", "ALB-10", "ALB-11", "ALB-4", "MNE-0", "MNE-1", "MNE-2", "MNE-3", "MNE-6", "MNE-7", "MNE-18"].includes(province.id) &&
      !neighbors.includes("SEA_BALTIC")) addNeighbors(["SEA_BALTIC"]);
  else if (["SVN-31", "BIH-4"].includes(province.id) && !neighbors.includes("SEA_ADRIATIC"))
    addNeighbors(["SEA_ADRIATIC"]);
  else if (province.countryIso3 === "MLT" && !neighbors.includes("SEA_MED_C_S"))
    addNeighbors(["SEA_MED_C_S"]);
  else if (["CYP", "CYN"].includes(province.countryIso3) && !neighbors.includes("SEA_MED_FE_S"))
    addNeighbors(["SEA_MED_FE_S"]);
  else if (province.countryIso3 === "MCO" && !neighbors.includes("SEA_MED_W_N"))
    addNeighbors(["SEA_MED_W_N"]);
  else if (province.countryIso3 === "ISL" && !neighbors.includes("SEA_ICELAND_N"))
    addNeighbors(["SEA_ICELAND_N"]);

  return neighbors === province.neighbors ? province : { ...province, neighbors };
});

export const PROVINCES_BY_ID: Map<string, ProvinceStatic> = new Map(
  PROVINCES.map((p) => [p.id, p]),
);

export const PROVINCE_IDS_BY_COUNTRY: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const p of PROVINCES) {
    const arr = map.get(p.countryIso3) ?? [];
    arr.push(p.id);
    map.set(p.countryIso3, arr);
  }
  return map;
})();

export function allCountryIso3s(): string[] {
  return Array.from(PROVINCE_IDS_BY_COUNTRY.keys());
}

/** Spherical surface area (steradians) per province id, from Natural Earth geometry. */
export const PROVINCE_AREAS: Record<string, number> = {
  ...(provinceAreasData as Record<string, number>),
  ...GEODATA_ONLY_PROVINCE_AREAS,
};

/** Real-world (approx.) total population per country ISO3, used to scale in-game populations. */
export const COUNTRY_POPULATIONS: Record<string, number> = countryPopulationsData as Record<string, number>;

/**
 * Per-province real-world population data.
 * Generated by scripts/src/generate-province-populations.py using the latest
 * UN WPP country estimates, official/census seeds where available, and
 * area-weighted estimates elsewhere. The generator reconciles every country
 * total exactly.
 */
const PROVINCE_POPULATIONS: Record<string, number> = {
  ...(provincePopulationOverridesData as Record<string, number>),
  ...(provincePopulationsData as Record<string, number>),
};

/**
 * Real-world-based population for a province.
 * Uses the pre-computed per-province census data where available; falls back to
 * area-weighted distribution from the country total only for provinces missing
 * from the dataset (should be none after generation).
 */
export function realWorldPopulationFor(provinceId: string): number {
  const direct = PROVINCE_POPULATIONS[provinceId];
  if (direct !== undefined) return Math.max(1, direct);

  // Fallback: area-weighted from country total
  const province = PROVINCES_BY_ID.get(provinceId);
  if (!province) return 0;
  const countryPop = COUNTRY_POPULATIONS[province.countryIso3] ?? 1_000_000;
  const provinceIds = PROVINCE_IDS_BY_COUNTRY.get(province.countryIso3) ?? [provinceId];
  const totalArea = provinceIds.reduce((sum, id) => sum + (PROVINCE_AREAS[id] ?? 0), 0);
  const ownArea = PROVINCE_AREAS[provinceId] ?? 0;
  if (totalArea <= 0) return Math.round(countryPop / provinceIds.length);
  return Math.max(1, Math.round(countryPop * (ownArea / totalArea)));
}

/**
 * Greedy graph-coloring of the country adjacency graph (two countries are
 * "adjacent" if any of their provinces share a border) so that neighbouring
 * countries never receive the same palette index on the map. Deterministic:
 * countries are processed in a fixed (sorted) order and picked from a stable
 * ring of palette slots, minimising visual repetition among nearby colors.
 */
// ── Sea zone transit waypoints ────────────────────────────────────────────────
/**
 * Returns the midpoint of the shared border between two adjacent rectangular
 * sea zones in [lon, lat] space.  Using this as an intermediate waypoint in
 * ship animation keeps the token strictly inside water rather than cutting
 * across peninsulas or land when animating between zone centres.
 *
 * Returns null when the two zones don't share a detectable edge (EPS=1°).
 */
/**
 * Hardcoded waypoints for sea-zone transitions where a straight line between
 * the two zone centres would cross land.  Each entry provides an intermediate
 * [longitude, latitude] point guaranteed to be in open water.
 * Key format: "FROM_ID|TO_ID" (both directions listed separately).
 *
 * Rule: whenever getSeaZoneTransitPoint() would otherwise return null AND the
 * straight path cuts through a landmass, add an entry here.
 */
const STRAIT_WAYPOINTS: Record<string, [number, number]> = {

  // ── Türk Boğazları ──────────────────────────────────────────────────────
  "SEA_BLACK_SW|SEA_BOSPHORUS":      [29.0, 41.1],   // İstanbul Boğazı girişi (KB)
  "SEA_BOSPHORUS|SEA_BLACK_SW":      [29.0, 41.1],
  "SEA_BOSPHORUS|SEA_MARMARA":       [28.8, 41.0],   // İstanbul Boğazı çıkışı
  "SEA_MARMARA|SEA_BOSPHORUS":       [28.8, 41.0],
  "SEA_MARMARA|SEA_AEGEAN":          [26.2, 40.1],   // Çanakkale Boğazı (Dardaneller) çıkışı
  "SEA_AEGEAN|SEA_MARMARA":          [26.2, 40.1],
  // Eski doğrudan Boğaz↔Ege bağlantısı Marmara ile ikiye bölündü;
  // eski waypoint yedek olarak kalıyor (fallback için)
  "SEA_BOSPHORUS|SEA_AEGEAN":        [26.8, 40.4],   // (artık kullanılmıyor — Marmara araya girdi)
  "SEA_AEGEAN|SEA_BOSPHORUS":        [26.8, 40.4],

  // ── Akdeniz ↔ Ege ───────────────────────────────────────────────────────
  "SEA_MED_EC_N|SEA_AEGEAN":         [23.0, 37.8],   // Yunanistan güney açıkları
  "SEA_AEGEAN|SEA_MED_EC_N":         [23.0, 37.8],
  "SEA_AEGEAN|SEA_MED_FE_S":         [28.5, 35.5],   // Türkiye GD açıkları
  "SEA_MED_FE_S|SEA_AEGEAN":         [28.5, 35.5],
  "SEA_AEGEAN|SEA_IONIAN":           [21.5, 36.5],   // Girit güneyi
  "SEA_IONIAN|SEA_AEGEAN":           [21.5, 36.5],

  // ── Adriyatik & İyon ────────────────────────────────────────────────────
  "SEA_ADRIATIC|SEA_MED_EC_N":       [19.5, 39.5],   // Otranto Boğazı
  "SEA_MED_EC_N|SEA_ADRIATIC":       [19.5, 39.5],
  "SEA_ADRIATIC|SEA_IONIAN":         [19.0, 38.5],   // Yunanistan BK açıkları
  "SEA_IONIAN|SEA_ADRIATIC":         [19.0, 38.5],
  "SEA_ADRIATIC|SEA_MED_C_N":        [15.5, 39.0],   // İtalya güney açıkları
  "SEA_MED_C_N|SEA_ADRIATIC":        [15.5, 39.0],
  "SEA_IONIAN|SEA_MED_EC_N":         [20.5, 37.5],
  "SEA_MED_EC_N|SEA_IONIAN":         [20.5, 37.5],
  "SEA_IONIAN|SEA_MED_C_N":          [15.5, 37.5],
  "SEA_MED_C_N|SEA_IONIAN":          [15.5, 37.5],

  // ── Süveyş Kanalı ───────────────────────────────────────────────────────
  "SEA_MED_FE_S|SEA_SUEZ":           [32.5, 30.5],
  "SEA_SUEZ|SEA_MED_FE_S":           [32.5, 30.5],
  "SEA_SUEZ|SEA_RED_SEA":            [32.5, 29.5],
  "SEA_RED_SEA|SEA_SUEZ":            [32.5, 29.5],

  // ── Kızıldeniz / Aden Körfezi (Bab-el-Mendeb) ───────────────────────────
  "SEA_RED_SEA|SEA_GULF_ADEN":       [43.3, 12.5],
  "SEA_GULF_ADEN|SEA_RED_SEA":       [43.3, 12.5],

  // ── Hürmüz Boğazı (Basra ↔ Umman) ──────────────────────────────────────
  "SEA_PERSIAN_GULF|SEA_GULF_OMAN":  [56.3, 26.0],
  "SEA_GULF_OMAN|SEA_PERSIAN_GULF":  [56.3, 26.0],

  // ── Umman Körfezi ↔ Arabistan ───────────────────────────────────────────
  "SEA_GULF_OMAN|SEA_ARABIAN_W":     [57.5, 18.5],   // Umman kıyısı açıkları
  "SEA_ARABIAN_W|SEA_GULF_OMAN":     [57.5, 18.5],
  "SEA_ARABIAN_W|SEA_ARABIAN_E":     [61.0, 13.5],   // Yemen/Umman güneyi
  "SEA_ARABIAN_E|SEA_ARABIAN_W":     [61.0, 13.5],
  "SEA_ARABIAN_W|SEA_IND_N":         [62.0,  4.0],   // Hindistan güneybatısı
  "SEA_IND_N|SEA_ARABIAN_W":         [62.0,  4.0],
  "SEA_ARABIAN_E|SEA_IND_N":         [72.0,  4.5],   // Sri Lanka batısı
  "SEA_IND_N|SEA_ARABIAN_E":         [72.0,  4.5],
  "SEA_ARABIAN_E|SEA_BAY_BENGAL":    [80.0,  5.0],   // Sri Lanka güneyi
  "SEA_BAY_BENGAL|SEA_ARABIAN_E":    [80.0,  5.0],
  "SEA_ARABIAN_E|SEA_GULF_OMAN":     [62.5, 20.5],   // Pakistan kıyısı
  "SEA_GULF_OMAN|SEA_ARABIAN_E":     [62.5, 20.5],

  // ── Lakkadiv Denizi ─────────────────────────────────────────────────────
  "SEA_LACCADIVE|SEA_IND_N":         [74.0,  5.5],   // Sri Lanka GB açıkları
  "SEA_IND_N|SEA_LACCADIVE":         [74.0,  5.5],
  "SEA_LACCADIVE|SEA_BAY_BENGAL":    [81.5,  6.5],   // Sri Lanka GD açıkları
  "SEA_BAY_BENGAL|SEA_LACCADIVE":    [81.5,  6.5],
  "SEA_LACCADIVE|SEA_ARABIAN_E":     [72.0, 11.5],   // Hindistan BK açıkları
  "SEA_ARABIAN_E|SEA_LACCADIVE":     [72.0, 11.5],

  // ── Bengal Körfezi ──────────────────────────────────────────────────────
  "SEA_BAY_BENGAL|SEA_IND_N":        [80.5,  5.5],   // Sri Lanka güneyi
  "SEA_IND_N|SEA_BAY_BENGAL":        [80.5,  5.5],
  "SEA_BAY_BENGAL|SEA_ANDAMAN":      [96.0, 12.0],   // Andaman yaklaşımı
  "SEA_ANDAMAN|SEA_BAY_BENGAL":      [96.0, 12.0],

  // ── Malakka Boğazı (Andaman ↔ Güney Çin / Tayland Körfezi) ─────────────
  "SEA_ANDAMAN|SEA_SOUTH_CHINA":     [103.8,  1.3],  // Malakka Boğazı güneyi
  "SEA_SOUTH_CHINA|SEA_ANDAMAN":     [103.8,  1.3],
  "SEA_ANDAMAN|SEA_GULF_THAILAND":   [101.5,  5.5],  // Malakka Boğazı orta
  "SEA_GULF_THAILAND|SEA_ANDAMAN":   [101.5,  5.5],
  "SEA_ANDAMAN|SEA_JAVA":            [104.5,  0.5],  // Malakka Boğazı güneyi
  "SEA_JAVA|SEA_ANDAMAN":            [104.5,  0.5],

  // ── Güney Çin Denizi bağlantıları ───────────────────────────────────────
  "SEA_SOUTH_CHINA|SEA_GULF_THAILAND":[105.5,  8.5], // Vietnam güney açıkları
  "SEA_GULF_THAILAND|SEA_SOUTH_CHINA":[105.5,  8.5],
  "SEA_SOUTH_CHINA|SEA_EAST_CHINA":  [120.5, 22.5],  // Tayvan Boğazı
  "SEA_EAST_CHINA|SEA_SOUTH_CHINA":  [120.5, 22.5],
  "SEA_SOUTH_CHINA|SEA_PHILIPPINE":  [127.0, 12.0],  // Filipinler doğusu
  "SEA_PHILIPPINE|SEA_SOUTH_CHINA":  [127.0, 12.0],
  "SEA_SOUTH_CHINA|SEA_JAVA":        [108.0,  1.0],  // Güney Çin güneyi
  "SEA_JAVA|SEA_SOUTH_CHINA":        [108.0,  1.0],
  "SEA_SOUTH_CHINA|SEA_CELEBES":     [119.5,  5.5],  // Sele Denizi girişi
  "SEA_CELEBES|SEA_SOUTH_CHINA":     [119.5,  5.5],
  "SEA_SOUTH_CHINA|SEA_SULU":        [119.0, 10.0],  // Sulu Denizi girişi
  "SEA_SULU|SEA_SOUTH_CHINA":        [119.0, 10.0],

  // ── Sele (Celebes) & Sulu Denizleri ────────────────────────────────────
  "SEA_CELEBES|SEA_SULU":            [121.0,  7.5],
  "SEA_SULU|SEA_CELEBES":            [121.0,  7.5],
  "SEA_CELEBES|SEA_BANDA":           [124.5,  0.5],  // Sulawesi GD açıkları
  "SEA_BANDA|SEA_CELEBES":           [124.5,  0.5],
  "SEA_CELEBES|SEA_PHILIPPINE":      [126.5,  7.5],  // Mindanao güneyi
  "SEA_PHILIPPINE|SEA_CELEBES":      [126.5,  7.5],

  // ── Endonezya İç Denizleri ───────────────────────────────────────────────
  "SEA_JAVA|SEA_IND_NE":             [103.5, -4.0],  // Sumatra güneyi
  "SEA_IND_NE|SEA_JAVA":             [103.5, -4.0],
  "SEA_JAVA|SEA_IND_E":              [108.0, -9.5],  // Java güneyi açıkları
  "SEA_IND_E|SEA_JAVA":              [108.0, -9.5],
  "SEA_JAVA|SEA_BANDA":              [115.7, -8.3],  // Lombok Boğazı
  "SEA_BANDA|SEA_JAVA":              [115.7, -8.3],
  "SEA_JAVA|SEA_TIMOR":              [116.5, -9.5],  // Sape Boğazı
  "SEA_TIMOR|SEA_JAVA":              [116.5, -9.5],
  "SEA_BANDA|SEA_TIMOR":             [127.0, -9.5],  // Banda-Timor arası
  "SEA_TIMOR|SEA_BANDA":             [127.0, -9.5],
  "SEA_BANDA|SEA_PHILIPPINE":        [128.5,  8.0],  // Maluku kuzeyi
  "SEA_PHILIPPINE|SEA_BANDA":        [128.5,  8.0],
  "SEA_BANDA|SEA_CORAL":             [133.0, -5.5],  // Halmahera-Seram açıkları
  "SEA_CORAL|SEA_BANDA":             [133.0, -5.5],
  "SEA_BANDA|SEA_ARAFURA":           [130.5, -8.0],  // Banda-Arafura arası
  "SEA_ARAFURA|SEA_BANDA":           [130.5, -8.0],
  "SEA_TIMOR|SEA_ARAFURA":           [129.0,-11.5],  // Timor-Arafura arası
  "SEA_ARAFURA|SEA_TIMOR":           [129.0,-11.5],
  "SEA_TIMOR|SEA_CORAL":             [131.5,-11.0],  // Timor-Mercan arası
  "SEA_CORAL|SEA_TIMOR":             [131.5,-11.0],

  // ── Arafura & Torres Boğazı ─────────────────────────────────────────────
  "SEA_ARAFURA|SEA_CORAL":           [142.0,-10.5],  // Torres Boğazı
  "SEA_CORAL|SEA_ARAFURA":           [142.0,-10.5],
  "SEA_ARAFURA|SEA_GULF_CARPENTARIA":[135.5,-12.0],
  "SEA_GULF_CARPENTARIA|SEA_ARAFURA":[135.5,-12.0],
  "SEA_GULF_CARPENTARIA|SEA_CORAL":  [141.0,-12.5],
  "SEA_CORAL|SEA_GULF_CARPENTARIA":  [141.0,-12.5],

  // ── Tasman Denizi ────────────────────────────────────────────────────────
  "SEA_TASMAN|SEA_CORAL":            [151.0,-27.0],  // Avustralya KD açıkları
  "SEA_CORAL|SEA_TASMAN":            [151.0,-27.0],
  "SEA_TASMAN|SEA_SW_PAC":           [170.0,-42.0],  // Yeni Zelanda GB açıkları
  "SEA_SW_PAC|SEA_TASMAN":           [170.0,-42.0],

  // ── Doğu Asya Boğazları ──────────────────────────────────────────────────
  "SEA_EAST_CHINA|SEA_YELLOW_SEA":   [123.0, 31.5],  // Doğu Çin-Sarı Deniz
  "SEA_YELLOW_SEA|SEA_EAST_CHINA":   [123.0, 31.5],
  "SEA_EAST_CHINA|SEA_SEA_OF_JAPAN": [129.5, 34.5],  // Kore Boğazı / Tsushima
  "SEA_SEA_OF_JAPAN|SEA_EAST_CHINA": [129.5, 34.5],
  "SEA_EAST_CHINA|SEA_NW_PAC_S":     [141.5, 32.0],  // Japonya doğusu
  "SEA_NW_PAC_S|SEA_EAST_CHINA":     [141.5, 32.0],
  "SEA_PHILIPPINE|SEA_NW_PAC_S":     [138.0, 20.0],  // Filipinler doğusu
  "SEA_NW_PAC_S|SEA_PHILIPPINE":     [138.0, 20.0],
  "SEA_PHILIPPINE|SEA_W_PAC_NW":     [138.5, 17.0],
  "SEA_W_PAC_NW|SEA_PHILIPPINE":     [138.5, 17.0],

  // ── Karayip & Meksika Körfezi ────────────────────────────────────────────
  "SEA_CARIBBEAN|SEA_GULF_MEXICO":   [-86.0, 21.5],  // Yucatan Kanalı
  "SEA_GULF_MEXICO|SEA_CARIBBEAN":   [-86.0, 21.5],

  // ── Orta Atlantik 02 → Ekvator Atl. 01 geçişi ───────────────────────────
  // Waypoint açık Atlantik'te — Gine/Sierra Leone kıyısından uzakta (~-24°B).
  // Eski değer [-18, 8.5] kıyıya çok yakındı; path Gine üzerinden geçiyordu.
  "SEA_CENT_ATL_NE|SEA_EQUAT_ATL_W": [-24.0,  7.0],
  "SEA_EQUAT_ATL_W|SEA_CENT_ATL_NE": [-24.0,  7.0],

  // ── Gine Körfezi ─────────────────────────────────────────────────────────
  "SEA_GULF_GUINEA|SEA_EQUAT_ATL_E": [ -2.0,  3.5],  // Batı Afrika kıyısı
  "SEA_EQUAT_ATL_E|SEA_GULF_GUINEA": [ -2.0,  3.5],
  "SEA_GULF_GUINEA|SEA_S_ATL_NE":    [  7.0, -3.5],  // Gabon açıkları
  "SEA_S_ATL_NE|SEA_GULF_GUINEA":    [  7.0, -3.5],

  // ── Mozambik Kanalı ──────────────────────────────────────────────────────
  "SEA_MOZAMBIQUE|SEA_IND_W":        [ 49.0,-14.0],  // Madagaskar-Mozambik arası
  "SEA_IND_W|SEA_MOZAMBIQUE":        [ 49.0,-14.0],
  "SEA_MOZAMBIQUE|SEA_S_IND_WN":     [ 46.0,-26.0],  // Madagaskar güneyi
  "SEA_S_IND_WN|SEA_MOZAMBIQUE":     [ 46.0,-26.0],
  "SEA_MOZAMBIQUE|SEA_GULF_ADEN":    [ 47.0,-10.0],  // Doğu Afrika kuzeyi
  "SEA_GULF_ADEN|SEA_MOZAMBIQUE":    [ 47.0,-10.0],

  // ── Cebelitarık Boğazı ───────────────────────────────────────────────────
  "SEA_IBERIAN_COAST|SEA_GIBRALTAR": [ -4.5, 36.2],
  "SEA_GIBRALTAR|SEA_IBERIAN_COAST": [ -4.5, 36.2],

  // ── Alboran Denizi geçişleri ─────────────────────────────────────────────
  "SEA_GIBRALTAR|SEA_ALBORAN":       [ -2.5, 36.2],
  "SEA_ALBORAN|SEA_GIBRALTAR":       [ -2.5, 36.2],
  "SEA_MED_W_N|SEA_ALBORAN":         [  0.5, 37.2],
  "SEA_ALBORAN|SEA_MED_W_N":         [  0.5, 37.2],
  "SEA_MED_W_S|SEA_ALBORAN":         [  0.0, 35.5],
  "SEA_ALBORAN|SEA_MED_W_S":         [  0.0, 35.5],
  "SEA_IBERIAN_COAST|SEA_ALBORAN":   [ -3.5, 36.5],
  "SEA_ALBORAN|SEA_IBERIAN_COAST":   [ -3.5, 36.5],
};

export function getSeaZoneTransitPoint(fromId: string, toId: string): [number, number] | null {
  // Check hardcoded strait waypoints first
  const key = `${fromId}|${toId}`;
  if (STRAIT_WAYPOINTS[key]) return STRAIT_WAYPOINTS[key];

  const from = SEA_ZONES_BY_ID.get(fromId);
  const to   = SEA_ZONES_BY_ID.get(toId);
  if (!from?.polygon || !to?.polygon) return null;

  const fLons = from.polygon.map((p: number[]) => p[0]);
  const fLats = from.polygon.map((p: number[]) => p[1]);
  const tLons = to.polygon.map((p: number[]) => p[0]);
  const tLats = to.polygon.map((p: number[]) => p[1]);

  const fMinLon = Math.min(...fLons), fMaxLon = Math.max(...fLons);
  const fMinLat = Math.min(...fLats), fMaxLat = Math.max(...fLats);
  const tMinLon = Math.min(...tLons), tMaxLon = Math.max(...tLons);
  const tMinLat = Math.min(...tLats), tMaxLat = Math.max(...tLats);

  const EPS = 1.0; // degree tolerance for shared-edge detection

  // Left-right adjacency: vertical shared edge
  if (Math.abs(fMaxLon - tMinLon) < EPS || Math.abs(fMinLon - tMaxLon) < EPS) {
    const sharedLon = Math.abs(fMaxLon - tMinLon) < EPS
      ? (fMaxLon + tMinLon) / 2
      : (fMinLon + tMaxLon) / 2;
    const overlapMin = Math.max(fMinLat, tMinLat);
    const overlapMax = Math.min(fMaxLat, tMaxLat);
    if (overlapMax > overlapMin)
      return [sharedLon, (overlapMin + overlapMax) / 2];
  }

  // Top-bottom adjacency: horizontal shared edge
  if (Math.abs(fMaxLat - tMinLat) < EPS || Math.abs(fMinLat - tMaxLat) < EPS) {
    const sharedLat = Math.abs(fMaxLat - tMinLat) < EPS
      ? (fMaxLat + tMinLat) / 2
      : (fMinLat + tMaxLat) / 2;
    const overlapMin = Math.max(fMinLon, tMinLon);
    const overlapMax = Math.min(fMaxLon, tMaxLon);
    if (overlapMax > overlapMin)
      return [(overlapMin + overlapMax) / 2, sharedLat];
  }

  // Fallback: midpoint between the two zone centres.
  // Both centres are guaranteed to be in open water, so the midpoint is a
  // safe approximation for the shared border — far better than returning null
  // and letting the caller draw a straight line that may cross land.
  if (from?.center && to?.center) {
    return [
      (from.center[0] + to.center[0]) / 2,
      (from.center[1] + to.center[1]) / 2,
    ] as [number, number];
  }

  return null;
}

/**
 * Return the exact geometry used for one sea-zone movement leg.
 *
 * Keeping this in the engine is intentional: the simulator and the canvas
 * must not independently decide whether a leg uses a strait waypoint.  The
 * first and last points are always the two zone centres; a middle point is
 * present only when that transition needs one.
 */
export function getSeaZonePathPoints(fromId: string, toId: string): [number, number][] {
  const from = SEA_ZONES_BY_ID.get(fromId);
  const to = SEA_ZONES_BY_ID.get(toId);
  if (!from || !to) return [];
  const points: [number, number][] = [
    [from.center[0], from.center[1]],
  ];
  const transit = getSeaZoneTransitPoint(fromId, toId);
  if (transit) points.push(transit);
  points.push([to.center[0], to.center[1]]);
  return points;
}

export const COUNTRY_COLOR_INDEX: Record<string, number> = (() => {
  const adjacency = new Map<string, Set<string>>();
  const ensure = (iso3: string) => {
    let s = adjacency.get(iso3);
    if (!s) { s = new Set(); adjacency.set(iso3, s); }
    return s;
  };
  for (const p of PROVINCES) {
    ensure(p.countryIso3);
    for (const neighborId of p.neighbors) {
      const neighbor = PROVINCES_BY_ID.get(neighborId);
      if (!neighbor || neighbor.countryIso3 === p.countryIso3) continue;
      ensure(p.countryIso3).add(neighbor.countryIso3);
      ensure(neighbor.countryIso3).add(p.countryIso3);
    }
  }

  const PALETTE_SIZE = 24;
  const colorIndex: Record<string, number> = {};
  // Process most-connected countries first — classic greedy coloring heuristic
  // that tends to minimize total colors / collisions.
  const order = [...adjacency.keys()].sort(
    (a, b) => (adjacency.get(b)!.size - adjacency.get(a)!.size) || a.localeCompare(b),
  );
  for (const iso3 of order) {
    const usedByNeighbors = new Set(
      [...adjacency.get(iso3)!].map((n) => colorIndex[n]).filter((c) => c !== undefined),
    );
    let chosen = 0;
    while (usedByNeighbors.has(chosen) && chosen < PALETTE_SIZE - 1) chosen++;
    colorIndex[iso3] = chosen;
  }
  return colorIndex;
})();
