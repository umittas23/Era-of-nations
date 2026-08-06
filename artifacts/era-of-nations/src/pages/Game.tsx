import { useMemo, useCallback, useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { GameMapTickDriver } from "@/components/GameMapTickDriver";
import { GameHeader } from "@/components/GameHeader";
import { CountryGamePanel } from "@/components/CountryGamePanel";
import type { MilitaryActions } from "@/components/MilitaryTab";
import type { BuildingActions } from "@/components/BuildingsTab";
import type { BuildRequestCategory } from "@/components/BuildingsTab";
import { BuildingModeHUD } from "@/components/BuildingModeHUD";
import { ProvinceInfoPopup, type ProvinceInfo } from "@/components/ProvinceInfoPopup";
import { ArmyActionPopup } from "@/components/ArmyActionPopup";
import { PeaceTableModal } from "@/components/PeaceTableModal";
import {
  ForeignCountryPanel,
  type ForeignCountryPanelState,
  type DiplomacyAction,
} from "@/components/ForeignCountryPanel";
import { ForeignFactoryModal } from "@/components/ForeignFactoryModal";
import { ProvinceBuildPanel, type ProvinceBuildActions } from "@/components/ProvinceBuildPanel";
import { TradeModal } from "@/components/TradeModal";
import { MilitaryMarketModal } from "@/components/MilitaryMarketModal";
import { MilitaryInventoryModal } from "@/components/MilitaryInventoryModal";
import { NavalPanel } from "@/components/NavalPanel";
import { useSinglePlayerStore, spLastTickAtRef, spArmiesRef, spDeparturesRef, type SaveSlot } from "@/lib/singlePlayerStore";
import { BattlePanel } from "@/components/BattlePanel";
import { computeCountryStats } from "@/lib/countryStats";
import {
  PROVINCES_BY_ID,
  OIL_PROVINCES,
  OIL_WELL_BASE_COST,
  armyHeadcount,
  FACTORY_DEFS,
  ECONOMY_BUILDING_DEFS,
  RESEARCH_BUILDING_DEFS,
  economyBuildingCostForLevel,
  researchBuildingCostForLevel,
  factoryCostForLevel,
  countryEconomySnapshot,
  MISSILE_DEFS,
  arsenalCostForLevel,
  portCostForLevel,
  getCoastalSeaZones,
  isPortAllowedProvince,
  type FactoryType,
  type EconomyBuildingType,
  type ResearchBuildingType,
  type MissileTypeId,
} from "@workspace/game-engine";
import { useToast } from "@/hooks/use-toast";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { COUNTRY_LEADERS } from "@/lib/countryLeaders";
import { COUNTRY_CAPITALS } from "@/lib/countryCapitals";
import { COUNTRY_GOVERNMENTS } from "@/lib/countryGovernments";
import { useLanguage } from "@/lib/i18n";
import { playSound } from "@/lib/soundEngine";

const DAYS_PER_MONTH = [31,28,31,30,31,30,31,31,30,31,30,31];
const GAME_START_YEAR = 2026;
const GAME_START_DOW = 4;

function isLeapYear(y: number) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

function formatGameDate(dayOffset: number, months: string[], daysOfWeek: string[]): { dateStr: string; dowStr: string } {
  let year = GAME_START_YEAR;
  let days = Math.max(0, Math.floor(dayOffset));
  const dow = daysOfWeek[(GAME_START_DOW + days) % 7]!;
  while (true) {
    const diy = isLeapYear(year) ? 366 : 365;
    if (days < diy) break;
    days -= diy; year++;
  }
  const dpm = [...DAYS_PER_MONTH];
  if (isLeapYear(year)) dpm[1] = 29;
  let month = 0;
  while (month < 11 && days >= dpm[month]) { days -= dpm[month]; month++; }
  return { dateStr: `${days + 1} ${months[month]} ${year}`, dowStr: dow };
}

const ACTION_DELTA: Record<DiplomacyAction, number> = {
  attack: -100, alliance: +20, break_alliance: -15, call_ally: 0,
  non_aggression: +10, improve: +15, insult: -20, border_pass: +5, ultimatum: -10,
  peace_offer: 0, trade: 0, foreign_factory: 0,
};

const DRIFT_RATE = 1;

export default function Game() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { t } = useLanguage();

  const state                    = useSinglePlayerStore((s) => s.state);
  const playerCountryIso3        = useSinglePlayerStore((s) => s.playerCountryIso3);
  const selectedSourceProvinceId = useSinglePlayerStore((s) => s.selectedSourceProvinceId);
  const selectedArmyId           = useSinglePlayerStore((s) => s.selectedArmyId);
  const selectedArmyIds          = useSinglePlayerStore((s) => s.selectedArmyIds);
  const setSelectedArmyIds       = useSinglePlayerStore((s) => s.setSelectedArmyIds);
  const selectSource             = useSinglePlayerStore((s) => s.selectSource);
  const selectArmy               = useSinglePlayerStore((s) => s.selectArmy);
  const attack                   = useSinglePlayerStore((s) => s.attack);
  const declareWarOn             = useSinglePlayerStore((s) => s.declareWarOn);
  const grantBorderPassTo        = useSinglePlayerStore((s) => s.grantBorderPassTo);
  const requestBorderPassFrom    = useSinglePlayerStore((s) => s.requestBorderPassFrom);
  const clearSelection           = useSinglePlayerStore((s) => s.clearSelection);
  const setSpeedFn               = useSinglePlayerStore((s) => s.setSpeed);
  const togglePaused             = useSinglePlayerStore((s) => s.togglePaused);
  const gameDayOffset            = useSinglePlayerStore((s) => s.gameDayOffset);
  const tickDurationMs           = useSinglePlayerStore((s) => s.tickDurationMs);
  const saveFn                   = useSinglePlayerStore((s) => s.save);
  const loadFromSlot             = useSinglePlayerStore((s) => s.loadFromSlot);
  const deleteSave               = useSinglePlayerStore((s) => s.deleteSave);
  const playerColor              = useSinglePlayerStore((s) => s.playerColor);
  const setPlayerColor           = useSinglePlayerStore((s) => s.setPlayerColor);
  const renameCountry            = useSinglePlayerStore((s) => s.renameCountry);
  const setCountryFlagOverride   = useSinglePlayerStore((s) => s.setCountryFlagOverride);
  const moveArmyOrder            = useSinglePlayerStore((s) => s.moveArmyOrder);
  const holdArmyOrder            = useSinglePlayerStore((s) => s.holdArmyOrder);
  const splitArmyAction          = useSinglePlayerStore((s) => s.splitArmyAction);
  const mergeArmiesAction        = useSinglePlayerStore((s) => s.mergeArmiesAction);
  const unloadArmyAction         = useSinglePlayerStore((s) => s.unloadArmyAction);
  const retreatArmyOrder         = useSinglePlayerStore((s) => s.retreatArmyOrder);
  const attackArmyOrder          = useSinglePlayerStore((s) => s.attackArmyOrder);
  const submitPeaceOffer         = useSinglePlayerStore((s) => s.submitPeaceOffer);
  const recruit                  = useSinglePlayerStore((s) => s.recruit);
  const buildFactory              = useSinglePlayerStore((s) => s.buildFactory);
  const buildEconomyBuilding     = useSinglePlayerStore((s) => s.buildEconomyBuilding);
  const buildResearchBuilding    = useSinglePlayerStore((s) => s.buildResearchBuilding);
  const recruitNewCommander      = useSinglePlayerStore((s) => s.recruitNewCommander);
  const assignCommanderToArmy    = useSinglePlayerStore((s) => s.assignCommanderToArmy);
  const setFormationAction       = useSinglePlayerStore((s) => s.setFormationAction);
  const buildOilWellAction       = useSinglePlayerStore((s) => s.buildOilWellAction);
  const tradeOilAction                  = useSinglePlayerStore((s) => s.tradeOilAction);
  const proposeTradeOfferAction         = useSinglePlayerStore((s) => s.proposeTradeOfferAction);
  const acceptTradeOfferAction          = useSinglePlayerStore((s) => s.acceptTradeOfferAction);
  const rejectTradeOfferAction          = useSinglePlayerStore((s) => s.rejectTradeOfferAction);
  const counterTradeOfferAction         = useSinglePlayerStore((s) => s.counterTradeOfferAction);
  const proposeMilitaryTradeOfferAction = useSinglePlayerStore((s) => s.proposeMilitaryTradeOfferAction);
  const counterMilitaryTradeOfferAction = useSinglePlayerStore((s) => s.counterMilitaryTradeOfferAction);
  const launchMissileAction            = useSinglePlayerStore((s) => s.launchMissileAction);
  const buildArsenalAction             = useSinglePlayerStore((s) => s.buildArsenalAction);
  const buildPortAction                = useSinglePlayerStore((s) => s.buildPortAction);
  const enqueueMissileProductionAction = useSinglePlayerStore((s) => s.enqueueMissileProductionAction);
  const cancelMissileProductionAction  = useSinglePlayerStore((s) => s.cancelMissileProductionAction);
  const proposeAlliance                = useSinglePlayerStore((s) => s.proposeAlliance);
  const breakAllianceWith              = useSinglePlayerStore((s) => s.breakAllianceWith);
  const callAllyToWarAction            = useSinglePlayerStore((s) => s.callAllyToWarAction);
  const markNotificationsReadAction    = useSinglePlayerStore((s) => s.markNotificationsReadAction);
  const acceptAllianceOfferAction      = useSinglePlayerStore((s) => s.acceptAllianceOfferAction);
  const rejectAllianceOfferAction      = useSinglePlayerStore((s) => s.rejectAllianceOfferAction);
  const acceptAllyCallAction           = useSinglePlayerStore((s) => s.acceptAllyCallAction);
  const rejectAllyCallAction           = useSinglePlayerStore((s) => s.rejectAllyCallAction);
  const changeGovernmentTypeAction        = useSinglePlayerStore((s) => s.changeGovernmentTypeAction);
  const changeReligionAction              = useSinglePlayerStore((s) => s.changeReligionAction);
  const proposeForeignFactoryAction       = useSinglePlayerStore((s) => s.proposeForeignFactoryAction);
  const acceptForeignFactoryProposalAction = useSinglePlayerStore((s) => s.acceptForeignFactoryProposalAction);
  const rejectForeignFactoryProposalAction = useSinglePlayerStore((s) => s.rejectForeignFactoryProposalAction);
  const acceptMilitaryTradeOfferAction    = useSinglePlayerStore((s) => s.acceptMilitaryTradeOfferAction);
  const rejectMilitaryTradeOfferAction    = useSinglePlayerStore((s) => s.rejectMilitaryTradeOfferAction);

  /* Military actions passed to CountryGamePanel → MilitaryTab. Kept in one
     object (not read directly from the store inside MilitaryTab) so the same
     component tree works unmodified in multiplayer mode. */
  const militaryActions: MilitaryActions = {
    moveArmy: (armyId, targetProvinceId) => {
      const result = moveArmyOrder(armyId, targetProvinceId);
      if (result.ok) playSound("armyMarch");
      return result;
    },
    attackArmy: (armyId, targetProvinceId) => {
      const result = attackArmyOrder(armyId, targetProvinceId);
      if (result.ok) playSound("armyAttack");
      return result;
    },
    recruit: (provinceId, unitType, count) => {
      const result = recruit(provinceId, unitType, count);
      return result;
    },
    setFormation: (armyId, formation) => {
      const result = setFormationAction(armyId, formation);
      return result;
    },
    holdArmy: (armyId) => { holdArmyOrder(armyId); },
    retreatArmy: (armyId, targetProvinceId) => {
      retreatArmyOrder(armyId, targetProvinceId);
      playSound("armyMove");
    },
    recruitCommander: (name) => { recruitNewCommander(name); },
    assignCommander: (commanderId, armyId) => { assignCommanderToArmy(commanderId, armyId); },
  };

  const buildingActions: BuildingActions = {
    buildFactory,
    buildEconomyBuilding,
    buildResearchBuilding,
    buildOilWell: (provinceId) => buildOilWellAction(provinceId),
    buildArsenal: (provinceId) => {
      const r = buildArsenalAction(provinceId);
      if (!r.ok) toast({ title: "Cephanelik İnşası Başarısız", description: r.reason, variant: "destructive" });
      return r;
    },
    buildPort: (provinceId) => {
      const r = buildPortAction(provinceId);
      if (!r.ok) toast({ title: "Liman İnşası Başarısız", description: r.reason, variant: "destructive" });
      return r;
    },
  };

  /* ── Gradual relation system ───────────────────────────────── */
  const [relations, setRelations] = useState<Record<string, number>>({});
  const targetRelationsRef = useRef<Record<string, number>>({});

  // lastTickAtRef is now spLastTickAtRef imported from singlePlayerStore.
  // It is updated synchronously inside the worker onmessage handler — before
  // workerSet() triggers a React commit — so the canvas RAF loop always has the
  // correct interpolation baseline from the very first frame after each tick.
  // The old useEffect([gameDayOffset]) approach set it *after* React committed
  // the new armies prop, creating a window where (frameNow - staleLastTickAt)
  // was already large, making tickProgress≈1 → army snapped to end → then
  // lastTickAt reset → army jumped back. That was the stutter.

  useEffect(() => {
    const id = setInterval(() => {
      setRelations((prev) => {
        const targets = targetRelationsRef.current;
        const next = { ...prev };
        let changed = false;
        for (const iso3 of Object.keys(targets)) {
          const current = next[iso3] ?? 0;
          const target  = targets[iso3] ?? 0;
          if (current === target) continue;
          const step = current < target ? DRIFT_RATE : -DRIFT_RATE;
          next[iso3] = Math.abs(target - current) <= Math.abs(step) ? target : current + step;
          changed = true;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const getRelation = (iso3: string) => relations[iso3] ?? 0;

  /* ── Derived map state ─────────────────────────────────────── */

  /**
   * Dirty Flag optimization: `ownership` is a stable Reference that only
   * gets a new identity when at least one province actually changes owner.
   * Without this, `refreshState` (which always returns `{ ...state.provinces }`)
   * would trigger a new `ownership` object every tick → provinceRenderList
   * rebuilds O(2000) entries per second even when nobody conquers anything.
   *
   * With this ref guard, ownership reference stays frozen between ticks and
   * React.memo on CountryFillPath / ProvinceHitPath skips all re-renders.
   */
  const prevOwnershipRef = useRef<Record<string, string> | undefined>(undefined);
  const ownership = useMemo(() => {
    if (!state) return undefined;
    const prev = prevOwnershipRef.current;
    const provinces = state.provinces;
    // Fast path: if previous map exists, scan only for real changes.
    if (prev) {
      let changed = false;
      for (const id in provinces) {
        if (prev[id] !== provinces[id]!.ownerCountryIso3) { changed = true; break; }
      }
      if (!changed) return prev; // ← stable reference, no render cascade
    }
    const next: Record<string, string> = {};
    for (const [id, p] of Object.entries(provinces)) next[id] = p.ownerCountryIso3;
    prevOwnershipRef.current = next;
    return next;
  }, [state]);

  const attackTargetIds = useMemo(() => {
    if (!state || !selectedSourceProvinceId) return undefined;
    const source = state.provinces[selectedSourceProvinceId];
    const staticSource = PROVINCES_BY_ID.get(selectedSourceProvinceId);
    if (!source || !staticSource) return undefined;
    const atWarWith = state.atWarWith ?? [];
    const ids = new Set<string>();
    for (const neighborId of staticSource.neighbors) {
      const neighbor = state.provinces[neighborId];
      if (
        neighbor &&
        neighbor.ownerCountryIso3 !== source.ownerCountryIso3 &&
        atWarWith.includes(neighbor.ownerCountryIso3)
      ) ids.add(neighborId);
    }
    return ids;
  }, [state, selectedSourceProvinceId]);

  // ── Throttled stats/eco: max 2 Hz ──────────────────────────────────────────
  // computeCountryStats and countryEconomySnapshot both iterate all ~4000
  // provinces. Recomputing them on every tick (up to 5 Hz) burns ~2-5 ms of
  // main-thread time per second for display-only values. Throttle to 2 Hz
  // (every other tick at speed 1, or every 500 ms) — the HUD feels instant
  // because treasury/army values don't visibly flicker at 2 Hz.
  const statsCache = useRef<{
    stats: ReturnType<typeof computeCountryStats>;
    ecoDetails: { agriIncome: number; tradeIncome: number; totalIncome: number; armyExp: number; mgmtExp: number; totalExp: number; dailyBal: number } | undefined;
    lastDayOffset: number;
  }>({
    stats: { totalPop: 0, totalArmy: 0, treasury: 0, diplomacy: 0, oil: 0 },
    ecoDetails: undefined,
    lastDayOffset: -1,
  });

  // Recompute at most once every 2 real game-day ticks (≈ 2 Hz at speed 1,
  // still ≈ 2 Hz at speed 5 because tick frequency also increases 5×).
  const statsNeedUpdate = gameDayOffset - statsCache.current.lastDayOffset >= 2 || statsCache.current.lastDayOffset < 0;
  if (statsNeedUpdate && state && playerCountryIso3) {
    statsCache.current.stats = computeCountryStats(state, playerCountryIso3, gameDayOffset);
    const eco = countryEconomySnapshot(state, playerCountryIso3);
    statsCache.current.ecoDetails = {
      agriIncome: eco.agriculture,
      tradeIncome: eco.trade,
      totalIncome: eco.agriculture + eco.trade,
      armyExp: eco.armyUpkeep,
      mgmtExp: eco.management,
      totalExp: eco.armyUpkeep + eco.management,
      dailyBal: eco.balance,
    };
    statsCache.current.lastDayOffset = gameDayOffset;
  }
  const stats = state && playerCountryIso3 ? statsCache.current.stats : { totalPop: 0, totalArmy: 0, treasury: 0, diplomacy: 0, oil: 0 };
  const ecoDetails = state && playerCountryIso3 ? statsCache.current.ecoDetails : undefined;

  const handleLoadSlot = useCallback((slot: SaveSlot) => {
    loadFromSlot(slot);
    navigate("/oyun");
  }, [loadFromSlot, navigate]);

  /* ── UI state ──────────────────────────────────────────────── */
  const [provinceInfo, setProvinceInfo]   = useState<ProvinceInfo | null>(null);
  const [focusProvinceId, setFocusProvinceId] = useState<string | null>(null);
  const [foreignPanel, setForeignPanel]   = useState<ForeignCountryPanelState | null>(null);
  const [armyPopup, setArmyPopup] = useState<{
    armyId: string; screenX: number; screenY: number;
  } | null>(null);

  /* ── Building placement mode ── */
  const [buildingMode, setBuildingMode] = useState<{
    type: string; category: BuildRequestCategory; label: string;
  } | null>(null);
  const [buildProvinces, setBuildProvinces] = useState<string[]>([]);
  /** Stable ref so handleProvinceClick useCallback doesn't need buildingMode as a dep */
  const buildingModeRef = useRef(buildingMode);
  buildingModeRef.current = buildingMode;

  /** Total gold cost for the current build selection. */
  const totalBuildCost = useMemo(() => {
    if (!buildingMode || !state) return 0;
    const { type, category } = buildingMode;
    const count = Math.max(1, buildProvinces.length);
    if (category === "oil_well") {
      return buildProvinces.reduce((sum, pid) => {
        const level = state.oilWells?.[pid] ?? 0;
        return sum + Math.round(OIL_WELL_BASE_COST * Math.pow(1.5, level));
      }, 0);
    }
    if (category === "factory") {
      const level = (state.militaryFactories?.[playerCountryIso3 ?? ""] as Partial<Record<string, number>>)?.[type] ?? 0;
      return factoryCostForLevel(type as FactoryType, level);
    }
    if (category === "economy") {
      const level = state.economyBuildings?.[playerCountryIso3 ?? ""]?.[type as EconomyBuildingType] ?? 0;
      return economyBuildingCostForLevel(type as EconomyBuildingType, level) * count;
    }
    if (category === "research") {
      const level = state.researchBuildings?.[playerCountryIso3 ?? ""]?.[type as ResearchBuildingType] ?? 0;
      return researchBuildingCostForLevel(type as ResearchBuildingType, level) * count;
    }
    if (category === "arsenal") {
      return buildProvinces.reduce((sum, pid) => {
        const lvl = (state.arsenals as Record<string, number> | undefined)?.[pid] ?? 0;
        return sum + arsenalCostForLevel(lvl);
      }, 0);
    }
    if (category === "port") {
      return buildProvinces.reduce((sum, pid) => {
        const lvl = (state.provincePorts as Record<string, number> | undefined)?.[pid] ?? 0;
        return sum + portCostForLevel(lvl);
      }, 0);
    }
    return 0;
  }, [buildingMode, buildProvinces, state, playerCountryIso3]);

  const handleBuildRequest = useCallback((type: string, category: BuildRequestCategory) => {
    // Port is now per-province (like arsenal) — route to "port" category
    if (category === "economy" && type === "port") {
      const coastalZones = getCoastalSeaZones(playerCountryIso3 ?? "");
      if (coastalZones.length === 0) {
        toast({ title: "Kıyısı Yok", description: "Ülkenizin deniz kıyısı olmadığı için liman inşa edemezsiniz.", variant: "destructive" });
        return;
      }
      setBuildingMode({ type: "port", category: "port" as BuildRequestCategory, label: "Liman" });
      setBuildProvinces([]);
      return;
    }
    let label = "Bina";
    if (category === "factory")   label = FACTORY_DEFS[type as FactoryType]?.labelTr ?? type;
    else if (category === "economy")  label = ECONOMY_BUILDING_DEFS[type as EconomyBuildingType]?.labelTr ?? type;
    else if (category === "research") label = RESEARCH_BUILDING_DEFS[type as ResearchBuildingType]?.labelTr ?? type;
    else if (category === "oil_well") label = "Petrol Sondajı";
    else if (category === "arsenal")  label = "Füze Cephaneliği";
    else if (category === "port" as BuildRequestCategory)     label = "Liman";
    setBuildingMode({ type, category, label });
    setBuildProvinces([]);
  }, [playerCountryIso3, toast]);

  function handleConfirmBuild() {
    if (!buildingMode || buildProvinces.length === 0) return;
    const { type, category } = buildingMode;
    if (category === "oil_well") {
      let failCount = 0;
      for (const pid of buildProvinces) {
        const r = buildingActions.buildOilWell?.(pid);
        if (!r?.ok) failCount++;
      }
      if (failCount === 0) toast({ title: "✓ Sondaj Başlatıldı", description: `${buildProvinces.length} ilde petrol sondajı kuyruğa alındı.` });
      else toast({ title: "Bazı Sondajlar Başarısız", description: `${failCount} il inşa edilemedi.`, variant: "destructive" });
    } else if (category === "factory") {
      const r = buildingActions.buildFactory(type as FactoryType);
      if (!r.ok) toast({ title: "İnşaat Başarısız", description: r.reason ?? "Yeterli hazine yok", variant: "destructive" });
      else toast({ title: `✓ ${buildingMode.label} İnşaatı Başlatıldı` });
    } else if (category === "economy") {
      const r = buildingActions.buildEconomyBuilding(type as EconomyBuildingType);
      if (!r.ok) toast({ title: "İnşaat Başarısız", description: r.reason ?? "Yeterli hazine yok", variant: "destructive" });
      else toast({ title: `✓ ${buildingMode.label} İnşaatı Başlatıldı` });
    } else if (category === "research") {
      const r = buildingActions.buildResearchBuilding(type as ResearchBuildingType);
      if (!r.ok) toast({ title: "İnşaat Başarısız", description: r.reason ?? "Yeterli hazine yok", variant: "destructive" });
      else toast({ title: `✓ ${buildingMode.label} İnşaatı Başlatıldı` });
    } else if (category === "arsenal") {
      let failCount = 0;
      for (const pid of buildProvinces) {
        const r = buildingActions.buildArsenal?.(pid);
        if (!r?.ok) failCount++;
      }
      if (failCount === 0) toast({ title: `✓ Füze Cephaneliği İnşaatı Başlatıldı`, description: `${buildProvinces.length} ilde cephanelik kuruldu/yükseltildi.` });
      else toast({ title: "Bazı Cephanelikler Başarısız", description: `${failCount} il inşa edilemedi (yetersiz altın?).`, variant: "destructive" });
    } else if (category === "port") {
      let failCount = 0;
      for (const pid of buildProvinces) {
        const r = buildingActions.buildPort?.(pid);
        if (!r?.ok) failCount++;
      }
      if (failCount === 0) toast({ title: `✓ Liman İnşaatı Başlatıldı`, description: `${buildProvinces.length} ilde liman kuyruğa alındı.` });
      else toast({ title: "Liman İnşaatı Başarısız", description: `${failCount} il inşa edilemedi (yetersiz altın?).`, variant: "destructive" });
    }
    // Clear selection but keep mode active so user can keep queuing more
    setBuildProvinces([]);
  }
  /** When set, the next province click fires a missile from the selected arsenal. */
  const [missileLaunchMode, setMissileLaunchMode] = useState<{ type: MissileTypeId; fromProvinceId: string } | null>(null);
  /** Live array of active missile explosion animations — written without setState so canvas reads it immediately. */
  const missileImpactsRef = useRef<Array<{ id: string; provinceId: string; startMs: number; type: string }>>([]);
  /** Live array of in-flight missile animations. */
  const missileFlightsRef = useRef<Array<{ id: string; fromProvinceId: string; toProvinceId: string; startMs: number; durationMs: number; type: string }>>([]);
  /** When set, the next province click will issue a retreat order for this army. */
  const [retreatingArmyId, setRetreatingArmyId] = useState<string | null>(null);
  /** When set, shows the peace table modal for this enemy ISO3. */
  const [peaceTableTarget, setPeaceTableTarget] = useState<string | null>(null);
  /** When set, shows the province build panel for this province. */
  const [provinceBuildTarget, setProvinceBuildTarget] = useState<string | null>(null);
  /** When set, shows the trade modal for this country ISO3. */
  const [tradeTarget, setTradeTarget] = useState<string | null>(null);
  /** When set, shows the foreign factory modal for this country ISO3. */
  const [foreignFactoryTarget, setForeignFactoryTarget] = useState<string | null>(null);
  /** When set, the next TradeModal submit counter-offers this offer. */
  const [counterOfferTarget, setCounterOfferTarget] = useState<import("@workspace/game-engine").TradeOffer | null>(null);
  /** Whether to show the military trade market modal. */
  const [showMilitaryMarket, setShowMilitaryMarket] = useState(false);
  const [showNavalPanel, setShowNavalPanel] = useState(false);
  /** Whether to show the military inventory modal. */
  const [showMilitaryInventory, setShowMilitaryInventory] = useState(false);

  // Keep the open province-info panel in sync with live state.
  // When a peace deal transfers ownership, state.provinces updates but the
  // panel still shows the stale snapshot taken at click time. This effect
  // detects the discrepancy and refreshes owner, flag, army, and population.
  const _spOpenProvinceId = provinceInfo?.provinceId ?? null;
  useEffect(() => {
    if (!_spOpenProvinceId || !state) return;
    const liveProvince = state.provinces[_spOpenProvinceId];
    if (!liveProvince) return;
    setProvinceInfo((prev) => {
      if (!prev || prev.provinceId !== _spOpenProvinceId) return prev;
      const newOwner = liveProvince.ownerCountryIso3;
      const ownerOverride = state.countryOverrides?.[newOwner];
      if (
        newOwner === prev.ownerCountryIso3 &&
        liveProvince.army === prev.army &&
        liveProvince.population === prev.population
      ) return prev;
      return {
        ...prev,
        ownerCountryIso3: newOwner,
        isOwn: newOwner === playerCountryIso3,
        nameOverride: ownerOverride?.name,
        flagId: ownerOverride?.flagId ?? undefined,
        army: liveProvince.army,
        population: liveProvince.population,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.provinces, state?.countryOverrides, _spOpenProvinceId, playerCountryIso3]);

  if (!state || !playerCountryIso3) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <p>{t.game.selectCountryFirst}</p>
      </div>
    );
  }

  const atWarWith = state.atWarWith ?? [];

  /* ── Army interaction ─────────────────────────────────────── */
  /* Left click: toggle move-target selection (right-click a destination
     province afterwards to send the order). Right click directly on an army:
     open its info/action popup, independent of the move selection. */
  const handleArmyClick = useCallback((armyId: string, _iso3: string, _screenX: number, _screenY: number) => {
    selectArmy(selectedArmyId === armyId ? null : armyId);
  }, [selectArmy, selectedArmyId]);

  const handleArmyContextMenu = useCallback((armyId: string, _iso3: string, screenX: number, screenY: number) => {
    setArmyPopup({ armyId, screenX, screenY });
  }, []);

  const handleCloseArmyPopup = () => {
    setArmyPopup(null);
  };

  /* Q + drag box-select on the map: select several of the player's own
     armies at once (handy when multiple are stacked in the same province),
     so a single right-click destination moves all of them together. */
  const handleArmyBoxSelect = useCallback((armyIds: string[]) => {
    setSelectedArmyIds(armyIds);
  }, [setSelectedArmyIds]);

  /* ── Interaction handlers ──────────────────────────────────── */
  const handleProvinceClick = useCallback((provinceId: string, ownerIso3: string, navPos?: [number, number]) => {
    // Missile targeting mode: next click fires missile at that province
    if (missileLaunchMode) {
      if (ownerIso3 === playerCountryIso3) {
        toast({ title: "Geçersiz Hedef", description: "Kendi ilinizi hedef alamazsınız.", variant: "destructive" });
        return;
      }
       const result = launchMissileAction(provinceId, missileLaunchMode.type, missileLaunchMode.fromProvinceId);
      if (!result.ok) {
        const msgs: Record<string, string> = {
          insufficient_gold: "Yeterli altın yok.",
          insufficient_oil: "Yeterli petrol yok.",
          out_of_range: "Hedef menzil dışında.",
          own_province: "Kendi ilinizi hedef alamazsınız.",
          invalid_target: "Geçersiz hedef.",
        };
        toast({ title: "🚀 Fırlatma Başarısız", description: msgs[result.reason ?? ""] ?? result.reason, variant: "destructive" });
      } else {
        const def = MISSILE_DEFS[missileLaunchMode.type];
        const provName = PROVINCES_BY_ID.get(provinceId)?.name ?? provinceId;
        toast({ title: `🚀 ${def.labelTr} Fırlatıldı`, description: `${provName} hedef alındı.` });
        // Register flight animation, then explosion after flight completes
        const now = performance.now();
        const flightMs = def.flightMs ?? 2000;
        const fromProv = result.launchProvinceId ?? missileLaunchMode.fromProvinceId;
        const flightId = `flight-${provinceId}-${Date.now()}`;
        missileFlightsRef.current = [
          ...missileFlightsRef.current.filter((f) => now - f.startMs < f.durationMs + 500),
          { id: flightId, fromProvinceId: fromProv, toProvinceId: provinceId, startMs: now, durationMs: flightMs, type: missileLaunchMode.type },
        ];
        // Impact explosion starts after flight
        const impactStartMs = now + flightMs;
        missileImpactsRef.current = [
          ...missileImpactsRef.current.filter((i) => now - i.startMs < 5500),
          { id: `${provinceId}-${Date.now()}`, provinceId, startMs: impactStartMs, type: missileLaunchMode.type },
        ];
      }
      setMissileLaunchMode(null);
      return;
    }

    // Building placement mode: clicks select/deselect target provinces
    const bm = buildingModeRef.current;
    if (bm) {
      if (ownerIso3 !== playerCountryIso3) return;
      if (bm.category === "oil_well") {
        const sp = PROVINCES_BY_ID.get(provinceId);
        if (!sp || !OIL_PROVINCES.has(provinceId)) {
          toast({ title: "Petrol Yok", description: "Bu ilde petrol çıkarılamaz.", variant: "destructive" });
          return;
        }
      }
      if (bm.category === "port") {
        if (!isPortAllowedProvince(provinceId)) {
          toast({ title: "Liman İzni Yok", description: "Liman yalnızca onaylı kıyı illerine inşa edilebilir.", variant: "destructive" });
          return;
        }
      }
      setBuildProvinces((prev) =>
        prev.includes(provinceId) ? prev : [...prev, provinceId]
      );
      return;
    }

    // Retreat mode: next click picks the destination province
    if (retreatingArmyId) {
      if (ownerIso3 !== playerCountryIso3) {
        toast({ title: "Geçersiz Hedef", description: "Yalnızca kendi bölgelerinize geri çekilebilirsiniz.", variant: "destructive" });
        return;
      }
      retreatArmyOrder(retreatingArmyId, provinceId);
      setRetreatingArmyId(null);
      toast({ title: "🚩 Geri Çekilme Emri Verildi", description: "Ordu %15 kayıpla geri çekiliyor." });
      return;
    }

    // ── Army selected → left-click moves army (same as right-click / context menu) ──
    // When army is selected, clicking ANY province (own or enemy) issues a move order.
    // This makes fetih (conquest) work naturally: declare war → select army →
    // left-click enemy province → army moves there → occupation timer starts.
    if (selectedArmyIds.length > 0) {
      let blockedByBorder = false;
      let blockedOwnerIso3: string | null = null;
      let anyOtherFail = false;
      let anyOk = false;
      for (const armyId of selectedArmyIds) {
        const result = moveArmyOrder(armyId, provinceId, navPos);
        if (!result.ok) {
          if (result.reason?.startsWith("border_restricted:") || result.reason?.startsWith("border_blocked:")) {
            blockedByBorder = true;
            blockedOwnerIso3 = result.reason.split(":")[1] ?? null;
          } else {
            anyOtherFail = true;
          }
        } else { anyOk = true; }
      }
      if (anyOk) playSound("armyMarch");
      if (blockedByBorder) {
        const ownerName = blockedOwnerIso3
          ? (state.countryOverrides?.[blockedOwnerIso3]?.name ?? blockedOwnerIso3)
          : ownerIso3;
        toast({ title: "🚫 Geçiş İzni Yok", description: `${ownerName} sınırından geçmek için geçiş izni alın veya savaş açın.`, variant: "destructive" });
      } else if (anyOtherFail) {
        toast({ title: "Hareket başarısız", description: "Bazı ordular hareket ettirilemedi", variant: "destructive" });
      }
      setSelectedArmyIds([]);
      setArmyPopup(null);
      return;
    }
    if (selectedArmyId) {
       const result = moveArmyOrder(selectedArmyId, provinceId, navPos);
      if (result.ok) { playSound("armyMarch"); }
      else if (result.reason) {
        if (result.reason.startsWith("border_restricted:") || result.reason.startsWith("border_blocked:")) {
          const blockedIso3 = result.reason.split(":")[1] ?? ownerIso3;
          const ownerName = state.countryOverrides?.[blockedIso3]?.name ?? blockedIso3;
          toast({ title: "🚫 Geçiş İzni Yok", description: `${ownerName} sınırından geçmek için geçiş izni alın veya savaş açın.`, variant: "destructive" });
        } else if (result.reason === "no_land_route") {
          toast({ title: "Ulaşılamıyor", description: "Bu bölgeye kara yoluyla ulaşmak için yeterli gemiye ihtiyacınız var.", variant: "destructive" });
        } else {
          toast({ title: "Hareket başarısız", description: result.reason, variant: "destructive" });
        }
      }
      selectArmy(null);
      setArmyPopup(null);
      return;
    }

    setForeignPanel(null);
    const p = state.provinces[provinceId];
    const ownerOverride = state.countryOverrides?.[ownerIso3];

    if (ownerIso3 === playerCountryIso3) {
      selectSource(provinceId);
      if (p) {
        setProvinceInfo({
          provinceId,
          ownerCountryIso3: ownerIso3,
          population: p.population,
          army: p.army,
          isOwn: true,
          nameOverride: ownerOverride?.name,
          flagId: ownerOverride?.flagId,
        });
      }
      return;
    }

    if (selectedSourceProvinceId && atWarWith.includes(ownerIso3)) {
      const result = attack(provinceId);
      if (!result.ok) {
        clearSelection();
        if (result.error) {
          let description: string;
          if (result.error === "no_source") description = t.store.selectSourceFirst;
          else if (result.error === "no_target") description = t.store.targetNotFound;
          else if (result.error.startsWith("no_war:")) description = t.store.declareWarFirst(result.error.slice(7));
          else description = result.error;
          toast({ title: t.game.attackFailed, description, variant: "destructive" });
        }
      }
      return;
    }

    if (p) {
      setProvinceInfo({
        provinceId,
        ownerCountryIso3: ownerIso3,
        population: p.population,
        army: p.army,
        isOwn: false,
        nameOverride: ownerOverride?.name,
        flagId: ownerOverride?.flagId,
      });
    }
  }, [missileLaunchMode, launchMissileAction, retreatingArmyId, playerCountryIso3, retreatArmyOrder, toast, state, selectedSourceProvinceId, atWarWith, selectSource, attack, clearSelection, t, selectedArmyIds, selectedArmyId, moveArmyOrder, selectArmy]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Right-click → move selected army here, otherwise open foreign country panel */
  const handleProvinceContextMenu = useCallback((
    provinceId: string,
    ownerIso3: string,
    _x: number,
    _y: number,
  ) => {
    // Building mode: right-click deselects a province
    const bm = buildingModeRef.current;
    if (bm) {
      setBuildProvinces((prev) => prev.filter((id) => id !== provinceId));
      return;
    }

    if (selectedArmyIds.length > 0) {
      let blockedByBorder = false;
      let blockedOwnerIso3: string | null = null;
      let anyOtherFail = false;
      let anyOk = false;
      for (const armyId of selectedArmyIds) {
        const result = moveArmyOrder(armyId, provinceId);
        if (!result.ok) {
          if (result.reason?.startsWith("border_restricted:") || result.reason?.startsWith("border_blocked:")) {
            blockedByBorder = true;
            blockedOwnerIso3 = result.reason.split(":")[1] ?? null;
          } else {
            anyOtherFail = true;
          }
        } else { anyOk = true; }
      }
      if (anyOk) playSound("armyMarch");
      if (blockedByBorder) {
        const ownerName = blockedOwnerIso3
          ? (state.countryOverrides?.[blockedOwnerIso3]?.name ?? blockedOwnerIso3)
          : ownerIso3;
        toast({ title: "🚫 Geçiş İzni Yok", description: `${ownerName} sınırından geçmek için geçiş izni alın veya savaş açın.`, variant: "destructive" });
      } else if (anyOtherFail) {
        toast({ title: "Hareket başarısız", description: "Bazı ordular hareket ettirilemedi", variant: "destructive" });
      }
      setSelectedArmyIds([]);
      setArmyPopup(null);
      return;
    }

    if (selectedArmyId) {
      const result = moveArmyOrder(selectedArmyId, provinceId);
      if (result.ok) { playSound("armyMarch"); }
      else if (result.reason) {
        if (result.reason.startsWith("border_restricted:") || result.reason.startsWith("border_blocked:")) {
          const blockedIso3 = result.reason.split(":")[1] ?? ownerIso3;
          const ownerName = state.countryOverrides?.[blockedIso3]?.name ?? blockedIso3;
          toast({ title: "🚫 Geçiş İzni Yok", description: `${ownerName} sınırından geçmek için geçiş izni alın veya savaş açın.`, variant: "destructive" });
        } else if (result.reason === "no_land_route") {
          toast({ title: "Ulaşılamıyor", description: "Bu bölgeye kara yoluyla ulaşmak için yeterli gemiye ihtiyacınız var.", variant: "destructive" });
        } else {
          toast({ title: "Hareket başarısız", description: result.reason, variant: "destructive" });
        }
      }
      selectArmy(null);
      setArmyPopup(null);
      return;
    }

    if (ownerIso3 === playerCountryIso3) return;
    setProvinceInfo(null);

    let totalPop = 0;
    let totalArmy = 0;
    let provinceCount = 0;
    for (const p of Object.values(state.provinces)) {
      if (p.ownerCountryIso3 === ownerIso3) {
        totalPop   += p.population;
        totalArmy  += p.army;
        provinceCount++;
      }
    }

    const ownerOverride = state.countryOverrides?.[ownerIso3];
    const leader = COUNTRY_LEADERS[ownerIso3];

    // Show ALL wars the foreign country is currently in (not just wars with player)
    const foreignWars = state.warsByCountry?.[ownerIso3] ?? [];
    const warsAt = foreignWars.map((iso3) => ({
      iso3,
      nameOverride: state.countryOverrides?.[iso3]?.name,
      flagId: state.countryOverrides?.[iso3]?.flagId ?? null,
    }));

    setForeignPanel({
      iso3: ownerIso3,
      nameOverride: ownerOverride?.name,
      flagId: ownerOverride?.flagId ?? null,
      leaderName: leader ? `${leader.name} (${leader.title})` : undefined,
      leaderPhoto: leader?.photo,
      capital: COUNTRY_CAPITALS[ownerIso3],
      government: COUNTRY_GOVERNMENTS[ownerIso3],
      provinceCount,
      totalPop,
      totalArmy,
      warsAt,
      relation: getRelation(ownerIso3),
      alreadyAtWar: atWarWith.includes(ownerIso3),
      alreadyAllied: !!(state.alliancesWith?.[playerCountryIso3]?.includes(ownerIso3)),
      playerIsAtWar: atWarWith.length > 0,
      religionOverride: state.countryReligions?.[ownerIso3],
    });
  }, [selectedArmyIds, selectedArmyId, moveArmyOrder, toast, playerCountryIso3, state, atWarWith, getRelation, setSelectedArmyIds, selectArmy]);

  const handleDiplomacyAction = (action: DiplomacyAction) => {
    if (!foreignPanel) return;
    const iso3 = foreignPanel.iso3;
    const name = foreignPanel.nameOverride || countryDisplayName(iso3, iso3);
    const toastEntry = t.diplomacyToast[action as keyof typeof t.diplomacyToast];

    if (action === "attack") {
      declareWarOn(iso3);
      targetRelationsRef.current = { ...targetRelationsRef.current, [iso3]: -100 };
      toast({ title: toastEntry.title(name), description: toastEntry.desc });
      return;
    }

    if (action === "peace_offer") {
      // Open the peace table modal; close the foreign panel
      setPeaceTableTarget(iso3);
      setForeignPanel(null);
      return;
    }

    if (action === "trade") {
      // Open the trade modal; keep the foreign panel open
      setTradeTarget(iso3);
      return;
    }

    if (action === "foreign_factory") {
      setForeignFactoryTarget(iso3);
      return;
    }

    if (action === "border_pass") {
      const granted = requestBorderPassFrom(iso3);
      if (!granted) {
        const currentTarget = targetRelationsRef.current[iso3] ?? relations[iso3] ?? 0;
        targetRelationsRef.current = { ...targetRelationsRef.current, [iso3]: Math.max(-100, currentTarget - 2) };
      }
      return;
    }

    if (action === "alliance") {
      const result = proposeAlliance(iso3);
      if (result.reason === "already_allied") {
        toast({ title: "✅ Zaten Müttefiksiniz", description: `${name} ile ittifakınız aktif.` });
        return;
      }
      if (result.reason === "at_war") {
        toast({ title: "❌ Savaş Sırasında İttifak Kurulamaz", description: "Önce barış yapın.", variant: "destructive" });
        return;
      }
      if (result.pending) {
        toast({ title: `🤝 İttifak Teklifi Gönderildi — ${name}`, description: "Karşı tarafın yanıtı bekleniyor." });
        return;
      }
      if (result.accepted) {
        toast({ title: `🤝 İttifak Kuruldu! — ${name}`, description: "Artık müttefiksiniz. Ticaret geliriniz artacak." });
      } else {
        toast({ title: `❌ ${name} İttifakı Reddetti`, description: "İlişkileri geliştirip tekrar deneyin.", variant: "destructive" });
      }
      return;
    }

    if (action === "break_alliance") {
      breakAllianceWith(iso3);
      toast({ title: `💔 ${name} ile İttifak Bozuldu`, description: "İttifak sona erdi." });
      return;
    }

    if (action === "call_ally") {
      // Call this ally against whoever we are currently at war with
      const atWarWith = state.atWarWith ?? [];
      if (atWarWith.length === 0) {
        toast({ title: "❌ Aktif Savaş Yok", description: "Çağırmak için önce bir savaşta olmanız gerekir.", variant: "destructive" });
        return;
      }
      // Call ally against the first enemy for simplicity (TODO: let player pick)
      const enemyIso3 = atWarWith[0];
      const result = callAllyToWarAction(iso3, enemyIso3!);
      if (result.ok) {
        toast({ title: `🛡️ ${name} Savaşa Katıldı!`, description: `${name} savaşa destek veriyor.` });
      } else {
        toast({ title: `❌ ${name} Katılmayı Reddetti`, description: "Müttefikiniz şu an savaşa girmeyi uygun görmüyor.", variant: "destructive" });
      }
      return;
    }

    const delta = ACTION_DELTA[action];
    const currentTarget = targetRelationsRef.current[iso3] ?? relations[iso3] ?? 0;
    const newTarget = Math.min(100, Math.max(-100, currentTarget + delta));
    targetRelationsRef.current = { ...targetRelationsRef.current, [iso3]: newTarget };
    if (toastEntry) toast({ title: toastEntry.title(name), description: toastEntry.desc });
  };

  /* ── Decoupling: logic vs. render ──────────────────────────────────────
     The simulation advances discretely once per second (see
     singlePlayerStore.ts). The calendar date only needs to change at that
     same 1 Hz pace — smoothing it with a requestAnimationFrame clock here
     used to force this ENTIRE page (header, panels, popups) to re-render
     at up to the user's FPS cap for a purely cosmetic fractional-day
     effect. Only the map's army movement actually needs frame-rate
     interpolation, and that now lives inside <GameMapTickDriver> so it
     doesn't drag the rest of the page along with it. */
  const { dateStr, dowStr } = formatGameDate(gameDayOffset, t.game.months, t.game.daysOfWeek);

  return (
    <div className="min-h-screen w-full bg-background flex flex-col">
      <GameHeader
        countryIso3={playerCountryIso3}
        dateStr={dateStr}
        dowStr={dowStr}
        stats={stats}
        paused={state.paused}
        speed={state.speed}
        onTogglePaused={togglePaused}
        onSetSpeed={setSpeedFn}
        onExit={() => navigate("/")}
        exitLabel={t.game.exitLabel}
        canSave
        onSave={(overwriteId) => saveFn(undefined, overwriteId)}
        onLoadSlot={handleLoadSlot}
        onDeleteSlot={deleteSave}
        playerColor={playerColor}
        onPlayerColorChange={(c) => setPlayerColor(c)}
        countryOverride={state.countryOverrides?.[playerCountryIso3]}
        onRenameCountry={renameCountry}
        onChangeFlag={setCountryFlagOverride}
        ecoDetails={ecoDetails}
         onOpenMarket={() => setShowMilitaryMarket(true)}
         pendingTradeOffers={(state.tradeOffers ?? []).filter((o) => o.toIso3 === playerCountryIso3 && o.status === "pending").length}
        onOpenMilitary={() => setShowMilitaryInventory(true)}
        onOpenNaval={() => setShowNavalPanel(true)}
        notifications={state.gameNotifications ?? []}
        allCountryOverrides={state.countryOverrides as Record<string, { name?: string; flagId?: string | null }> | undefined}
        onAcceptAlliance={(notifId, fromIso3) => {
          const offer = (state.allianceOffers as { id: string; fromIso3: string; toIso3: string }[] | undefined)?.find((o) => o.fromIso3 === fromIso3 && o.toIso3 === playerCountryIso3);
          if (offer) acceptAllianceOfferAction(offer.id);
          markNotificationsReadAction([notifId]);
          toast({ title: `🤝 İttifak Kabul Edildi!`, description: `${fromIso3} ile ittifak kuruldu. Ticaret geliriniz artacak.` });
        }}
        onRejectAlliance={(notifId, fromIso3) => {
          const offer = (state.allianceOffers as { id: string; fromIso3: string; toIso3: string }[] | undefined)?.find((o) => o.fromIso3 === fromIso3 && o.toIso3 === playerCountryIso3);
          if (offer) rejectAllianceOfferAction(offer.id);
          markNotificationsReadAction([notifId]);
        }}
        onAcceptAllyCall={(notifId, allyIso3, enemyIso3) => {
          acceptAllyCallAction(allyIso3, enemyIso3);
          markNotificationsReadAction([notifId]);
          toast({ title: `⚔️ Savaşa Katıldınız!`, description: `${enemyIso3} ile savaş ilan edildi.` });
        }}
        onRejectAllyCall={(notifId, allyIso3) => {
          rejectAllyCallAction(allyIso3);
          markNotificationsReadAction([notifId]);
        }}
        onAcceptForeignFactory={(notifId, proposalId) => {
          acceptForeignFactoryProposalAction(proposalId);
          markNotificationsReadAction([notifId]);
          toast({ title: `🏭 Fabrika İzni Verildi`, description: `İnşaat başladı.` });
        }}
        onRejectForeignFactory={(notifId, proposalId) => {
          rejectForeignFactoryProposalAction(proposalId);
          markNotificationsReadAction([notifId]);
        }}
        onAcceptMilitaryOffer={(notifId, offerId) => {
          const result = acceptMilitaryTradeOfferAction(offerId);
          markNotificationsReadAction([notifId]);
          if (result.ok) {
            toast({ title: `🛒 Askeri Ekipman Satın Alındı`, description: `Teklif kabul edildi, ekipmanlar stoğunuza eklendi.` });
          } else {
            toast({ title: `✗ Satın Alınamadı`, description: result.reason ?? "Bilinmeyen hata", variant: "destructive" });
          }
        }}
        onRejectMilitaryOffer={(notifId, offerId) => {
          rejectMilitaryTradeOfferAction(offerId);
          markNotificationsReadAction([notifId]);
        }}
        onOpenMilitaryMarket={() => setShowMilitaryMarket(true)}
        onMarkNotificationsRead={(ids) => markNotificationsReadAction(ids)}
      />

      <div className="flex-1 relative overflow-hidden">
        <GameMapTickDriver
          className="w-full h-full absolute inset-0"
          paused={state.paused}
          lastTickAtRef={spLastTickAtRef}
          armiesRef={spArmiesRef}
          clientArmyDeparturesRef={spDeparturesRef}
          provinces={state.provinces as Record<string, { ownerCountryIso3: string; army: number; population: number }>}
          ownership={ownership}
          playerCountryIso3={playerCountryIso3}
          playerColor={playerColor || undefined}
          centerOnIso3={playerCountryIso3}
          focusProvinceId={focusProvinceId}
          selectedSourceProvinceId={selectedSourceProvinceId}
          attackTargetIds={attackTargetIds}
          armies={state.armies}
          tickDurationMs={tickDurationMs}
          // Each worker tick already runs with speed normalised to 1 (see
          // singlePlayerStore.ts), and tickDurationMs shrinks to match that
          // tick's real cadence — so exactly 1x of armyEffectiveSpeed happens
          // per window, always. Passing the raw speed here overshoots the
          // glide and causes a rush-then-hold stutter at speeds > 1.
          gameSpeed={1}
          atWarWith={atWarWith}
          warsByCountry={state.warsByCountry}
          fogOfWar={state.fogOfWar}
          selectedArmyId={selectedArmyId}
          selectedArmyIds={selectedArmyIds}
          onArmyClick={handleArmyClick}
          onArmyContextMenu={handleArmyContextMenu}
          onArmyBoxSelect={handleArmyBoxSelect}
          onProvinceClick={handleProvinceClick}
          onProvinceContextMenu={handleProvinceContextMenu}
          onProvincesDeselect={(ids) => setBuildProvinces((prev) => prev.filter((p) => !ids.includes(p)))}
          buildingModeActive={!!buildingMode}
          selectedBuildProvinceIds={buildProvinces}
          occupiedProvinces={state.occupiedProvinces}
          occupationTimers={state.occupationTimers}
          liberationTimers={state.liberationTimers}
          missileImpactsRef={missileImpactsRef}
          missileFlightsRef={missileFlightsRef}
          wastelands={state.wastelands as Record<string, { ticksRemaining: number }> | undefined}
        />

        {/* Battle Panel — fixed screen-space HUD, does not follow the camera */}
        <BattlePanel
          armies={state.armies}
          playerCountryIso3={playerCountryIso3}
          warsByCountry={state.warsByCountry}
          atWarWith={atWarWith}
          countryOverrides={state.countryOverrides}
        />

        {/* Missile targeting banner */}
        {missileLaunchMode && (
          <div
            className="absolute top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-5 py-2.5 rounded-xl shadow-lg"
            style={{
              background: "rgba(160,30,10,0.92)",
              border: "1px solid rgba(255,80,40,0.55)",
              backdropFilter: "blur(8px)",
              color: "#fde4d0",
            }}
          >
            <span className="text-lg">🚀</span>
            <span className="text-sm font-semibold">Hedef il seçin — {MISSILE_DEFS[missileLaunchMode.type].labelTr}</span>
            <button
              onClick={() => setMissileLaunchMode(null)}
              className="ml-2 text-xs opacity-70 hover:opacity-100 underline"
            >
              İptal
            </button>
          </div>
        )}

        {/* Retreat mode banner */}
        {retreatingArmyId && (
          <div
            className="absolute top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-5 py-2.5 rounded-xl shadow-lg"
            style={{
              background: "rgba(180,40,20,0.90)",
              border: "1px solid rgba(255,100,60,0.55)",
              backdropFilter: "blur(8px)",
              color: "#fde4d0",
            }}
          >
            <span className="text-lg">🚩</span>
            <span className="text-sm font-semibold">Geri çekilme bölgesi seçin</span>
            <button
              onClick={() => setRetreatingArmyId(null)}
              className="ml-2 text-xs opacity-70 hover:opacity-100 underline"
            >
              İptal
            </button>
          </div>
        )}

        {/* Building placement mode HUD */}
        {buildingMode && (
          <BuildingModeHUD
            buildingLabel={buildingMode.label}
            category={buildingMode.category}
            selectedProvinceIds={buildProvinces}
            onRemoveProvince={(id) => setBuildProvinces((prev) => prev.filter((p) => p !== id))}
            onConfirm={handleConfirmBuild}
            onCancel={() => { setBuildingMode(null); setBuildProvinces([]); }}
            totalCost={totalBuildCost}
            treasury={state.treasury?.[playerCountryIso3 ?? ""] ?? 0}
          />
        )}

        {/* Own country panel — always shown (z-20) */}
        <CountryGamePanel
          playerCountryIso3={playerCountryIso3}
          state={state}
          gameDayOffset={gameDayOffset}
          militaryActions={militaryActions}
          buildingActions={buildingActions}
          onBuildRequest={handleBuildRequest}
          onProvinceSelect={(provinceId) => {
            setFocusProvinceId(provinceId);
            const province = state.provinces[provinceId];
            if (province) {
              const ownerOverride = state.countryOverrides?.[playerCountryIso3];
              setProvinceInfo({
                provinceId,
                ownerCountryIso3: playerCountryIso3,
                population: province.population,
                army: province.army,
                isOwn: true,
                nameOverride: ownerOverride?.name,
                flagId: ownerOverride?.flagId,
              });
            }
          }}
          missileLaunchMode={missileLaunchMode}
          onStartMissileLaunch={(type, fromProvinceId) => setMissileLaunchMode({ type, fromProvinceId })}
          onCancelMissileLaunch={() => setMissileLaunchMode(null)}
          onEnqueueMissileProduction={(pid, type) => {
            const r = enqueueMissileProductionAction(pid, type);
            if (!r.ok) toast({ title: "Üretim Kuyruğu Başarısız", description: r.reason, variant: "destructive" });
          }}
          onCancelMissileProduction={(id) => cancelMissileProductionAction(id)}
          warsByCountry={state.warsByCountry}
          onChangeGovernment={(type) => {
            const r = changeGovernmentTypeAction(type);
            if (!r.ok) {
              if (r.reason?.startsWith("cooldown:")) {
                const days = r.reason.split(":")[1];
                toast({ title: "Hükümet Değişikliği Başarısız", description: `${days} gün daha beklemeniz gerekiyor.`, variant: "destructive" });
              } else if (r.reason === "insufficient_funds") {
                toast({ title: "Yetersiz Altın", description: "Hükümet değiştirmek için yeterli altın yok.", variant: "destructive" });
              } else if (r.reason !== "already_same") {
                toast({ title: "Hükümet Değişikliği Başarısız", description: r.reason, variant: "destructive" });
              }
            }
            return r;
          }}
          onChangeReligion={(religion) => {
            const r = changeReligionAction(religion);
            if (!r.ok) {
              if (r.reason?.startsWith("cooldown:")) {
                const days = r.reason.split(":")[1];
                toast({ title: "Din Değişikliği Başarısız", description: `${days} gün daha beklemeniz gerekiyor.`, variant: "destructive" });
              } else if (r.reason === "insufficient_funds") {
                toast({ title: "Yetersiz Altın", description: "Din değiştirmek için yeterli altın yok.", variant: "destructive" });
              } else if (r.reason !== "already_same") {
                toast({ title: "Din Değişikliği Başarısız", description: r.reason, variant: "destructive" });
              }
            }
            return r;
          }}
        />

        {/* Military Inventory Modal */}
        {showMilitaryInventory && state && (
          <MilitaryInventoryModal
            state={state}
            countryIso3={playerCountryIso3}
            onClose={() => setShowMilitaryInventory(false)}
          />
        )}

        {/* Military Market Modal */}
        {showMilitaryMarket && (
          <MilitaryMarketModal
            playerIso3={playerCountryIso3}
            state={state}
            onClose={() => setShowMilitaryMarket(false)}
            incomingOffers={(state.tradeOffers ?? []).filter((o) => o.toIso3 === playerCountryIso3)}
            outgoingPending={(state.tradeOffers ?? []).filter((o) => o.fromIso3 === playerCountryIso3 && o.status === "pending")}
            onAcceptOffer={(id) => acceptTradeOfferAction(id)}
            onRejectOffer={(id) => rejectTradeOfferAction(id)}
            onCounterOffer={(offer) => { setCounterOfferTarget(offer); setTradeTarget(offer.fromIso3); }}
             onCounterMilitaryOffer={(offer, itemType, quantity, pricePerUnit) => {
               const id = counterMilitaryTradeOfferAction(offer.id, itemType, quantity, pricePerUnit);
               if (!id) toast({ title: "Karşı teklif gönderilemedi", description: "Stok veya altın koşulları uygun değil.", variant: "destructive" });
             }}
          />
        )}

        {/* Naval Panel */}
        {showNavalPanel && state && (
          <NavalPanel
            state={state}
            countryIso3={playerCountryIso3}
            onRecruit={(seaZoneId, unitType, count) => militaryActions.recruit(seaZoneId, unitType, count)}
            onClose={() => setShowNavalPanel(false)}
          />
        )}

        {/* Foreign country panel — slides in from left on right-click (z-30) */}
        {foreignPanel && (
          <ForeignCountryPanel
            key={foreignPanel.iso3}
            state={{
              ...foreignPanel,
              relation: getRelation(foreignPanel.iso3),
              alreadyAtWar: atWarWith.includes(foreignPanel.iso3),
            }}
            hasBorderPass={
              !!(state.borderPassAgreements?.[playerCountryIso3]?.includes(foreignPanel.iso3))
            }
            onClose={() => setForeignPanel(null)}
            onAction={handleDiplomacyAction}
            gameState={state}
            playerIso3={playerCountryIso3}
            onOilPropose={(sellOil, buyOil, goldReceived, goldPaid) =>
              proposeTradeOfferAction(foreignPanel.iso3, sellOil, goldReceived, buyOil, goldPaid)
                ? { ok: true }
                : { ok: false, reason: "Teklif oluşturulamadı" }
            }
             onMilitaryBuy={(itemType, quantity, pricePerUnit) => ({
               ok: !!proposeMilitaryTradeOfferAction(foreignPanel.iso3, itemType, quantity, pricePerUnit, "buy"),
               reason: "Teklif oluşturulamadı",
             })}
             onMilitarySell={(itemType, quantity, pricePerUnit) => ({
               ok: !!proposeMilitaryTradeOfferAction(foreignPanel.iso3, itemType, quantity, pricePerUnit, "sell"),
               reason: "Teklif oluşturulamadı",
             })}
          />
        )}

        {provinceInfo && (
          <ProvinceInfoPopup
            info={provinceInfo}
            onClose={() => { setProvinceInfo(null); clearSelection(); }}
            isAtWar={!provinceInfo.isOwn && atWarWith.includes(provinceInfo.ownerCountryIso3)}
            onBuild={
              provinceInfo.isOwn
                ? () => setProvinceBuildTarget(provinceInfo.provinceId)
                : undefined
            }
            onDeclareWar={
              !provinceInfo.isOwn && !atWarWith.includes(provinceInfo.ownerCountryIso3)
                ? () => {
                    declareWarOn(provinceInfo.ownerCountryIso3);
                    const name = state.countryOverrides?.[provinceInfo.ownerCountryIso3]?.name
                      ?? countryDisplayName(provinceInfo.ownerCountryIso3, provinceInfo.ownerCountryIso3);
                    toast({ title: `⚔️ Savaş İlan Edildi`, description: `${name} ile savaş başladı.` });
                  }
                : undefined
            }
          />
        )}

        {armyPopup && state.armies?.[armyPopup.armyId] && (() => {
          const army = state.armies![armyPopup.armyId]!;
          const allArmiesHere = Object.values(state.armies!).filter(
            (a) => a.provinceId === army.provinceId,
          );
          const mergeTargets = allArmiesHere.filter(
            (a) => a.id !== army.id && a.countryIso3 === army.countryIso3,
          );
          const enemiesInProvince = allArmiesHere.filter(
            (a) => a.countryIso3 !== playerCountryIso3 &&
                   atWarWith.includes(a.countryIso3),
          );
          return (
            <ArmyActionPopup
              army={army}
              mergeTargets={mergeTargets}
              enemiesInProvince={army.countryIso3 === playerCountryIso3 ? enemiesInProvince : []}
              isPlayer={army.countryIso3 === playerCountryIso3}
              screenX={armyPopup.screenX}
              screenY={armyPopup.screenY}
              onClose={handleCloseArmyPopup}
              onHold={() => holdArmyOrder(army.id)}
              onSplit={(fraction) => splitArmyAction(army.id, fraction)}
              onMerge={(targetArmyId) => mergeArmiesAction(army.id, targetArmyId)}
              onUnload={() => unloadArmyAction(army.id)}
              onRequestRetreat={() => setRetreatingArmyId(army.id)}
            />
          );
        })()}

        {/* Province Build Panel — pops up from bottom when player clicks "İnşa Et" on their province */}
        {provinceBuildTarget && (
          <ProvinceBuildPanel
            provinceId={provinceBuildTarget}
            playerCountryIso3={playerCountryIso3}
            state={state}
            actions={{
              buildEconomyBuilding,
              buildOilWell: (provinceId) => buildOilWellAction(provinceId),
            } satisfies ProvinceBuildActions}
            onClose={() => setProvinceBuildTarget(null)}
          />
        )}

        {/* Trade Modal */}
        {tradeTarget && (() => {
          const targetOverride = state.countryOverrides?.[tradeTarget];
          const isCounter = !!counterOfferTarget;
          return (
            <TradeModal
              playerIso3={playerCountryIso3}
              targetIso3={tradeTarget}
              targetNameOverride={targetOverride?.name}
              targetFlagId={targetOverride?.flagId ?? null}
              state={state}
              headerLabel={isCounter ? `Karşı Teklif → ${targetOverride?.name ?? tradeTarget}` : undefined}
              onPropose={(sellOil, buyOil, goldReceived, goldPaid) => {
                if (isCounter && counterOfferTarget) {
                  counterTradeOfferAction(counterOfferTarget.id, sellOil, goldReceived, buyOil, goldPaid);
                  setCounterOfferTarget(null);
                } else {
                  proposeTradeOfferAction(tradeTarget, sellOil, goldReceived, buyOil, goldPaid);
                }
                return { ok: true };
              }}
              onClose={() => { setTradeTarget(null); setCounterOfferTarget(null); }}
            />
          );
        })()}

        {/* Peace table modal */}
        {peaceTableTarget && (() => {
          const targetIso3 = peaceTableTarget;
          const warScore = state.warScores?.[playerCountryIso3]?.[targetIso3] ?? 0;
          const targetOverride = state.countryOverrides?.[targetIso3];
          // Build province list: all provinces owned by the enemy
          const availableProvinces = Object.entries(state.provinces)
            .filter(([, p]) => p.ownerCountryIso3 === targetIso3)
            .map(([pid]) => {
              const staticProv = PROVINCES_BY_ID.get(pid);
              const alreadyOccupied = state.occupiedProvinces?.[pid]?.byCountry === playerCountryIso3;
              return {
                id: pid,
                name: staticProv?.name ?? pid,
                alreadyOccupied,
                scoreCost: alreadyOccupied ? 0 : 10,
              };
            })
            .sort((a, b) => (a.alreadyOccupied ? -1 : 1) - (b.alreadyOccupied ? -1 : 1) || a.name.localeCompare(b.name));

          return (
            <PeaceTableModal
              offererIso3={playerCountryIso3}
              targetIso3={targetIso3}
              targetNameOverride={targetOverride?.name}
              targetFlagId={targetOverride?.flagId ?? null}
              warScore={warScore}
              availableProvinces={availableProvinces}
              onClose={() => setPeaceTableTarget(null)}
              onSubmit={(demandedIds) => {
                const result = submitPeaceOffer(targetIso3, demandedIds);
                if (result.ok) {
                  setPeaceTableTarget(null);
                  toast({ title: "🤝 Barış Sağlandı", description: `${targetOverride?.name ?? targetIso3} ile barış anlaşması imzalandı.` });
                } else {
                  toast({ title: "Barış Başarısız", description: result.reason ?? "Bilinmeyen hata", variant: "destructive" });
                }
              }}
            />
          );
        })()}
      </div>
    </div>
  );
}
