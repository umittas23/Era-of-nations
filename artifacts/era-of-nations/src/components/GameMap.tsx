/**
 * GameMap — Canvas Edition
 *
 * Architecture (three-layer canvas):
 *   baseCanvas     z=0  Static layer: ocean, terrain texture, country fills,
 *                       province/country borders, rivers, lakes, vignette.
 *                       Redrawn on pan/zoom OR ownership/color changes.
 *                       Mouse movement NEVER triggers a base redraw.
 *
 *   dynamicCanvas  z=1  Animated layer: hover highlight, source/target overlays,
 *                       army path lines, army tokens, labels.
 *                       Redrawn every animation frame (rAF loop).
 *                       pointer-events: none so events fall through to base canvas.
 *
 *   pickingCanvas  z=-- Hidden off-screen canvas sized at world resolution (3000×1500).
 *                       Each province filled with a unique RGB color encoding its
 *                       array index → O(1) province identification on any mouse event
 *                       by reading a single pixel.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  geoEquirectangular,
  geoPath,
  geoGraticule,
  geoArea,
  geoCentroid,
  type GeoPath,
  type GeoPermissibleObjects,
} from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import * as topojson from "topojson-client";
import { colorForCountry } from "@/lib/countryColors";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { findHistoricalFlag, HISTORICAL_FLAGS, historicalFlagSrc } from "@/lib/historicalFlags";
import { ProvinceGrid } from "@/lib/provinceGrid";
import { iso2ForCountry } from "@/lib/countryIso2";
import terrainTextureUrl from "@/assets/terrain-hillshade.jpg";
import { useGraphics, graphicsFlags, frameBudgetMs } from "@/lib/graphicsSettings";
import { armyHeadcount, armyEffectiveSpeed, isNavalArmy, isSeaZone, getSeaZonePathPoints, PROVINCES, isPortAllowedProvince, type ArmyState, SEA_ZONES, SEA_ZONES_BY_ID, UNIT_TYPES, type UnitTypeId } from "@workspace/game-engine";
import CAPITAL_PROVINCES_DATA from "../../../../lib/game-engine/data/capital-provinces.json";
import {
  SEA_COLOR_TOP,
  SEA_COLOR_MID,
  SEA_COLOR_BOTTOM,
  LAKE_STROKE,
  RIVER_COLOR_MAJOR,
  RIVER_COLOR_MINOR,
  RIVER_COLOR_SHADOW,
  CANAL_COLOR,
  CANAL_COLOR_SHADOW,
  PROVINCE_BORDER_COLOR,
  PROVINCE_BORDER_HI_COLOR,
  GRATICULE_COLOR,
  SEA_ZONE_BORDER_COLOR,
  STROKE_WIDTH,
} from "@/lib/mapPalette";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ProvinceProperties {
  id: string;
  name: string;
  name_local: string | null;
  admin: string;
  adm0_a3: string;
}

export interface GameMapProvinceFeature {
  properties: ProvinceProperties;
  geometry: unknown;
  id?: string | number;
}

export interface GameMapProps {
  /** Live province state — used so click handlers see the current owner, not the static GeoJSON value. */
  provinces?: Record<string, { ownerCountryIso3: string; army: number; population: number }>;
  ownership?: Record<string, string>;
  playerCountryIso3?: string | null;
  /** deprecated alias kept for callers — same effect as playerCountryIso3 */
  highlightCountryIso3?: string | null;
  playerColor?: string | null;
  countryColors?: Record<string, string>;
  selectedSourceProvinceId?: string | null;
  attackTargetIds?: Set<string>;
  centerOnIso3?: string | null;
  /** Province selected from the provinces panel; camera focuses and highlights it. */
  focusProvinceId?: string | null;
  armies?: Record<string, ArmyState>;
  /**
   * Live ref to the authoritative armies object.  Canvas drawDynamic reads
   * `stepProgress` from this on every frame instead of from the React-state
   * snapshot, so army tokens glide continuously without waiting for
   * startTransition to commit.  Provided by MultiplayerGame / singlePlayerStore;
   * falls back to the `armies` prop value when absent (e.g. unit tests).
   */
  armiesRef?: React.RefObject<Record<string, ArmyState> | null>;
  /**
   * Timestamp (performance.now()) of the most recent engine tick that changed
   * army positions. GameMap's own rAF loop uses this — together with
   * tickDurationMs — to extrapolate step progress between ticks without React
   * needing to re-render at animation-frame rate.
   */
  lastTickAt?: number;
  /** Live ref to lastTickAt — read by drawDynamic every rAF frame so the
   *  tick-progress fallback is always fresh without a React re-render. */
  lastTickAtRef?: React.RefObject<number>;
  /** Wall-clock time of the most recent network packet. Written synchronously
   *  in the message handler before any React scheduling; the entity-interpolation
   *  buffer useEffect reads this so buffer entries carry the true arrival time. */
  deltaTimestampRef?: React.RefObject<number>;
  /**
   * Command-driven departure info for client-side army animation (non-host only).
   * Set by MultiplayerGame when ARMY_MOVE_COMMAND is received from the host.
   * drawDynamic computes stepProgress from wall-clock elapsed time instead of
   * reading it from the server, eliminating the 10 Hz coordinate broadcast.
   */
  clientArmyDeparturesRef?: React.RefObject<Map<string, { stepStartWallTime: number; stepDurationMs: number }>>;
  /** Width of one tick window in ms (used for smooth extrapolation). */
  tickDurationMs?: number;
  /** When true, tick-progress extrapolation is frozen at 0. */
  paused?: boolean;
  gameSpeed?: number;
  atWarWith?: string[];
  /** Per-country war lists — used to detect active battles between any two countries. */
  warsByCountry?: Record<string, string[]>;
  fogOfWar?: boolean;
  selectedArmyId?: string | null;
  selectedArmyIds?: string[];
  onArmyClick?: (armyId: string, iso3: string, screenX: number, screenY: number) => void;
  onArmyContextMenu?: (armyId: string, iso3: string, screenX: number, screenY: number) => void;
  onArmyBoxSelect?: (armyIds: string[]) => void;
  /** Called when Q+drag is used while building mode is active. */
  onProvinceBoxSelect?: (provinceIds: string[]) => void;
  /** Called when Q+right-click drag is used while building mode is active — deselects provinces in the box. */
  onProvincesDeselect?: (provinceIds: string[]) => void;
  /** When true, Q+drag selects provinces instead of armies and the tooltip changes. */
  buildingModeActive?: boolean;
  /** Province IDs selected in building placement mode — rendered with a pulsing gold glow. */
  selectedBuildProvinceIds?: string[];
  onProvinceClick?: (provinceId: string, countryIso3: string, navPos?: [number, number]) => void;
  onProvinceContextMenu?: (provinceId: string, countryIso3: string, screenX: number, screenY: number, navPos?: [number, number]) => void;
  labelMode?: "country" | "province" | "none";
  /** When true, hover highlights the whole country instead of individual provinces (for country-picker screens). */
  countrySelectMode?: boolean;
  className?: string;
  /** Provinces under foreign occupation — shown with diagonal red stripes. */
  occupiedProvinces?: Record<string, { byCountry: string; originalOwner: string }>;
  /** Active occupation timers (0-1) — shown as a conquest progress bar. */
  occupationTimers?: Record<string, { byCountry: string; progress: number }>;
  /** Active liberation timers (0-1) — shown as a liberation progress bar. */
  liberationTimers?: Record<string, { byCountry: string; progress: number }>;
  /**
   * Live ref to active missile explosion animations.
   * Each entry has a provinceId, startMs (performance.now()), and type.
   * drawDynamic renders expanding rings for entries < 2400 ms old.
   */
  missileImpactsRef?: React.RefObject<Array<{ id: string; provinceId: string; startMs: number; type: string }>>;
  /**
   * Live ref to in-flight missile animations.
   * Each entry animates a parabolic arc from fromProvinceId to toProvinceId.
   */
  missileFlightsRef?: React.RefObject<Array<{
    id: string;
    fromProvinceId: string;
    toProvinceId: string;
    startMs: number;
    durationMs: number;
    type: string;
  }>>;
  /**
   * Nuclear wasteland provinces — shown with a radioactive overlay.
   */
  wastelands?: Record<string, { ticksRemaining: number }>;
}

type TopoData = {
  objects: Record<string, { type: "GeometryCollection"; geometries: unknown[] }>;
};

