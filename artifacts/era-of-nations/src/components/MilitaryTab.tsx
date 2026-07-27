import { useEffect, useMemo, useRef, useState } from "react";
import {
  Shield, Sword, Wind, Anchor, Factory, Users, AlertTriangle,
  ChevronDown, ChevronRight, Swords, MoveRight, RotateCcw,
  PauseCircle, UserPlus, Star,
} from "lucide-react";
import {
  armiesOf,
  armyHeadcount,
  UNIT_TYPES,
  UNIT_TYPE_IDS,
  PROVINCES_BY_ID,
  SEA_ZONES_BY_ID,
  recruitableUnitTypesFor,
  totalUnderArms,
  countryPopulation,
  maxRecruitablePopulation,
  militaryEconomicBurden,
  isSeaZone,
  getCoastalSeaZones,
  type ArmyState,
  type ArmyFormation,
  type UnitTypeId,
} from "@workspace/game-engine";
import type { GameState } from "@workspace/game-engine";
import { useLanguage } from "@/lib/i18n";
import { ArmoredVehicleIcon } from "@/components/ArmoredVehicleIcon";

/**
 * Military actions, decoupled from any particular store so this component
 * (and its sub-panels) work identically in single-player (backed by
 * useSinglePlayerStore) and multiplayer (backed by the Socket.io game
 * channel). Never import a store directly in this file — always go through
 * these callbacks, supplied by the page component.
 */
export interface MilitaryActions {
  moveArmy: (armyId: string, targetProvinceId: string) => { ok: boolean; reason?: string };
  holdArmy: (armyId: string) => void;
  retreatArmy: (armyId: string, targetProvinceId: string) => void;
  attackArmy: (armyId: string, targetProvinceId: string) => { ok: boolean; reason?: string };
  recruit: (provinceId: string, unitType: UnitTypeId, count: number) => { ok: boolean; reason?: string; armyId?: string };
  recruitCommander: (name: string) => void;
  assignCommander: (commanderId: string, armyId: string | null) => void;
  setFormation: (armyId: string, formation: ArmyFormation) => { ok: boolean; reason?: string };
}

interface MilitaryTabProps {
  playerCountryIso3: string;
  state: GameState;
  fmtFull: (n: number) => string;
  actions: MilitaryActions;
}

// ── helpers ──────────────────────────────────────────────────────────────────

function fmtNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  return Math.round(n).toLocaleString();
}

function fmtGold(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M ₺";
  return Math.round(n).toLocaleString() + " ₺";
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="w-full h-1 bg-black/40 rounded-full overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function DomainIcon({ domain, unitId, className = "w-3 h-3" }: { domain: string; unitId?: string; className?: string }) {
  if (unitId === "armored_vehicle") return <ArmoredVehicleIcon className={`${className} text-green-400`} />;
  if (domain === "air") return <Wind className={`${className} text-sky-400`} />;
  if (domain === "sea") return <Anchor className={`${className} text-blue-400`} />;
  return <Sword className={`${className} text-amber-400`} />;
}

// ── Formation system ──────────────────────────────────────────────────────────

type RowPos = "front" | "flank" | "back";

const NEXT_POS: Record<RowPos, RowPos> = { front: "flank", flank: "back", back: "front" };

const ZONE_CFG: Record<RowPos, {
  label: string; emoji: string; hint: string;
  border: string; bg: string; header: string; empty: string; nextLabel: string;
}> = {
  front: {
    label: "ÖN SAF",   emoji: "⚔",  hint: "Doğrudan çarpışma · tam savunma · 1.6× hasar",
    border: "border-red-500/30",   bg: "bg-gradient-to-br from-red-950/30 to-red-950/10",
    header: "text-red-400",        empty: "text-red-500/30", nextLabel: "Yana al",
  },
  flank: {
    label: "YAN SAF",  emoji: "↔",  hint: "Çevirme hareketi · süvari/zırhlı bonus · 1.0× hasar",
    border: "border-amber-500/30", bg: "bg-gradient-to-br from-amber-950/25 to-amber-950/5",
    header: "text-amber-400",      empty: "text-amber-500/30", nextLabel: "Arkaya al",
  },
  back: {
    label: "ARKA SAF", emoji: "🎯", hint: "Uzun menzil · topçu/bomba +%100 · 0.4× hasar",
    border: "border-sky-500/30",   bg: "bg-gradient-to-br from-sky-950/30 to-sky-950/10",
    header: "text-sky-400",        empty: "text-sky-500/30",  nextLabel: "Öne al",
  },
};

/** Shared battlefield formation picker — click a unit chip to cycle it front→flank→back→front. */
function FormationZoneBuilder({
  unitIds,
  posMap,
  onCycle,
  counts,
}: {
  unitIds: UnitTypeId[];
  posMap: Map<UnitTypeId, RowPos>;
  onCycle: (uid: UnitTypeId) => void;
  counts?: Partial<Record<UnitTypeId, number>>;
}) {
  if (unitIds.length === 0) return null;
  const zones: Record<RowPos, UnitTypeId[]> = { front: [], flank: [], back: [] };
  for (const uid of unitIds) zones[posMap.get(uid) ?? "front"].push(uid);

  return (
    <div className="flex flex-col gap-0.5">
      {(["front", "flank", "back"] as RowPos[]).map((zone) => {
        const cfg  = ZONE_CFG[zone];
        const next = ZONE_CFG[NEXT_POS[zone]];
        const units = zones[zone];
        return (
          <div key={zone} className={`rounded-md border ${cfg.border} ${cfg.bg} px-2 py-1.5 flex flex-col gap-1`}>
            {/* Header */}
            <div className={`flex items-center gap-1 text-[8px] font-bold uppercase tracking-widest leading-none ${cfg.header}`}>
              <span>{cfg.emoji}</span>
              <span>{cfg.label}</span>
              <span className={`ml-auto font-normal normal-case tracking-normal ${cfg.empty} text-[8px]`}>{cfg.hint}</span>
            </div>
            {/* Chips */}
            {units.length === 0 ? (
              <p className={`text-[8px] ${cfg.empty} italic text-center py-0.5`}>Boş — buraya birim tıklayarak ekle</p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {units.map((uid) => {
                  const def = UNIT_TYPES[uid];
                  const cnt = counts?.[uid];
                  return (
                    <button
                      key={uid}
                      onClick={() => onCycle(uid)}
                      title={`${cfg.nextLabel} → ${next.label}`}
                      className={`group flex items-center gap-1 px-1.5 py-1 rounded border ${cfg.border}
                        bg-black/25 hover:bg-black/50 transition-all cursor-pointer`}
                    >
                      <DomainIcon domain={def.domain} unitId={uid} className="w-2.5 h-2.5 shrink-0" />
                      <span className={`text-[9px] font-serif leading-none ${cfg.header}`}>{def.labelTr}</span>
                      {cnt !== undefined && (
                        <span className="text-[8px] font-mono text-muted-foreground/55 shrink-0">{cnt}</span>
                      )}
                      <span className={`text-[8px] shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ${next.header}`}>
                        {next.emoji}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      <p className="text-[8px] text-muted-foreground/35 leading-snug pt-0.5">
        Birime tıkla → Ön ↔ Yan ↔ Arka safı döngüyle değiştir
      </p>
    </div>
  );
}

/** Slider + mouse-wheel unit count control (no separate +/− buttons). */
function WheelCounter({
  value,
  onChange,
  active,
}: {
  value: number;
  onChange: (v: number) => void;
  active: boolean;
}) {
  const ref   = useRef<HTMLDivElement>(null);
  const state = useRef({ value, onChange });
  state.current = { value, onChange };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const next = Math.max(0, Math.min(500, state.current.value + (e.deltaY < 0 ? 50 : -50)));
      state.current.onChange(next);
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  return (
    <div ref={ref} className="flex items-center gap-1.5 cursor-ns-resize select-none mt-1.5">
      <input
        type="range" min={0} max={500} step={50} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 h-1 rounded"
        style={{ accentColor: active ? "#3b82f6" : "#4b5563" }}
      />
      <span className={`w-8 text-right text-[10px] font-mono font-bold shrink-0 ${active ? "text-blue-300" : "text-muted-foreground/40"}`}>
        {value}
      </span>
    </div>
  );
}

function orderLabel(army: ArmyState): { text: string; color: string } {
  switch (army.order.type) {
    case "hold":    return { text: "Beklemede", color: "text-muted-foreground" };
    case "move":    return { text: "Hareket", color: "text-blue-400" };
    case "attack":  return { text: "Saldırıyor", color: "text-red-400" };
    case "retreat": return { text: "Geri Çekiliyor", color: "text-orange-400" };
  }
}

// ── Formation builder (inside ArmyCard expanded view) ────────────────────────

function FormationBuilder({ army, actions }: { army: ArmyState; actions: MilitaryActions }) {
  const unitIds = Object.keys(army.composition ?? {}).filter(
    (id) => (army.composition[id as UnitTypeId] ?? 0) > 0,
  ) as UnitTypeId[];

  const [posMap, setPosMap] = useState<Map<UnitTypeId, RowPos>>(() => {
    const m = new Map<UnitTypeId, RowPos>();
    for (const uid of unitIds) {
      if (army.formation?.back.includes(uid)) m.set(uid, "back");
      else if ((army.formation as any)?.flank?.includes(uid)) m.set(uid, "flank");
    }
    return m;
  });

  if (unitIds.length === 0) return null;

  function cycle(uid: UnitTypeId) {
    const cur = posMap.get(uid) ?? "front";
    const nxt = NEXT_POS[cur];
    const newMap = new Map(posMap);
    if (nxt === "front") newMap.delete(uid); else newMap.set(uid, nxt);
    setPosMap(newMap);
    actions.setFormation(army.id, {
      front: unitIds.filter(u => (newMap.get(u) ?? "front") === "front"),
      flank: unitIds.filter(u => newMap.get(u) === "flank"),
      back:  unitIds.filter(u => newMap.get(u) === "back"),
    });
  }

  const countMap: Partial<Record<UnitTypeId, number>> = {};
  for (const uid of unitIds) countMap[uid] = army.composition[uid];

  return (
    <div className="flex flex-col gap-1">
      <div className="text-[8px] uppercase tracking-widest text-muted-foreground/60 leading-none">
        Savaş Düzeni
      </div>
      <FormationZoneBuilder unitIds={unitIds} posMap={posMap} onCycle={cycle} counts={countMap} />
    </div>
  );
}

// ── sub-panels ───────────────────────────────────────────────────────────────

function ArmyCard({
  army,
  playerCountryIso3,
  state,
  actions,
}: {
  army: ArmyState;
  playerCountryIso3: string;
  state: GameState;
  actions: MilitaryActions;
}) {
  const [open, setOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState("");
  const [attackTarget, setAttackTarget] = useState("");
  const [retreatTarget, setRetreatTarget] = useState("");

  const moveArmyOrder   = actions.moveArmy;
  const holdArmyOrder   = actions.holdArmy;
  const attackArmyOrder = actions.attackArmy;
  const retreatArmyOrder = actions.retreatArmy;

  const headcount = armyHeadcount(army);
  const { text: orderText, color: orderColor } = orderLabel(army);
  const atSeaZone = isSeaZone(army.provinceId);
  const seaZoneName = atSeaZone ? (SEA_ZONES_BY_ID.get(army.provinceId)?.name ?? army.provinceId) : null;
  const provStatic = atSeaZone ? undefined : PROVINCES_BY_ID.get(army.provinceId);
  const neighbors = provStatic?.neighbors ?? [];
  const atWarWith = state.atWarWith ?? [];

  const ownNeighbors = neighbors.filter((nid) => {
    const np = state.provinces[nid];
    return np && np.ownerCountryIso3 === playerCountryIso3;
  });
  const enemyNeighbors = neighbors.filter((nid) => {
    const np = state.provinces[nid];
    return np && atWarWith.includes(np.ownerCountryIso3);
  });
  const allNeighbors = neighbors.filter((nid) => {
    const np = state.provinces[nid];
    return np && np.ownerCountryIso3 !== playerCountryIso3;
  });

  const commander = army.commanderId ? state.commanders?.[army.commanderId] : undefined;

  const domainCounts = { land: 0, air: 0, sea: 0 };
  for (const [id, cnt] of Object.entries(army.composition ?? {})) {
    if (cnt) domainCounts[UNIT_TYPES[id as UnitTypeId].domain] += cnt;
  }

  return (
    <div className="rounded-md border border-border/30 bg-card/40 overflow-hidden">
      {/* Header row */}
      <button
        className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-white/5 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown className="w-3 h-3 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 text-muted-foreground" />}
        <span className="text-xs font-mono tabular-nums text-amber-300 font-bold">{fmtNum(headcount)}</span>
        <span className="text-[9px] text-muted-foreground flex-1 truncate flex items-center gap-1">
          {seaZoneName ? (
            <><Anchor className="w-2 h-2 text-blue-400 flex-shrink-0" />{seaZoneName}</>
          ) : (
            provStatic?.name ?? army.provinceId
          )}
        </span>
        <span className={`text-[9px] ${orderColor}`}>{orderText}</span>
      </button>

      {/* Domain breakdown (always visible) */}
      <div className="flex gap-2 px-5 pb-1 text-[9px] text-muted-foreground">
        {domainCounts.land > 0 && (
          <span className="flex items-center gap-0.5">
            <Sword className="w-2.5 h-2.5 text-amber-400/70" />{fmtNum(domainCounts.land)}
          </span>
        )}
        {domainCounts.air > 0 && (
          <span className="flex items-center gap-0.5">
            <Wind className="w-2.5 h-2.5 text-sky-400/70" />{fmtNum(domainCounts.air)}
          </span>
        )}
        {domainCounts.sea > 0 && (
          <span className="flex items-center gap-0.5">
            <Anchor className="w-2.5 h-2.5 text-blue-400/70" />{fmtNum(domainCounts.sea)}
          </span>
        )}
        {commander && (
          <span className="ml-auto flex items-center gap-0.5 text-yellow-400/80">
            <Star className="w-2.5 h-2.5" />{commander.name} Lv{commander.level}
          </span>
        )}
      </div>

      {/* Bars */}
      <div className="grid grid-cols-3 gap-1 px-2 pb-2">
        <div>
          <div className="flex justify-between text-[8px] text-muted-foreground mb-0.5">
            <span>Moral</span><span>{Math.round(army.morale)}</span>
          </div>
          <Bar value={army.morale} max={100} color="bg-emerald-400" />
        </div>
        <div>
          <div className="flex justify-between text-[8px] text-muted-foreground mb-0.5">
            <span>İkmal</span><span>{Math.round(army.supply)}</span>
          </div>
          <Bar value={army.supply} max={100} color="bg-blue-400" />
        </div>
        <div>
          <div className="flex justify-between text-[8px] text-muted-foreground mb-0.5">
            <span>Yorum</span><span>{Math.round(army.fatigue)}</span>
          </div>
          <Bar value={army.fatigue} max={100} color="bg-orange-400" />
        </div>
      </div>

      {/* Expanded orders */}
      {open && (
        <div className="border-t border-border/20 px-2 py-2 flex flex-col gap-2 bg-black/20">

          {/* ── Formation builder ───────────────────────────── */}
          <FormationBuilder army={army} actions={actions} />

          {/* Hold */}
          <button
            className="flex items-center gap-1.5 text-[10px] text-muted-foreground hover:text-foreground px-2 py-1 rounded hover:bg-white/5 border border-border/20 transition-colors"
            onClick={() => holdArmyOrder(army.id)}
          >
            <PauseCircle className="w-3 h-3" /> Bekle
          </button>

          {/* Move */}
          <div className="flex gap-1">
            <select
              className="flex-1 bg-background/60 border border-border/30 rounded text-[10px] text-foreground px-1 py-0.5"
              value={moveTarget}
              onChange={(e) => setMoveTarget(e.target.value)}
            >
              <option value="">— Eyalet seç (Taşı) —</option>
              {allNeighbors.map((nid) => {
                const np = state.provinces[nid];
                const name = PROVINCES_BY_ID.get(nid)?.name ?? nid;
                const owner = np?.ownerCountryIso3 ?? "?";
                return (
                  <option key={nid} value={nid}>{name} ({owner})</option>
                );
              })}
            </select>
            <button
              className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 disabled:opacity-40"
              disabled={!moveTarget}
              onClick={() => { if (moveTarget) { moveArmyOrder(army.id, moveTarget); setMoveTarget(""); } }}
            >
              <MoveRight className="w-3 h-3" /> Taşı
            </button>
          </div>

          {/* Attack */}
          {enemyNeighbors.length > 0 && (
            <div className="flex gap-1">
              <select
                className="flex-1 bg-background/60 border border-border/30 rounded text-[10px] text-foreground px-1 py-0.5"
                value={attackTarget}
                onChange={(e) => setAttackTarget(e.target.value)}
              >
                <option value="">— Düşman eyalet (Saldır) —</option>
                {enemyNeighbors.map((nid) => {
                  const name = PROVINCES_BY_ID.get(nid)?.name ?? nid;
                  return <option key={nid} value={nid}>{name}</option>;
                })}
              </select>
              <button
                className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-red-500/30 text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                disabled={!attackTarget}
                onClick={() => { if (attackTarget) { attackArmyOrder(army.id, attackTarget); setAttackTarget(""); } }}
              >
                <Swords className="w-3 h-3" /> Saldır
              </button>
            </div>
          )}

          {/* Retreat */}
          {ownNeighbors.length > 0 && (
            <div className="flex gap-1">
              <select
                className="flex-1 bg-background/60 border border-border/30 rounded text-[10px] text-foreground px-1 py-0.5"
                value={retreatTarget}
                onChange={(e) => setRetreatTarget(e.target.value)}
              >
                <option value="">— Geri çekilme noktası —</option>
                {ownNeighbors.map((nid) => {
                  const name = PROVINCES_BY_ID.get(nid)?.name ?? nid;
                  return <option key={nid} value={nid}>{name}</option>;
                })}
              </select>
              <button
                className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-orange-500/30 text-orange-400 hover:bg-orange-500/10 disabled:opacity-40"
                disabled={!retreatTarget}
                onClick={() => { if (retreatTarget) { retreatArmyOrder(army.id, retreatTarget); setRetreatTarget(""); } }}
              >
                <RotateCcw className="w-3 h-3" /> Çekil
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Recruit panel ─────────────────────────────────────────────────────────────

type DomainTab = "land" | "air";

function RecruitPanel({ playerCountryIso3, state, fmtFull, actions }: MilitaryTabProps) {
  const recruit = actions.recruit;
  const treasury = state.treasury?.[playerCountryIso3] ?? 0;

  const ownedProvinces = useMemo(() => {
    return Object.entries(state.provinces)
      .filter(([, p]) => p.ownerCountryIso3 === playerCountryIso3)
      .map(([id]) => ({ id, name: PROVINCES_BY_ID.get(id)?.name ?? id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.provinces, playerCountryIso3]);

  const available  = useMemo(() => recruitableUnitTypesFor(state, playerCountryIso3), [state, playerCountryIso3]);
  const isUnlocked = (uid: UnitTypeId) => available.includes(uid);

  const [counts, setCounts]         = useState<Partial<Record<UnitTypeId, number>>>({});
  const [domainTab, setDomainTab]   = useState<DomainTab>("land");
  const [landProvinceId, setLandProvinceId] = useState<string>(() => ownedProvinces[0]?.id ?? "");
  const [lastResult, setLastResult] = useState<{ msg: string; ok: boolean } | null>(null);
  const [posMap, setPosMap]         = useState<Map<UnitTypeId, RowPos>>(new Map());

  const setCount = (uid: UnitTypeId, val: number) =>
    setCounts((c) => ({ ...c, [uid]: Math.max(0, val) }));

  const activeEntries = useMemo(
    () => (Object.entries(counts) as [UnitTypeId, number][]).filter(([, n]) => n > 0),
    [counts],
  );

  const totalTroops = activeEntries.reduce((s, [, n]) => s + n, 0);
  const totalCost   = activeEntries.reduce((s, [id, n]) => s + UNIT_TYPES[id].buildCost * n, 0);
  const canAfford   = treasury >= totalCost;

  // Only land and air units — naval units are handled in the Naval panel
  // domainTab is already constrained to "air" | "land" so the !== "sea" guard
  // is redundant and triggers a TS2367 "no overlap" error.
  const visibleUnits = UNIT_TYPE_IDS.filter(
    (uid) => UNIT_TYPES[uid].domain === domainTab,
  );

  const activeUnitIds = activeEntries.map(([id]) => id);
  const activeCounts  = Object.fromEntries(activeEntries) as Partial<Record<UnitTypeId, number>>;

  function cyclePos(uid: UnitTypeId) {
    const cur = posMap.get(uid) ?? "front";
    const nxt = NEXT_POS[cur];
    const newMap = new Map(posMap);
    if (nxt === "front") newMap.delete(uid); else newMap.set(uid, nxt);
    setPosMap(newMap);
  }

  async function doDeployAll() {
    if (activeEntries.length === 0) return;
    let allOk = true;
    let deployedArmyId: string | undefined;
    for (const [uid, n] of activeEntries) {
      if (n <= 0 || !isUnlocked(uid)) continue;
      const result = recruit(landProvinceId, uid, n);
      if (!result.ok) { allOk = false; }
      else if (!deployedArmyId && result.armyId) deployedArmyId = result.armyId;
    }
    if (deployedArmyId) {
      actions.setFormation(deployedArmyId, {
        front: activeUnitIds.filter(u => (posMap.get(u) ?? "front") === "front"),
        flank: activeUnitIds.filter(u => posMap.get(u) === "flank"),
        back:  activeUnitIds.filter(u => posMap.get(u) === "back"),
      });
    }
    setLastResult({ msg: allOk ? "✓ Ordu konuşlandırıldı" : "⚠ Bazı birimler konuşlandırılamadı", ok: allOk });
    setTimeout(() => setLastResult(null), 3000);
    if (allOk) { setCounts({}); setPosMap(new Map()); }
  }

  return (
    <div className="flex flex-col gap-0">
      {/* ── Unit picker ─────────────────────────────────── */}
      <div className="flex flex-col gap-2 border-b border-border/20 px-3 py-3">

        {/* Domain tabs — sea removed, handled in Naval panel */}
        <div className="flex gap-1">
          {(["land", "air"] as DomainTab[]).map((d) => {
            const labels: Record<DomainTab, string> = { land: "⚔ Kara", air: "✈ Hava" };
            return (
              <button key={d} onClick={() => setDomainTab(d)}
                className={`flex-1 py-1 text-[9px] font-bold uppercase tracking-wider rounded border transition-all ${
                  domainTab === d
                    ? "border-amber-500/60 bg-amber-500/10 text-amber-300"
                    : "border-border/20 text-muted-foreground hover:border-border/40 hover:text-foreground"
                }`}
              >
                {labels[d]}
              </button>
            );
          })}
        </div>

        {/* Unit rows */}
        <div className="flex flex-col gap-1">
          {visibleUnits.map((uid) => {
            const def      = UNIT_TYPES[uid];
            const unlocked = isUnlocked(uid);
            const n        = counts[uid] ?? 0;
            const active   = n > 0;
            return (
              <div key={uid}
                className={`rounded border px-2 py-1.5 transition-all ${
                  active    ? "border-blue-500/40 bg-blue-950/20"
                  : unlocked ? "border-border/20 hover:border-border/40"
                  : "border-border/10 opacity-35"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <DomainIcon domain={def.domain} unitId={uid} className="w-3 h-3" />
                  <span className={`text-[10px] flex-1 font-serif leading-none ${active ? "text-foreground" : unlocked ? "text-muted-foreground" : "text-muted-foreground/50"}`}>
                    {def.labelTr}
                  </span>
                  {unlocked
                    ? <span className="text-[9px] font-mono text-amber-400/60 shrink-0">{fmtGold(def.buildCost)}/u</span>
                    : <span className="text-[9px] text-red-400/50 italic shrink-0">Fabrika yok</span>}
                </div>
                {unlocked && (
                  <WheelCounter value={n} active={active} onChange={(v) => setCount(uid, v)} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Formation + deploy ──────────────────────────── */}
      <div className="flex flex-col gap-2 px-3 py-3">

        {activeUnitIds.length > 0 && (
          <div className="flex flex-col gap-1">
            <div className="text-[8px] uppercase tracking-widest text-muted-foreground/60 leading-none">
              Kuruluş Düzeni
            </div>
            <FormationZoneBuilder
              unitIds={activeUnitIds}
              posMap={posMap}
              onCycle={cyclePos}
              counts={activeCounts}
            />
          </div>
        )}

        {/* Province selector */}
        <div>
          <div className="text-[8px] uppercase tracking-widest text-muted-foreground/60 mb-1">📍 Konuşlanma İli</div>
          <select value={landProvinceId} onChange={(e) => setLandProvinceId(e.target.value)}
            className="w-full bg-background/60 border border-border/30 rounded text-[10px] text-foreground px-2 py-1">
            {ownedProvinces.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        {totalTroops > 0 && (
          <div className="flex items-center justify-between rounded border border-border/20 bg-card/20 px-2.5 py-1.5">
            <span className="text-[10px] font-mono font-bold text-amber-300">{totalTroops.toLocaleString()} asker</span>
            <span className={`text-[10px] font-mono font-bold ${canAfford ? "text-amber-400" : "text-red-400"}`}>{fmtGold(totalCost)}</span>
          </div>
        )}

        {available.filter(uid => UNIT_TYPES[uid].domain !== "sea").length === 0 && (
          <div className="flex items-center gap-1.5 text-[9px] text-amber-400/70 bg-amber-950/30 border border-amber-500/20 rounded px-2 py-1.5">
            <Factory className="w-3 h-3 shrink-0" />
            <span>Fabrika olmadan birlik işe alamazsınız</span>
          </div>
        )}

        <button
          disabled={totalTroops === 0 || !canAfford || !landProvinceId}
          onClick={doDeployAll}
          className={`w-full py-2 rounded border text-[10px] font-bold tracking-wide transition-all ${
            totalTroops === 0
              ? "border-border/20 text-muted-foreground/40 cursor-not-allowed"
              : !canAfford
                ? "border-red-500/40 bg-red-950/20 text-red-400 cursor-not-allowed"
                : "border-blue-500/50 bg-blue-900/30 text-blue-200 hover:bg-blue-900/50"
          }`}
        >
          {totalTroops === 0 ? "Birlik Seç" : !canAfford ? "Yetersiz Hazine" : `⚔ Konuşlandır — ${fmtGold(totalCost)}`}
        </button>

        {lastResult && (
          <p className={`text-[9px] text-center ${lastResult.ok ? "text-emerald-400" : "text-amber-400"}`}>
            {lastResult.msg}
          </p>
        )}
      </div>
    </div>
  );
}

// ── Commander panel ───────────────────────────────────────────────────────────

function CommandersPanel({
  playerCountryIso3,
  state,
  actions,
}: {
  playerCountryIso3: string;
  state: GameState;
  actions: MilitaryActions;
}) {
  const recruitNewCommander   = actions.recruitCommander;
  const assignCommanderToArmy = actions.assignCommander;
  const [newName, setNewName] = useState("");
  const [showInput, setShowInput] = useState(false);

  const commanders = Object.values(state.commanders ?? {}).filter(
    (c) => c.countryIso3 === playerCountryIso3,
  );
  const playerArmies = Object.values(state.armies ?? {}).filter(
    (a) => a.countryIso3 === playerCountryIso3,
  );

  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* Commander list */}
      {commanders.length === 0 ? (
        <div className="flex flex-col items-center py-4 gap-1">
          <Star className="w-6 h-6 text-muted-foreground/30" />
          <p className="text-xs text-muted-foreground text-center">Henüz komutan yok</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {commanders.map((c) => {
            const assignedArmy = c.assignedArmyId ? state.armies?.[c.assignedArmyId] : undefined;
            const assignedProv = assignedArmy ? PROVINCES_BY_ID.get(assignedArmy.provinceId)?.name : undefined;
            return (
              <div key={c.id} className="rounded border border-border/20 bg-card/30 px-2 py-1.5">
                <div className="flex items-center gap-2">
                  <Star className="w-3 h-3 text-yellow-400" />
                  <span className="text-[10px] font-serif font-semibold flex-1 text-foreground">{c.name}</span>
                  <span className="text-[9px] text-yellow-400/80 font-mono">Lv{c.level}</span>
                  <span className="text-[9px] text-muted-foreground font-mono">XP {c.xp}/{100}</span>
                </div>
                <div className="mt-1 flex items-center gap-1">
                  <span className="text-[9px] text-muted-foreground">Ordu:</span>
                  <select
                    className="flex-1 bg-background/60 border border-border/20 rounded text-[9px] text-foreground px-1"
                    value={c.assignedArmyId ?? ""}
                    onChange={(e) => assignCommanderToArmy(c.id, e.target.value || null)}
                  >
                    <option value="">— Atanmamış —</option>
                    {playerArmies.map((a) => (
                      <option key={a.id} value={a.id}>
                        {PROVINCES_BY_ID.get(a.provinceId)?.name ?? a.provinceId} ({fmtNum(armyHeadcount(a))})
                      </option>
                    ))}
                  </select>
                </div>
                {assignedProv && (
                  <p className="text-[8px] text-muted-foreground/60 mt-0.5 pl-5">{assignedProv}'da görevde</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Recruit commander */}
      {showInput ? (
        <div className="flex gap-1">
          <input
            className="flex-1 bg-background/60 border border-border/30 rounded text-[10px] text-foreground px-2 py-1"
            placeholder="Komutan adı..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={30}
          />
          <button
            className="text-[10px] px-2 py-1 rounded border border-amber-600/30 text-amber-400 hover:bg-amber-900/20 disabled:opacity-40"
            disabled={!newName.trim()}
            onClick={() => {
              recruitNewCommander(newName.trim());
              setNewName("");
              setShowInput(false);
            }}
          >
            Ekle
          </button>
          <button
            className="text-[9px] px-1.5 py-1 rounded border border-border/20 text-muted-foreground hover:text-foreground"
            onClick={() => setShowInput(false)}
          >
            İptal
          </button>
        </div>
      ) : (
        <button
          className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded border border-border/30 text-muted-foreground hover:text-foreground hover:border-border/50 text-[10px] transition-colors"
          onClick={() => setShowInput(true)}
        >
          <UserPlus className="w-3 h-3" /> Komutan İşe Al
        </button>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

type MilTab = "armies" | "recruit" | "commanders";

export function MilitaryTab({ playerCountryIso3, state, fmtFull, actions }: MilitaryTabProps) {
  const [activeTab, setActiveTab] = useState<MilTab>("armies");

  const armies = useMemo(
    () => armiesOf(state, playerCountryIso3),
    [state, playerCountryIso3],
  );
  const underArms = useMemo(() => totalUnderArms(state, playerCountryIso3), [state, playerCountryIso3]);
  const pop       = useMemo(() => countryPopulation(state, playerCountryIso3), [state, playerCountryIso3]);
  const cap       = useMemo(() => maxRecruitablePopulation(state, playerCountryIso3), [state, playerCountryIso3]);
  const burden    = useMemo(() => militaryEconomicBurden(state, playerCountryIso3), [state, playerCountryIso3]);
  const burdenHigh = burden > 1.5;

  const TABS: { id: MilTab; label: string }[] = [
    { id: "armies",     label: `Ordular (${armies.length})` },
    { id: "recruit",    label: "İşe Al" },
    { id: "commanders", label: "Komutan" },
  ];

  return (
    <div className="flex flex-col">
      {/* Top manpower summary */}
      <div className="px-3 pt-2 pb-1.5 border-b border-border/20">
        <div className="flex items-center justify-between text-[10px] mb-1">
          <span className="text-muted-foreground flex items-center gap-1">
            <Users className="w-3 h-3 text-blue-400" /> Silah Altında
          </span>
          <span className="font-mono tabular-nums text-amber-300 font-bold">{fmtFull(underArms)}</span>
        </div>
        <Bar value={underArms} max={cap} color={burdenHigh ? "bg-red-400" : "bg-amber-400"} />
        <div className="flex items-center justify-between text-[8px] text-muted-foreground mt-0.5">
          <span>Kapasite: {fmtFull(cap)}</span>
          {burdenHigh && (
            <span className="flex items-center gap-0.5 text-orange-400">
              <AlertTriangle className="w-2.5 h-2.5" /> Yük {burden.toFixed(1)}x
            </span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border/20 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={`px-2 py-1.5 text-[9px] uppercase tracking-wider whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "text-amber-300 border-b-2 border-amber-400 -mb-px"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 280px)" }}>
        {activeTab === "armies" && (
          <div className="px-3 py-3 flex flex-col gap-2">
            {armies.length === 0 ? (
              <div className="flex flex-col items-center py-6 gap-2">
                <Shield className="w-8 h-8 text-muted-foreground/30" />
                <p className="text-xs text-muted-foreground text-center font-serif">Aktif ordu yok</p>
              </div>
            ) : (
              armies
                .sort((a, b) => armyHeadcount(b) - armyHeadcount(a))
                .slice(0, 20)
                .map((army) => (
                  <ArmyCard
                    key={army.id}
                    army={army}
                    playerCountryIso3={playerCountryIso3}
                    state={state}
                    actions={actions}
                  />
                ))
            )}
          </div>
        )}
        {activeTab === "recruit" && (
          <RecruitPanel playerCountryIso3={playerCountryIso3} state={state} fmtFull={fmtFull} actions={actions} />
        )}
        {activeTab === "commanders" && (
          <CommandersPanel playerCountryIso3={playerCountryIso3} state={state} actions={actions} />
        )}
      </div>
    </div>
  );
}