// ── Sea zone polygon hit test (ray-casting) ───────────────────────────────────
/** Returns true when world-space point (wx, wy) falls inside the given polygon. */
function pointInSeaPolygon(wx: number, wy: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    if (((yi > wy) !== (yj > wy)) && wx < ((xj - xi) * (wy - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// ── Province merge map ────────────────────────────────────────────────────────

const SLIVER_THRESH = 5e-6;
// All auto-merge logic disabled — every Natural Earth admin1 province is
// shown as-is.  FORCED_MERGES below still handles specific problem cases.
const OVERLOAD_THRESHOLD = 9999;
const AREA_PER_PROV = 1.5e-4;
const MIN_PROV_AFTER_MERGE = 3;
const SMALL_COUNTRY_AREA_THRESH = 0; // disabled — small countries keep all provinces
const SMALL_COUNTRY_MAX_PROVS = 9999; // disabled
const MIN_PROVINCE_MERGE = 3;

type RawGeometry = {
  type: string;
  arcs: unknown;
  properties: ProvinceProperties;
};

type ProvinceMergeMap = Map<string, string>;

function resolveChain(mm: ProvinceMergeMap, id: string): string {
  let cur = id;
  const seen = new Set<string>();
  while (mm.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    cur = mm.get(cur)!;
  }
  return cur;
}

/** Province IDs that must never be merged away — each country's real capital region. */
const CAPITAL_PROVINCE_IDS: ReadonlySet<string> = new Set(
  Object.values(CAPITAL_PROVINCES_DATA as Record<string, string>),
);
const PROTECTED_DISPLAY_PROVINCE_IDS: Set<string> = new Set([
  ...CAPITAL_PROVINCE_IDS,
  "ESB-0",
  "WSB-0",
  // These Australian territories are valid provinces but their source
  // polygons are smaller than a pixel at normal world zoom.
  "AUS-0",
  "AUS-1",
  "AUS-9",
]);
// Keep the province identity visible for the recently corrected coastal
// countries.  Their source data contains many tiny admin-1 polygons; merging
// those polygons makes the canvas return a neighbouring/canonical ID, so a
// click can no longer address the province that the player sees.
const PROTECTED_COASTAL_DISPLAY_COUNTRY_CODES = new Set([
  "USA", "SGP", "MDV", "BHR", "QAT", "KWT", "BRN", "TLS",
  "JOR", "GEO", "IRQ", "SYR", "LBN", "ISR", "YEM", "OMN", "ARE",
]);

const MICRO_AUSTRALIA_PROVINCES = new Set(["AUS-0", "AUS-1", "AUS-9"]);

// Province labels stay visible near dedicated strait labels, but these few
// labels need a small geographic nudge so the two names do not occupy the
// same water gap. Values are [longitude delta, latitude delta].
const STRAIT_PROVINCE_LABEL_OFFSETS: Record<string, [number, number]> = {
  "GIB-0":  [0.10,  0.30], // Gibraltar — north of the strait name
  "ESP-14": [0.12, -0.24], // Ceuta — south/east on the African shore
  "TUR-9":  [0.48,  0.28], // Istanbul — toward the eastern/northern land
  "ITA-37": [0.28,  0.22], // Reggio Calabria — east of Messina Strait
  "ITA-53": [-0.18, -0.28], // Messina — south-west on Sicily
};
for (const province of PROVINCES) {
  if (
    PROTECTED_COASTAL_DISPLAY_COUNTRY_CODES.has(province.countryIso3) &&
    (isPortAllowedProvince(province.id) || province.countryIso3 === "USA")
  ) {
    PROTECTED_DISPLAY_PROVINCE_IDS.add(province.id);
  }
}

function buildProvinceMergeMap(
  topo: TopoData,
  objectName: string,
  features: GameMapProvinceFeature[],
  /** Province IDs that must remain as canonical (never merged away). */
  protectedIds: ReadonlySet<string> = PROTECTED_DISPLAY_PROVINCE_IDS,
): ProvinceMergeMap {
  const rawGeoms = topo.objects[objectName].geometries as RawGeometry[];
  const idToIdx = new Map<string, number>();
  rawGeoms.forEach((g, i) => { if (g.properties?.id) idToIdx.set(g.properties.id, i); });

  const areaById = new Map<string, number>();
  for (const f of features)
    if (f.properties.id)
      areaById.set(f.properties.id, geoArea(f.geometry as GeoPermissibleObjects));

  const centroidById = new Map<string, [number, number]>();
  for (const f of features) {
    const c = geoCentroid(f.geometry as GeoPermissibleObjects);
    if (!Number.isNaN(c[0])) centroidById.set(f.properties.id, c);
  }

  const byCountry = new Map<string, string[]>();
  for (const f of features) {
    const iso3 = f.properties.adm0_a3;
    if (!iso3) continue;
    if (!byCountry.has(iso3)) byCountry.set(iso3, []);
    byCountry.get(iso3)!.push(f.properties.id);
  }

  const countryTotalArea = new Map<string, number>();
  for (const [iso3, ids] of byCountry)
    countryTotalArea.set(iso3, ids.reduce((s, id) => s + (areaById.get(id) ?? 0), 0));

  const neighborMap = topojson.neighbors(rawGeoms as never) as number[][];
  const mm: ProvinceMergeMap = new Map();

  const bestNeighbor = (id: string, idx: number, idSet: Set<string>): string | undefined =>
    (neighborMap[idx] ?? [])
      .map((ni) => rawGeoms[ni]?.properties?.id)
      .filter((nid): nid is string => !!nid && idSet.has(nid) && !mm.has(nid) && nid !== id)
      .sort((a, b) => (areaById.get(b) ?? 0) - (areaById.get(a) ?? 0))[0];

  for (const [iso3, ids] of byCountry) {
    if (ids.length < MIN_PROVINCE_MERGE) continue;

    const countryArea = countryTotalArea.get(iso3) ?? 1;
    const idSet = new Set(ids);
    const activeCount = () => ids.filter((id) => !mm.has(id)).length;

    if (ids.length > OVERLOAD_THRESHOLD) {
      const targetCount = Math.max(MIN_PROV_AFTER_MERGE, Math.ceil(countryArea / AREA_PER_PROV));
      let anyChange = true;
      while (anyChange && activeCount() > targetCount) {
        anyChange = false;
        const sorted = ids.filter((id) => !mm.has(id) && !protectedIds.has(id))
          .sort((a, b) => (areaById.get(a) ?? 0) - (areaById.get(b) ?? 0));
        for (const id of sorted) {
          if (mm.has(id) || protectedIds.has(id)) continue;
          if (activeCount() <= targetCount) break;
          const idx = idToIdx.get(id);
          if (idx === undefined) continue;
          const best = bestNeighbor(id, idx, idSet);
          if (best) { mm.set(id, best); anyChange = true; }
        }
      }
      if (activeCount() > targetCount) {
        for (const id of ids) {
          if (mm.has(id) || protectedIds.has(id)) continue;
          if (activeCount() <= targetCount) break;
          const cc = centroidById.get(id);
          if (!cc) continue;
          let bestDist = Infinity; let bestId: string | null = null;
          for (const nid of ids) {
            if (nid === id || mm.has(nid)) continue;
            const nc = centroidById.get(nid);
            if (!nc) continue;
            const dx = cc[0] - nc[0]; const dy = cc[1] - nc[1];
            const d = dx * dx + dy * dy;
            if (d < bestDist) { bestDist = d; bestId = nid; }
          }
          if (bestId) mm.set(id, bestId);
        }
      }
    } else {
      for (let pass = 0; pass < 8; pass++) {
        let changed = false;
        const toMerge = ids
          .filter((id) => !mm.has(id) && !protectedIds.has(id) && (areaById.get(id) ?? 0) < SLIVER_THRESH)
          .sort((a, b) => (areaById.get(a) ?? 0) - (areaById.get(b) ?? 0));
        for (const id of toMerge) {
          if (mm.has(id) || protectedIds.has(id)) continue;
          const idx = idToIdx.get(id);
          if (idx === undefined) continue;
          const best = bestNeighbor(id, idx, idSet);
          if (best) { mm.set(id, best); changed = true; }
        }
        if (!changed) break;
      }
      for (const id of ids) {
        if (mm.has(id) || protectedIds.has(id)) continue;
        if ((areaById.get(id) ?? 0) >= SLIVER_THRESH) continue;
        const idx = idToIdx.get(id);
        if (idx === undefined) continue;
        const hasLandNeighbor = (neighborMap[idx] ?? []).some((ni) => {
          const nid = rawGeoms[ni]?.properties?.id;
          return nid && idSet.has(nid) && !mm.has(nid);
        });
        if (hasLandNeighbor) continue;
        const cc = centroidById.get(id);
        if (!cc) continue;
        let bestDist = Infinity; let bestId: string | null = null;
        for (const nid of ids) {
          if (nid === id || mm.has(nid)) continue;
          const nc = centroidById.get(nid);
          if (!nc) continue;
          const dx = cc[0] - nc[0]; const dy = cc[1] - nc[1];
          const d = dx * dx + dy * dy;
          if (d < bestDist) { bestDist = d; bestId = nid; }
        }
        if (bestId) mm.set(id, bestId);
      }
    }

    if (countryArea < SMALL_COUNTRY_AREA_THRESH && activeCount() > SMALL_COUNTRY_MAX_PROVS) {
      let anyChange = true;
      while (anyChange && activeCount() > SMALL_COUNTRY_MAX_PROVS) {
        anyChange = false;
        const sorted = ids.filter((id) => !mm.has(id) && !protectedIds.has(id))
          .sort((a, b) => (areaById.get(a) ?? 0) - (areaById.get(b) ?? 0));
        for (const id of sorted) {
          if (mm.has(id) || protectedIds.has(id)) continue;
          if (activeCount() <= SMALL_COUNTRY_MAX_PROVS) break;
          const idx = idToIdx.get(id);
          if (idx === undefined) continue;
          const best = bestNeighbor(id, idx, idSet);
          if (best) { mm.set(id, best); anyChange = true; }
        }
      }
      if (activeCount() > SMALL_COUNTRY_MAX_PROVS) {
        for (const id of ids) {
          if (mm.has(id) || protectedIds.has(id)) continue;
          if (activeCount() <= SMALL_COUNTRY_MAX_PROVS) break;
          const cc = centroidById.get(id);
          if (!cc) continue;
          let bestDist = Infinity; let bestId: string | null = null;
          for (const nid of ids) {
            if (nid === id || mm.has(nid)) continue;
            const nc = centroidById.get(nid);
            if (!nc) continue;
            const dx2 = cc[0] - nc[0]; const dy2 = cc[1] - nc[1];
            const d = dx2 * dx2 + dy2 * dy2;
            if (d < bestDist) { bestDist = d; bestId = nid; }
          }
          if (bestId) mm.set(id, bestId);
        }
      }
    }
  }

  for (const [id] of mm) {
    const resolved = resolveChain(mm, id);
    if (mm.get(id) !== resolved) mm.set(id, resolved);
  }
  return mm;
}

// ── Raw data loader ───────────────────────────────────────────────────────────

type RawWorldData = {
  features: GameMapProvinceFeature[];
  rawGeoms: RawGeometry[];
  topo: TopoData;
  objectName: string;
};

let rawDataPromise: Promise<RawWorldData> | null = null;

// Natural Earth keeps the British Sovereign Base Areas as separate
// cartographic countries. In the game they are British overseas provinces,
// so every map interaction uses the United Kingdom's country code.
const GEODATA_COUNTRY_OVERRIDES: Record<string, { iso3: string; admin: string }> = {
  ESB: { iso3: "GBR", admin: "United Kingdom" },
  WSB: { iso3: "GBR", admin: "United Kingdom" },
};

function normalizeGeodataCountry(properties: ProvinceProperties): ProvinceProperties {
  const override = GEODATA_COUNTRY_OVERRIDES[properties.adm0_a3];
  return override
    ? { ...properties, adm0_a3: override.iso3, admin: override.admin }
    : properties;
}

function loadRawData(): Promise<RawWorldData> {
  if (!rawDataPromise) {
    const base = import.meta.env.BASE_URL;
    rawDataPromise = fetch(`${base}geodata/world-admin1.json`)
      .then((r) => r.json() as Promise<TopoData>)
      .then((topo) => {
        const objectName = Object.keys(topo.objects)[0]!;
        const fc = topojson.feature(topo as never, topo.objects[objectName] as never) as unknown as { features: GameMapProvinceFeature[] };
        const features = fc.features.map((feature) => ({
          ...feature,
          properties: normalizeGeodataCountry(feature.properties),
        }));
        const rawGeoms = topo.objects[objectName].geometries as RawGeometry[];
        for (const geometry of rawGeoms) {
          if (geometry.properties) {
            const normalized = normalizeGeodataCountry(geometry.properties as ProvinceProperties);
            geometry.properties = normalized;
          }
        }
        return {
          features,
          rawGeoms,
          topo,
          objectName,
        };
      });
  }
  return rawDataPromise;
}

type WorldFeatures = {
  features: GameMapProvinceFeature[];
  mergeMap: ProvinceMergeMap;
  provinceBorderPath: string;
  specialProvinceBorderPath: string;
  coastlinePath: string;
  sphereCentroids: Map<string, [number, number]>;
  provincePathStrings: Map<string, string>;
  fullLandPath: string;
};

// Forced province merges — provinces absorbed into their target (no border, geometry merged).
// Bump this version string whenever the list changes so the module-level cache is invalidated.
const FORCED_MERGES: [string, string][] = [
  // All merges removed — all provinces now shown as real-world boundaries.
];
const FORCED_MERGES_VERSION = "v35-visible-province-sync";

let worldFeaturesCache: (WorldFeatures & { _version: string }) | null = null;

async function loadWorldFeatures(pathGen: GeoPath): Promise<WorldFeatures> {
  if (worldFeaturesCache?._version === FORCED_MERGES_VERSION) return worldFeaturesCache;
  worldFeaturesCache = null; // stale — rebuild

  const raw = await loadRawData();
  const { features, topo, objectName, rawGeoms } = raw;
  const mergeMap = buildProvinceMergeMap(topo, objectName, features);

  // Apply forced merges on top of auto-computed merge map.
  // Re-flatten chains so resolveChain works correctly in one step.
  for (const [from, to] of FORCED_MERGES) mergeMap.set(from, resolveChain(mergeMap, to));
  for (const [from] of FORCED_MERGES) {
    const resolved = resolveChain(mergeMap, from);
    if (mergeMap.get(from) !== resolved) mergeMap.set(from, resolved);
  }

  const canonicalGroups = new Map<string, string[]>();
  for (const f of features) {
    const pid = f.properties.id;
    const canonical = resolveChain(mergeMap, pid);
    const grp = canonicalGroups.get(canonical);
    if (grp) grp.push(pid);
    else canonicalGroups.set(canonical, [pid]);
  }

  const idToRawIdx = new Map<string, number>();
  rawGeoms.forEach((g, i) => { if (g.properties?.id) idToRawIdx.set(g.properties.id, i); });

  const mergedFeatures: GameMapProvinceFeature[] = [];
  for (const f of features) {
    const pid = f.properties.id;
    if (mergeMap.has(pid)) continue;
    const group = canonicalGroups.get(pid) ?? [pid];
    if (group.length <= 1) {
      mergedFeatures.push(f);
    } else {
      const geomObjects = group.map((id) => rawGeoms[idToRawIdx.get(id) ?? -1]).filter(Boolean);
      try {
        const merged = topojson.merge(topo as never, geomObjects as never);
        mergedFeatures.push({ ...f, geometry: merged });
      } catch {
        mergedFeatures.push(f);
      }
    }
  }

  const coastlineMesh = topojson.mesh(topo as never, topo.objects[objectName] as never, (a: unknown, b: unknown) => a === b);
  const coastlinePath = pathGen(coastlineMesh as GeoPermissibleObjects) ?? "";

  const sphereCentroids = new Map<string, [number, number]>();
  for (const f of mergedFeatures) {
    const c = geoCentroid(f.geometry as GeoPermissibleObjects);
    if (!Number.isNaN(c[0])) sphereCentroids.set(f.properties.id, c as [number, number]);
  }

  // Build a lookup from id → original feature for border fallback
  const origFeatureById = new Map<string, GameMapProvinceFeature>();
  for (const f of features) origFeatureById.set(f.properties.id, f);

  // Helper: collect absolute arc indices from a raw geometry
  function arcSet(geom: RawGeometry): Set<number> {
    const s = new Set<number>();
    const visit = (v: unknown): void => {
      if (typeof v === "number") { s.add(v < 0 ? ~v : v); }
      else if (Array.isArray(v)) { for (const x of v) visit(x); }
    };
    visit(geom.arcs);
    return s;
  }

  // BFS: provinces in `group` reachable from `start` via shared TopoJSON arcs.
  // Only members of the group count as neighbours — we don't cross into other groups.
  function connectedComponent(start: string, group: string[]): string[] {
    if (group.length <= 1) return group;
    // Build intra-group adjacency
    const adj = new Map<string, Set<string>>();
    for (const id of group) adj.set(id, new Set());
    for (let i = 0; i < group.length; i++) {
      const idxA = idToRawIdx.get(group[i]);
      if (idxA === undefined) continue;
      const arcsA = arcSet(rawGeoms[idxA]);
      for (let j = i + 1; j < group.length; j++) {
        const idxB = idToRawIdx.get(group[j]);
        if (idxB === undefined) continue;
        const arcsB = arcSet(rawGeoms[idxB]);
        let shared = false;
        for (const a of arcsA) { if (arcsB.has(a)) { shared = true; break; } }
        if (shared) { adj.get(group[i])!.add(group[j]); adj.get(group[j])!.add(group[i]); }
      }
    }
    // BFS from start
    const visited = new Set<string>([start]);
    const queue = [start];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const nb of adj.get(cur) ?? []) {
        if (!visited.has(nb)) { visited.add(nb); queue.push(nb); }
      }
    }
    return [...visited];
  }

  const provincePathStrings = new Map<string, string>();
  const landParts: string[] = [];
  const borderParts: string[] = [];
  for (const f of mergedFeatures) {
    const d = pathGen(f.geometry as GeoPermissibleObjects) ?? "";
    if (d) { provincePathStrings.set(f.properties.id, d); landParts.push(d); }

    // For province borders we only want the "connected component" starting from the
    // canonical province (provinces reachable via shared arcs within the group).
    // Members that are topologically disconnected from the canonical (non-adjacent
    // forced merges) would appear as phantom closed contours if included in the
    // merged path — so we remerge only the connected subset.
    const group = canonicalGroups.get(f.properties.id) ?? [f.properties.id];
    if (group.length > 1) {
      const connected = connectedComponent(f.properties.id, group);
      let bd = "";
      if (connected.length === group.length) {
        // All members are reachable from canonical — use precomputed merged path.
        bd = d;
      } else if (connected.length === 1) {
        // Only the canonical itself is in the component — use its original outline.
        bd = pathGen(origFeatureById.get(f.properties.id)?.geometry as GeoPermissibleObjects) ?? "";
      } else {
        // Partial connection — re-merge only the connected subset for the border.
        const geoms = connected.map((id) => rawGeoms[idToRawIdx.get(id) ?? -1]).filter(Boolean);
        try {
          bd = pathGen(topojson.merge(topo as never, geoms as never) as GeoPermissibleObjects) ?? "";
        } catch {
          bd = pathGen(origFeatureById.get(f.properties.id)?.geometry as GeoPermissibleObjects) ?? "";
        }
      }
      if (bd) borderParts.push(bd);
    } else {
      if (d) borderParts.push(d);
    }
  }
  const fullLandPath = landParts.join(" ");
  const provinceBorderPath = borderParts.join(" ");
  const specialProvinceBorderPath = mergedFeatures
    .filter((f) => ["ESB-0", "WSB-0"].includes(f.properties.id))
    .map((f) => pathGen(f.geometry as GeoPermissibleObjects) ?? "")
    .filter(Boolean)
    .join(" ");

  // Override geodata display names without touching the large topojson asset.
  const GEODATA_NAME_OVERRIDES: Record<string, string> = {
    'CYN-0': 'Lefkoşa',
    'ESB-0': 'Dhekelia',
    'WSB-0': 'Akrotiri',
  };
  for (const f of mergedFeatures) {
    const n = GEODATA_NAME_OVERRIDES[f.properties.id];
    if (n) f.properties.name = n;
  }

  worldFeaturesCache = {
    features: mergedFeatures,
    mergeMap,
    provinceBorderPath,
    specialProvinceBorderPath,
    coastlinePath,
    sphereCentroids,
    provincePathStrings,
    fullLandPath,
    _version: FORCED_MERGES_VERSION,
  };
  return worldFeaturesCache;
}

// ── Water data ────────────────────────────────────────────────────────────────

type WaterFeature = {
  properties: { name: string | null; scalerank: number; min_zoom: number };
  geometry: GeoPermissibleObjects;
};
type WaterData = {
  riverPaths: { id: string; d: string; major: boolean }[];
  lakes: { id: string; d: string; major: boolean }[];
};

let waterDataPromise: Promise<WaterData> | null = null;

function loadWaterData(pathGen: GeoPath): Promise<WaterData> {
  if (!waterDataPromise) {
    const base = import.meta.env.BASE_URL;
    waterDataPromise = Promise.all([
      fetch(`${base}geodata/rivers.json`).then((r) => r.json()),
      fetch(`${base}geodata/lakes.json`).then((r) => r.json()),
    ]).then(([riversFc, lakesFc]: [{ features: WaterFeature[] }, { features: WaterFeature[] }]) => {
      const riverPaths = riversFc.features
        .map((f, i) => ({ id: `riv-${i}`, d: pathGen(f.geometry) ?? "", major: (f.properties.scalerank ?? 6) <= 3 }))
        .filter((r) => r.d);
      const lakes = lakesFc.features
        .map((f, i) => ({ id: `lake-${i}`, d: pathGen(f.geometry) ?? "", major: (f.properties.scalerank ?? 6) <= 1 }))
        .filter((l) => l.d);
      return { riverPaths, lakes };
    });
  }
  return waterDataPromise;
}

// getSeaZoneTransitPoint is now exported from @workspace/game-engine (provinces.ts)
// and imported above — no local copy needed.

// ── Constants ─────────────────────────────────────────────────────────────────

// Map is rendered at 6× world scale (6000×3000) so provinces feel large and
// detailed. The minimum zoom is the fitted full-world view so the map cannot
// shrink into a tiny strip with a second world copy beside it. Horizontal
// wrapping remains available while dragging across the date line.
const WIDTH = 6000;
const HEIGHT = 3000;
const MIN_WORLD_ZOOM = 1.0;
// Province borders and province labels use one shared zoom threshold for all
// countries.
const SOLID_ZOOM = 15.0;
// Army and naval unit tokens, including their movement paths, appear earlier
// than province borders so strategic unit positions are visible while zooming.
const UNIT_ZOOM = 5.0;
// Dhekelia and Akrotiri are tiny but distinct British provinces. In country
// selection mode their outlines are drawn at every zoom level so they remain
// selectable even on the initial world view.
const SPECIAL_PROVINCE_ZOOM = SOLID_ZOOM;
// ── Label thresholds ─────────────────────────────────────────────────────────
// Province labels appear with province borders:
//   k < 0.2          → nothing
//   0.2 ≤ k < SOLID_ZOOM → country labels
//   k ≥ SOLID_ZOOM       → province borders + province labels
const CNT_LBL_MIN_ZOOM  = 0.2;
const PROV_LBL_ZOOM     = SOLID_ZOOM;
// Font sizes in CSS px (fixed — same visual size at every zoom level).
const CNT_FONT_PX   = 11;
const PRV_FONT_PX   = 8;
// area × k² filter.  Memory note: invariant across coordinate-system changes.
const COUNTRY_MIN_AREA = 60; // show all but the tiniest countries at medium zoom
const PROV_MIN_AREA    = 150;

// Per-country label area overrides (overrides COUNTRY_MIN_AREA for specific iso3)
const COUNTRY_MIN_AREA_OVERRIDES: Record<string, number> = {
  ESH: 300, // Western Sahara only shows when zoomed closer
  MKD: 60,  // Macedonia visible at normal zoom
  ALB: 60,  // Albania visible at normal zoom
};

// Manual centroid overrides (world-space px) — fixes countries whose provinces
// include overseas territories that skew the area-weighted centroid.
// Coordinates: x = (lon+180)/360*6000, y = (90-lat)/180*3000
const COUNTRY_CENTROID_OVERRIDES: Record<string, { x: number; y: number; bw?: number; bh?: number }> = {
  FRA: { x: 3034, y: 734 }, // metropolitan France (~2°E 46°N)
  HRV: { x: 3290, y: 744 }, // Croatia — fine-tuned position
  // Norway: Bouvet Island inflates bh enormously → forces auto-vertical.
  // Override with mainland bbox (~5-28°E, 57-71°N): bw=384, bh=234 → bh/bw=0.61 → horizontal.
  // NOR+SWE: 150 world-px apart → no visual overlap even at high zoom.
  // SWE bw=60 → byWidth(3.67k) < byZoom(4k): Sweden font slightly smaller than Norway.
  NOR: { x: 3130, y: 476, bw: 384, bh: 234 },
  SWE: { x: 3260, y: 466, bw: 60,  bh: 224 },
  // Netherlands: Caribbean territories (Curaçao ~70°W) inflate bw enormously.
  // Override with mainland bbox (~3-7°E, 50.75-53.5°N): bw=66, bh=46.
  // NLD centroid: ~5.3°E 52.1°N → x=(180+5.3)/360*6000=3088, y=(90-52.1)/180*3000=632
  NLD: { x: 3088, y: 632, bw: 66, bh: 46 },
  USA: { x: 1366, y: 850 }, // continental US center (~98°W 39°N)
  CAN: { x: 1440, y: 516 }, // central Canada (~93°W 59°N)
  // Fiji sits close to the antimeridian and its scattered islands make the
  // automatic country bounds too wide, which pushes and enlarges the label.
  // Keep the label over the main island group with a compact fitting box.
  FJI: { x: 5962, y: 1798, bw: 72, bh: 44 },
};

// Per-country map label name overrides (only affects the map label, not UI panels)
const COUNTRY_LABEL_NAME_OVERRIDES: Record<string, string> = {
  USA: "Amerika", // shorten "Amerika Birleşik Devletleri" to fit on map
};

// Countries whose label is always rendered vertically (tall/narrow shapes)
const COUNTRY_FORCE_VERTICAL = new Set(["ALB", "ESH", "PRT", "GBR"]);
// Countries forced horizontal even if bounding-box ratio says vertical
// (e.g. Norway: Bouvet Island inflates bh enormously)
const COUNTRY_FORCE_HORIZONTAL = new Set(["NOR"]);

// River/lake fades: k values are in 6000×3000 coordinate space.
// Same physical zoom = 1/2 the old 3000×1500 k → values halved from previous step.
const RIVER_MAJOR_FADE_START = 0.65; const RIVER_MAJOR_FADE_END = 1.2;
const RIVER_MINOR_FADE_START = 1.4;  const RIVER_MINOR_FADE_END = 2.3;
const LAKE_MAJOR_FADE_START  = 0;    const LAKE_MAJOR_FADE_END  = 0.3;
const LAKE_MINOR_FADE_START  = 0.8;  const LAKE_MINOR_FADE_END  = 1.5;

function fadeIn(k: number, start: number, end: number): number {
  if (end <= start) return k >= end ? 1 : 0;
  return Math.min(1, Math.max(0, (k - start) / (end - start)));
}

/** Blend a hex color toward white by `amount` (0 = original, 1 = white). */
function lightenHex(hex: string, amount: number): string {
  const c = hex.replace("#", "");
  const full = c.length === 3
    ? c.split("").map((x) => x + x).join("")
    : c;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lr = Math.round(r + (255 - r) * amount);
  const lg = Math.round(g + (255 - g) * amount);
  const lb = Math.round(b + (255 - b) * amount);
  return `#${lr.toString(16).padStart(2, "0")}${lg.toString(16).padStart(2, "0")}${lb.toString(16).padStart(2, "0")}`;
}

const graticuleGen = geoGraticule();

// ── Helpers (same as SVG version) ────────────────────────────────────────────

// ── World transition (capped two-copy horizontal wrapping) ─────────────────
// The camera can pan freely across the date line. We render the visible world
// copy plus at most one adjacent copy, so the transition is continuous without
// allowing an unbounded row of duplicate maps.

/** True if world-x `px` is inside the camera x-range [x0, x1] on ANY world copy. */
function xInWrappedRange(px: number, x0: number, x1: number): boolean {
  const span = x1 - x0;
  if (span >= WIDTH) return true;
  return (((px - x0) % WIDTH) + WIDTH) % WIDTH <= span;
}

/** True if world x-range [bx0, bx1] intersects camera x-range [x0, x1] on ANY world copy. */
function xRangeWrappedIntersects(bx0: number, bx1: number, x0: number, x1: number): boolean {
  const span = x1 - x0;
  if (span >= WIDTH) return true;
  const start = (((bx0 - x0) % WIDTH) + WIDTH) % WIDTH;
  return start <= span || start + (bx1 - bx0) >= WIDTH;
}

/**
 * Return the visible world-copy offsets, capped at two.
 *
 * At ordinary world view the viewport can intersect the tail of one copy and
 * the head of its neighbour. At very small zoom levels more copies could
 * mathematically intersect, but the product intentionally caps this at two.
 */
function visibleWrapOffsets(
  d3X: number,
  d3K: number,
  cssScale: number,
  letterboxX: number,
  containerW: number,
): number[] {
  const period = WIDTH * d3K * cssScale;
  if (!(period > 0)) return [0];

  const base = d3X + letterboxX;
  const first = Math.floor((0 - base) / period) - 1;
  const last = Math.ceil((containerW - base) / period) + 1;
  const candidates: number[] = [];
  for (let n = first; n <= last; n++) {
    const left = base + n * period;
    if (left + period > 0 && left < containerW) candidates.push(n);
  }
  if (candidates.length <= 2) return candidates.length ? candidates : [0];

  // Prefer a consecutive pair with the greatest viewport coverage, then the
  // pair whose centre is closest to the viewport centre. Consecutive copies
  // avoid a visible gap while keeping the hard two-copy limit.
  let best = [candidates[0], candidates[1]];
  let bestScore = -Infinity;
  for (let i = 0; i < candidates.length - 1; i++) {
    const a = candidates[i];
    const b = candidates[i + 1];
    const left = Math.max(0, base + a * period);
    const right = Math.min(containerW, base + (b + 1) * period);
    const coverage = Math.max(0, right - left);
    const pairCenter = (base + a * period + base + (b + 1) * period) / 2;
    const centerDistance = Math.abs(pairCenter - containerW / 2);
    const score = coverage - centerDistance * 0.001;
    if (score > bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
}

/** Shift a CSS-px x coordinate to the world copy nearest the container center. */
function wrapCssX(csx: number, period: number, containerW: number): number {
  if (!(period > 0)) return csx;
  return csx - Math.round((csx - containerW / 2) / period) * period;
}

function culledFeatures(
  features: GameMapProvinceFeature[],
  bounds: Map<string, [number, number, number, number]>,
  tx: number, ty: number, k: number, dx: number,
): GameMapProvinceFeature[] {
  const pad = 260 / k;
  const x0 = (-tx / k) - dx - pad; const y0 = (-ty / k) - pad;
  const x1 = ((WIDTH - tx) / k) - dx + pad; const y1 = ((HEIGHT - ty) / k) + pad;
  return features.filter((f) => {
    const b = bounds.get(f.properties.id);
    if (!b) return false;
    return xRangeWrappedIntersects(b[0], b[2], x0, x1) && b[3] >= y0 && b[1] <= y1;
  });
}

function viewBoxScale(rect: { width: number; height: number }): number {
  // Cover the viewport instead of letterboxing the 2:1 world into it.
  // This keeps the map flush with the top and bottom of the screen; the
  // horizontal edges are intentionally cropped when the viewport is narrower.
  const scale = Math.max(rect.width / WIDTH, rect.height / HEIGHT);
  return scale > 0 ? WIDTH / (scale * WIDTH) : 1;
}

function culledPoints<T extends { x: number; y: number }>(pts: T[], tx: number, ty: number, k: number, dx: number): T[] {
  const pad = 90 / k;
  const x0 = (-tx / k) - dx - pad; const y0 = (-ty / k) - pad;
  const x1 = ((WIDTH - tx) / k) - dx + pad; const y1 = ((HEIGHT - ty) / k) + pad;
  return pts.filter((p) => xInWrappedRange(p.x, x0, x1) && p.y >= y0 && p.y <= y1);
}

function placeLabels<T extends { x: number; y: number; name: string }>(candidates: T[], charW: number, lineH: number): T[] {
  const placed: T[] = [];
  for (const c of candidates) {
    const hw = (c.name.length * charW) / 2 + charW * 0.5;
    const overlaps = placed.some((p) => {
      const phw = (p.name.length * charW) / 2 + charW * 0.5;
      return Math.abs(c.x - p.x) < hw + phw && Math.abs(c.y - p.y) < lineH * 1.5;
    });
    if (!overlaps) placed.push(c);
  }
  return placed;
}

/** Project one engine-defined sea leg at normalized progress 0..1. */
function projectSeaLeg(
  projection: (point: [number, number]) => [number, number] | null,
  fromId: string,
  toId: string,
  progress: number,
): { x: number; y: number } | null {
  const points = getSeaZonePathPoints(fromId, toId);
  if (points.length < 2) return null;
  const scaled = Math.min(1, Math.max(0, progress)) * (points.length - 1);
  const segment = Math.min(points.length - 2, Math.floor(scaled));
  const local = points.length === 2 ? scaled : scaled - segment;
  const a = projection(points[segment]!);
  const b = projection(points[segment + 1]!);
  if (!a || !b || Number.isNaN(a[0]) || Number.isNaN(b[0])) return null;
  return { x: a[0] + local * (b[0] - a[0]), y: a[1] + local * (b[1] - a[1]) };
}

/**
 * Project a command-driven naval route. `progress` is measured in sea legs,
 * so progress 1.4 means 40% of the second leg. This mirrors the engine's
 * per-leg movement and keeps a client from replacing a strait waypoint with
 * a straight centroid-to-centroid line.
 */
function projectNavalRoute(
  projection: (point: [number, number]) => [number, number] | null,
  fromId: string,
  path: string[],
  progress: number,
  provinceCentroidMap: Map<string, { x: number; y: number }>,
): { x: number; y: number } | null {
  if (!path.length) return provinceCentroidMap.get(fromId) ?? null;
  // The engine resets stepProgress to 0 whenever a sea-zone boundary is
  // crossed and shifts that zone out of `path`. Therefore progress is always
  // for the current first leg, not a cumulative route progress.
  const legProgress = Math.min(1, Math.max(0, progress));
  const legFrom = fromId;
  const legTo = path[0]!;
  if (isSeaZone(legFrom) && isSeaZone(legTo)) {
    return projectSeaLeg(projection, legFrom, legTo, legProgress);
  }
  const a = provinceCentroidMap.get(legFrom);
  const b = provinceCentroidMap.get(legTo);
  if (!a || !b) return null;
  return { x: a.x + legProgress * (b.x - a.x), y: a.y + legProgress * (b.y - a.y) };
}

// ── Canvas drawing helpers ────────────────────────────────────────────────────

/** Rounded rectangle path (polyfill for ctx.roundRect) */
function rrPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/**
 * Cache of flag images loaded from flagcdn.com.
 * null  → image failed to load or not attempted yet (but attempt is in-flight).
 * HTMLImageElement → ready to draw.
 * "error" → load failed permanently, skip drawing.
 */
const flagImageCache = new Map<string, HTMLImageElement | "error" | null>();

/**
 * Returns a loaded HTMLImageElement for the given ISO-2 code, or null if still
 * loading / unavailable. Kicks off an async load on first call for each code.
 */
function getFlagImage(iso2: string | null): HTMLImageElement | null {
  if (!iso2 || iso2.length !== 2) return null;
  const key = iso2.toLowerCase();
  const cached = flagImageCache.get(key);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "error") return null;
  if (cached === null) return null; // already loading

  // First request — kick off load
  flagImageCache.set(key, null);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = `https://flagcdn.com/w20/${key}.png`;
  img.onload = () => { flagImageCache.set(key, img); };
  img.onerror = () => { flagImageCache.set(key, "error"); };
  return null;
}

/**
 * Cache for historical/custom flag images (e.g. KKTC cyn.svg for North Cyprus).
 * Keyed by ISO-3 country code.
 */
const historicalFlagImageCache = new Map<string, HTMLImageElement | "error" | null>();

/**
 * Returns a loaded HTMLImageElement for a country's historical default flag,
 * or null if unavailable / still loading. Used as fallback when the country has
 * no standard ISO-2 code (e.g. CYN — Northern Cyprus).
 */
function getHistoricalDefaultFlagImage(iso3: string): HTMLImageElement | null {
  const options = HISTORICAL_FLAGS[iso3];
  const defaultFlag = options?.find((f) => f.isDefault);
  if (!defaultFlag) return null;

  const cached = historicalFlagImageCache.get(iso3);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "error") return null;
  if (cached === null) return null; // already loading

  // First request — kick off load
  historicalFlagImageCache.set(iso3, null);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = historicalFlagSrc(defaultFlag.file);
  img.onload = () => { historicalFlagImageCache.set(iso3, img); };
  img.onerror = () => { historicalFlagImageCache.set(iso3, "error"); };
  return null;
}

/** Draw a single army token. Coordinates (tx, ty) are in world space (ctx already transformed). */
function drawArmyToken(
  ctx: CanvasRenderingContext2D,
  k: number,
  ax: number, ay: number,   // army render world position (province centroid — where the label sits)
  army: ArmyState,
  hc: number,
  isPlayer: boolean,
  isEnemy: boolean,
  isSelected: boolean,
  stackIndex: number,
  stackTotal: number,
  /** Populated with screen-space bounds (CSS px relative to container) for hit testing */
  hitBounds: Map<string, { csx: number; csy: number; hw: number; hh: number }>,
  cssScale: number,
  d3X: number, d3Y: number, d3K: number, letterboxX: number, letterboxY: number,
  /** Current rAF time for animation (e.g. performance.now()). Used by naval bob animation. */
  frameTime = 0,
) {
  // Show ship icon when army is purely naval OR when it contains any landing
  // ships — regardless of whether the army is currently on land or at sea.
  const naval = isNavalArmy(army) || (army.composition.landing_ship ?? 0) > 0;

  // ks: true world→screen scale factor. Using this instead of k (which was
  // Math.min(d3K,10)) makes tokens a fixed CSS-px size at every zoom level.
  const ks = d3K * cssScale;

  // ── Naval fleet: dedicated ship silhouette rendering ─────────────────────
  if (naval) {
    const flagImg = getFlagImage(iso2ForCountry(army.countryIso3))
                 ?? getHistoricalDefaultFlagImage(army.countryIso3);
    const hStr = hc >= 1_000_000 ? `${(hc / 1_000_000).toFixed(1)}M` : hc.toLocaleString();

    // Accent/hull colors
    const hullColor   = isSelected ? (isPlayer ? "#0a2a4a" : isEnemy ? "#3a0a0a" : "#0a1a2a")
                                   : (isPlayer ? "#0d2240" : isEnemy ? "#2d0d0d" : "#0d1a2d");
    const accentColor = isPlayer ? "#38bdf8" : isEnemy ? "#f87171" : "#5fa8d3";
    const borderColor = isSelected ? "#ffffff" : accentColor;

    // Ship dimensions (world-space) — fixed CSS px thanks to / ks
    const SL = 46 / ks;  // ship length
    const SH = 16 / ks;  // ship height (deck to waterline)
    const spread = (stackTotal - 1) * (SL * 0.28);
    const tx = ax + (stackIndex * SL * 0.55) - spread / 2;
    // Bob offset: gentle sine wave keyed to army id for variety
    const idHash = (army.id.charCodeAt(0) + army.id.charCodeAt(army.id.length - 1)) * 0.7;
    const bob = Math.sin(frameTime * 0.0015 + idHash) * (1.4 / ks);
    const ty = ay - SH * 0.9 + bob;

    ctx.save();
    ctx.translate(tx, ty);

    // ── Shadow ellipse ───────────────────────────────────────────────────────
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(0, SH * 0.92, SL * 0.44, SH * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    // ── Hull (side view) ─────────────────────────────────────────────────────
    // Points: stern(back-left) → bow(right tapered) → keel-bow → keel-stern → close
    ctx.beginPath();
    ctx.moveTo(-SL * 0.44, 0);                      // stern top
    ctx.lineTo( SL * 0.38, 0);                       // bow top
    ctx.lineTo( SL * 0.50, SH * 0.42);              // bow point
    ctx.lineTo( SL * 0.32, SH * 0.88);              // bow keel
    ctx.lineTo(-SL * 0.44, SH * 0.88);              // stern keel
    ctx.lineTo(-SL * 0.52, SH * 0.42);              // stern curve
    ctx.closePath();
    ctx.fillStyle = hullColor;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = isSelected ? 1.8 / ks : 1.0 / ks;
    ctx.stroke();

    // ── Deck / waterline stripe ───────────────────────────────────────────────
    ctx.beginPath();
    ctx.moveTo(-SL * 0.44, SH * 0.25);
    ctx.lineTo( SL * 0.38, SH * 0.25);
    ctx.lineTo( SL * 0.46, SH * 0.46);
    ctx.lineTo(-SL * 0.44, SH * 0.46);
    ctx.closePath();
    ctx.fillStyle = isPlayer ? "rgba(20,60,100,0.8)" : isEnemy ? "rgba(80,20,20,0.8)" : "rgba(20,40,70,0.8)";
    ctx.fill();

    // ── Superstructure / bridge ───────────────────────────────────────────────
    const bx = -SL * 0.05, by = -SH * 0.42;
    const bw = SL * 0.34, bh = SH * 0.68;
    ctx.fillStyle = isPlayer ? "rgba(8,32,58,0.95)" : isEnemy ? "rgba(45,10,10,0.95)" : "rgba(10,22,42,0.95)";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 2 / ks);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 0.6 / ks;
    ctx.stroke();

    // Bridge window
    ctx.fillStyle = `${accentColor}90`;
    ctx.fillRect(bx + bw * 0.12, by + bh * 0.15, bw * 0.76, bh * 0.28);

    // ── Mast ─────────────────────────────────────────────────────────────────
    const mastX = bx + bw * 0.5;
    const mastTop = by - SH * 0.7;
    ctx.beginPath();
    ctx.moveTo(mastX, by);
    ctx.lineTo(mastX, mastTop);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 0.8 / ks;
    ctx.stroke();

    // Yardarm (horizontal bar)
    ctx.beginPath();
    ctx.moveTo(mastX - SL * 0.08, mastTop + SH * 0.12);
    ctx.lineTo(mastX + SL * 0.07, mastTop + SH * 0.12);
    ctx.stroke();

    // ── Flag on mast ─────────────────────────────────────────────────────────
    if (flagImg) {
      const fW = 12 / ks, fH = 8 / ks;
      try { ctx.drawImage(flagImg, mastX + 0.5 / ks, mastTop, fW, fH); } catch { /* skip */ }
    } else {
      // Triangular pennant
      ctx.beginPath();
      ctx.moveTo(mastX, mastTop);
      ctx.lineTo(mastX + SL * 0.14, mastTop + SH * 0.15);
      ctx.lineTo(mastX, mastTop + SH * 0.3);
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
    }

    // ── Animated waves ───────────────────────────────────────────────────────
    const wavePhase = frameTime * 0.0022 + idHash;
    ctx.beginPath();
    const waveY = SH * 0.92;
    ctx.moveTo(-SL * 0.52, waveY);
    for (let xi = -SL * 0.52; xi <= SL * 0.52; xi += 2.5 / ks) {
      ctx.lineTo(xi, waveY + Math.sin(xi * ks * 0.18 + wavePhase) * (1.3 / ks));
    }
    ctx.strokeStyle = `${accentColor}55`;
    ctx.lineWidth = 1.2 / ks;
    ctx.stroke();

    // Secondary smaller wave
    ctx.beginPath();
    ctx.moveTo(-SL * 0.52, waveY + 2 / ks);
    for (let xi = -SL * 0.52; xi <= SL * 0.52; xi += 2.5 / ks) {
      ctx.lineTo(xi, waveY + 2 / ks + Math.sin(xi * ks * 0.22 + wavePhase + 1.1) * (0.8 / ks));
    }
    ctx.strokeStyle = `${accentColor}30`;
    ctx.lineWidth = 0.8 / ks;
    ctx.stroke();

    // ── Ship type indicator dot (no number — keep the silhouette clean) ──────
    // Small accent dot on the hull identifies the fleet without cluttering.
    ctx.fillStyle = `${accentColor}cc`;
    ctx.beginPath();
    ctx.arc(-SL * 0.24, SH * 0.56, 2.2 / ks, 0, Math.PI * 2);
    ctx.fill();

    // ── Selection ring ────────────────────────────────────────────────────────
    if (isSelected) {
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 1.4 / ks;
      ctx.setLineDash([4.5 / ks, 2.5 / ks]);
      const rW = SL * 1.08, rH = SH * 1.7;
      ctx.strokeRect(-rW / 2, -SH * 0.55, rW, rH);
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Hit bounds (screen-space CSS px)
    const csx = d3X + letterboxX + tx * d3K * cssScale;
    const csy = d3Y + letterboxY + (ty + SH * 0.4) * d3K * cssScale;
    hitBounds.set(army.id, { csx, csy, hw: (SL * 0.5) * d3K * cssScale, hh: (SH * 0.9) * d3K * cssScale });
    return;
  }

  // ── Land army: classic rectangular token ─────────────────────────────────
  const w = 38 / ks;
  const h = 22 / ks;
  const barH = 3 / ks;
  const fsz = 8 / ks;
  const rx = 3 / ks;
  // Lift the token clear of the province/country name label below it.
  const labelClearance = 16 / ks;

  const spread = (stackTotal - 1) * (w * 0.3);
  const tx = ax + (stackIndex * w * 0.6) - spread / 2;
  const ty = ay - h - labelClearance + stackIndex * (h * 0.25);

  const borderColor = isSelected ? "#ffffff"
    : isPlayer ? "#d4a843" : isEnemy ? "#e03030" : "#7070a0";
  const bgColor = isPlayer ? "rgba(8,16,6,0.93)" : isEnemy ? "rgba(20,5,5,0.90)" : "rgba(12,12,20,0.80)";
  const sw = isSelected ? 2 / ks : 1.1 / ks;
  const moraleColor = army.morale > 65 ? "#4ed870" : army.morale > 35 ? "#d0a030" : "#d04040";
  const hStr = hc >= 1_000_000 ? `${(hc / 1_000_000).toFixed(1)}M` : hc.toLocaleString();
  const flagImg = getFlagImage(iso2ForCountry(army.countryIso3))
               ?? getHistoricalDefaultFlagImage(army.countryIso3);

  // Selection dashed ring
  if (isSelected) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.70)";
    ctx.lineWidth = 1.5 / ks;
    ctx.setLineDash([4 / ks, 2.5 / ks]);
    rrPath(ctx, tx - w / 2 - 3 / ks, ty - 3 / ks, w + 6 / ks, h + 6 / ks, rx + 1.5 / ks);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.60)";
  rrPath(ctx, tx - w / 2 + 0.5 / ks, ty + 0.7 / ks, w, h, rx);
  ctx.fill();

  // Background box
  ctx.fillStyle = bgColor;
  rrPath(ctx, tx - w / 2, ty, w, h - barH, rx);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = sw;
  rrPath(ctx, tx - w / 2, ty, w, h - barH, rx);
  ctx.stroke();

  // Morale bar background
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(tx - w / 2, ty + h - barH, w, barH);

  // Morale fill
  ctx.fillStyle = moraleColor;
  ctx.fillRect(tx - w / 2, ty + h - barH, w * (army.morale / 100), barH);

  // Flag image (owning country) + headcount text
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f2e8c8";
  ctx.font = `700 ${fsz}px 'Courier New', Courier, monospace`;

  if (flagImg) {
    // Draw flag image left-aligned, then headcount to its right
    const flagW = 14 / ks;
    const flagH = 9 / ks;
    const gap = 2 / ks;
    const totalW = flagW + gap + ctx.measureText(hStr).width;
    const startX = tx - totalW / 2;
    const midY = ty + (h - barH) / 2;
    try {
      ctx.drawImage(flagImg, startX, midY - flagH / 2, flagW, flagH);
    } catch {
      // Image may have been invalidated; skip drawing flag this frame
    }
    ctx.textAlign = "left";
    ctx.fillText(hStr, startX + flagW + gap, midY);
    ctx.textAlign = "center"; // restore
  } else {
    // Flag not loaded yet — show headcount only (flag will appear once loaded)
    ctx.textAlign = "center";
    ctx.fillText(hStr, tx, ty + (h - barH) / 2);
  }

  // Record screen-space bounding box for hit detection.
  // Token world size is w×h; token world center is (tx, ty + h/2).
  // CSS screen position = d3X + letterboxX + worldX * d3K * cssScale
  const csx = d3X + letterboxX + tx * d3K * cssScale;
  const csy = d3Y + letterboxY + (ty + h / 2) * d3K * cssScale;
  hitBounds.set(army.id, { csx, csy, hw: (w / 2) * d3K * cssScale, hh: (h / 2) * d3K * cssScale });
}

// ── Main component ────────────────────────────────────────────────────────────

export function GameMap({
  provinces,
  ownership,
  playerCountryIso3,
  highlightCountryIso3,
  playerColor,
  countryColors,
  selectedSourceProvinceId,
  attackTargetIds,
  centerOnIso3,
  focusProvinceId,
  armies,
  lastTickAt = 0,
  tickDurationMs = 1000,
  paused = false,
  gameSpeed = 1,
  atWarWith,
  warsByCountry,
  fogOfWar,
  selectedArmyId,
  selectedArmyIds,
  onArmyClick,
  onArmyContextMenu,
  onArmyBoxSelect,
  onProvinceBoxSelect,
  onProvincesDeselect,
  buildingModeActive = false,
  selectedBuildProvinceIds,
  onProvinceClick,
  onProvinceContextMenu,
  labelMode = "country",
  countrySelectMode = false,
  className,
  armiesRef,
  lastTickAtRef,
  deltaTimestampRef,
  clientArmyDeparturesRef,
  occupiedProvinces,
  occupationTimers,
  liberationTimers,
  missileImpactsRef,
  missileFlightsRef,
  wastelands,
}: GameMapProps) {

  // Re-render rate confirmed acceptable (~2/s at speed 1, driven by army state ticks).

  // ── Canvas & container refs ──────────────────────────────────────────────
  const containerRef   = useRef<HTMLDivElement>(null);
  const baseCanvasRef  = useRef<HTMLCanvasElement>(null);
  const dynCanvasRef   = useRef<HTMLCanvasElement>(null);
  const pickCanvasRef  = useRef<HTMLCanvasElement>(null);
  // Ocean mask cache — sphere+fullLandPath are large; rebuilding every frame is expensive.
  const oceanMaskCacheRef = useRef<{ sphere: string; fullLand: string; mask: Path2D } | null>(null);
  // Gradient cache — CanvasGradient is defined in world-space (HEIGHT=3000 constant),
  // so the same object is valid across frames and zoom levels. Saves 3 allocations/frame.
  const oceanGradCacheRef = useRef<CanvasGradient | null>(null);
  const waterGradCacheRef = useRef<CanvasGradient | null>(null);
  const vigGradCacheRef   = useRef<CanvasGradient | null>(null);
  // Gesture state — true while the user is actively panning/zooming.
  // drawBase skips expensive-but-invisible work (province borders, occupation stripes)
  // during the gesture; a settle-timeout fires a full-quality redraw 150 ms after last event.
  const isGesturingRef    = useRef(false);
  const gestureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // d3-zoom transform stored by ref (CSS-px space).
  // Updated imperatively on every zoom event; setTransform is throttled.
  const d3TransformRef = useRef({ x: 0, y: 0, k: 1 });
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);

  // ── Q + drag box-select ──────────────────────────────────────────────────
  const qHeldRef = useRef(false);
  const [qHeld, setQHeld] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const deselDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [selectionBox, setSelectionBox] = useState<{ x0: number; y0: number; x1: number; y1: number; desel?: boolean } | null>(null);
  /** Screen-space bounding boxes of drawn army tokens — used for Q+box-select hit testing */
  const armyHitBoundsRef = useRef<Map<string, { csx: number; csy: number; hw: number; hh: number }>>(new Map());
  /**
   * True when drawBase last drew province borders onto the base canvas.
   * drawDynamic reads this to keep army tokens in sync with province border visibility —
   * armies are drawn iff province borders are actually painted on the static canvas.
   */
  const provinceBordersDrawnRef = useRef(false);
  /** Last province id added via Q+hover in building mode — prevents duplicate fires on same province */
  const qHoverLastPidRef = useRef<string | null>(null);
  /** Stable ref so useEffect closures always read the current buildingModeActive value */
  const buildingModeActiveRef = useRef(buildingModeActive);
  buildingModeActiveRef.current = buildingModeActive;
  /** Stable ref to onProvinceClick — avoids stale closure in native event handlers */
  const onProvinceClickRef = useRef(onProvinceClick);
  onProvinceClickRef.current = onProvinceClick;
  const onProvincesDeselectRef = useRef(onProvincesDeselect);
  onProvincesDeselectRef.current = onProvincesDeselect;
  /** Stable ref to getProvinceAtScreen — updated AFTER getProvinceAtScreen is defined (see below) */
  const getProvinceAtScreenRef = useRef<((sx: number, sy: number) => { pid: string; iso3: string } | null) | null>(null);

  // ── Hover state ──────────────────────────────────────────────────────────
  const [hoveredPid,  setHoveredPid]  = useState<string | null>(null);

  // battlePositions removed — battle HUD is now handled by the fixed BattlePanel component
  const [liberationPositions, setLiberationPositions] = useState<Array<{ id: string; x: number; y: number; progress: number }>>([]);
  const prevOccKeysRef = useRef("");
  // rAF coalescer for expensive state-driven drawBase calls (occupation/ownership changes).
  // Multiple effects can schedule a redraw in the same React render batch; this ensures
  // only ONE actual drawBase() fires per animation frame, preventing frame drops after
  // province conquest or peace offer.
  const drawBaseRafRef = useRef<number | null>(null);

  // ── Throttled React transform state (for memoised culling) ───────────────
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  // viewParams: real container geometry for screen-space label placement.
  // Initialised from window (best guess before mount); useLayoutEffect corrects
  // it synchronously from the actual container rect before first paint.
  const [viewParams, setViewParams] = useState(() => {
    const w = window.innerWidth, h = window.innerHeight;
    const cssScale = Math.max(w / WIDTH, h / HEIGHT);
    return { cssScale, letterboxX: (w - WIDTH * cssScale) / 2, letterboxY: (h - HEIGHT * cssScale) / 2, containerW: w, containerH: h };
  });
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const { width: w, height: h } = el.getBoundingClientRect();
    if (w > 0 && h > 0) {
      const cssScale = Math.max(w / WIDTH, h / HEIGHT);
      setViewParams({ cssScale, letterboxX: (w - WIDTH * cssScale) / 2, letterboxY: (h - HEIGHT * cssScale) / 2, containerW: w, containerH: h });
    }
  }, []);
  const k = transform.k;

  // ── Graphics settings ────────────────────────────────────────────────────
  const { quality, maxFps } = useGraphics();
  const flags = useMemo(() => graphicsFlags(quality), [quality]);
  const frameBudget = useMemo(() => frameBudgetMs(maxFps), [maxFps]);
  const frameBudgetRef = useRef(frameBudget);
  frameBudgetRef.current = frameBudget;

  const ownCountry = playerCountryIso3 ?? highlightCountryIso3 ?? null;

  // ── Geo helpers ──────────────────────────────────────────────────────────
  const projection = useMemo(
    () => geoEquirectangular().fitSize([WIDTH, HEIGHT], { type: "Sphere" } as never),
    [],
  );
  const pathGen: GeoPath = useMemo(() => geoPath(projection), [projection]);

  const [featureCollection, setFeatureCollection] = useState<WorldFeatures | null>(null);
  const [waterData, setWaterData] = useState<WaterData | null>(null);
  const centredRef = useRef(false);

  useEffect(() => {
    loadWorldFeatures(pathGen).then(setFeatureCollection);
    loadWaterData(pathGen).then(setWaterData);
  }, [pathGen]);

  const spherePath = useMemo(() => pathGen({ type: "Sphere" } as GeoPermissibleObjects) ?? "", [pathGen]);
  const graticulePath = useMemo(() => {
    // The default graticule includes the -180°/180° meridian. Because the
    // world is rendered as horizontally wrapped copies, that boundary becomes
    // a visible vertical seam at every transition. Keep the interior grid but
    // omit any line whose points all lie on either antimeridian.
    const grid = graticuleGen();
    const interiorLines = grid.coordinates.filter((line) =>
      !line.every(([lon]) => Math.abs(Math.abs(lon) - 180) < 1e-6),
    );
    return pathGen({
      type: "MultiLineString",
      coordinates: interiorLines,
    } as GeoPermissibleObjects) ?? "";
  }, [pathGen]);

  // ── Path2D cache — keyed by (key, d) so stale paths are invalidated ────
  // Previously the cache only checked `key`, so when a province transferred
  // between countries the old country's Path2D still included the province
  // geometry and drew it with the wrong color.  Now we also store the path
  // string and rebuild whenever it changes.
  const path2DMap = useRef<Map<string, { d: string; path: Path2D }>>(new Map());
  const getP2D = useCallback((key: string, d: string): Path2D => {
    const cached = path2DMap.current.get(key);
    if (cached && cached.d === d) return cached.path;
    const path = new Path2D(d);
    path2DMap.current.set(key, { d, path });
    return path;
  }, []);

  // ── Province picking index: array idx → province id ─────────────────────
  const pickIdxToProvRef = useRef<string[]>([]);  // 1-based
  const pickProvToIdxRef = useRef<Map<string, number>>(new Map());

  // ── Terrain image ────────────────────────────────────────────────────────
  const terrainImgRef = useRef<HTMLImageElement | null>(null);

  // ── Feature areas + bounding boxes ──────────────────────────────────────
  const featureAreas = useMemo(() => {
    const m = new Map<string, number>();
    if (!featureCollection) return m;
    for (const f of featureCollection.features)
      m.set(f.properties.id, pathGen.area(f.geometry as GeoPermissibleObjects));
    return m;
  }, [featureCollection, pathGen]);

  const featureBounds = useMemo(() => {
    const m = new Map<string, [number, number, number, number]>();
    if (!featureCollection) return m;
    for (const f of featureCollection.features) {
      const b = pathGen.bounds(f.geometry as GeoPermissibleObjects);
      if (!Number.isNaN(b[0][0])) m.set(f.properties.id, [b[0][0], b[0][1], b[1][0], b[1][1]]);
    }
    return m;
  }, [featureCollection, pathGen]);

  const provinceGrid = useMemo(() => new ProvinceGrid(WIDTH, HEIGHT, featureBounds), [featureBounds]);

  // ── Polygon orientation angles (PCA on projected exterior ring) ──────────
  // Used to tilt labels along the longest axis of each polygon, AoH-style.
  // Clamped to ±30° so text never renders uncomfortably steep.
  const featureAngles = useMemo(() => {
    const angles = new Map<string, number>();
    if (!featureCollection) return angles;
    for (const f of featureCollection.features) {
      const geom = f.geometry as { type: string; coordinates: unknown };
      let ring: [number, number][] = [];
      if (geom.type === "Polygon") {
        ring = ((geom.coordinates as [number, number][][])[0]) ?? [];
      } else if (geom.type === "MultiPolygon") {
        const polys = geom.coordinates as [number, number][][][];
        ring = polys.reduce<[number, number][]>(
          (best, poly) => ((poly[0]?.length ?? 0) > best.length ? poly[0]! : best), []);
      }
      if (ring.length < 3) continue;
      // Sample up to 64 vertices for speed
      const step = Math.max(1, Math.floor(ring.length / 64));
      const pts: [number, number][] = [];
      for (let i = 0; i < ring.length; i += step) {
        const p = projection(ring[i]!);
        if (p && !Number.isNaN(p[0])) pts.push(p);
      }
      if (pts.length < 3) continue;
      // PCA covariance
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      let cxx = 0, cxy = 0, cyy = 0;
      for (const [px, py] of pts) {
        const dx = px - cx, dy = py - cy;
        cxx += dx * dx; cxy += dx * dy; cyy += dy * dy;
      }
      const raw = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      angles.set(f.properties.id, Math.max(-Math.PI / 6, Math.min(Math.PI / 6, raw)));
    }
    return angles;
  }, [featureCollection, projection]);

  // ── Country / province centroids for labels ──────────────────────────────
  const { countryAreas, countryCentroids } = useMemo(() => {
    const areas = new Map<string, number>();
    const acc = new Map<string, { totalArea: number; wx: number; wy: number; name: string; bestArea: number; angle: number; bx0: number; by0: number; bx1: number; by1: number }>();
    if (!featureCollection) return { countryAreas: areas, countryCentroids: [] as { iso3: string; name: string; x: number; y: number; area: number; angle: number; bw: number; bh: number }[] };
    for (const f of featureCollection.features) {
      const iso3 = f.properties.adm0_a3;
      const area = featureAreas.get(f.properties.id) ?? 0;
      const c = pathGen.centroid(f.geometry as GeoPermissibleObjects);
      if (Number.isNaN(c[0]) || area === 0) continue;
      const ang = featureAngles.get(f.properties.id) ?? 0;
      const b = featureBounds.get(f.properties.id);
      const e = acc.get(iso3);
      if (e) {
        e.totalArea += area; e.wx += c[0] * area; e.wy += c[1] * area;
        if (area > e.bestArea) { e.bestArea = area; e.angle = ang; }
        if (b) { e.bx0=Math.min(e.bx0,b[0]); e.by0=Math.min(e.by0,b[1]); e.bx1=Math.max(e.bx1,b[2]); e.by1=Math.max(e.by1,b[3]); }
      } else {
        acc.set(iso3, { totalArea: area, wx: c[0] * area, wy: c[1] * area,
          name: countryDisplayName(iso3, f.properties.admin), bestArea: area, angle: ang,
          bx0: b?.[0]??c[0], by0: b?.[1]??c[1], bx1: b?.[2]??c[0], by1: b?.[3]??c[1] });
      }
      areas.set(iso3, (areas.get(iso3) ?? 0) + area);
    }
    const centroids = [];
    for (const [iso3, v] of acc) {
      if (v.totalArea > 0) {
        const ovr = COUNTRY_CENTROID_OVERRIDES[iso3];
        const rawBw = v.bx1 - v.bx0;
        const rawBh = v.by1 - v.by0;
        centroids.push({ iso3, name: COUNTRY_LABEL_NAME_OVERRIDES[iso3] ?? v.name,
          x: ovr ? ovr.x : v.wx / v.totalArea,
          y: ovr ? ovr.y : v.wy / v.totalArea,
          area: v.totalArea, angle: v.angle,
          bw: ovr?.bw ?? rawBw,
          bh: ovr?.bh ?? rawBh });
      }
    }
    return { countryAreas: areas, countryCentroids: centroids };
  }, [featureCollection, pathGen, featureAreas, featureAngles, featureBounds]);

  const provinceCentroids = useMemo(() => {
    if (!featureCollection) return [];
    return featureCollection.features.flatMap((f) => {
      const pid = f.properties.id;
      const area = featureAreas.get(pid) ?? 0;
      // Do NOT skip provinces with area === 0 — tiny provinces (e.g. MKD's
      // 84 municipalities) may round to 0 projected area at the default map
      // scale but still have a valid centroid. Dropping them removes their
      // army tokens from the canvas. Only skip if the centroid itself is NaN.
      const c = pathGen.centroid(f.geometry as GeoPermissibleObjects);
      if (Number.isNaN(c[0])) return [];
      const angle = featureAngles.get(pid) ?? 0;
      const b = featureBounds.get(pid);
      const bw = b ? b[2] - b[0] : 0;
      const bh = b ? b[3] - b[1] : 0;
      return [{
        id: pid,
        iso3: f.properties.adm0_a3,
        name: f.properties.name || f.properties.name_local || "",
        x: c[0],
        y: c[1],
        area,
        angle,
        bw,
        bh,
      }];
    });
  }, [featureCollection, pathGen, featureAreas, featureAngles, featureBounds]);

  const specialProvinceLabels = useMemo(
    () => provinceCentroids
      .filter((p) => ["ESB-0", "WSB-0"].includes(p.id))
      .map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        name: p.id === "ESB-0" ? "DHEKELIA" : "AKROTIRI",
      })),
    [provinceCentroids],
  );

  const provinceCentroidMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const c of provinceCentroids) m.set(c.id, { x: c.x, y: c.y });
    // Also cover provinces that were merged away by buildProvinceMergeMap.
    // Countries with many small provinces (e.g. SVN: 193, FRA: 101, MKD: 84)
    // have tiny sub-provinces merged into larger display units. The engine
    // places each country's starting army at province "iso3-0" (first province,
    // since all populations default to 0), but "iso3-0" is often one of the
    // merged-away provinces that no longer has its own centroid entry.
    // Map every merged-away ID → its canonical province's centroid so the
    // army token is drawn at the right location.
    if (featureCollection?.mergeMap) {
      for (const [mergedId, canonicalId] of featureCollection.mergeMap) {
        if (!m.has(mergedId)) {
          const canonical = m.get(canonicalId);
          if (canonical) m.set(mergedId, canonical);
        }
      }
    }
    // Sea zone centroids — inject canvas positions for naval fleet tokens.
    // The projection is geoEquirectangular fitted to WIDTH×HEIGHT so we can
    // project each sea zone's [lon, lat] centre directly to canvas world coords.
    for (const sz of SEA_ZONES) {
      const pos = projection(sz.center as [number, number]);
      if (pos && !Number.isNaN(pos[0])) m.set(sz.id, { x: pos[0], y: pos[1] });
    }
    return m;
  }, [provinceCentroids, featureCollection, projection]);
  const provinceCentroidMapRef = useRef(provinceCentroidMap);
  provinceCentroidMapRef.current = provinceCentroidMap;

  // ── Sea zone polygon SVG path strings (for border rendering) ─────────────
  // Projects each sea zone polygon from [lon,lat] → world coordinates once.
  // Used in drawBase to draw organic province-style nautical dividing lines.
  const seaZonePathStrings = useMemo(() => {
    const map = new Map<string, string>();
    for (const sz of SEA_ZONES) {
      if (!sz.polygon || sz.polygon.length < 3) continue;
      let d = "";
      for (let i = 0; i < sz.polygon.length; i++) {
        const pt = projection(sz.polygon[i] as [number, number]);
        if (!pt || Number.isNaN(pt[0])) { d = ""; break; }
        d += `${i === 0 ? "M" : "L"}${pt[0].toFixed(2)},${pt[1].toFixed(2)}`;
      }
      if (d) map.set(sz.id, d + "Z");
    }
    return map;
  }, [projection]);

  // ── Sea zones sorted smallest-polygon-first for click hit-testing ─────────
  // When polygons overlap (e.g. Balear contains Gulf of Lion), iterating
  // smallest-first ensures the most specific zone wins on the first match.
  const seaZonesSortedByArea = useMemo(() => {
    const bboxArea = (sz: typeof SEA_ZONES[number]) => {
      if (!sz.polygon?.length) return Infinity;
      const lons = sz.polygon.map((p: number[]) => p[0]);
      const lats = sz.polygon.map((p: number[]) => p[1]);
      return (Math.max(...lons) - Math.min(...lons)) * (Math.max(...lats) - Math.min(...lats));
    };
    return [...SEA_ZONES].sort((a, b) => bboxArea(a) - bboxArea(b));
  }, []); // SEA_ZONES is a module-level constant — no deps needed

  // ── Province path data (all provinces, un-culled) ────────────────────────
  const provincePathData = useMemo(
    () => (featureCollection?.features ?? []).map((f) => ({
      f,
      d: featureCollection?.provincePathStrings.get(f.properties.id) ?? "",
    })),
    [featureCollection],
  );

  // ── Current province owners — used to hide labels of fully-conquered nations ─
  // Derived from ownership (peace-deal transfers) so that when a country loses
  // every province, its map label disappears immediately.  Applies to both SP
  // and MP (GameMap is the same component in both modes).
  const currentOwners = useMemo(() => {
    const owners = new Set<string>();
    for (const { f } of provincePathData) {
      const pid = f.properties.id;
      owners.add(ownership?.[pid] ?? f.properties.adm0_a3);
    }
    return owners;
  }, [provincePathData, ownership]);

  // ── Country fill layer ───────────────────────────────────────────────────
  const countryFillLayer = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const { f, d } of provincePathData) {
      if (!d) continue;
      const pid = f.properties.id;
      const iso3 = ownership?.[pid] ?? f.properties.adm0_a3;
      const parts = groups.get(iso3);
      if (parts) parts.push(d);
      else groups.set(iso3, [d]);
    }
    return Array.from(groups.entries()).map(([iso3, parts]) => {
      const isOwn = !!ownCountry && iso3 === ownCountry;
      const customColor = countryColors?.[iso3] ?? ((isOwn && playerColor) ? playerColor : undefined);
      const fill = customColor ?? colorForCountry(iso3);
      return { iso3, d: parts.join(" "), fill, isOwn };
    });
  }, [provincePathData, ownership, countryColors, playerColor, ownCountry]);

  // ── Army data ────────────────────────────────────────────────────────────
  const armyBaseData = useMemo(() => {
    if (!armies) return [];
    const ownIso3 = playerCountryIso3 ?? highlightCountryIso3 ?? null;
    const warWith = atWarWith ?? [];
    type ArmyEntry = { army: ArmyState; hc: number };
    const byProv = new Map<string, ArmyEntry[]>();
    for (const army of Object.values(armies)) {
      if (fogOfWar && army.countryIso3 !== ownIso3 && !warWith.includes(army.countryIso3)) continue;
      const hc = armyHeadcount(army);
      if (hc < 1) continue;
      const arr = byProv.get(army.provinceId) ?? [];
      arr.push({ army, hc });
      byProv.set(army.provinceId, arr);
    }
    const result: Array<{
      army: ArmyState; hc: number;
      baseX: number; baseY: number; targetX: number | null; targetY: number | null;
      isPlayer: boolean; isEnemy: boolean; stackIndex: number; stackTotal: number;
    }> = [];
    for (const [provId, list] of byProv) {
      const c = provinceCentroidMap.get(provId);
      if (!c) continue;
      const sorted = [...list].sort((a, b) => b.hc - a.hc);
      sorted.forEach(({ army, hc }, i) => {
        // Naval armies: use navPos (exact ocean click position) instead of sea-zone centroid
        let bx = c.x, by = c.y;
        if (isNavalArmy(army) && army.navPos) {
          const pos = projection(army.navPos as [number, number]);
          if (pos && !Number.isNaN(pos[0])) { bx = pos[0]; by = pos[1]; }
        }

        let targetX: number | null = null; let targetY: number | null = null;
        if (army.order.type === "move") {
          const movePath = (army.order as { type: "move"; path: string[] }).path;
          const nextId = movePath[0];
          // Naval deniz-to-deniz hareketi: navPos her tick'te sürekli güncellenir
          // (Ship.update() pattern), bu yüzden ek lerp uygulanmaz — token doğrudan
          // navPos'ta render edilir. targetX/Y null bırakılarak lerp devre dışı kalır.
          // Kara ve karma ordular için ise normal hedef centroid'i kullanılır.
          if (nextId && !(isNavalArmy(army) && army.navPos && isSeaZone(army.provinceId))) {
            const next = provinceCentroidMap.get(nextId);
            if (next) { targetX = next.x; targetY = next.y; }
          }
        } else if (army.order.type === "retreat") {
          // Give retreating armies a visual target so the animation path plays
          // (without this they snap directly to the new province centroid).
          const ro = army.order as { type: "retreat"; targetProvinceId: string; path?: string[] };
          const nextId = ro.path?.[0] ?? ro.targetProvinceId;
          const next = nextId ? provinceCentroidMap.get(nextId) : undefined;
          if (next) { targetX = next.x; targetY = next.y; }
        }
        result.push({
          army, hc, baseX: bx, baseY: by, targetX, targetY,
          isPlayer: army.countryIso3 === ownIso3, isEnemy: warWith.includes(army.countryIso3),
          stackIndex: i, stackTotal: sorted.length,
        });
      });
    }
    return result;
  }, [armies, provinceCentroidMap, playerCountryIso3, highlightCountryIso3, atWarWith, fogOfWar]);

  const visibleArmyBase = useMemo(() => {
    const { x: tx, y: ty } = transform;
    const pad = 90 / k;
    const x0 = (-tx / k) - pad; const y0 = (-ty / k) - pad;
    const x1 = ((WIDTH - tx) / k) + pad; const y1 = ((HEIGHT - ty) / k) + pad;
    const within = (x: number, y: number) => xInWrappedRange(x, x0, x1) && y >= y0 && y <= y1;
    return armyBaseData.filter((a) =>
      within(a.baseX, a.baseY) || (a.targetX !== null && a.targetY !== null && within(a.targetX, a.targetY)));
  }, [armyBaseData, transform, k]);

  // `gameSpeed` here is NOT the raw game-speed setting — it's how much of a
  // province-crossing (0-1) `armyEffectiveSpeed` worth of movement the caller's
  // authoritative update actually applies during ONE tick window:
  //   - Singleplayer: the worker always ticks with speed normalised to 1 (see
  //     singlePlayerStore.ts dispatchTick), and `tickDurationMs` already shrinks
  //     to match that tick's real cadence, so exactly 1 tick's worth of movement
  //     (armyEffectiveSpeed * 1) happens per window → pass gameSpeed=1 (constant).
  //   - Multiplayer: movement is stepped on a fixed cadence independent of speed
  //     (see MultiplayerGame.tsx ARMY_MOVE_RATE_MS), applying
  //     armyEffectiveSpeed * state.speed * (windowMs/1000) per window → pass
  //     gameSpeed = state.speed * (windowMs/1000).
  // Passing the raw speed setting here (instead of the above) overshoots by a
  // factor of the speed setting, so the token rushes to the target early in
  // the window, clamps there, and snaps backward when the next real tick's
  // (smaller) authoritative value lands — a visible "stop-go-stop" stutter
  // that gets worse the higher the speed setting and the more often the
  // window resets (more visible at MP's 5 Hz movement cadence than SP's
  // once-per-tick cadence, but the same underlying bug in both).
  /**
   * Ref holding the most recently rendered display positions for each army
   * (updated every animation frame by drawDynamic, NOT in the React render).
   * Keeps the same shape as before so hit-testing event handlers are unchanged.
   */
  const armyRenderDataRef = useRef<Array<{
    army: ArmyState; hc: number; x: number; y: number;
    isPlayer: boolean; isEnemy: boolean; stackIndex: number; stackTotal: number;
  }>>([]);
  // Pre-allocated scratch buffers reused every frame — avoids per-frame GC pressure at 60 fps.
  const _nextDisplayBuf  = useRef<typeof armyRenderDataRef.current>([]);
  const _armyPosMapBuf   = useRef<Map<string, { x: number; y: number }>>(new Map());
  const _armyByProvBuf   = useRef<Map<string, Map<string, number>>>(new Map());

  /**
   * Entity-interpolation position buffer — last 3 server-authoritative world
   * positions per army, each stamped with the wall-clock time they arrived.
   *
   * Populated by the useEffect below whenever `armyTargets` changes (i.e. when
   * new server state lands and armyTargets recomputes). drawDynamic renders each
   * army at a position interpolated between the last two buffer entries, at
   * renderTime = now − INTERP_DELAY (100 ms). This hides inter-packet jitter far
   * more effectively than pure LERP:
   *   • LERP always chases the latest position — a late packet causes a visible
   *     "pop then catch-up" lurch.
   *   • Interpolation renders one packet-interval in the past but moves at
   *     perfectly constant velocity between confirmed positions.
   * The fallback (tick-progress extrapolation) is used for armies that have not
   * accumulated 2 buffer entries yet (newly spawned armies, or armies whose
   * optimistic client-side prediction just fired — those use liveArmy instead).
   */
  const armyPosBufferRef = useRef<Map<string, Array<{ x: number; y: number; t: number }>>>(new Map());

  /**
   * Army target data — province centroids + raw stepProgress for each visible
   * army.  Recalculates ONLY when actual army data changes (armies prop, viewport
   * pan/zoom).  LERP and tick-progress extrapolation have moved entirely into
   * drawDynamic so this memo never runs at animation-frame rate.
   */
  const armyTargets = useMemo(() =>
    visibleArmyBase.map((a) => ({
      army: a.army,
      hc: a.hc,
      baseX: a.baseX,
      baseY: a.baseY,
      targetX: a.targetX,
      targetY: a.targetY,
      stepProgress: a.army.order.type === "move"
        ? (a.army.order as { stepProgress: number }).stepProgress
        : 0,
      isPlayer: a.isPlayer,
      isEnemy: a.isEnemy,
      stackIndex: a.stackIndex,
      stackTotal: a.stackTotal,
    })),
  [visibleArmyBase]);

  // Entity interpolation: push computed world positions into the buffer whenever
  // armyTargets changes (= every time new server state arrives).
  // We compute the server-authoritative position at each army's current stepProgress
  // (no extrapolation), stamp it with the current wall-clock time, and keep at most
  // 3 entries per army. drawDynamic will interpolate between the last two entries.
  useEffect(() => {
    // Use the network-arrival timestamp written synchronously in the delta/state
    // message handler (before React scheduling), so buffer entries are stamped
    // with when data truly arrived on the wire — not when React chose to commit.
    const now = deltaTimestampRef?.current ?? performance.now();
    const bufMap = armyPosBufferRef.current;
    for (const t of armyTargets) {
      let bx = t.baseX, by = t.baseY;
      if (t.targetX !== null && t.targetY !== null && t.army.order.type === "move") {
        const f = Math.min(1, Math.max(0, t.stepProgress));
        bx = t.baseX + (t.targetX - t.baseX) * f;
        by = t.baseY + (t.targetY - t.baseY) * f;
      }
      const buf = bufMap.get(t.army.id) ?? [];
      // Deduplicate: skip if the last entry has the same position (no movement)
      const last = buf[buf.length - 1];
      if (!last || Math.abs(last.x - bx) > 0.01 || Math.abs(last.y - by) > 0.01) {
        buf.push({ x: bx, y: by, t: now });
        if (buf.length > 3) buf.splice(0, buf.length - 3);
        bufMap.set(t.army.id, buf);
      } else if (!bufMap.has(t.army.id)) {
        // Always seed at least one entry so the fallback path can snap correctly
        buf.push({ x: bx, y: by, t: now });
        bufMap.set(t.army.id, buf);
      }
    }
    // Prune entries for armies that are no longer present
    const live = new Set(armyTargets.map((t) => t.army.id));
    for (const id of bufMap.keys()) if (!live.has(id)) bufMap.delete(id);
  }, [armyTargets]);

  /** Smoothed display positions maintained across rAF frames (keyed by army id). */
  const armyDisplayRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  /**
   * Per-army visual origin captured on the FIRST rAF frame of each new departure.
   * Stores the army's actual display position at the moment a new ARMY_MOVE_COMMAND
   * (or optimistic move) fires, so animation begins from the current visual location
   * rather than snapping back to the province centroid (which may be behind the army).
   * Also converts the wall-clock stepStartWallTime to a high-precision
   * performance.now() value (perfStepStart) for sub-millisecond smooth timing.
   */
  const armyDepartureOriginRef = useRef<Map<string, {
    stepStartWallTime: number;  // identifies which departure this origin belongs to
    perfStepStart: number;      // performance.now() equivalent for sub-ms rAF timing
    x: number;                  // captured display x at departure start
    y: number;                  // captured display y at departure start
  }>>(new Map());
  /**
   * Visual replay for authoritative updates that consume more than one land
   * province in a single engine call.  The authoritative army is already at
   * the last consumed province, but the canvas must still render the skipped
   * intermediate legs in order instead of cutting directly to the new path[0].
   */
  const armyVisualRouteRef = useRef<Map<string, {
    routeIds: string[];
    segmentIndex: number;
  }>>(new Map());
  const armyLiveSnapshotRef = useRef<Map<string, {
    provinceId: string;
    orderType: ArmyState["order"]["type"];
    path: string[];
  }>>(new Map());
  /** Timestamp of the previous drawDynamic call, for delta-time LERP. */
  const lastDrawTimeRef = useRef<number>(0);

  const armyPathLines = useMemo(() => {
    if (!armies) return [];
    const ownIso3 = playerCountryIso3 ?? highlightCountryIso3 ?? null;
    const warWith = atWarWith ?? [];
    const lines: Array<{ armyId: string; points: { x: number; y: number }[]; isPlayer: boolean }> = [];
    for (const army of Object.values(armies)) {
      if (fogOfWar && army.countryIso3 !== ownIso3 && !warWith.includes(army.countryIso3)) continue;
      if (army.order.type !== "move") continue;
      const path = (army.order as { type: "move"; path: string[] }).path;
      if (!path || path.length < 1) continue;
      const pts: { x: number; y: number }[] = [];

      if (isNavalArmy(army)) {
        // Draw the same centre → transit → centre geometry that the engine
        // uses for every sea leg.  Do not connect sea-zone centroids directly:
        // that makes the dashed route disagree with the ship at straits.
        const startLonLat: [number, number] | null =
          (army.navPos as [number, number] | undefined) ??
          (SEA_ZONES_BY_ID.get(army.provinceId)?.center as [number, number] | undefined) ??
          null;
        if (startLonLat) {
          const sp = projection(startLonLat);
          if (sp && !Number.isNaN(sp[0])) pts.push({ x: sp[0], y: sp[1] });
        }
        if (!startLonLat) {
          const landOrigin = provinceCentroidMap.get(army.provinceId);
          if (landOrigin) pts.push(landOrigin);
        }
        let prevPid = army.provinceId;
        const currentProgress = army.order.type === "move"
          ? Math.min(1, Math.max(0, army.order.stepProgress))
          : 0;
        for (let pathIndex = 0; pathIndex < path.length; pathIndex++) {
          const pid = path[pathIndex]!;
          if (isSeaZone(prevPid) && isSeaZone(pid)) {
            const legPoints = getSeaZonePathPoints(prevPid, pid);
            const firstLeg = pathIndex === 0;
            // The first point is already represented by navPos/current token.
            // Include the waypoint only while the ship is before it; omitting
            // it unconditionally makes an Atlantic→Gibraltar line cut across
            // Iberia even though the engine sails through open water.
            const startAt = legPoints.length === 2
              ? 1
              : (firstLeg
                ? (currentProgress < 0.5 ? 1 : 2)
                : 1);
            for (let i = startAt; i < legPoints.length; i++) {
              const pt = projection(legPoints[i]!);
              if (pt && !Number.isNaN(pt[0])) pts.push({ x: pt[0], y: pt[1] });
            }
          } else {
            const c = provinceCentroidMap.get(pid);
            if (c) pts.push(c);
          }
          prevPid = pid;
        }
      } else {
        const origin = provinceCentroidMap.get(army.provinceId);
        if (origin) pts.push(origin);
        for (const pid of path) { const c = provinceCentroidMap.get(pid); if (c) pts.push(c); }
      }

      if (pts.length < 2) continue;
      lines.push({ armyId: army.id, points: pts, isPlayer: army.countryIso3 === ownIso3 });
    }
    return lines;
  }, [armies, provinceCentroidMap, playerCountryIso3, highlightCountryIso3, atWarWith, fogOfWar, projection]);

  const visibleArmyPathLines = useMemo(() => {
    const { x: tx, y: ty } = transform;
    const pad = 90 / k;
    const x0 = (-tx / k) - pad; const y0 = (-ty / k) - pad;
    const x1 = ((WIDTH - tx) / k) + pad; const y1 = ((HEIGHT - ty) / k) + pad;
    return armyPathLines.filter((line) =>
      line.points.some((p) => xInWrappedRange(p.x, x0, x1) && p.y >= y0 && p.y <= y1));
  }, [armyPathLines, transform, k]);

  // ── Label sets ───────────────────────────────────────────────────────────
  // Strict LOD: only one label layer at a time.
  const showCountryLabels  = labelMode !== "none" && k >= CNT_LBL_MIN_ZOOM && k < PROV_LBL_ZOOM;
  const showProvinceLabels = labelMode !== "none" && k >= PROV_LBL_ZOOM;

  // Quantised k for label placement memos — only recompute labels when zoom
  // changes by >~7% (log-scale steps), not on every tiny scroll tick.
  // This prevents re-running O(n) placement on every wheel event.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kLabelQ = useMemo(() => Math.exp(Math.round(Math.log(Math.max(k, 0.01)) * 15) / 15), [Math.round(Math.log(Math.max(k, 0.01)) * 15)]);
  const riverMajorOpacity = fadeIn(k, RIVER_MAJOR_FADE_START, RIVER_MAJOR_FADE_END);
  const riverMinorOpacity = fadeIn(k, RIVER_MINOR_FADE_START, RIVER_MINOR_FADE_END);
  const lakeMajorOpacity  = fadeIn(k, LAKE_MAJOR_FADE_START,  LAKE_MAJOR_FADE_END);
  const lakeMinorOpacity  = fadeIn(k, LAKE_MINOR_FADE_START,  LAKE_MINOR_FADE_END);

  // ── Label placement — world-space, zoom-dependent only (NOT pan-dependent) ─
  // Separating placement from culling is critical:
  //   • countryLabels / provinceLabels depend on k + viewParams.cssScale only.
  //     They never depend on tx/ty, so panning does NOT retrigger placement →
  //     labels stay stable and do NOT drift across the screen.
  //   • visibleCountryLabels / visibleProvinceLabels depend on transform (tx/ty)
  //     and just filter by viewport — cheap, runs every pan frame.
  //
  // Overlap detection is in world-space units so that the same world positions
  // that are collision-free at one pan position stay collision-free at another.
  // World-space font width = CSS-px font width / (k * cssScale).

  const countryLabels = useMemo(() => {
    if (!showCountryLabels) return [] as { iso3: string; x: number; y: number; name: string; vertical: boolean; bw: number; bh: number }[];
    const csl = viewParams.cssScale;
    const wCharW = (CNT_FONT_PX * 0.58) / (kLabelQ * csl);
    const wLineH = (CNT_FONT_PX * 1.8)  / (kLabelQ * csl);

    // Row-bucket collision detection: O(n) instead of O(n²).
    const rowBuckets = new Map<number, Array<{ xMin: number; xMax: number }>>();
    const rowKey = (y: number) => Math.floor(y / (wLineH * 0.8));

    const placed: { iso3: string; x: number; y: number; name: string; vertical: boolean; bw: number; bh: number }[] = [];
    const candidates = countryCentroids
      .filter((c) => {
        // Hide labels of countries that no longer own any provinces (e.g. fully
        // conquered via peace deal).  currentOwners is built from the live
        // ownership map so it updates immediately after a peace transfer.
        if (!currentOwners.has(c.iso3)) return false;
        const minArea = COUNTRY_MIN_AREA_OVERRIDES[c.iso3] ?? COUNTRY_MIN_AREA;
        return (countryAreas.get(c.iso3) ?? 0) * kLabelQ * kLabelQ >= minArea;
      })
      .sort((a, b) => b.area - a.area);

    for (const c of candidates) {
      const hw = (c.name.length * wCharW) / 2;
      const rk = rowKey(c.y);
      let overlaps = false;
      for (let dr = -1; dr <= 1 && !overlaps; dr++) {
        const bucket = rowBuckets.get(rk + dr);
        if (!bucket) continue;
        for (const { xMin, xMax } of bucket) {
          if (c.x - hw < xMax && c.x + hw > xMin) { overlaps = true; break; }
        }
      }
      const vertical = !COUNTRY_FORCE_HORIZONTAL.has(c.iso3) && (COUNTRY_FORCE_VERTICAL.has(c.iso3) || c.bh > c.bw * 1.5);
      if (!overlaps) {
        placed.push({ iso3: c.iso3, x: c.x, y: c.y, name: c.name, vertical, bw: c.bw, bh: c.bh });
        const bucket = rowBuckets.get(rk) ?? [];
        bucket.push({ xMin: c.x - hw, xMax: c.x + hw });
        rowBuckets.set(rk, bucket);
      }
    }
    return placed;
  }, [showCountryLabels, countryCentroids, countryAreas, kLabelQ, viewParams.cssScale, currentOwners]);

  const visibleCountryLabels = useMemo(() => {
    const { x: tx, y: ty } = transform;
    const { cssScale: csl, letterboxX: lbx, letterboxY: lby, containerW: cW, containerH: cH } = viewParams;
    // transform.x is stored as d3Raw * (1/cssScale) — convert back before using as canvas coords.
    const d3X = tx * csl;
    const d3Y = ty * csl;
    return countryLabels.filter((p) => {
      const sx = d3X + lbx + p.x * k * csl;
      const sy = d3Y + lby + p.y * k * csl;
      const wrappedSx = wrapCssX(sx, WIDTH * k * csl, cW);
      return wrappedSx > -200 && wrappedSx < cW + 200 && sy > -30 && sy < cH + 30;
    });
  }, [countryLabels, transform, k, viewParams]);

  const provinceLabels = useMemo(() => {
    if (!showProvinceLabels) return [] as { id: string; iso3: string; x: number; y: number; name: string }[];
    const csl = viewParams.cssScale;
    const wCharW = (PRV_FONT_PX * 0.56) / (kLabelQ * csl);
    const wLineH = (PRV_FONT_PX * 1.8)  / (kLabelQ * csl);

    const placed: { id: string; iso3: string; x: number; y: number; name: string }[] = [];

    // Row-bucket collision detection: O(n) instead of O(n²).
    // With 4584 provinces, the old linear scan caused thousands of comparisons
    // per zoom tick; buckets reduce this to ~3 bucket lookups per candidate.
    const rowBuckets = new Map<number, Array<{ xMin: number; xMax: number }>>();
    const rowKey = (y: number) => Math.floor(y / wLineH);

    const candidates = provinceCentroids
      .filter((p) =>
        p.name &&
        !["ESB-0", "WSB-0"].includes(p.id) &&
        !MICRO_AUSTRALIA_PROVINCES.has(p.id) &&
        p.area * kLabelQ * kLabelQ >= PROV_MIN_AREA,
      )
      .map((p) => {
        const offset = STRAIT_PROVINCE_LABEL_OFFSETS[p.id];
        if (!offset || !projection.invert) return p;
        const geo = projection.invert([p.x, p.y]);
        if (!geo || Number.isNaN(geo[0]) || Number.isNaN(geo[1])) return p;
        const shifted = projection([geo[0] + offset[0], geo[1] + offset[1]]);
        if (!shifted || Number.isNaN(shifted[0]) || Number.isNaN(shifted[1])) return p;
        return { ...p, x: shifted[0], y: shifted[1] };
      })
      .sort((a, b) => b.area - a.area);

    for (const c of candidates) {
      const hw = (c.name.length * wCharW) / 2 + wCharW;
      const rk = rowKey(c.y);
      let overlaps = false;
      for (let dr = -1; dr <= 1 && !overlaps; dr++) {
        const bucket = rowBuckets.get(rk + dr);
        if (!bucket) continue;
        for (const { xMin, xMax } of bucket) {
          if (c.x - hw < xMax && c.x + hw > xMin) { overlaps = true; break; }
        }
      }
      if (!overlaps) {
        placed.push({ id: c.id, iso3: c.iso3, x: c.x, y: c.y, name: c.name });
        const bucket = rowBuckets.get(rk) ?? [];
        bucket.push({ xMin: c.x - hw, xMax: c.x + hw });
        rowBuckets.set(rk, bucket);
      }
    }
    return placed;
  }, [
    showProvinceLabels,
    provinceCentroids,
    kLabelQ,
    viewParams.cssScale,
    ownership,
    projection,
  ]);

  const visibleProvinceLabels = useMemo(() => {
    const { x: tx, y: ty } = transform;
    const { cssScale: csl, letterboxX: lbx, letterboxY: lby, containerW: cW, containerH: cH } = viewParams;
    // transform.x is stored as d3Raw * (1/cssScale) — convert back before using as canvas coords.
    const d3X = tx * csl;
    const d3Y = ty * csl;
    return provinceLabels.filter((p) => {
      const sx = d3X + lbx + p.x * k * csl;
      const sy = d3Y + lby + p.y * k * csl;
      const wrappedSx = wrapCssX(sx, WIDTH * k * csl, cW);
      return wrappedSx > -120 && wrappedSx < cW + 120 && sy > -20 && sy < cH + 20;
    });
  }, [provinceLabels, transform, k, viewParams]);

  // ── Snapshot of all draw data for canvas functions ───────────────────────
  // Canvas drawing functions run outside React (rAF / zoom event) and always
  // need the latest values. We write them to refs in the render body so the
  // closure captures nothing stale.
  const drawSnapshotRef = useRef({
    provinces,
    featureCollection, waterData, countryFillLayer, specialProvinceLabels,
    hoveredPid, selectedSourceProvinceId, attackTargetIds, focusProvinceId,
    armyTargets, visibleArmyPathLines, visibleCountryLabels, visibleProvinceLabels,
    flags, k,
    riverMajorOpacity, riverMinorOpacity, lakeMajorOpacity, lakeMinorOpacity,
    selectedArmyId, selectedArmyIds, playerCountryIso3, onArmyClick, onArmyContextMenu,
    spherePath, graticulePath, countrySelectMode,
    lastTickAt, tickDurationMs, gameSpeed, paused,
    armiesRef, armyPosBufferRef, lastTickAtRef, deltaTimestampRef, clientArmyDeparturesRef, provinceCentroidMap,
    occupiedProvinces, occupationTimers, liberationTimers, atWarWith, warsByCountry,
    fogOfWar, selectedBuildProvinceIds, missileImpactsRef, missileFlightsRef, wastelands,
    seaZonePathStrings: new Map<string, string>(),
    featureBounds: new Map<string, [number, number, number, number]>(),
  });
  drawSnapshotRef.current = {
    provinces,
    featureCollection, waterData, countryFillLayer, specialProvinceLabels,
    hoveredPid, selectedSourceProvinceId, attackTargetIds, focusProvinceId,
    armyTargets, visibleArmyPathLines, visibleCountryLabels, visibleProvinceLabels,
    flags, k,
    riverMajorOpacity, riverMinorOpacity, lakeMajorOpacity, lakeMinorOpacity,
    selectedArmyId, selectedArmyIds, playerCountryIso3, onArmyClick, onArmyContextMenu,
    spherePath, graticulePath, countrySelectMode,
    lastTickAt, tickDurationMs, gameSpeed, paused,
    armiesRef, armyPosBufferRef, lastTickAtRef, deltaTimestampRef, clientArmyDeparturesRef, provinceCentroidMap,
    occupiedProvinces, occupationTimers, liberationTimers, atWarWith, warsByCountry,
    fogOfWar, selectedBuildProvinceIds, missileImpactsRef, missileFlightsRef, wastelands,
    seaZonePathStrings,
    featureBounds,
  };

  // ── Canvas coordinate helpers ────────────────────────────────────────────
  /** Returns the letterbox offset and css scale for the current container size. */
  function getViewInfo() {
    const rect = containerRef.current?.getBoundingClientRect() ?? { width: WIDTH, height: HEIGHT };
    const cssScale = Math.max(rect.width / WIDTH, rect.height / HEIGHT);
    const letterboxX = (rect.width  - WIDTH  * cssScale) / 2;
    const letterboxY = (rect.height - HEIGHT * cssScale) / 2;
    return { cssScale, letterboxX, letterboxY, containerW: rect.width, containerH: rect.height };
  }

  /** Convert screen px → world coords */
  function screenToWorld(screenX: number, screenY: number) {
    const { cssScale, letterboxX, letterboxY } = getViewInfo();
    const { x: d3X, y: d3Y, k: d3K } = d3TransformRef.current;
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return null;
    const rawWorldX = (screenX - containerRect.left - d3X - letterboxX) / (d3K * cssScale);
    const worldY = (screenY - containerRect.top  - d3Y - letterboxY) / (d3K * cssScale);
    // World wrap: normalise x into the base copy [0, WIDTH)
    const worldX = ((rawWorldX % WIDTH) + WIDTH) % WIDTH;
    return { worldX, worldY };
  }

  // ── Resize canvases to match container ──────────────────────────────────
  // Cache last known container size so resizeCanvases() can skip the setViewParams
  // call (which triggers a React re-render) when nothing has changed.  drawBase()
  // calls resizeCanvases() on every zoom/pan frame; without this guard every frame
  // produces a new viewParams object → React re-renders GameMap with new props.
  const lastResizeDimRef = useRef({ w: 0, h: 0, dpr: 0 });
  const resizeCanvases = useCallback(() => {
    const container = containerRef.current;
    const base = baseCanvasRef.current;
    const dyn  = dynCanvasRef.current;
    if (!container || !base || !dyn) return;
    const dpr = window.devicePixelRatio || 1;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    if (base.width !== Math.round(w * dpr) || base.height !== Math.round(h * dpr)) {
      base.width  = Math.round(w * dpr);  base.height  = Math.round(h * dpr);
      dyn.width   = Math.round(w * dpr);  dyn.height   = Math.round(h * dpr);
    }
    // Keep view params in sync — but ONLY when dimensions actually changed.
    // Previously this always called setViewParams, causing a React re-render
    // on every drawBase call (every zoom/pan frame, ~60 fps).
    const last = lastResizeDimRef.current;
    if (last.w === w && last.h === h && last.dpr === dpr) return;
    lastResizeDimRef.current = { w, h, dpr };
    const cssScale = Math.max(w / WIDTH, h / HEIGHT);
    setViewParams({
      cssScale,
      letterboxX: (w - WIDTH  * cssScale) / 2,
      letterboxY: (h - HEIGHT * cssScale) / 2,
      containerW: w,
      containerH: h,
    });
  }, []);

  // ── Draw base canvas ─────────────────────────────────────────────────────
  const drawBase = useCallback(() => {
    const canvas = baseCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const snap = drawSnapshotRef.current;
    if (!snap.featureCollection) return;

    resizeCanvases();
    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext("2d")!;
    const { cssScale, letterboxX, letterboxY } = getViewInfo();
    const { x: d3X, y: d3Y, k: d3K } = d3TransformRef.current;

    // Clear at physical resolution
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Dark background
    ctx.fillStyle = "#06080f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw the visible world copy plus at most one adjacent copy. This keeps
    // the date-line transition continuous without creating a third map.
    const wrapOffs = visibleWrapOffsets(d3X, d3K, cssScale, letterboxX, container.clientWidth);
    for (const wOff of wrapOffs) {
    // Apply world transform (shifted by wOff world-copies)
    ctx.setTransform(d3K * cssScale * dpr, 0, 0, d3K * cssScale * dpr,
      (d3X + letterboxX + wOff * WIDTH * d3K * cssScale) * dpr, (d3Y + letterboxY) * dpr);

    // ── Graticule (lat/lon grid) — drawn under everything, fades at low zoom ──
    if (snap.graticulePath) {
      const gratAlpha = Math.min(1, Math.max(0, (d3K - 0.8) / 1.2)) * 0.7;
      if (gratAlpha > 0) {
        ctx.globalAlpha = gratAlpha;
        ctx.strokeStyle = GRATICULE_COLOR;
        ctx.lineWidth = 0.35 / d3K;
        ctx.stroke(getP2D("graticule", snap.graticulePath));
        ctx.globalAlpha = 1;
      }
    }

    // ── Ocean (evenodd: sphere + all land masks sea area) ────────────────
    // Gradient cached — world-space coords (0→HEIGHT) are constant; safe to reuse.
    if (!oceanGradCacheRef.current) {
      const g = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      g.addColorStop(0,    SEA_COLOR_TOP);
      g.addColorStop(0.42, SEA_COLOR_MID);
      g.addColorStop(0.72, SEA_COLOR_MID);
      g.addColorStop(1,    SEA_COLOR_BOTTOM);
      oceanGradCacheRef.current = g;
    }
    ctx.fillStyle = oceanGradCacheRef.current;
    const fullLandD = snap.featureCollection.fullLandPath ?? "";
    // Fill the full projected world rectangle instead of stroking/filling the
    // sphere path. The sphere boundary is antialiased independently for each
    // wrapped copy and can leave a one-pixel vertical seam between copies.
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Keep the relief texture on land only. The ocean itself is now a
    // continuous rectangle, while country fills still cover the texture below.
    const terrainImg = terrainImgRef.current;
    if (terrainImg?.complete && terrainImg.naturalWidth > 0 && fullLandD) {
      ctx.save();
      ctx.clip(getP2D("fullland-terrain", fullLandD));
      ctx.drawImage(terrainImg, 0, 0, WIDTH, HEIGHT);
      ctx.restore();
    }

    // ── Sea zone name labels ─────────────────────────────────────────────
    // Drawn AFTER the ocean fill but BEFORE country fills so any coastal text
    // overflow is naturally covered by the country province paths above — no
    // expensive canvas clip or Path2D reconstruction needed.
    if (d3K >= 5 && snap.provinceCentroidMap.size > 0) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // Screen size = szFontSz * d3K = (9/√d3K) * d3K = 9√d3K
      // → grows gently with zoom (×1.7 from d3K=1.5 to d3K=10) without
      //   overwhelming country fills at high zoom levels.
      const szFontSz = 9 / Math.sqrt(d3K);
      const szAlpha  = 0.82;
      ctx.globalAlpha = szAlpha;
      ctx.font = `italic 600 ${szFontSz}px 'Cinzel', Georgia, serif`;
      ctx.strokeStyle = "rgba(2,10,22,0.88)";
      ctx.lineWidth   = 1.6 / d3K;
      ctx.lineJoin    = "round";
      for (const sz of SEA_ZONES) {
        // Narrow straits/canals are drawn after country fills with their own
        // dedicated labels, so the generic sea-zone label would duplicate them.
        if (
          sz.id === "SEA_BOSPHORUS" ||
          sz.id === "SEA_MESSINA" ||
          sz.id === "SEA_GIBRALTAR" ||
          sz.id === "SEA_SUEZ" ||
          sz.id === "SEA_GULF_SUEZ" ||
          sz.id === "SEA_GULF_AQABA"
        ) continue;
        // Give the Red Sea label a slightly eastern geographic anchor so it
        // sits in the open-water portion of the zone rather than crowding the
        // African coast. Keeping this as a projection coordinate preserves
        // its relative position while zooming.
        const projectedRedSea = sz.id === "SEA_RED_SEA"
          ? projection([38.2, 21] as [number, number])
          : null;
        const projectedBalear = sz.id === "SEA_MED_W_N"
          ? projection([2.0, 40.65] as [number, number])
          : null;
        const projectedLigurian = sz.id === "SEA_LIGURIAN"
          ? projection([8.5, 43.35] as [number, number])
          : null;
        const pos = projectedRedSea
          ? { x: projectedRedSea[0], y: projectedRedSea[1] }
          : projectedBalear
            ? { x: projectedBalear[0], y: projectedBalear[1] }
          : projectedLigurian
            ? { x: projectedLigurian[0], y: projectedLigurian[1] }
          : snap.provinceCentroidMap.get(sz.id);
        if (!pos) continue;
        ctx.strokeText(sz.name.toUpperCase(), pos.x, pos.y);
        ctx.fillStyle = "#7ec8e3";
        ctx.fillText(sz.name.toUpperCase(), pos.x, pos.y);
      }
      ctx.globalAlpha = 1;
    }

    // ── Country fills ────────────────────────────────────────────────────
    const useMultiply = snap.flags.landRelief;
    if (useMultiply) ctx.globalCompositeOperation = "multiply";
    for (const c of snap.countryFillLayer) {
      if (!c.d) continue;
      ctx.fillStyle = c.fill;
      ctx.fill(getP2D(`cf-${c.iso3}`, c.d));
    }
    if (useMultiply) ctx.globalCompositeOperation = "source-over";

    // ── Suez Canal — navigable waterway across the Egyptian land bridge ──
    // The country fill is drawn above the ocean, so this pass intentionally
    // comes afterwards; otherwise the canal disappears inside Egypt. Keep
    // the route as a polyline rather than a single straight segment so it
    // follows the real Port Said → Ismailia → Suez alignment.
    if (d3K >= 1.35) {
      const canalPoints: [number, number][] = [
        [32.34, 31.25], // Port Said / Mediterranean entrance
        [32.48, 30.95], // Ismailia
        [32.55, 30.55], // Great Bitter Lake
        [32.57, 29.95], // Suez / Red Sea entrance
      ];
      const projectedCanal = canalPoints
        .map((point) => projection(point))
        .filter((point): point is [number, number] => point !== null && !Number.isNaN(point[0]));
      if (projectedCanal.length === canalPoints.length) {
        const canalFade = Math.min(1, Math.max(0, (d3K - 1.35) / 0.7));
        ctx.save();
        ctx.globalAlpha = canalFade;
        ctx.beginPath();
        ctx.moveTo(projectedCanal[0][0], projectedCanal[0][1]);
        for (const point of projectedCanal.slice(1)) ctx.lineTo(point[0], point[1]);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = CANAL_COLOR_SHADOW;
        ctx.lineWidth = STROKE_WIDTH.suezCanalGlow / d3K;
        ctx.stroke();
        ctx.strokeStyle = CANAL_COLOR;
        ctx.lineWidth = STROKE_WIDTH.suezCanal / d3K;
        ctx.stroke();
        ctx.restore();
      }
    }

    // ── İstanbul Boğazı label — drawn AFTER land fills so Turkey doesn't cover it ──
    if (d3K >= 5 && snap.provinceCentroidMap.size > 0) {
      const szFontSzB = 9 / Math.sqrt(d3K);
      const bosphFontSz = szFontSzB * 0.6;
      const szAlphaB = 0.88;
      const northPt = projection([29.12, 41.22] as [number, number]);
      const southPt = projection([28.98, 40.97] as [number, number]);
      const midPt   = projection([29.07, 41.10] as [number, number]);
      if (northPt && southPt && midPt) {
        const straitAngle = Math.atan2(
          northPt[1] - southPt[1],
          northPt[0] - southPt[0],
        );
        ctx.save();
        ctx.globalAlpha   = szAlphaB;
        ctx.textAlign     = "center";
        ctx.textBaseline  = "middle";
        ctx.font          = `italic 600 ${bosphFontSz}px 'Cinzel', Georgia, serif`;
        ctx.strokeStyle   = "rgba(2,10,22,0.92)";
        ctx.lineWidth     = 0.9 / d3K;
        ctx.lineJoin      = "round";
        ctx.translate(midPt[0], midPt[1]);
        ctx.rotate(straitAngle);
        ctx.strokeText("İSTANBUL BOĞAZI", 0, 0);
        ctx.fillStyle = "#7ec8e3";
        ctx.fillText("İSTANBUL BOĞAZI", 0, 0);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }

    // ── Messina Strait label — kept inside the narrow water gap ──────────
    // Do not use the generic sea-zone label here: its horizontal footprint
    // spills across Sicily and Calabria at medium zoom and looks inland.
    if (d3K >= 5) {
      const messinaTop = projection([15.66, 38.42] as [number, number]);
      const messinaBottom = projection([15.62, 37.82] as [number, number]);
      const messinaMid = projection([15.64, 38.12] as [number, number]);
      if (messinaTop && messinaBottom && messinaMid) {
        const messinaFontSz = 7.2 / Math.sqrt(d3K);
        const messinaAngle = Math.atan2(
          messinaBottom[1] - messinaTop[1],
          messinaBottom[0] - messinaTop[0],
        );
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.translate(messinaMid[0], messinaMid[1]);
        ctx.rotate(messinaAngle);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `italic 700 ${messinaFontSz}px 'Cinzel', Georgia, serif`;
        ctx.strokeStyle = "rgba(2, 12, 24, 0.94)";
        ctx.lineWidth = 1.5 / d3K;
        ctx.lineJoin = "round";
        ctx.strokeText("MESSİNA BOĞAZI", 0, 0);
        ctx.fillStyle = "#a9e8fa";
        ctx.fillText("MESSİNA BOĞAZI", 0, 0);
        ctx.restore();
      }
    }

    // ── Strait of Gibraltar label — restored over the open-water gap ─────
    // Keep this out of the generic sea-zone pass so it is not covered by the
    // Iberian/Moroccan land fills. The anchor is only slightly south of the
    // zone centre, preserving the previous visible placement.
    if (d3K >= 5) {
      const gibraltarMid = projection([-5.5, 35.94] as [number, number]);
      if (gibraltarMid) {
        const gibraltarFontSz = 7.5 / Math.sqrt(d3K);
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.translate(gibraltarMid[0], gibraltarMid[1]);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `italic 700 ${gibraltarFontSz}px 'Cinzel', Georgia, serif`;
        ctx.strokeStyle = "rgba(2, 12, 24, 0.94)";
        ctx.lineWidth = 1.5 / d3K;
        ctx.lineJoin = "round";
        ctx.strokeText("CEBELİTARIK BOĞAZI", 0, 0);
        ctx.fillStyle = "#a9e8fa";
        ctx.fillText("CEBELİTARIK BOĞAZI", 0, 0);
        ctx.restore();
      }
    }

    // ── Suez Canal label — kept on top of the Egyptian land fill ─────────
    if (d3K >= 5) {
      const northPt = projection([32.34, 31.25] as [number, number]);
      const southPt = projection([32.57, 29.95] as [number, number]);
      const midPt = projection([32.52, 30.62] as [number, number]);
      if (northPt && southPt && midPt) {
        const canalFontSz = 8.5 / Math.sqrt(d3K);
        const canalAlpha = 0.94;
        const canalAngle = Math.atan2(southPt[1] - northPt[1], southPt[0] - northPt[0]);
        ctx.save();
        ctx.globalAlpha = canalAlpha;
        ctx.translate(midPt[0] + 44 / d3K, midPt[1]);
        ctx.rotate(canalAngle);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `italic 700 ${canalFontSz}px 'Cinzel', Georgia, serif`;
        ctx.strokeStyle = "rgba(2, 12, 24, 0.96)";
        ctx.lineWidth = 1.8 / d3K;
        ctx.lineJoin = "round";
        ctx.strokeText("SÜVEYŞ KANALI", 0, 0);
        ctx.fillStyle = "#b7edff";
        ctx.fillText("SÜVEYŞ KANALI", 0, 0);
        ctx.restore();
      }
    }

    // ── Gulf of Suez label — vertical, inside the gulf ───────────────────
    // Keep it on the eastern side of the water body so it does not compete
    // with the canal label at the land bridge above it.
    if (d3K >= 5) {
      const gulfTop = projection([33.15, 30.0] as [number, number]);
      const gulfBottom = projection([33.15, 27.35] as [number, number]);
      // Anchor in geographic coordinates so the label keeps its position
      // relative to the gulf while zooming, instead of drifting by CSS pixels.
      const gulfMid = projection([33.05, 28.7] as [number, number]);
      if (gulfTop && gulfBottom && gulfMid) {
        const gulfFontSz = 7.6 / Math.sqrt(d3K);
        const gulfAlpha = 0.9;
        const gulfAngle = Math.atan2(
          gulfBottom[1] - gulfTop[1],
          gulfBottom[0] - gulfTop[0],
        ) - 0.38; // angle the label slightly left so it follows the gulf
        ctx.save();
        ctx.globalAlpha = gulfAlpha;
        ctx.translate(gulfMid[0], gulfMid[1]);
        ctx.rotate(gulfAngle);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `italic 700 ${gulfFontSz}px 'Cinzel', Georgia, serif`;
        ctx.strokeStyle = "rgba(2, 12, 24, 0.94)";
        ctx.lineWidth = 1.6 / d3K;
        ctx.lineJoin = "round";
        ctx.strokeText("SÜVEYŞ KÖRFEZİ", 0, 0);
        ctx.fillStyle = "#a9e8fa";
        ctx.fillText("SÜVEYŞ KÖRFEZİ", 0, 0);
        ctx.restore();
      }
    }

    // ── Gulf of Aqaba label — vertical inside the narrow gulf ────────────
    // Anchor in geographic coordinates so the label remains aligned with the
    // gulf at every zoom level and does not drift like a screen-pixel offset.
    if (d3K >= 5) {
      // The gulf runs from Aqaba/Eilat in the north toward the Strait of
      // Tiran in the south, bending slightly westward as it descends.
      const aqabaTop = projection([34.98, 29.55] as [number, number]);
      const aqabaBottom = projection([34.55, 27.85] as [number, number]);
      const aqabaMid = projection([34.68, 28.7] as [number, number]);
      if (aqabaTop && aqabaBottom && aqabaMid) {
        const aqabaFontSz = 7.2 / Math.sqrt(d3K);
        const aqabaAlpha = 0.9;
        const aqabaAngle = Math.atan2(
          aqabaBottom[1] - aqabaTop[1],
          aqabaBottom[0] - aqabaTop[0],
        );
        ctx.save();
        ctx.globalAlpha = aqabaAlpha;
        ctx.translate(aqabaMid[0], aqabaMid[1]);
        ctx.rotate(aqabaAngle);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `italic 700 ${aqabaFontSz}px 'Cinzel', Georgia, serif`;
        ctx.strokeStyle = "rgba(2, 12, 24, 0.94)";
        ctx.lineWidth = 1.5 / d3K;
        ctx.lineJoin = "round";
        ctx.strokeText("AKABE KÖRFEZİ", 0, 0);
        ctx.fillStyle = "#a9e8fa";
        ctx.fillText("AKABE KÖRFEZİ", 0, 0);
        ctx.restore();
      }
    }

    // ── Occupation overlay — diagonal stripes in the occupying country's color ──
    // Shown on fully occupied provinces (occupationTimer complete).
    // Skipped during active gesture — stripes are thin details invisible while panning.
    if (snap.occupiedProvinces && !isGesturingRef.current) {
      const provPaths = snap.featureCollection?.provincePathStrings;
      if (provPaths) {
        const entries = Object.entries(snap.occupiedProvinces);
        if (entries.length > 0) {
          const fillByIso3 = new Map<string, string>();
          for (const c of snap.countryFillLayer) fillByIso3.set(c.iso3, c.fill);

          for (const [pid, info] of entries) {
            const d = provPaths.get(pid);
            if (!d) continue;
            const centroid = snap.provinceCentroidMap?.get(pid);
            if (!centroid) continue;

            const baseColor = fillByIso3.get(info.byCountry) ?? colorForCountry(info.byCountry);
            const cx = centroid.x, cy = centroid.y;

            // Compute spacing from the province bounding box so exactly 8 stripes
            // appear across every province regardless of size.
            // For 45° stripes the perpendicular span of a bbox(w×h) is (w+h)*sin45.
            const bbox = snap.featureBounds.get(pid);
            const bw = bbox ? bbox[2] - bbox[0] : 200;
            const bh = bbox ? bbox[3] - bbox[1] : 200;
            const perpSpan = (bw + bh) * 0.707;   // perpendicular extent at 45°
            const spacing   = perpSpan / 8;        // 8 stripes across the province
            const halfReach = perpSpan / 2 + spacing;   // fully covers the province
            const halfLen   = perpSpan / 2 + spacing;   // stripe long-axis reach
            // Line width: 3 fixed CSS px so it stays legible at every zoom level
            const lw = 3 / (d3K * cssScale);

            ctx.save();
            ctx.clip(getP2D(`occ-stripe-${pid}`, d));
            ctx.strokeStyle = baseColor;
            ctx.globalAlpha = 0.72;
            ctx.lineWidth   = lw;
            ctx.lineCap     = "butt";

            // Draw parallel 45° stripes (SW→NE) covering the full province area
            for (let off = -halfReach; off <= halfReach; off += spacing) {
              // Perpendicular offset at 45°: direction (−sin45, cos45)
              const ox = -off * 0.707;
              const oy =  off * 0.707;
              // Stripe direction (cos45, sin45)
              ctx.beginPath();
              ctx.moveTo(cx + ox - halfLen * 0.707, cy + oy - halfLen * 0.707);
              ctx.lineTo(cx + ox + halfLen * 0.707, cy + oy + halfLen * 0.707);
              ctx.stroke();
            }

            ctx.globalAlpha = 1;
            ctx.restore();
          }
        }
      }
    }

    // ── Special tiny British province borders ────────────────────────────
    // Keep these borders visible during gameplay, but hide them in country
    // selection just like the regular province borders.
    if (
      !snap.countrySelectMode &&
      snap.featureCollection.specialProvinceBorderPath
    ) {
      const specialP2D = getP2D(
        "special-provborder",
        snap.featureCollection.specialProvinceBorderPath,
      );
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      // Keep this in screen-pixel scale, just like the normal province pass.
      // A fixed world-space width becomes a huge white blob when zoomed in.
      ctx.strokeStyle = PROVINCE_BORDER_COLOR;
      ctx.lineWidth = STROKE_WIDTH.provinceBorder / d3K;
      ctx.stroke(specialP2D);
      ctx.strokeStyle = PROVINCE_BORDER_HI_COLOR;
      ctx.lineWidth = STROKE_WIDTH.provinceBorderHi / d3K;
      ctx.stroke(specialP2D);
    }

    // ── Province borders — shared zoom threshold for every country ───────
    // Draw during zoom gestures as well; skipping this pass makes borders
    // visibly blink away and return on every wheel/pinch event.
    if (
      !snap.countrySelectMode &&
      d3K >= SOLID_ZOOM &&
      snap.featureCollection.provinceBorderPath
    ) {
      const provP2D = getP2D("provborder", snap.featureCollection.provinceBorderPath);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeStyle = PROVINCE_BORDER_COLOR;
      ctx.lineWidth = STROKE_WIDTH.provinceBorder / d3K;
      ctx.stroke(provP2D);
      ctx.strokeStyle = PROVINCE_BORDER_HI_COLOR;
      ctx.lineWidth = STROKE_WIDTH.provinceBorderHi / d3K;
      ctx.stroke(provP2D);
    }

    // ── Lakes ────────────────────────────────────────────────────────────
    if (snap.waterData) {
      if (!waterGradCacheRef.current) {
        const g = ctx.createLinearGradient(0, 0, 0, HEIGHT);
        g.addColorStop(0,    SEA_COLOR_TOP);
        g.addColorStop(0.45, SEA_COLOR_MID);
        g.addColorStop(1,    SEA_COLOR_BOTTOM);
        waterGradCacheRef.current = g;
      }
      for (const l of snap.waterData.lakes) {
        if (!l.d) continue;
        const opacity = l.major ? snap.lakeMajorOpacity : snap.lakeMinorOpacity;
        if (opacity <= 0) continue;
        ctx.globalAlpha = opacity;
        ctx.fillStyle = waterGradCacheRef.current;
        const lp = getP2D(l.id, l.d);
        ctx.fill(lp);
        ctx.strokeStyle = LAKE_STROKE;
        ctx.lineWidth = STROKE_WIDTH.lakeBorder / d3K;
        ctx.stroke(lp);
      }
      // ── Rivers ──────────────────────────────────────────────────────────
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const r of snap.waterData.riverPaths) {
        if (!r.d) continue;
        const opacity = r.major ? snap.riverMajorOpacity : snap.riverMinorOpacity;
        if (opacity <= 0) continue;
        const riverPath = getP2D(r.id, r.d);
        ctx.globalAlpha = opacity;
        // A dark keyline keeps rivers readable over both bright terrain and
        // dark country fills; the coloured inner pass gives them a clean,
        // slightly luminous cartographic-water appearance.
        ctx.strokeStyle = RIVER_COLOR_SHADOW;
        ctx.lineWidth = (r.major ? STROKE_WIDTH.riverMajorGlow : STROKE_WIDTH.riverMinorGlow) / d3K;
        ctx.stroke(riverPath);
        ctx.strokeStyle = r.major ? RIVER_COLOR_MAJOR : RIVER_COLOR_MINOR;
        ctx.lineWidth = (r.major ? STROKE_WIDTH.riverMajor : STROKE_WIDTH.riverMinor) / d3K;
        ctx.stroke(riverPath);
      }
      ctx.globalAlpha = 1;
    }

    // The sphere path is retained as the ocean mask above, but is not stroked.
    // Stroking it draws a straight vertical edge at each wrapped world seam.

    // ── Vignette ─────────────────────────────────────────────────────────
    if (!vigGradCacheRef.current) {
      const vCx = WIDTH / 2; const vCy = HEIGHT / 2;
      const vR  = Math.sqrt(WIDTH * WIDTH + HEIGHT * HEIGHT) * 0.62;
      const g   = ctx.createRadialGradient(vCx, vCy, 0, vCx, vCy, vR);
      g.addColorStop(0, "transparent");
      g.addColorStop(1, "rgba(3,8,18,0.55)");
      vigGradCacheRef.current = g;
    }
    ctx.fillStyle = vigGradCacheRef.current;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    } // end world-wrap copy loop

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }, [getP2D, resizeCanvases]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── scheduleDrawBase: rAF-coalesced drawBase for state-driven redraws ───────
  // Zoom/pan events call drawBase directly (they are already inside their own rAF).
  // Game-state triggers (occupation, ownership changes) go through this helper so
  // multiple React effects that fire in the same render batch each
  // (e.g. both countryFillLayer and occupiedProvinces change after a peace offer)
  // collapse into a SINGLE drawBase call per animation frame.  Without this,
  // a peace offer that transfers many provinces triggers drawBase 2-3× in the
  // same JS task, stalling the main thread for hundreds of milliseconds.
  const scheduleDrawBase = useCallback(() => {
    if (drawBaseRafRef.current !== null) return; // already queued — skip
    drawBaseRafRef.current = requestAnimationFrame(() => {
      drawBaseRafRef.current = null;
      drawBase();
    });
  }, [drawBase]);

  // ── Draw dynamic canvas (runs in rAF loop) ───────────────────────────────
  const drawDynamic = useCallback(() => {
    const canvas = dynCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const snap = drawSnapshotRef.current;
    if (!snap.featureCollection) return;

    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext("2d")!;
    const { cssScale, letterboxX, letterboxY } = getViewInfo();
    const { x: d3X, y: d3Y, k: d3K } = d3TransformRef.current;
    // Game-object size scale: clamped so tokens/missiles/lines stop shrinking past zoom 10.
    // Cap at 10 so armies/ships remain readable when deeply zoomed in without growing too large.
    const szK = Math.min(d3K, 10.0);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!snap.featureCollection) return;

    // Keep dynamic content on exactly the same (maximum two) copies as base.
    const dynWrapOffs = visibleWrapOffsets(d3X, d3K, cssScale, letterboxX, container.clientWidth);

    // ── Province labels — drawn BEFORE army tokens so armies render on top ───
    if (
      snap.specialProvinceLabels.length > 0 &&
      d3K >= SPECIAL_PROVINCE_ZOOM
    ) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.font = `600 ${PRV_FONT_PX}px 'Cinzel', 'Palatino Linotype', Georgia, serif`;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.lineWidth = 1.8;
      ctx.shadowColor = "#0a1208";
      ctx.shadowBlur = 2.5;
      for (const wOff2 of dynWrapOffs) {
        const d3Xw2 = d3X + wOff2 * WIDTH * d3K * cssScale;
        for (const p of snap.specialProvinceLabels) {
          const sx = d3Xw2 + letterboxX + p.x * d3K * cssScale;
          const sy = d3Y + letterboxY + p.y * d3K * cssScale;
          const label = p.name;
          ctx.strokeText(label, sx, sy);
          ctx.fillStyle = "#e8d9b0";
          ctx.fillText(label, sx, sy);
        }
      }
      ctx.shadowBlur = 0;
    }

    if (snap.visibleProvinceLabels.length > 0 && d3K >= PROV_LBL_ZOOM) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textAlign    = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin     = "round";
      ctx.font        = `600 ${PRV_FONT_PX}px 'Cinzel', 'Palatino Linotype', Georgia, serif`;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.lineWidth   = 1.8;
      ctx.shadowColor = "#0a1208";
      ctx.shadowBlur  = 2.5;
      for (const wOff2 of dynWrapOffs) {
        const d3Xw2 = d3X + wOff2 * WIDTH * d3K * cssScale;
        for (const p of snap.visibleProvinceLabels) {
          const sx = d3Xw2 + letterboxX + p.x * d3K * cssScale;
          const sy = d3Y   + letterboxY + p.y * d3K * cssScale;
          const label = p.name.toUpperCase();
          ctx.strokeText(label, sx, sy);
          ctx.fillStyle = "#e8d9b0";
          ctx.fillText(label, sx, sy);
        }
      }
      ctx.shadowBlur = 0;
    }

    for (const wOff of dynWrapOffs) {
    // d3X shifted by this copy's offset — used both for the canvas transform and
    // for screen-space hit-bound computation inside token drawing helpers.
    const d3Xw = d3X + wOff * WIDTH * d3K * cssScale;
    ctx.setTransform(d3K * cssScale * dpr, 0, 0, d3K * cssScale * dpr,
      (d3Xw + letterboxX) * dpr, (d3Y + letterboxY) * dpr);

    // ── Hover highlight ────────────────────────────────────────────────────
    if (snap.hoveredPid) {
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      if (snap.countrySelectMode) {
        // Highlight the whole country that contains the hovered province
        const hoveredIso3 = snap.featureCollection.features
          .find((f) => f.properties.id === snap.hoveredPid)?.properties.adm0_a3;
        if (hoveredIso3) {
          const countryEntry = snap.countryFillLayer.find((c) => c.iso3 === hoveredIso3);
          if (countryEntry?.d) ctx.fill(getP2D(`cnt-hover-${hoveredIso3}`, countryEntry.d));
        }
      } else {
        // Default: single province
        const provD = snap.featureCollection.provincePathStrings.get(snap.hoveredPid) ?? "";
        if (provD) ctx.fill(getP2D(`prov-${snap.hoveredPid}`, provD));
      }
    }

    // ── Source province ──────────────────────────────────────────────────
    if (snap.selectedSourceProvinceId) {
      const srcD = snap.featureCollection.provincePathStrings.get(snap.selectedSourceProvinceId) ?? "";
      if (srcD) {
        ctx.fillStyle = "rgba(255,215,80,0.45)";
        ctx.fill(getP2D(`prov-${snap.selectedSourceProvinceId}`, srcD));
      }
    }

    // ── Attack target provinces ──────────────────────────────────────────
    if (snap.attackTargetIds) {
      ctx.fillStyle = "rgba(255,80,40,0.35)";
      for (const pid of snap.attackTargetIds) {
        const tD = snap.featureCollection.provincePathStrings.get(pid) ?? "";
        if (tD) ctx.fill(getP2D(`prov-${pid}`, tD));
      }
    }

    // ── Building-mode selected province glow ─────────────────────────────
    if (snap.selectedBuildProvinceIds?.length) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 380);
      for (const pid of snap.selectedBuildProvinceIds) {
        const d = snap.featureCollection.provincePathStrings.get(pid) ?? "";
        if (!d) continue;
        const path = getP2D(`prov-${pid}`, d);
        ctx.fillStyle = `rgba(255,210,50,${0.18 + pulse * 0.15})`;
        ctx.fill(path);
        ctx.strokeStyle = `rgba(255,230,80,${0.80 + pulse * 0.20})`;
        ctx.lineWidth = 1.5 / (d3K * cssScale);
        ctx.stroke(path);
      }
    }

    // Province selected from the provinces sidebar: keep it visibly distinct
    // from the normal hover/source/building states while the camera is focused.
    if (snap.focusProvinceId && !MICRO_AUSTRALIA_PROVINCES.has(snap.focusProvinceId)) {
      const d = snap.featureCollection.provincePathStrings.get(snap.focusProvinceId) ?? "";
      if (d) {
        const path = getP2D(`prov-focus-${snap.focusProvinceId}`, d);
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
        ctx.fillStyle = `rgba(255, 190, 45, ${0.16 + pulse * 0.10})`;
        ctx.fill(path);
        ctx.strokeStyle = `rgba(255, 224, 105, ${0.85 + pulse * 0.15})`;
        ctx.lineWidth = (2.4 + pulse * 1.2) / (d3K * cssScale);
        ctx.shadowColor = "rgba(255, 180, 30, 0.9)";
        ctx.shadowBlur = 7 / (d3K * cssScale);
        ctx.stroke(path);
        ctx.shadowBlur = 0;
      }
    }

    // ── Command-driven army animation: update display positions ──────────────
    //
    // Command-driven path (dep != null, armies with ARMY_MOVE_COMMAND or optimistic):
    //   On the FIRST rAF frame of each new departure, the army's current display
    //   position is captured as the visual origin (armyDepartureOriginRef).  This
    //   prevents snap-back: animation starts from wherever the army actually IS on
    //   screen, not from the province centroid which may be behind it.
    //   A performance.now()-based perfStepStart provides sub-millisecond timing.
    //   When liveStep > 1 (step complete but next ARMY_MOVE_COMMAND not yet arrived),
    //   look-ahead continues animating toward path[1] — eliminates end-of-step freeze.
    //
    // Fallback path (no dep):
    //   Entity interpolation (buffer-based) or tick-progress extrapolation.
    //   Light secondary LERP removes sub-pixel jitter.
    //
    // frameNow is declared at this outer scope so it is available to drawArmyToken
    // (ship bob animation) which runs in the sibling block below.
    //
    // World wrap: this block mutates refs (lastDrawTimeRef, armyDisplayRef, …) so it
    // must run exactly ONCE per animation frame — only on the first world copy.
    const frameNow = performance.now();
    if (wOff === dynWrapOffs[0]) {
      const rawDelta  = lastDrawTimeRef.current ? frameNow - lastDrawTimeRef.current : 0;
      const deltaMs   = Math.min(rawDelta, 50);
      lastDrawTimeRef.current = frameNow;

      const BASE_LERP       = 0.30;
      const TARGET_FRAME_MS = 1000 / 30;
      const SNAP_SQ         = 2.0 * 2.0;   // 2 px snap threshold — faster endpoint snap
      const lf = deltaMs === 0 ? BASE_LERP
        : 1 - Math.pow(1 - BASE_LERP, deltaMs / TARGET_FRAME_MS);

      const INTERP_DELAY = 100;
      const renderTime   = frameNow - INTERP_DELAY;

      const lastTickAtLive = snap.lastTickAtRef?.current ?? snap.lastTickAt ?? 0;
      const tickProg = snap.paused
        ? 0
        : Math.min(1, Math.max(0, (frameNow - lastTickAtLive) / snap.tickDurationMs));

      const bufMap = snap.armyPosBufferRef?.current;
      // Reuse pre-allocated buffer — no heap allocation at 60 fps.
      _nextDisplayBuf.current.length = 0;
      const nextDisplay = _nextDisplayBuf.current;

      for (const t of snap.armyTargets) {
        const liveArmy = snap.armiesRef?.current?.[t.army.id];
        let tx = t.baseX, ty = t.baseY;

        const dep = snap.clientArmyDeparturesRef?.current?.get(t.army.id);
        if (!dep || liveArmy?.order.type !== "move") {
          // A replay buffer belongs to one active movement departure. Never
          // let it survive a completed/held order and draw an obsolete arrow.
          armyVisualRouteRef.current.delete(t.army.id);
        }
        // Capture the departure origin before evaluating a possible visual
        // catch-up route. A catch-up can be discovered on the first frame
        // after a worker/network update, so it must use the same origin record
        // as the normal command-driven animation path.
        let depOrigin = dep ? armyDepartureOriginRef.current.get(t.army.id) : undefined;
        if (dep && (!depOrigin || depOrigin.stepStartWallTime !== dep.stepStartWallTime)) {
          const prevDisplay = armyDisplayRef.current.get(t.army.id);
          const perfStepStart = frameNow - (Date.now() - dep.stepStartWallTime);
          depOrigin = {
            stepStartWallTime: dep.stepStartWallTime,
            perfStepStart,
            x: prevDisplay?.x ?? t.baseX,
            y: prevDisplay?.y ?? t.baseY,
          };
          armyDepartureOriginRef.current.set(t.army.id, depOrigin);
        }
        let visualCatchup: {
          from: { x: number; y: number };
          to: { x: number; y: number };
          progress: number;
        } | null = null;

        // The live ref can advance from A to C in one authoritative update
        // while the previous frame still showed A and the React snapshot has
        // not committed C yet. Reconstruct A → B → C from the previous live
        // order so the token visibly follows every land segment.
        if (liveArmy?.order.type === "move") {
          const previousLive = armyLiveSnapshotRef.current.get(t.army.id);
          if (
            previousLive?.orderType === "move" &&
            previousLive.provinceId !== liveArmy.provinceId &&
            !isSeaZone(previousLive.provinceId) &&
            !isSeaZone(liveArmy.provinceId)
          ) {
            const previousRoute = [previousLive.provinceId, ...previousLive.path];
            const arrivedAt = previousRoute.indexOf(liveArmy.provinceId);
            const consumedRoute = arrivedAt >= 0
              ? previousRoute.slice(0, arrivedAt + 1)
              : [previousLive.provinceId, liveArmy.provinceId];
            const dedupedRoute = consumedRoute.filter(
              (provinceId, index) => index === 0 || provinceId !== consumedRoute[index - 1],
            );
            // A normal A → B crossing is already handled by the regular
            // departure animation. Only create a replay buffer when at least
            // one intermediate province was consumed (A → B → C).
            if (dedupedRoute.length >= 3 && dep) {
              const existingCatchup = armyVisualRouteRef.current.get(t.army.id);
              const routeChanged = !existingCatchup ||
                existingCatchup.routeIds.join("|") !== dedupedRoute.join("|");
              if (routeChanged) {
                armyVisualRouteRef.current.set(t.army.id, {
                  routeIds: dedupedRoute,
                  segmentIndex: 0,
                });
              }
            }
          }
        }
        // Land movement must never replay a stale replicated route. The live
        // armiesRef is authoritative; an older React snapshot can still
        // contain a pre-diplomacy path (for example through Malawi), and the
        // catch-up buffer would otherwise make that obsolete segment visible.
        // Keep this visual replay hook disabled for land armies.
        const activeVisualRoute =
          liveArmy && isNavalArmy(liveArmy)
            ? armyVisualRouteRef.current.get(t.army.id)
            : undefined;
        if (activeVisualRoute) {
          const segmentDurationMs = dep?.stepDurationMs ?? snap.tickDurationMs;
          const firstPoint = activeVisualRoute.routeIds[0]
            ? snap.provinceCentroidMap?.get(activeVisualRoute.routeIds[0])
            : undefined;
          const nextPoint = activeVisualRoute.routeIds[activeVisualRoute.segmentIndex + 1]
            ? snap.provinceCentroidMap?.get(activeVisualRoute.routeIds[activeVisualRoute.segmentIndex + 1]!)
            : undefined;
          const elapsedSteps = dep
            ? Math.max(0, (frameNow - (
              armyDepartureOriginRef.current.get(t.army.id)?.perfStepStart ?? frameNow
            )) / segmentDurationMs)
            : 0;
          const segmentIndex = Math.min(
            activeVisualRoute.routeIds.length - 2,
            Math.floor(elapsedSteps),
          );
          activeVisualRoute.segmentIndex = Math.max(0, segmentIndex);
          const fromPoint = activeVisualRoute.segmentIndex === 0
            ? (armyDisplayRef.current.get(t.army.id) ?? firstPoint)
            : snap.provinceCentroidMap?.get(activeVisualRoute.routeIds[activeVisualRoute.segmentIndex]);
          const toPoint = snap.provinceCentroidMap?.get(
            activeVisualRoute.routeIds[activeVisualRoute.segmentIndex + 1]!,
          ) ?? nextPoint;
          if (fromPoint && toPoint && elapsedSteps < activeVisualRoute.routeIds.length - 1) {
            visualCatchup = {
              from: fromPoint,
              to: toPoint,
              progress: Math.min(1, Math.max(0, elapsedSteps - activeVisualRoute.segmentIndex)),
            };
          } else if (liveArmy && !isSeaZone(liveArmy.provinceId)) {
            // All skipped legs have been replayed. Start the authoritative
            // current step from its real province centre without a snap-back.
            const currentPoint = snap.provinceCentroidMap?.get(liveArmy.provinceId);
            if (currentPoint && dep) {
              const newOrigin = {
                stepStartWallTime: dep.stepStartWallTime,
                perfStepStart: frameNow,
                x: currentPoint.x,
                y: currentPoint.y,
              };
              // Keep the local value in sync too: this draw must use the
              // same origin instead of falling through with the old elapsed
              // departure time.
              depOrigin = newOrigin;
              armyDepartureOriginRef.current.set(t.army.id, newOrigin);
            }
            armyVisualRouteRef.current.delete(t.army.id);
          }
        }

        // ── Compute liveStep ──────────────────────────────────────────────────────
        let liveStep: number;
        // When paused, skip wall-clock departure animation so ships freeze visually.
        if (dep && depOrigin && !snap.paused) {
          // High-precision: performance.now() avoids Date.now()'s 1 ms floor
          liveStep = Math.max(0, (frameNow - depOrigin.perfStepStart) / dep.stepDurationMs);
        } else if (liveArmy?.order?.type === "move") {
          liveStep = (liveArmy.order as { stepProgress: number }).stepProgress;
        } else {
          liveStep = t.stepProgress;
        }

        const buf = bufMap?.get(t.army.id);
        const bufferHasMovement = !!(buf && buf.length >= 2 &&
          (Math.abs(buf[buf.length - 1]!.x - buf[buf.length - 2]!.x) > 0.5 ||
           Math.abs(buf[buf.length - 1]!.y - buf[buf.length - 2]!.y) > 0.5));

        // Also freeze entity interpolation when paused.
        const useEntityInterp = !dep && !snap.paused && bufferHasMovement && buf && buf.length >= 2;

        if (useEntityInterp) {
          // ── Entity interpolation (fallback without departure info) ────────────
          let p0 = buf![buf!.length - 2]!;
          let p1 = buf![buf!.length - 1]!;
          for (let i = buf!.length - 1; i >= 1; i--) {
            if (buf![i - 1]!.t <= renderTime) {
              p0 = buf![i - 1]!;
              p1 = buf![i]!;
              break;
            }
          }
          if (p1.t > p0.t) {
            const alpha = Math.min(1, Math.max(0, (renderTime - p0.t) / (p1.t - p0.t)));
            tx = p0.x + (p1.x - p0.x) * alpha;
            ty = p0.y + (p1.y - p0.y) * alpha;
          } else {
            tx = p1.x; ty = p1.y;
          }
        } else if (visualCatchup) {
          tx = visualCatchup.from.x +
            (visualCatchup.to.x - visualCatchup.from.x) * visualCatchup.progress;
          ty = visualCatchup.from.y +
            (visualCatchup.to.y - visualCatchup.from.y) * visualCatchup.progress;
        } else if (dep && depOrigin && (t.army.order.type === "move" || t.army.order.type === "retreat" ||
            liveArmy?.order?.type === "move" || liveArmy?.order?.type === "retreat")) {
          // ── Command-driven path (host + non-host multiplayer, also retreat) ────
          // Animate from the captured visual origin toward the step target.
          // This eliminates snap-back: origin is where the army was ON SCREEN at
          // departure time, not the province centroid.
          //
          // CRITICAL: always derive target centroid from armiesRef.current (live, updated
          // synchronously on ARMY_MOVE_COMMAND) rather than from t.targetX/t.targetY which
          // comes from armyTargets (React state) and can lag one render behind.
          // Without this, t.targetX ≈ depOrigin.x for one render cycle after a province
          // crossing → army visually freezes at the border for 16–50 ms per step.
          const liveOrder = liveArmy?.order;
          const liveIsMove = liveOrder?.type === "move";
          const livePath   = liveIsMove ? (liveOrder as { path: string[] }).path : null;
          // Step target: first province in live path, fallback to t.targetX (should be same)
          const liveTargetId  = livePath?.[0] ?? null;
          const liveTargetC   = liveTargetId ? snap.provinceCentroidMap?.get(liveTargetId) : null;
          const effTx = liveTargetC?.x ?? t.targetX;
          const effTy = liveTargetC?.y ?? t.targetY;

          if (effTx !== null && effTy !== null) {
            // A fast army can cross more than one province in one
            // authoritative update (the engine consumes multiple completed
            // path steps in one call). In that window the React snapshot still
            // describes the old province, while liveArmy.provinceId already
            // points at the new one. Starting from depOrigin in that case
            // makes the token cut from the old province straight to the new
            // path[0], which looks like it ignored the displayed arrow.
            //
            // Re-anchor the departure to the live province centroid whenever
            // the authoritative province has advanced. Keep that correction in
            // the origin ref so the next React commit cannot snap it back to
            // the stale pre-crossing origin.
            const liveProvinceChanged = !!(
              liveArmy &&
              liveArmy.provinceId !== t.army.provinceId
            );
            const liveProvinceC = liveProvinceChanged && !isSeaZone(liveArmy!.provinceId)
              ? snap.provinceCentroidMap?.get(liveArmy!.provinceId)
              : undefined;
            if (liveProvinceC && depOrigin) {
              depOrigin = {
                ...depOrigin,
                x: liveProvinceC.x,
                y: liveProvinceC.y,
              };
              armyDepartureOriginRef.current.set(t.army.id, depOrigin);
            }

            const ox = depOrigin.x;
            const oy = depOrigin.y;
            const liveNavRoute = liveArmy && liveIsMove && isNavalArmy(liveArmy) &&
              isSeaZone(liveArmy.provinceId) && livePath?.[0] && isSeaZone(livePath[0])
              ? projectNavalRoute(
                projection,
                liveArmy.provinceId,
                livePath,
                liveStep,
                snap.provinceCentroidMap,
              )
              : null;
            if (liveNavRoute) {
              tx = liveNavRoute.x;
              ty = liveNavRoute.y;
            } else if (liveStep <= 1) {
              tx = ox + (effTx - ox) * liveStep;
              ty = oy + (effTy - oy) * liveStep;
            } else if (liveIsMove) {
              // Look-ahead: carry excess progress toward the step after next.
              // Use live path (armiesRef) so look-ahead also bypasses stale armyTargets.
              const nextNextId = livePath && livePath.length > 1 ? livePath[1] : undefined;
              const nextNextC  = nextNextId ? snap.provinceCentroidMap?.get(nextNextId) : undefined;
              if (nextNextC) {
                const carry = Math.min(1, liveStep - 1);
                tx = effTx + (nextNextC.x - effTx) * carry;
                ty = effTy + (nextNextC.y - effTy) * carry;
              } else {
                tx = effTx;
                ty = effTy;
              }
            } else {
              // Retreat or unknown: clamp at target
              tx = effTx;
              ty = effTy;
            }
          }
        } else {
          // ── Tick-progress extrapolation (single-player / fallback) ────────────
          if (t.targetX !== null && t.targetY !== null && t.army.order.type === "move") {
            // Province-mismatch guard — spArmiesRef is updated synchronously in
            // the worker onmessage (before React commits), so there is a brief
            // window (≈ 8-16 ms) where liveArmy.provinceId is already the NEW
            // province but armyTargets still holds the OLD province pair.
            // Without this guard liveStep=0 makes the army snap back to the old
            // centroid. Instead we hold at t.targetX/Y (= the centroid the army
            // just reached) until the next React render brings armyTargets in sync.
            if (liveArmy && liveArmy.provinceId !== t.army.provinceId) {
              tx = t.targetX;
              ty = t.targetY;
            } else {
              const f = Math.min(1, Math.max(0, liveStep + tickProg * armyEffectiveSpeed(t.army) * snap.gameSpeed));
              tx = t.baseX + (t.targetX - t.baseX) * f;
              ty = t.baseY + (t.targetY - t.baseY) * f;
            }
          }
        }

        // ── Secondary delta-time LERP (non-dep armies only) ───────────────────────
        // Command-driven armies skip this: liveStep advances linearly via wall-clock,
        // adding LERP would slow them near the target and lag on province transitions.
        // For tick-progress armies we apply LERP only when the gap is small enough
        // that closing it visually adds smoothness without perceptible lag.  Large
        // gaps (province-mismatch window or first appearance) snap immediately so the
        // army reaches the correct position in the same frame.
        const LARGE_GAP_SQ = 30 * 30; // > 30 px apart → snap, don't LERP
        const prev = armyDisplayRef.current.get(t.army.id);
        let x = tx, y = ty;
        if (prev && !dep) {
          const dx = tx - prev.x, dy = ty - prev.y;
          const distSq = dx * dx + dy * dy;
          if (distSq <= SNAP_SQ || distSq > LARGE_GAP_SQ) {
            // Either already close enough, or gap so large that LERP would
            // visibly lag — snap to target immediately.
            x = tx; y = ty;
          } else {
            x = prev.x + dx * lf;
            y = prev.y + dy * lf;
          }
        }
        armyDisplayRef.current.set(t.army.id, { x, y });
        nextDisplay.push({ army: t.army, hc: t.hc, x, y,
          isPlayer: t.isPlayer, isEnemy: t.isEnemy,
          stackIndex: t.stackIndex, stackTotal: t.stackTotal });

        if (liveArmy) {
          const liveOrder = liveArmy.order;
          armyLiveSnapshotRef.current.set(t.army.id, {
            provinceId: liveArmy.provinceId,
            orderType: liveOrder.type,
            path: liveOrder.type === "move"
              ? [...liveOrder.path]
              : liveOrder.type === "retreat"
                ? [...(liveOrder.path ?? [])]
                : [],
          });
        }
      }
      armyRenderDataRef.current = nextDisplay;

      // Prune display + departure-origin entries for armies that no longer exist
      if (snap.armyTargets.length < armyDisplayRef.current.size) {
        const live = new Set(snap.armyTargets.map((t) => t.army.id));
        for (const id of armyDisplayRef.current.keys()) if (!live.has(id)) armyDisplayRef.current.delete(id);
        for (const id of armyDepartureOriginRef.current.keys()) if (!live.has(id)) armyDepartureOriginRef.current.delete(id);
        for (const id of armyVisualRouteRef.current.keys()) if (!live.has(id)) armyVisualRouteRef.current.delete(id);
        for (const id of armyLiveSnapshotRef.current.keys()) if (!live.has(id)) armyLiveSnapshotRef.current.delete(id);
      }
    }

    // ── Army tokens + path lines ──────────────────────────────────────────
    // Draw tokens FIRST so path lines render on top of them (tokens appear
    // behind the dashed movement line, not floating above it).
    if (d3K >= UNIT_ZOOM) {
      // ── Army tokens (bottom layer) ──────────────────────────────────────
      // World wrap: clear once per frame (first copy) — later copies overwrite
      // entries with their own csx; the click hit-test is wrap-aware so any
      // copy's csx is a valid representative.
      if (wOff === dynWrapOffs[0]) armyHitBoundsRef.current.clear();
      const newHitBounds = armyHitBoundsRef.current;
      // When fog-of-war is OFF (single-player default) show all armies regardless
      // of zoom level so neutral countries' starting armies are always visible.
      // When fog-of-war is ON only player/enemy armies are shown at low zoom.
      const filteredArmies = snap.fogOfWar
        ? armyRenderDataRef.current.filter((item) => item.isPlayer || item.isEnemy || d3K >= 4)
        : armyRenderDataRef.current;
      for (const item of filteredArmies) {
        drawArmyToken(
          ctx, szK, item.x, item.y, item.army, item.hc,
          item.isPlayer, item.isEnemy,
          item.army.id === snap.selectedArmyId || !!snap.selectedArmyIds?.includes(item.army.id),
          item.stackIndex, item.stackTotal,
          newHitBounds, cssScale, d3Xw, d3Y, d3K, letterboxX, letterboxY,
          frameNow,
        );
      }
      // newHitBounds IS armyHitBoundsRef.current (same ref), so no assignment needed.

      // ── Army movement path lines (top layer, drawn over tokens) ─────────
      // Build a lookup from army id → current interpolated render position.
      // The path line starts from the token's actual position so the dashed
      // line always originates exactly at the army icon (no trailing gap).
      _armyPosMapBuf.current.clear();
      const armyPosMap = _armyPosMapBuf.current;
      for (const item of armyRenderDataRef.current) armyPosMap.set(item.army.id, { x: item.x, y: item.y });

      for (const line of snap.visibleArmyPathLines) {
        // The React `armies` snapshot can lag behind the live simulation ref by
        // one or more frames. The token animation already follows
        // `armiesRef.current`; build the land route from that same live order so
        // the dashed arrow never shows a stale route while the army takes a
        // different one.
        const liveLineArmy = snap.armiesRef?.current?.[line.armyId];
        if (liveLineArmy && liveLineArmy.order.type !== "move") continue;

        let linePoints = line.points;
        let lineStartIndex = 1;
        const visualRoute = armyVisualRouteRef.current.get(line.armyId);
        if (visualRoute) {
          const visualRouteIds = [...visualRoute.routeIds];
          // Keep the eventual destination visible while the token replays
          // skipped segments. The live order starts at the last province in
          // visualRouteIds, so append its remaining path without duplicating
          // that junction.
          if (liveLineArmy?.order.type === "move") {
            const lastVisualId = visualRouteIds[visualRouteIds.length - 1];
            const remainingPath = liveLineArmy.order.path;
            const junctionIndex = remainingPath.indexOf(lastVisualId ?? "");
            const remainingIds = junctionIndex >= 0
              ? remainingPath.slice(junctionIndex)
              : remainingPath;
            visualRouteIds.push(...remainingIds);
          }
          const visualPoints = visualRouteIds
            .map((provinceId) => snap.provinceCentroidMap?.get(provinceId))
            .filter((point): point is { x: number; y: number } => !!point);
          if (visualPoints.length >= 2) {
            linePoints = visualPoints;
            lineStartIndex = Math.min(visualRoute.segmentIndex + 1, visualPoints.length - 1);
          }
        }
        if (
          liveLineArmy &&
          liveLineArmy.order.type === "move" &&
          !isNavalArmy(liveLineArmy)
        ) {
          const liveOrigin = snap.provinceCentroidMap?.get(liveLineArmy.provinceId);
          const livePoints = liveOrigin
            ? [
                liveOrigin,
                ...liveLineArmy.order.path
                  .map((pid) => snap.provinceCentroidMap?.get(pid))
                  .filter((point): point is { x: number; y: number } => !!point),
              ]
            : [];
          if (livePoints.length >= 2) linePoints = livePoints;
        }

        if (linePoints.length < 2) continue;
        const color = line.isPlayer ? "#d4a843" : "#e05050";
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 / szK;
        ctx.setLineDash([7 / szK, 3.5 / szK]);
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.globalAlpha = 0.85;

        // Use the army's current render position (interpolated) as the path
        // start so the line tracks the moving token perfectly.
        const startPt = armyPosMap.get(line.armyId) ?? linePoints[0]!;
        ctx.beginPath();
        ctx.moveTo(startPt.x, startPt.y);
        for (let i = lineStartIndex; i < linePoints.length; i++) ctx.lineTo(linePoints[i]!.x, linePoints[i]!.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Arrow head
        const last = linePoints[linePoints.length - 1]!;
        const prev = linePoints[linePoints.length - 2]!;
        const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
        const as = 5 / szK;
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(last.x - as * Math.cos(angle - Math.PI / 6), last.y - as * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(last.x - as * Math.cos(angle + Math.PI / 6), last.y - as * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      armyHitBoundsRef.current.clear();
    }

    // ── Battle animations + conquest bars ──────────────────────────────
    if (d3K >= 1.5) {
      const frameNow2 = performance.now();
      const pulse = 0.75 + 0.25 * Math.sin(frameNow2 / 220); // pulsing factor

      // Build a per-province map: iso3 → total headcount (for battle health bars)
      _armyByProvBuf.current.clear();
      const armyByProvAndCountry = _armyByProvBuf.current;
      const liveArmies = snap.armiesRef?.current ?? {};
      for (const army of Object.values(liveArmies)) {
        let provMap = armyByProvAndCountry.get(army.provinceId);
        if (!provMap) { provMap = new Map(); armyByProvAndCountry.set(army.provinceId, provMap); }
        provMap.set(army.countryIso3, (provMap.get(army.countryIso3) ?? 0) +
          Object.values(army.composition ?? {}).reduce((s, n) => s + (n ?? 0), 0));
      }

      // Determine which provinces have active battles (two warring countries present)
      const battleProvinces = new Set<string>();
      const atWarWithSet = new Set(snap.atWarWith ?? []);
      for (const [pid, provMap] of armyByProvAndCountry) {
        const isos = Array.from(provMap.keys());
        for (let i = 0; i < isos.length; i++) {
          for (let j = i + 1; j < isos.length; j++) {
            const a = isos[i]!, b = isos[j]!;
            const wars = snap.warsByCountry ?? {};
            // Battle icon only when the two countries sharing this province
            // are directly at war WITH EACH OTHER — not just because one of
            // them happens to be at war with the player.
            // The old broad `|| atWarWithSet.has(a/b)` clause was showing ⚔
            // on provinces where neutral armies stood alongside player enemies.
            const atWar = (wars[a] ?? []).includes(b) || (wars[b] ?? []).includes(a);
            if (atWar) { battleProvinces.add(pid); break; }
          }
          if (battleProvinces.has(pid)) break;
        }
      }

      // Draw battle health bars at province centroid (icon handled by CSS overlay)
      for (const pid of battleProvinces) {
        const c = snap.provinceCentroidMap?.get(pid);
        if (!c) continue;
        const cx = c.x, cy = c.y;
        const sz = 5.5 / szK;

        // Health bars for both sides
        const provMap = armyByProvAndCountry.get(pid)!;
        const sides = Array.from(provMap.entries()).slice(0, 2);
        if (sides.length >= 2) {
          const barW = 18 / szK, barH = 2.2 / szK, gap = 1.2 / szK;
          const totalA = sides[0]![1], totalB = sides[1]![1];
          const grandTotal = Math.max(1, totalA + totalB);
          const fracA = totalA / grandTotal, fracB = totalB / grandTotal;
          const barY = cy + sz * 1.8;

          // Side A bar (left, blue-ish for player, red for enemy)
          const colorA = (snap.atWarWith ?? []).includes(sides[0]![0]) ? "#e03030" : "#4080e0";
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.beginPath(); ctx.roundRect(cx - barW - gap / 2, barY, barW, barH, 0.5 / szK); ctx.fill();
          ctx.fillStyle = colorA;
          ctx.beginPath(); ctx.roundRect(cx - barW - gap / 2, barY, barW * fracA, barH, 0.5 / szK); ctx.fill();

          // Side B bar (right)
          const colorB = (snap.atWarWith ?? []).includes(sides[1]![0]) ? "#e03030" : "#4080e0";
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.beginPath(); ctx.roundRect(cx + gap / 2, barY, barW, barH, 0.5 / szK); ctx.fill();
          ctx.fillStyle = colorB;
          ctx.beginPath(); ctx.roundRect(cx + gap / 2, barY, barW * fracB, barH, 0.5 / szK); ctx.fill();
        }
      }

      // ── Missile explosion animations ──────────────────────────────────────
      const EXPL_DURATION = 2400;
      const NUCLEAR_EXPL_DURATION = 5000;
      const impacts = snap.missileImpactsRef?.current ?? [];
      for (const impact of impacts) {
        const c = snap.provinceCentroidMap?.get(impact.provinceId);
        if (!c) continue;
        const isNuclear = impact.type === "nuclear";
        const duration = isNuclear ? NUCLEAR_EXPL_DURATION : EXPL_DURATION;
        const elapsed = performance.now() - impact.startMs;
        if (elapsed < 0 || elapsed >= duration) continue;
        const progress = elapsed / duration;
        const cx = c.x, cy = c.y;

        if (isNuclear) {
          // ── Nuclear mushroom cloud ──────────────────────────────────────
          const phase1 = Math.min(1, progress / 0.20); // Initial flash
          const phase2 = Math.max(0, Math.min(1, (progress - 0.15) / 0.60)); // Mushroom cloud rise
          const alpha = Math.max(0, 1 - Math.max(0, (progress - 0.70) / 0.30)); // Fade out

          // Blinding flash
          if (phase1 < 1) {
            const ff = 1 - phase1;
            const fr = (20 + ff * 60) / szK;
            const gFlash = ctx.createRadialGradient(cx, cy, 0, cx, cy, fr);
            gFlash.addColorStop(0, `rgba(255,255,200,${ff * 0.98})`);
            gFlash.addColorStop(0.2, `rgba(255,240,100,${ff * 0.85})`);
            gFlash.addColorStop(0.5, `rgba(255,120,30,${ff * 0.60})`);
            gFlash.addColorStop(1, `rgba(200,50,255,0)`);
            ctx.fillStyle = gFlash;
            ctx.beginPath();
            ctx.arc(cx, cy, fr, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.globalAlpha = alpha;

          // Stem
          const stemH = (phase2 * 30) / szK;
          const stemW = (2 + phase2 * 4) / szK;
          if (stemH > 0) {
            const gStem = ctx.createLinearGradient(cx, cy, cx, cy - stemH);
            gStem.addColorStop(0, "rgba(160,80,10,0.80)");
            gStem.addColorStop(1, "rgba(90,40,120,0.60)");
            ctx.fillStyle = gStem;
            ctx.beginPath();
            ctx.roundRect(cx - stemW / 2, cy - stemH, stemW, stemH, stemW * 0.3);
            ctx.fill();
          }

          // Mushroom cap
          const capR = (8 + phase2 * 22) / szK;
          const capY = cy - stemH;
          const gCap = ctx.createRadialGradient(cx, capY, 0, cx, capY, capR);
          gCap.addColorStop(0, `rgba(200,150,255,0.90)`);
          gCap.addColorStop(0.35, `rgba(130,60,180,0.75)`);
          gCap.addColorStop(0.65, `rgba(70,20,100,0.55)`);
          gCap.addColorStop(1, `rgba(40,10,60,0)`);
          ctx.fillStyle = gCap;
          ctx.beginPath();
          ctx.arc(cx, capY, capR, 0, Math.PI * 2);
          ctx.fill();

          // Radioactive ring wave
          for (let r = 0; r < 3; r++) {
            const rd = (r * 0.15);
            const rp = Math.max(0, Math.min(1, (progress - rd) / 0.60));
            if (rp <= 0) continue;
            const rr = (5 + rp * 35) / szK;
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(180,80,255,${(1 - rp) * 0.55})`;
            ctx.lineWidth = (2.5 - r * 0.5) / szK;
            ctx.stroke();
          }

          ctx.globalAlpha = 1;
        } else {
          // ── Standard explosion ────────────────────────────────────────────
          // Central radial flash (first 30% of animation)
          if (progress < 0.30) {
            const fp = 1 - progress / 0.30;
            const fr = (6 + fp * 14) / szK;
            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, fr);
            grad.addColorStop(0, `rgba(255,230,80,${fp * 0.90})`);
            grad.addColorStop(0.4, `rgba(255,100,20,${fp * 0.65})`);
            grad.addColorStop(1, `rgba(255,30,0,0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, fr, 0, Math.PI * 2);
            ctx.fill();
          }

          // Expanding concentric rings
          const ringColors = ['#ff5500', '#ff8800', '#ffaa00', '#ff2200'];
          for (let ring = 0; ring < 4; ring++) {
            const delay = ring * 0.10;
            const rp = Math.min(1, (progress - delay) / 0.72);
            if (rp <= 0) continue;
            const r = (5 + rp * 20) / szK;
            const alpha = (1 - rp) * (0.85 - ring * 0.15);
            if (alpha <= 0) continue;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = ringColors[ring] ?? '#ff5500';
            ctx.globalAlpha = alpha;
            ctx.lineWidth = (2.2 - ring * 0.3) / szK;
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }

        // Lingering smoke
        if (progress > 0.20 && progress < 0.95) {
          const sp = (progress - 0.20) / 0.75;
          const sr = (3 + sp * 9) / szK;
          const sa = (1 - sp) * 0.28;
          const gSmoke = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr);
          gSmoke.addColorStop(0, `rgba(90,70,50,${sa})`);
          gSmoke.addColorStop(1, `rgba(50,40,30,0)`);
          ctx.fillStyle = gSmoke;
          ctx.beginPath();
          ctx.arc(cx, cy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ── Missile flight animations (parabolic arcs) ────────────────────────
      const flights = snap.missileFlightsRef?.current ?? [];
      for (const flight of flights) {
        const srcC = snap.provinceCentroidMap?.get(flight.fromProvinceId);
        const dstC = snap.provinceCentroidMap?.get(flight.toProvinceId);
        if (!srcC || !dstC) continue;
        const elapsed2 = performance.now() - flight.startMs;
        if (elapsed2 < 0 || elapsed2 >= flight.durationMs) continue;

        const t = elapsed2 / flight.durationMs;
        const dx2 = dstC.x - srcC.x, dy2 = dstC.y - srcC.y;
        const dist2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
        const arcHeight = Math.max(8 / szK, Math.min(dist2 * 0.45, 55 / szK));

        const isNucFlight = flight.type === "nuclear";
        const trailColor = isNucFlight ? "#a855f7" : flight.type === "icbm" ? "#ef4444" : flight.type === "cruise" ? "#f97316" : "#f59e0b";

        // Draw arc trail from 0..t
        const steps = 24;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const ti = (i / steps) * t;
          const px = srcC.x + dx2 * ti;
          const py = srcC.y + dy2 * ti - arcHeight * 4 * ti * (1 - ti);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = trailColor;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = (isNucFlight ? 2.0 : 1.5) / szK;
        ctx.setLineDash([]);
        ctx.stroke();

        // Moving dot at tip
        const tipX = srcC.x + dx2 * t;
        const tipY = srcC.y + dy2 * t - arcHeight * 4 * t * (1 - t);
        const dotR = (isNucFlight ? 4.0 : 2.8) / szK;

        // Glow halo
        const gGlow = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, dotR * 2.5);
        gGlow.addColorStop(0, trailColor + "cc");
        gGlow.addColorStop(1, trailColor + "00");
        ctx.fillStyle = gGlow;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(tipX, tipY, dotR * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Solid dot
        ctx.globalAlpha = 1;
        ctx.fillStyle = trailColor;
        ctx.beginPath();
        ctx.arc(tipX, tipY, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // ── Wasteland overlay (nuclear-devastated provinces) ─────────────────
      const wastelands2 = snap.wastelands ?? {};
      for (const pid of Object.keys(wastelands2)) {
        const c = snap.provinceCentroidMap?.get(pid);
        if (!c) continue;
        const now3 = performance.now();
        const pulse2 = 0.55 + 0.25 * Math.sin(now3 / 480);

        // Radioactive glow on centroid
        const gr = (10 + pulse2 * 4) / szK;
        const gWaste = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, gr);
        gWaste.addColorStop(0, `rgba(120,30,160,${pulse2 * 0.45})`);
        gWaste.addColorStop(0.6, `rgba(60,10,100,${pulse2 * 0.20})`);
        gWaste.addColorStop(1, `rgba(30,5,50,0)`);
        ctx.fillStyle = gWaste;
        ctx.beginPath();
        ctx.arc(c.x, c.y, gr, 0, Math.PI * 2);
        ctx.fill();

        // ☢ symbol
        if (d3K >= 2.5) {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = `${5.5 / szK}px sans-serif`;
          ctx.globalAlpha = 0.65 + 0.25 * pulse2;
          ctx.fillStyle = "#d946ef";
          ctx.fillText("☢", c.x, c.y);
          ctx.globalAlpha = 1;
        }
      }

      // Liberation progress bars (occupied provinces being reclaimed by owner)
      const libTimers = snap.liberationTimers ?? {};
      for (const [pid, timer] of Object.entries(libTimers)) {
        if (timer.progress <= 0) continue;
        const c = snap.provinceCentroidMap?.get(pid);
        if (!c) continue;
        const barW = 20 / szK, barH = 2.8 / szK;
        const bx = c.x - barW / 2, by = c.y - barH / 2 - 8 / szK;

        // Background
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 1 / szK); ctx.fill();
        // Fill (green-blue for liberation)
        ctx.fillStyle = "#20a0cc";
        ctx.beginPath(); ctx.roundRect(bx, by, barW * Math.min(1, timer.progress), barH, 1 / szK); ctx.fill();
        // Border
        ctx.strokeStyle = "rgba(80,180,230,0.7)";
        ctx.lineWidth = 0.7 / szK;
        ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 1 / szK); ctx.stroke();
      }

      // Conquest progress bars (provinces being actively occupied)
      const occTimers = snap.occupationTimers ?? {};
      for (const [pid, timer] of Object.entries(occTimers)) {
        if (timer.progress <= 0) continue;
        const c = snap.provinceCentroidMap?.get(pid);
        if (!c) continue;
        const barW = 20 / szK, barH = 2.8 / szK;
        const bx = c.x - barW / 2, by = c.y - barH / 2 - 4 / szK;

        // Background
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 1 / szK); ctx.fill();
        // Fill (red for conquest)
        ctx.fillStyle = "#cc2020";
        ctx.beginPath(); ctx.roundRect(bx, by, barW * Math.min(1, timer.progress), barH, 1 / szK); ctx.fill();
        // Border
        ctx.strokeStyle = "rgba(220,80,80,0.7)";
        ctx.lineWidth = 0.7 / szK;
        ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 1 / szK); ctx.stroke();
        // Flag emoji / text
        if (d3K >= 3) {
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.font = `bold ${3.5 / szK}px sans-serif`;
          ctx.fillStyle = "#ffd0d0";
          ctx.fillText("⚑", c.x, by - 0.5 / szK);
        }
      }
    }

    } // end world-wrap copy loop

    // ── Labels — screen-space, original Cinzel style ─────────────────────
    // Reset to DPR-only transform so font sizes are in CSS px (no clamping).
    // World coords are converted to CSS px manually per label.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign    = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin     = "round";

    if (snap.visibleCountryLabels.length > 0 || snap.visibleProvinceLabels.length > 0) {
      for (const wOff of dynWrapOffs) {
        const d3Xw = d3X + wOff * WIDTH * d3K * cssScale;

        // ── Country labels — fitted, no clip (clip caused cut-off on irregular shapes) ──
        if (snap.visibleCountryLabels.length > 0) {
          const scale = d3K * cssScale;
          for (const p of snap.visibleCountryLabels) {
            const label   = p.name.toLocaleUpperCase('en-US');
            const sx      = d3Xw + letterboxX + p.x * scale;
            const sy      = d3Y  + letterboxY + p.y * scale;
            const screenW    = p.bw * scale;
            const screenH    = p.bh * scale;
            const fitW       = p.vertical ? screenH : screenW;
            const fitH       = p.vertical ? screenW : screenH;
            // No letter-spacing at small zoom — it widens the text and causes overflow.
            const letterGap  = d3K >= 3 ? 2 : 0;
            // byWidth: text must fit horizontally inside bounding box.
            // Factor 0.55 (was 0.42) lets small countries with mainland bw overrides
            // stay visible while still being naturally smaller than large countries.
            const byWidth    = (fitW * 0.55) / Math.max(1, label.length * 0.60);
            // byHeight: at most ~18% of the bounding box height
            const byHeight   = fitH * 0.18;
            // byZoom: linear cap so far-zoom labels stay small and readable.
            // 4.0 keeps labels clearly proportionate at medium zoom (k=1.5 → 6px, k=2 → 8px).
            const byZoom     = d3K * 4.0;
            const fontSize   = Math.min(byWidth, byHeight, byZoom, 20);
            if (fontSize < 5) continue;

            ctx.save();
            ctx.font          = `700 ${fontSize.toFixed(1)}px 'Cinzel', Georgia, 'Palatino Linotype', serif`;
            ctx.letterSpacing = `${letterGap}px`;
            ctx.strokeStyle   = "rgba(0,0,0,0.50)";
            ctx.lineWidth     = Math.max(1.2, fontSize * 0.18);
            ctx.lineJoin      = "round";
            ctx.shadowColor   = "rgba(0,0,0,0)";
            ctx.shadowBlur    = 0;
            if (p.vertical) {
              ctx.translate(sx, sy);
              ctx.rotate(-Math.PI / 2);
              ctx.strokeText(label, 0, 0);
              ctx.fillStyle = "#f5e8c0";
              ctx.fillText(label, 0, 0);
            } else {
              ctx.strokeText(label, sx, sy);
              ctx.fillStyle = "#f5e8c0";
              ctx.fillText(label, sx, sy);
            }
            ctx.letterSpacing = "0px";
            ctx.restore();
          }
        }

        // Province labels are drawn in the pre-pass (before army tokens) so armies render on top.
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }, [getP2D]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Draw picking canvas (province ID color buffer) ───────────────────────
  const drawPicking = useCallback(() => {
    const canvas = pickCanvasRef.current;
    if (!canvas) return;
    const fc = drawSnapshotRef.current.featureCollection;
    if (!fc) return;

    canvas.width  = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    const idxToProvince: string[] = [""];  // 1-based; index 0 = empty
    const provToIdx = new Map<string, number>();
    fc.features.forEach((f, i) => {
      const pid = f.properties.id;
      const idx = i + 1;
      idxToProvince[idx] = pid;
      provToIdx.set(pid, idx);
      const d = fc.provincePathStrings.get(pid) ?? "";
      if (!d) return;
      const r = idx & 0xFF;
      const g = (idx >> 8) & 0xFF;
      const b = (idx >> 16) & 0xFF;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fill(new Path2D(d));
    });
    pickIdxToProvRef.current = idxToProvince;
    pickProvToIdxRef.current = provToIdx;
  }, []);

  // ── Picking canvas lookup ────────────────────────────────────────────────
  //
  // We use isPointInPath (exact geometric test) instead of reading a colour
  // from the picking canvas.  The colour-buffer approach has two failure modes:
  //   1. Anti-aliasing blends neighbouring province colours at boundaries,
  //      causing the wrong province to be decoded.
  //   2. Tiny provinces can be missed entirely when the rendered pixel happens
  //      to land on an anti-aliased edge with a mixed (incorrect) index.
  //
  // isPointInPath is a pure point-in-polygon test — no rasterisation artefacts.
  // The ProvinceGrid narrows candidates to ≤ ~15 provinces (3×3 cell window)
  // so the loop is O(1) in practice.
  const getProvinceAtScreen = useCallback((screenX: number, screenY: number): { pid: string; iso3: string } | null => {
    const fc = drawSnapshotRef.current.featureCollection;
    if (!fc) return null;
    const wc = screenToWorld(screenX, screenY);
    if (!wc) return null;
    const { worldX, worldY } = wc;
    if (worldX < 0 || worldX > WIDTH || worldY < 0 || worldY > HEIGHT) return null;

    // Gather candidates from the hovered cell + its 8 neighbours to handle
    // float-precision cases where a province's bbox sits on a cell boundary.
    const candidates = provinceGrid.getCandidatesWithNeighbors(worldX, worldY);
    if (candidates.length === 0) return null;

    // Use the picking canvas context for isPointInPath (any 2D context works;
    // the test is purely geometric). Identity transform → world-coord space.
    const pickCtx = pickCanvasRef.current?.getContext("2d");
    if (!pickCtx) return null;
    pickCtx.setTransform(1, 0, 0, 1, 0, 0);

    const hitTest = (pid: string): { pid: string; iso3: string } | null => {
      const d = fc.provincePathStrings.get(pid) ?? "";
      if (!d) return null;
      const path = getP2D(`prov-${pid}`, d);
      if (pickCtx.isPointInPath(path, worldX, worldY)) {
        const iso3 = fc.features.find((f) => f.properties.id === pid)?.properties.adm0_a3 ?? "";
        return { pid, iso3 };
      }
      return null;
    };

    for (const pid of candidates) {
      const hit = hitTest(pid);
      if (hit) return hit;
    }

    // The spatial grid is only an acceleration structure.  Very small islands,
    // dateline-spanning provinces (notably Alaska) and geometries whose bounds
    // land exactly on a cell edge can occasionally be omitted from the 3×3 cell
    // window.  Never interpret that miss as an ocean click: do one exact
    // all-province fallback before the caller is allowed to resolve a sea zone.
    // This path runs only after the fast candidate lookup misses, so normal
    // pointer movement remains O(1).
    // Avoid scanning every province for normal ocean hover.  The full-land
    // path is an exact geometric mask, so only points known to be on land get
    // the defensive all-feature pass below.
    const landMask = fc.fullLandPath
      ? getP2D("full-land-pick", fc.fullLandPath)
      : null;
    if (
      candidates.length < fc.features.length &&
      landMask &&
      pickCtx.isPointInPath(landMask, worldX, worldY)
    ) {
      for (const feature of fc.features) {
        const hit = hitTest(feature.properties.id);
        if (hit) return hit;
      }
    }

    return null;
  }, [provinceGrid, getP2D]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keep the ref current so native event handlers always call the latest version
  getProvinceAtScreenRef.current = getProvinceAtScreen;

  // ── rAF loop for dynamic canvas ──────────────────────────────────────────
  useEffect(() => {
    let rafId: number;
    const loop = () => { drawDynamic(); rafId = requestAnimationFrame(loop); };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [drawDynamic]);

  // ── Terrain image load ───────────────────────────────────────────────────
  useEffect(() => {
    const img = new Image();
    img.src = terrainTextureUrl;
    img.onload = () => { terrainImgRef.current = img; drawBase(); };
    terrainImgRef.current = img;
  }, [drawBase]);

  // ── Redraw base when feature/water data loads ────────────────────────────
  useEffect(() => {
    if (featureCollection) { drawPicking(); drawBase(); }
  }, [featureCollection, drawPicking, drawBase]);

  useEffect(() => {
    if (waterData) drawBase();
  }, [waterData, drawBase]);

  // ── Redraw base when ownership/colors change ─────────────────────────────
  // Uses scheduleDrawBase so simultaneous state changes (e.g. ownership +
  // occupiedProvinces both updating after a peace offer) merge into one frame.
  useEffect(() => {
    scheduleDrawBase();
  }, [countryFillLayer, scheduleDrawBase]);

  // ── Redraw base when sea zone path strings are computed ──────────────────
  useEffect(() => {
    scheduleDrawBase();
  }, [seaZonePathStrings, scheduleDrawBase]);

  // ── Redraw base when the SET of occupied provinces changes ───────────────
  // occupiedProvinces gets a new reference every tick (refreshState spread), but
  // drawBase only needs to redraw when provinces actually become occupied/liberated.
  useEffect(() => {
    const keys = Object.keys(occupiedProvinces ?? {}).sort().join(",");
    if (keys === prevOccKeysRef.current) return;
    prevOccKeysRef.current = keys;
    scheduleDrawBase();
  }, [occupiedProvinces, scheduleDrawBase]);

  // Battle overlay removed — BattlePanel (position:fixed) handles this as a screen-space HUD.

  // ── CSS liberation overlay: recompute when province set OR transform changes ──
  // We track both so that panning/zooming moves the icon to the correct position
  // even when the set of liberated provinces hasn't changed.
  const prevLibKeyRef = useRef("");
  useEffect(() => {
    const pids = Object.keys(liberationTimers ?? {}).sort().join(",");
    const { x: d3X, y: d3Y, k: d3K } = d3TransformRef.current;
    // Include transform snapshot in key so we recalculate whenever map pans/zooms.
    const key = `${pids}|${d3X.toFixed(1)},${d3Y.toFixed(1)},${d3K.toFixed(3)}`;
    if (key === prevLibKeyRef.current) return; // nothing changed — skip re-render
    prevLibKeyRef.current = key;
    if (!pids) { setLiberationPositions([]); return; }
    const { cssScale, letterboxX, letterboxY } = getViewInfo();
    const tokenLiftPx = 32 * cssScale;
    setLiberationPositions(Object.entries(liberationTimers ?? {}).flatMap(([pid, t]) => {
      const c = provinceCentroidMap.get(pid);
      if (!c) return [];
      const rawCsx = d3X + letterboxX + c.x * d3K * cssScale;
      const { containerW } = getViewInfo();
      const csx = wrapCssX(rawCsx, WIDTH * d3K * cssScale, containerW);
      return [{ id: pid, progress: t.progress, x: csx, y: d3Y + letterboxY + c.y * d3K * cssScale - tokenLiftPx }];
    }));
  }, [liberationTimers, transform, provinceCentroidMap]);

  // ── Initial draw after mount ─────────────────────────────────────────────
  // d3-zoom calls drawBase imperatively (via rAF) on every zoom/pan event,
  // so this effect only needs to run once to draw the initial frame.
  // Keeping `transform` here caused drawBase to fire TWICE per throttled
  // frame: once from the d3-zoom rAF and once from this effect after
  // setTransform triggered a React re-render.
  useEffect(() => {
    drawBase();
  }, [drawBase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── ResizeObserver ───────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const obs = new ResizeObserver(() => { resizeCanvases(); drawBase(); });
    obs.observe(container);
    return () => obs.disconnect();
  }, [resizeCanvases, drawBase]);

  // ── d3-zoom setup ────────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const el = select(container);

    let rafId: number | null = null;
    let latest = { x: 0, y: 0, k: 1 };
    let lastCommit = 0;

    const zb: ZoomBehavior<HTMLDivElement, unknown> = zoom<HTMLDivElement, unknown>()
      .scaleExtent([MIN_WORLD_ZOOM, 600])
      // World wrap: x is unbounded (horizontal infinite scroll). Keep the
      // vertically covering map inside the viewport so dragging can never
      // expose the background above or below it.
      .translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]])
      .constrain((nextTransform) => {
        const rect = container.getBoundingClientRect();
        const cssScale = Math.max(rect.width / WIDTH, rect.height / HEIGHT);
        const mapHeight = HEIGHT * cssScale * nextTransform.k;
        const letterboxY = (rect.height - HEIGHT * cssScale) / 2;
        const minY = rect.height - mapHeight - letterboxY;
        const maxY = -letterboxY;
        const y = Math.min(maxY, Math.max(minY, nextTransform.y));
        return zoomIdentity.translate(nextTransform.x, y).scale(nextTransform.k);
      })
      .filter((event: Event) => {
        if (qHeldRef.current) return false;
        return !(event as MouseEvent).ctrlKey && !(event as MouseEvent).button;
      })
      .on("zoom", (event) => {
        // Only skip expensive work when the zoom LEVEL is actually changing.
        // Pure pan (k unchanged) keeps borders visible; only wheel/pinch zoom triggers the skip.
        const kk = event.transform.k;
        if (kk !== d3TransformRef.current.k) {
          isGesturingRef.current = true;
          if (gestureTimeoutRef.current !== null) clearTimeout(gestureTimeoutRef.current);
          gestureTimeoutRef.current = setTimeout(() => {
            gestureTimeoutRef.current = null;
            isGesturingRef.current = false;
            drawBase(); // full-quality settle redraw after zoom gesture
          }, 150);
        }

        const rect = container.getBoundingClientRect();
        const s    = viewBoxScale(rect);
        const tx   = event.transform.x * s;
        const ty   = event.transform.y * s;
        // Keep d3-zoom's camera unbounded. The renderer wraps the visible
        // world copies and caps them at two, so dragging can continue across
        // the date line without ever producing a third map.
        d3TransformRef.current = { x: event.transform.x, y: event.transform.y, k: kk };
        latest = { x: event.transform.x * s, y: ty, k: kk };
        // Throttle drawBase to one rAF per zoom burst — prevents pan stutter on
        // slow devices where drawBase (country fills + borders) is expensive.
        if (rafId == null) {
          rafId = requestAnimationFrame((now) => {
            rafId = null;
            drawBase();
            const budget = frameBudgetRef.current;
            if (budget <= 0 || now - lastCommit >= budget) {
              lastCommit = now;
              setTransform(latest);
            }
          });
        }
      });

    el.call(zb);
    el.call(zb.transform, zoomIdentity);
    zoomRef.current = zb as unknown as ZoomBehavior<HTMLDivElement, unknown>;

    // ── Stuck-drag guard ─────────────────────────────────────────────────────
    // If the user releases the mouse outside the window (or focus switches to
    // another element), the browser never delivers the `mouseup` to d3-zoom and
    // the map keeps panning on every mousemove even without holding a button.
    //
    // Fix: track the real pointerId from pointerdown so the synthetic pointerup
    // carries the same ID that d3-zoom is watching. Without matching IDs,
    // d3-zoom ignores the synthetic event and the drag stays stuck.
    let activePointerId = 0;
    const onContainerPointerDown = (e: PointerEvent) => { activePointerId = e.pointerId; };
    container.addEventListener("pointerdown", onContainerPointerDown);

    const onGlobalMouseMove = (e: MouseEvent) => {
      if (e.buttons === 0) {
        // No button is held — if d3-zoom is mid-drag, release it with the
        // correct pointerId so d3-zoom's internal handler recognises the event.
        container.dispatchEvent(new PointerEvent("pointerup", {
          bubbles: true, cancelable: true,
          clientX: e.clientX, clientY: e.clientY,
          button: 0, buttons: 0,
          pointerId: activePointerId,
        }));
        container.dispatchEvent(new PointerEvent("pointercancel", {
          bubbles: true, cancelable: true,
          clientX: e.clientX, clientY: e.clientY,
          pointerId: activePointerId,
        }));
        container.dispatchEvent(new MouseEvent("mouseup", {
          bubbles: true, cancelable: true,
          clientX: e.clientX, clientY: e.clientY,
          button: 0, buttons: 0,
        }));
      }
    };
    window.addEventListener("mousemove", onGlobalMouseMove, { passive: true });

    return () => {
      el.on(".zoom", null);
      zoomRef.current = null;
      if (rafId != null) cancelAnimationFrame(rafId);
      if (gestureTimeoutRef.current !== null) clearTimeout(gestureTimeoutRef.current);
      container.removeEventListener("pointerdown", onContainerPointerDown);
      window.removeEventListener("mousemove", onGlobalMouseMove);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Q key tracking ───────────────────────────────────────────────────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key.toLowerCase() !== "q" || qHeldRef.current) return; qHeldRef.current = true; setQHeld(true); };
    const onKeyUp   = (e: KeyboardEvent) => { if (e.key.toLowerCase() !== "q") return; qHeldRef.current = false; setQHeld(false); qHoverLastPidRef.current = null; };
    const onBlur    = () => { qHeldRef.current = false; setQHeld(false); qHoverLastPidRef.current = null; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // ── Q + box-select drag ──────────────────────────────────────────────────
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;

    // Convert the screen-space selection box to world coords and collect every
    // province whose centroid falls inside it. This is 100% accurate at any
    // zoom level — no grid sampling, no missed small provinces.
    const collectProvincesInBox = (minSX: number, maxSX: number, minSY: number, maxSY: number): string[] => {
      const fc = drawSnapshotRef.current.featureCollection;
      if (!fc) return [];
      const containerRect = containerRef.current?.getBoundingClientRect();
      if (!containerRect) return [];
      const { x: d3X, y: d3Y, k: d3K } = d3TransformRef.current;
      const cW = containerRect.width; const cH = containerRect.height;
      const cssScale = Math.max(cW / WIDTH, cH / HEIGHT);
      const lbX = (cW - WIDTH  * cssScale) / 2;
      const lbY = (cH - HEIGHT * cssScale) / 2;
      const toWorld = (sx: number, sy: number) => ({
        wx: (sx - containerRect.left - d3X - lbX) / (d3K * cssScale),
        wy: (sy - containerRect.top  - d3Y - lbY) / (d3K * cssScale),
      });
      const a = toWorld(minSX, minSY); const b = toWorld(maxSX, maxSY);
      const wxMin = Math.min(a.wx, b.wx); const wxMax = Math.max(a.wx, b.wx);
      const wyMin = Math.min(a.wy, b.wy); const wyMax = Math.max(a.wy, b.wy);
      const centMap = provinceCentroidMapRef.current;
      const result: string[] = [];
      for (const f of fc.features) {
        const pid = f.properties.id as string;
        const c = centMap.get(pid);
        if (!c) continue;
        // World wrap: match centroids on any world copy
        if (xInWrappedRange(c.x, wxMin, wxMax) && c.y >= wyMin && c.y <= wyMax) result.push(pid);
      }
      return result;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!qHeldRef.current) return;
      if (e.button === 0) {
        e.preventDefault(); e.stopPropagation();
        dragStartRef.current = { x: e.clientX, y: e.clientY };
        setSelectionBox({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY });
      } else if (e.button === 2 && buildingModeActiveRef.current) {
        // Q + right-click drag → deselect box
        e.preventDefault(); e.stopPropagation();
        deselDragStartRef.current = { x: e.clientX, y: e.clientY };
        setSelectionBox({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, desel: true });
      }
    };
    const onMouseMove = (e: MouseEvent) => {
      if (dragStartRef.current) {
        setSelectionBox({ x0: dragStartRef.current.x, y0: dragStartRef.current.y, x1: e.clientX, y1: e.clientY });
      } else if (deselDragStartRef.current) {
        setSelectionBox({ x0: deselDragStartRef.current.x, y0: deselDragStartRef.current.y, x1: e.clientX, y1: e.clientY, desel: true });
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      // Suppress context menu when Q+right-click drag is/was in progress in building mode
      if (qHeldRef.current && buildingModeActiveRef.current) e.preventDefault();
    };
    const onMouseUp = (e: MouseEvent) => {
      // ── Right-click deselect drag (building mode) ───────────────────────
      if (e.button === 2 && deselDragStartRef.current) {
        const start = deselDragStartRef.current;
        deselDragStartRef.current = null;
        setSelectionBox(null);
        const minX = Math.min(start.x, e.clientX); const maxX = Math.max(start.x, e.clientX);
        const minY = Math.min(start.y, e.clientY); const maxY = Math.max(start.y, e.clientY);
        if (maxX - minX >= 4 || maxY - minY >= 4) {
          const pids = collectProvincesInBox(minX, maxX, minY, maxY);
          if (pids.length > 0) onProvincesDeselectRef.current?.(pids);
        }
        return;
      }

      // ── Left-click select drag ───────────────────────────────────────────
      const start = dragStartRef.current;
      if (!start) return;
      dragStartRef.current = null;
      setSelectionBox(null);
      const minX = Math.min(start.x, e.clientX); const maxX = Math.max(start.x, e.clientX);
      const minY = Math.min(start.y, e.clientY); const maxY = Math.max(start.y, e.clientY);
      if (maxX - minX < 4 && maxY - minY < 4) return;

      if (buildingModeActiveRef.current) {
        // ── Building mode: collect provinces in the box ─────────────────────
        const snap = drawSnapshotRef.current;
        const pids = collectProvincesInBox(minX, maxX, minY, maxY);
        for (const pid of pids) {
          const liveOwner = snap.provinces?.[pid]?.ownerCountryIso3;
          const ownerIso3 = liveOwner
            ?? snap.featureCollection?.features.find((f) => f.properties.id === pid)?.properties.adm0_a3
            ?? "";
          onProvinceClickRef.current?.(pid, ownerIso3);
        }
        return;
      }

      // ── Normal mode: collect armies in the box ──────────────────────────
      const ownIso3 = drawSnapshotRef.current.featureCollection
        ? (playerCountryIso3 ?? highlightCountryIso3 ?? null)
        : null;
      const hits: string[] = [];
      const containerRect = containerRef.current?.getBoundingClientRect();
      if (!containerRect) return;
      // World wrap: compare against the token copy nearest the box center.
      const bsPeriod = WIDTH * d3TransformRef.current.k * Math.max(containerRect.width / WIDTH, containerRect.height / HEIGHT);
      const boxCx = (minX + maxX) / 2;
      for (const [armyId, bounds] of armyHitBoundsRef.current) {
        const army = armyRenderDataRef.current.find((a) => a.army.id === armyId);
        if (!army || army.army.countryIso3 !== ownIso3) continue;
        const rawScreenCx = containerRect.left + bounds.csx;
        const screenCx = boxCx + (rawScreenCx - boxCx) - Math.round((rawScreenCx - boxCx) / bsPeriod) * bsPeriod;
        const screenCy = containerRect.top  + bounds.csy;
        const overlaps = (screenCx + bounds.hw) >= minX && (screenCx - bounds.hw) <= maxX &&
                         (screenCy + bounds.hh) >= minY && (screenCy - bounds.hh) <= maxY;
        if (overlaps) hits.push(armyId);
      }
      if (hits.length > 0) onArmyBoxSelect?.(hits);
    };

    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [onArmyBoxSelect, playerCountryIso3, highlightCountryIso3]);

  // ── Center on player country once features are loaded ────────────────────
  useEffect(() => {
    if (!featureCollection || !centerOnIso3 || !containerRef.current || !zoomRef.current) return;
    if (centredRef.current) return;
    centredRef.current = true;

    const svgCentroids: Array<{ x: number; y: number; area: number }> = [];
    for (const f of featureCollection.features) {
      const pid = f.properties.id;
      const effectivePid = resolveChain(featureCollection.mergeMap, pid);
      const ownerIso = ownership?.[effectivePid] ?? f.properties.adm0_a3;
      if (ownerIso !== centerOnIso3 && f.properties.adm0_a3 !== centerOnIso3) continue;
      const c = pathGen.centroid(f.geometry as GeoPermissibleObjects);
      if (Number.isNaN(c[0])) continue;
      const area = pathGen.area(f.geometry as GeoPermissibleObjects);
      svgCentroids.push({ x: c[0], y: c[1], area });
    }
    if (svgCentroids.length === 0) return;

    // World wrap: dateline-spanning countries (e.g. Russia, USA w/ Alaska, Fiji)
    // have centroids near both x≈0 and x≈WIDTH. If the raw span exceeds half the
    // world, shift the left-half centroids one world east so the country is
    // contiguous before computing center/span. Camera x is unbounded, so a
    // cx > WIDTH is a valid zoom target.
    {
      const rawXs = svgCentroids.map((p) => p.x);
      if (Math.max(...rawXs) - Math.min(...rawXs) > WIDTH / 2) {
        for (const p of svgCentroids) if (p.x < WIDTH / 2) p.x += WIDTH;
      }
    }

    const totalArea = svgCentroids.reduce((s, p) => s + p.area, 0) || 1;
    const cx = svgCentroids.reduce((s, p) => s + p.x * p.area, 0) / totalArea;
    const cy = svgCentroids.reduce((s, p) => s + p.y * p.area, 0) / totalArea;

    const xs = svgCentroids.map((p) => p.x); const ys = svgCentroids.map((p) => p.y);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);
    const span = Math.max(spanX * (HEIGHT / WIDTH), spanY, 20);
    const targetK = Math.min(Math.max(WIDTH * 0.40 / (span + 90), 2.5), 12);

    const rect = containerRef.current.getBoundingClientRect();
    const s = viewBoxScale(rect);
    const tx = WIDTH  / 2 - cx * targetK;
    const ty = HEIGHT / 2 - cy * targetK;
    const txScreen = tx / s; const tyScreen = ty / s;

    const zb = zoomRef.current;
    (zb as unknown as ZoomBehavior<HTMLDivElement, unknown>).translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]]);
    select(containerRef.current).call(
      (zb as unknown as ZoomBehavior<HTMLDivElement, unknown>).transform,
      zoomIdentity.translate(txScreen, tyScreen).scale(targetK),
    );
    requestAnimationFrame(() => {
      (zb as unknown as ZoomBehavior<HTMLDivElement, unknown>).translateExtent([[-Infinity, 0], [Infinity, HEIGHT]]);
    });
  }, [featureCollection, centerOnIso3, pathGen, ownership]);

  // Focus a specific province selected from the "Eyaletler" panel. This is
  // deliberately separate from the one-time country centering above so every
  // list click moves the camera without resetting the rest of the map.
  useEffect(() => {
    if (!featureCollection || !focusProvinceId || !containerRef.current || !zoomRef.current) return;

    const feature = featureCollection.features.find((f) => {
      const id = f.properties.id;
      return id === focusProvinceId || resolveChain(featureCollection.mergeMap, id) === focusProvinceId;
    });
    if (!feature) return;

    const bounds = pathGen.bounds(feature.geometry as GeoPermissibleObjects);
    const [[x0, y0], [x1, y1]] = bounds;
    if (![x0, y0, x1, y1].every(Number.isFinite)) return;

    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const spanX = Math.max(x1 - x0, 20);
    const spanY = Math.max(y1 - y0, 20);
    // Ensure province borders are visible while keeping very small islands
    // from becoming an unusably extreme close-up.
    const fitK = Math.min(
      WIDTH * 0.70 / (spanX + 24),
      HEIGHT * 0.70 / (spanY + 24),
    );
    const targetK = Math.min(Math.max(fitK, SOLID_ZOOM + 2), 45);

    const rect = containerRef.current.getBoundingClientRect();
    const s = viewBoxScale(rect);
    const tx = WIDTH / 2 - cx * targetK;
    const ty = HEIGHT / 2 - cy * targetK;
    const zb = zoomRef.current as unknown as ZoomBehavior<HTMLDivElement, unknown>;
    zb.translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]]);
    select(containerRef.current).call(
      zb.transform,
      zoomIdentity.translate(tx / s, ty / s).scale(targetK),
    );
    requestAnimationFrame(() => {
      zb.translateExtent([[-Infinity, 0], [Infinity, HEIGHT]]);
    });
  }, [featureCollection, focusProvinceId, pathGen]);

  // ── Mouse move: O(1) province hover via picking canvas ───────────────────
  // Guard: only call setHoveredPid when the hovered province actually changes.
  // Without this guard, every mouse movement (60-120 Hz) triggers a React
  // re-render of the entire GameMap component — all useMemos and child renders —
  // even when the mouse stays inside the same province for seconds.
  const lastHoverRef = useRef<string | null>(null);
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragStartRef.current) return; // box-select in progress
    const hit = getProvinceAtScreen(e.clientX, e.clientY);
    const pid = hit?.pid ?? null;
    if (pid === lastHoverRef.current) return; // same province — skip React re-render
    lastHoverRef.current = pid;
    setHoveredPid(pid);
    // Q+building province hover-select is handled entirely by the native mousemove listener
    // in the box-select useEffect (uses refs, no stale closure issues).
  }, [getProvinceAtScreen]);

  const handleMouseLeave = useCallback(() => {
    setHoveredPid(null);
  }, []);

  // ── Click: army first, then province ─────────────────────────────────────
  const handleClick = useCallback((e: React.MouseEvent) => {
    // In building mode, Q+click should still register as a province select (not swallowed by box-select guard).
    if (qHeldRef.current && !buildingModeActive) return; // box-select consumed by mouseup handler
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return;

    // Check army hit bounds first
    if (onArmyClick) {
      // World wrap: measure x distance to the nearest world copy of the token.
      const period = WIDTH * d3TransformRef.current.k * Math.max(containerRect.width / WIDTH, containerRect.height / HEIGHT);
      for (const [armyId, bounds] of armyHitBoundsRef.current) {
        const screenCx = containerRect.left + bounds.csx;
        const screenCy = containerRect.top  + bounds.csy;
        const dx = e.clientX - screenCx;
        const wrappedDx = dx - Math.round(dx / period) * period;
        if (Math.abs(wrappedDx) <= bounds.hw && Math.abs(e.clientY - screenCy) <= bounds.hh) {
          const army = armyRenderDataRef.current.find((a) => a.army.id === armyId);
          if (army) { onArmyClick(armyId, army.army.countryIso3, e.clientX, e.clientY); return; }
        }
      }
    }

    // Province click
    if (onProvinceClick) {
      const hit = getProvinceAtScreen(e.clientX, e.clientY);
      if (hit) {
        const snap = drawSnapshotRef.current;
        // Use the LIVE province owner from game state — NOT the static GeoJSON property.
        // Static adm0_a3 never changes (it's the pre-game original owner), so clicking a
        // conquered province would pass the wrong ISO3 and break attack / select logic.
        const liveOwner = snap.provinces?.[hit.pid]?.ownerCountryIso3;
        const ownerIso3 = liveOwner ?? snap.featureCollection?.features.find((f) => f.properties.id === hit.pid)?.properties.adm0_a3 ?? hit.iso3;
        onProvinceClick(hit.pid, ownerIso3);
      } else {
        // No land province hit — the click is on open ocean.
        // Use polygon containment first for accurate zone identification,
        // fall back to nearest centroid if click lands in a gap between zones.
        const wc = screenToWorld(e.clientX, e.clientY);
        if (wc) {
          let hitId: string | null = null;
          // 1) Polygon containment — smallest zones first so specific zones
          //    win over large overlapping ones (e.g. Gulf of Lion vs Balear).
          for (const sz of seaZonesSortedByArea) {
            if (!sz.polygon || sz.polygon.length < 3) continue;
            const worldPts: [number, number][] = [];
            let valid = true;
            for (const lnlt of sz.polygon) {
              const pt = projection(lnlt as [number, number]);
              if (!pt || Number.isNaN(pt[0])) { valid = false; break; }
              worldPts.push([pt[0], pt[1]]);
            }
            if (valid && pointInSeaPolygon(wc.worldX, wc.worldY, worldPts)) {
              hitId = sz.id;
              break;
            }
          }
          // 2) Nearest centroid fallback
          if (!hitId) {
            let closestDist = Infinity;
            for (const sz of SEA_ZONES) {
              const pos = provinceCentroidMapRef.current.get(sz.id);
              if (!pos) continue;
              const d = Math.hypot(pos.x - wc.worldX, pos.y - wc.worldY);
              if (d < closestDist) { closestDist = d; hitId = sz.id; }
            }
          }
          if (hitId) {
            const sz = SEA_ZONES_BY_ID.get(hitId);
            const centerLonLat = sz ? [sz.center[0], sz.center[1]] as [number, number] : undefined;
            onProvinceClick(hitId, "", centerLonLat);
          }
        }
      }
    }
  }, [onArmyClick, onProvinceClick, getProvinceAtScreen, buildingModeActive, projection]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Context menu ─────────────────────────────────────────────────────────
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return;

    // Check army hit bounds first
    // World wrap: measure x distance to the nearest world copy of the token.
    const cmPeriod = WIDTH * d3TransformRef.current.k * Math.max(containerRect.width / WIDTH, containerRect.height / HEIGHT);
    for (const [armyId, bounds] of armyHitBoundsRef.current) {
      const screenCx = containerRect.left + bounds.csx;
      const screenCy = containerRect.top  + bounds.csy;
      const cmDx = e.clientX - screenCx;
      const cmWrappedDx = cmDx - Math.round(cmDx / cmPeriod) * cmPeriod;
      if (Math.abs(cmWrappedDx) <= bounds.hw && Math.abs(e.clientY - screenCy) <= bounds.hh) {
        const army = armyRenderDataRef.current.find((a) => a.army.id === armyId);
        if (!army) continue;

        const snap = drawSnapshotRef.current;
        const ownArmy = snap.selectedArmyId || (snap.selectedArmyIds?.length ?? 0) > 0;
        const isEnemy = army.army.countryIso3 !== snap.playerCountryIso3;

        // If the player has an army selected and right-clicks an ENEMY army →
        // treat it as "move/attack to that province" (don't open army popup).
        if (ownArmy && isEnemy && onProvinceContextMenu) {
          onProvinceContextMenu(army.army.provinceId, army.army.countryIso3, e.clientX, e.clientY);
          return;
        }

        // Otherwise open the army info popup as usual.
        if (onArmyContextMenu) {
          onArmyContextMenu(armyId, army.army.countryIso3, e.clientX, e.clientY);
          return;
        }
      }
    }

    if (onProvinceContextMenu) {
      const hit = getProvinceAtScreen(e.clientX, e.clientY);
      if (hit) {
        const snap = drawSnapshotRef.current;
        const liveOwner = snap.provinces?.[hit.pid]?.ownerCountryIso3;
        const featIso3 = liveOwner ?? snap.featureCollection?.features.find((f) => f.properties.id === hit.pid)?.properties.adm0_a3 ?? hit.iso3;
        onProvinceContextMenu(hit.pid, featIso3, e.clientX, e.clientY);
      } else {
        // Ocean click — polygon containment first, nearest centroid fallback.
        const wc = screenToWorld(e.clientX, e.clientY);
        if (wc) {
          let hitId: string | null = null;
          // Smallest zones first so specific zones win over large overlapping ones.
          for (const sz of seaZonesSortedByArea) {
            if (!sz.polygon || sz.polygon.length < 3) continue;
            const worldPts: [number, number][] = [];
            let valid = true;
            for (const lnlt of sz.polygon) {
              const pt = projection(lnlt as [number, number]);
              if (!pt || Number.isNaN(pt[0])) { valid = false; break; }
              worldPts.push([pt[0], pt[1]]);
            }
            if (valid && pointInSeaPolygon(wc.worldX, wc.worldY, worldPts)) {
              hitId = sz.id;
              break;
            }
          }
          if (!hitId) {
            let closestDist = Infinity;
            for (const sz of SEA_ZONES) {
              const pos = provinceCentroidMapRef.current.get(sz.id);
              if (!pos) continue;
              const d = Math.hypot(pos.x - wc.worldX, pos.y - wc.worldY);
              if (d < closestDist) { closestDist = d; hitId = sz.id; }
            }
          }
          if (hitId) {
            const sz = SEA_ZONES_BY_ID.get(hitId);
            const centerLonLat = sz ? [sz.center[0], sz.center[1]] as [number, number] : undefined;
            onProvinceContextMenu(hitId, "", e.clientX, e.clientY, centerLonLat);
          }
        }
      }
    }
  }, [onArmyContextMenu, onProvinceContextMenu, getProvinceAtScreen]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {qHeld && (
        <div style={{
          position: "fixed", top: 10, left: "50%", transform: "translateX(-50%)",
          zIndex: 210, pointerEvents: "none",
          background: "rgba(10,10,16,0.85)", border: "1px solid rgba(212,168,67,0.55)",
          color: "#f2e0a8", fontSize: 12, fontFamily: "'Courier New', Courier, monospace",
          padding: "4px 10px", borderRadius: 6, letterSpacing: "0.02em",
        }}>
          {buildingModeActive ? "İl seçmek için sürükleyin" : "Ordu seçmek için sürükleyin"}
        </div>
      )}

      {selectionBox && (
        <div style={{
          position: "fixed", zIndex: 205, pointerEvents: "none",
          left: Math.min(selectionBox.x0, selectionBox.x1),
          top:  Math.min(selectionBox.y0, selectionBox.y1),
          width:  Math.abs(selectionBox.x1 - selectionBox.x0),
          height: Math.abs(selectionBox.y1 - selectionBox.y0),
          border: selectionBox.desel ? "1.5px solid rgba(230,80,80,0.90)" : "1.5px solid rgba(255,255,255,0.85)",
          background: selectionBox.desel ? "rgba(200,50,50,0.15)" : "rgba(212,168,67,0.15)",
        }} />
      )}

      {/* Container div — d3-zoom attaches here */}
      <div
        ref={containerRef}
        className={className}
        style={{
          // Fill the nearest positioned ancestor via absolute inset, rather than
          // width/height: 100% — percentage heights don't reliably resolve when
          // the parent's own height comes from a flex-grow (flex-1) chain, which
          // left this container (and therefore the canvas) at 0 height with
          // nothing drawn, i.e. a black map. Absolute inset-fill is robust
          // regardless of how the ancestor's height was established, and every
          // caller already wraps this component in a `position: relative` box.
          position: "absolute", inset: 0, overflow: "hidden",
          cursor: qHeld ? "crosshair" : onProvinceClick ? "pointer" : "default",
        }}
        aria-label="Dünya haritası"
        role="img"
      >
        {/* Base canvas: static map layers */}
        <canvas
          ref={baseCanvasRef}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
          onContextMenu={handleContextMenu}
        />

        {/* Dynamic canvas: hover, armies, labels — no pointer events */}
        <canvas
          ref={dynCanvasRef}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }}
        />

        {/* Picking canvas: hidden color-ID buffer in world coordinates */}
        <canvas
          ref={pickCanvasRef}
          style={{ display: "none" }}
          width={WIDTH}
          height={HEIGHT}
        />

        {/* Battle overlay moved to BattlePanel (screen-fixed HUD) */}

        {/* CSS liberation overlay — pulsing shield icon for owner armies
            reclaiming an occupied province. */}
        {liberationPositions.map(({ id, x, y }) => (
          <div
            key={id}
            className="liberation-icon"
            style={{ left: x, top: y }}
          >
            🛡
          </div>
        ))}
      </div>
    </>
  );
}
