/**
 * BuildingsTab — "Binalar" panel tab
 *
 * Three sub-sections:
 *   Askeri   → military factories (same content as MilitaryTab's FactoryPanel)
 *   Ekonomi  → economy buildings (farms, marketplaces, ports, infrastructure)
 *   Araştırma → research buildings (libraries, universities, laboratories)
 */

import { useState } from "react";
import {
  Factory,
  Wheat,
  ShoppingBag,
  Anchor,
  Construction,
  BookOpen,
  GraduationCap,
  FlaskConical,
  Hammer,
} from "lucide-react";
import {
  FACTORY_DEFS,
  FACTORY_TYPE_IDS,
  factoryCostForLevel,
  ECONOMY_BUILDING_DEFS,
  ECONOMY_BUILDING_IDS,
  RESEARCH_BUILDING_DEFS,
  RESEARCH_BUILDING_IDS,
  economyBuildingCostForLevel,
  researchBuildingCostForLevel,
  arsenalCostForLevel,
  OIL_PROVINCES,
  OIL_PRODUCING_COUNTRIES,
  OIL_WELL_BASE_COST,
  PROVINCES_BY_ID,
  type FactoryType,
  type EconomyBuildingType,
  type ResearchBuildingType,
  type BuildingQueueItem,
  type GameState,
} from "@workspace/game-engine";
import { Droplet } from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Group consecutive queue items by a key. Same-type items added back-to-back
 *  collapse into one row showing count + ticks of the first (active) item. */
function groupQueue<T>(items: T[], getKey: (item: T) => string): { key: string; count: number; firstTicks: number }[] {
  const groups: { key: string; count: number; firstTicks: number }[] = [];
  for (const item of items) {
    const key = getKey(item);
    const last = groups[groups.length - 1];
    // collapse into the previous group only if same building type
    if (last && last.key === key) {
      last.count++;
    } else {
      groups.push({ key, count: 1, firstTicks: (item as unknown as { ticksRemaining: number }).ticksRemaining });
    }
  }
  return groups;
}

function fmtGold(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M₺";
  return Math.round(n).toLocaleString() + "₺";
}

// ── Economy building icon map ─────────────────────────────────────────────────

const ECO_ICONS: Record<EconomyBuildingType, React.ReactNode> = {
  farm:           <Wheat        className="w-3 h-3 text-green-400/80 shrink-0" />,
  marketplace:    <ShoppingBag  className="w-3 h-3 text-amber-400/80 shrink-0" />,
  port:           <Anchor       className="w-3 h-3 text-sky-400/80   shrink-0" />,
  infrastructure: <Construction className="w-3 h-3 text-orange-400/80 shrink-0" />,
};

const RESEARCH_ICONS: Record<ResearchBuildingType, React.ReactNode> = {
  library:    <BookOpen       className="w-3 h-3 text-violet-400/80 shrink-0" />,
  university: <GraduationCap  className="w-3 h-3 text-indigo-400/80 shrink-0" />,
  laboratory: <FlaskConical   className="w-3 h-3 text-cyan-400/80   shrink-0" />,
};

// ── Public interface ──────────────────────────────────────────────────────────

export interface BuildingActions {
  buildFactory:          (type: FactoryType)          => { ok: boolean; reason?: string };
  buildEconomyBuilding:  (type: EconomyBuildingType)  => { ok: boolean; reason?: string };
  buildResearchBuilding: (type: ResearchBuildingType) => { ok: boolean; reason?: string };
  buildOilWell?:         (provinceId: string)         => { ok: boolean; reason?: string };
  buildPort?:            (provinceId: string)         => { ok: boolean; reason?: string };
  /** Build or upgrade a missile arsenal at a specific province. */
  buildArsenal?:         (provinceId: string)         => { ok: boolean; reason?: string };
}

/** Called when the player clicks İnşa Et on any building — Game.tsx shows a province-selection map overlay. */
export type BuildRequestCategory = "factory" | "economy" | "research" | "oil_well" | "arsenal" | "port";

interface Props {
  playerCountryIso3: string;
  state: GameState;
  fmtFull: (n: number) => string;
  actions: BuildingActions;
  onBuildRequest: (type: string, category: BuildRequestCategory) => void;
}

type SubTab = "askeri" | "ekonomi" | "arastirma";

// ── Main component ────────────────────────────────────────────────────────────

export function BuildingsTab({ playerCountryIso3, state, fmtFull, actions, onBuildRequest }: Props) {
  const [sub, setSub] = useState<SubTab>("askeri");

  const SUB_TABS: { id: SubTab; label: string }[] = [
    { id: "askeri",    label: "Askeri"    },
    { id: "ekonomi",   label: "Ekonomi"   },
    { id: "arastirma", label: "Araştırma" },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Sub-tab row */}
      <div className="flex border-b border-border/40 bg-background/20 flex-shrink-0">
        {SUB_TABS.map((st) => (
          <button
            key={st.id}
            onClick={() => setSub(st.id)}
            className={`flex-1 text-[9px] font-serif py-1.5 transition-colors
              ${sub === st.id
                ? "text-primary border-b-2 border-primary bg-primary/5"
                : "text-muted-foreground hover:text-foreground border-b-2 border-transparent"}`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {sub === "askeri"    && <MilitaryBuildingsPanel    playerCountryIso3={playerCountryIso3} state={state} fmtFull={fmtFull} actions={actions} onBuildRequest={onBuildRequest} />}
        {sub === "ekonomi"   && <EconomyBuildingsPanel     playerCountryIso3={playerCountryIso3} state={state} fmtFull={fmtFull} actions={actions} onBuildRequest={onBuildRequest} />}
        {sub === "arastirma" && <ResearchBuildingsPanel    playerCountryIso3={playerCountryIso3} state={state} fmtFull={fmtFull} actions={actions} onBuildRequest={onBuildRequest} />}
      </div>
    </div>
  );
}

// ── Military buildings sub-panel ──────────────────────────────────────────────

function MilitaryBuildingsPanel({ playerCountryIso3, state, fmtFull, actions, onBuildRequest }: Props) {
  const treasury  = state.treasury?.[playerCountryIso3] ?? 0;
  const factories = (state.militaryFactories?.[playerCountryIso3] ?? {}) as Partial<Record<FactoryType, number>>;
  const queue     = (state.factoryQueue ?? []).filter((q: { countryIso3: string; factoryType: FactoryType; ticksRemaining: number; id: string }) => q.countryIso3 === playerCountryIso3);
  const factoryGroups = groupQueue(queue, (q) => q.factoryType);

  // Arsenal data
  const arsenals = (state.arsenals ?? {}) as Record<string, number>;
  // Top 8 most-populated provinces owned by player
  const ownedProvinces = Object.entries(state.provinces)
    .filter(([, p]) => p.ownerCountryIso3 === playerCountryIso3)
    .sort(([, a], [, b]) => b.population - a.population)
    .slice(0, 8);

  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* Construction queue */}
      {factoryGroups.length > 0 && (
        <Section label="İnşaat Kuyruğu">
          {factoryGroups.map((g) => (
            <QueueRow key={g.key}
              icon={<Factory className="w-3 h-3 text-purple-400/70 shrink-0" />}
              label={FACTORY_DEFS[g.key as FactoryType]?.labelTr}
              ticks={g.firstTicks}
              count={g.count}
              color="purple"
            />
          ))}
        </Section>
      )}

      {/* Active factories */}
      {Object.entries(factories).some(([, lvl]) => (lvl ?? 0) > 0) && (
        <Section label="Aktif Fabrikalar">
          {Object.entries(factories)
            .filter(([, lvl]) => (lvl ?? 0) > 0)
            .map(([type, lvl]) => (
              <BuiltRow key={type}
                icon={<Factory className="w-3 h-3 text-purple-400/70 shrink-0" />}
                label={FACTORY_DEFS[type as FactoryType]?.labelTr ?? type}
                level={lvl ?? 0}
                color="purple"
              />
            ))}
        </Section>
      )}

      {/* Build new — province selection handled by Game.tsx building-mode HUD */}
      <Section label="Fabrika İnşa Et">
        {FACTORY_TYPE_IDS.map((type) => {
          const def   = FACTORY_DEFS[type];
          const lvl   = factories[type] ?? 0;
          const cost  = factoryCostForLevel(type, lvl);
          const inQ   = queue.some((q) => q.factoryType === type);
          return (
            <BuildRow key={type}
              icon={<Factory className="w-3 h-3 text-purple-400/70 shrink-0" />}
              label={def.labelTr}
              description={def.produces.length > 0 ? `Üretir: ${def.produces.join(", ")}` : "Füze üretimini açar"}
              level={lvl}
              cost={cost}
              treasury={treasury}
              canAfford={treasury >= cost}
              inQueue={inQ}
              fmtFull={fmtFull}
              onBuild={() => onBuildRequest(type, "factory")}
            />
          );
        })}
      </Section>

      {/* Arsenal section */}
      <Section label="🏭 Füze Cephaneliği">
        {/* Existing arsenals */}
        {Object.entries(arsenals).length > 0 && (
          <div className="flex flex-col gap-1 mb-1">
            {Object.entries(arsenals).map(([pid, lvl]) => {
              const provName = PROVINCES_BY_ID.get(pid)?.name ?? pid.split("-").slice(0, 2).join("-");
              return (
                <BuiltRow
                  key={pid}
                  icon={<span className="text-[11px]">🚀</span>}
                  label={provName}
                  level={lvl ?? 0}
                  color="violet"
                />
              );
            })}
          </div>
        )}
        {/* Build / upgrade — province selected on map like other buildings */}
        <BuildRow
          icon={<span className="text-[11px]">🚀</span>}
          label="Füze Cephaneliği İnşa / Yükselt"
          description="Füze depolar ve üretim yapar. Haritadan herhangi bir ilinizi seçin."
          level={Object.values(arsenals).length}
          cost={arsenalCostForLevel(0)}
          treasury={treasury}
          canAfford={treasury >= arsenalCostForLevel(0)}
          inQueue={false}
          fmtFull={fmtFull}
          onBuild={() => onBuildRequest("arsenal", "arsenal")}
        />
      </Section>
    </div>
  );
}

// ── Economy buildings sub-panel ───────────────────────────────────────────────

function EconomyBuildingsPanel({ playerCountryIso3, state, fmtFull, onBuildRequest }: Props) {
  const treasury   = state.treasury?.[playerCountryIso3] ?? 0;
  const ecoBuilds  = (state.economyBuildings?.[playerCountryIso3] ?? {}) as Partial<Record<EconomyBuildingType, number>>;
  const queue      = (state.buildingQueue ?? []).filter(
    (q: BuildingQueueItem) => q.countryIso3 === playerCountryIso3 && q.category === "economy",
  );
  const researchPts = Math.round(state.researchPoints?.[playerCountryIso3] ?? 0);

  // Show current income bonuses as a summary
  const agriBonus  = (ecoBuilds.farm           ?? 0) * 10;
  const tradeBonus = (ecoBuilds.marketplace    ?? 0) * 10 + (ecoBuilds.port ?? 0) * 12;
  const mgmtBonus  = (ecoBuilds.infrastructure ?? 0) * 8;

  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* Active bonuses summary */}
      {(agriBonus + tradeBonus + mgmtBonus) > 0 && (
        <div className="bg-emerald-950/20 border border-emerald-800/20 rounded p-2 flex flex-col gap-0.5">
          <p className="text-[9px] uppercase tracking-widest text-emerald-400/70 font-bold mb-0.5">Aktif Bonuslar</p>
          {agriBonus  > 0 && <BonusLine label="Tarım"   value={`+%${agriBonus}`}  color="green"  />}
          {tradeBonus > 0 && <BonusLine label="Ticaret" value={`+%${tradeBonus}`} color="amber"  />}
          {mgmtBonus  > 0 && <BonusLine label="Yönetim" value={`-%${mgmtBonus}`}  color="orange" />}
        </div>
      )}

      {/* Construction queue */}
      {queue.length > 0 && (
        <Section label="İnşaat Kuyruğu">
          {groupQueue(queue, (q) => q.buildingType).map((g) => (
            <QueueRow key={g.key}
              icon={ECO_ICONS[g.key as EconomyBuildingType]}
              label={ECONOMY_BUILDING_DEFS[g.key as EconomyBuildingType]?.labelTr}
              ticks={g.firstTicks}
              count={g.count}
              color="emerald"
            />
          ))}
        </Section>
      )}

      {/* Built buildings */}
      {ECONOMY_BUILDING_IDS.some((t) => (ecoBuilds[t] ?? 0) > 0) && (
        <Section label="Mevcut Binalar">
          {ECONOMY_BUILDING_IDS.filter((t) => (ecoBuilds[t] ?? 0) > 0).map((type) => (
            <BuiltRow key={type}
              icon={ECO_ICONS[type]}
              label={ECONOMY_BUILDING_DEFS[type].labelTr}
              level={ecoBuilds[type] ?? 0}
              color="emerald"
            />
          ))}
        </Section>
      )}

      {/* Oil Wells — shown for oil-producing countries; clicking requests province selection */}
      {OIL_PRODUCING_COUNTRIES.has(playerCountryIso3) && (() => {
        const wellEntries = Object.entries((state.oilWells ?? {}) as Record<string, number>)
          .filter(([pid]) => OIL_PROVINCES.has(pid) && state.provinces[pid]?.ownerCountryIso3 === playerCountryIso3);
        const nextCost = Math.round(OIL_WELL_BASE_COST * Math.pow(1.5, wellEntries.length));
        return (
          <Section label="⛽ Petrol Sondajları">
            {wellEntries.map(([pid, lvl]) => {
              const sp = PROVINCES_BY_ID.get(pid);
              return (
                <BuiltRow key={pid}
                  icon={<Droplet className="w-3 h-3 text-blue-400/80 shrink-0" />}
                  label={sp?.name ?? pid}
                  level={lvl ?? 0}
                  color="blue"
                />
              );
            })}
            <BuildRow
              icon={<Droplet className="w-3 h-3 text-blue-400/70 shrink-0" />}
              label="Petrol Sondajı"
              description="Petrol üretimini +%50 artırır (il başına)"
              level={wellEntries.length}
              cost={nextCost}
              treasury={treasury}
              canAfford={treasury >= nextCost}
              inQueue={false}
              fmtFull={fmtFull}
              onBuild={() => onBuildRequest("oil_well", "oil_well")}
            />
          </Section>
        );
      })()}

      {/* Build new */}
      <Section label="Bina İnşa Et">
        {ECONOMY_BUILDING_IDS.map((type) => {
          const def  = ECONOMY_BUILDING_DEFS[type];
          const lvl  = ecoBuilds[type] ?? 0;
          const cost = economyBuildingCostForLevel(type, lvl);
          const inQ  = queue.some((q) => q.buildingType === type);
          return (
            <BuildRow key={type}
              icon={ECO_ICONS[type]}
              label={def.labelTr}
              description={def.descriptionTr}
              level={lvl}
              cost={cost}
              treasury={treasury}
              canAfford={treasury >= cost}
              inQueue={inQ}
              fmtFull={fmtFull}
              onBuild={() => onBuildRequest(type, "economy")}
            />
          );
        })}
      </Section>

      {researchPts > 0 && (
        <p className="text-[9px] text-center text-violet-400/60">
          Araştırma Puanı: {researchPts.toLocaleString("tr-TR")}
        </p>
      )}
    </div>
  );
}

// ── Research buildings sub-panel ──────────────────────────────────────────────

function ResearchBuildingsPanel({ playerCountryIso3, state, fmtFull, onBuildRequest }: Props) {
  const treasury      = state.treasury?.[playerCountryIso3] ?? 0;
  const resBuilds     = (state.researchBuildings?.[playerCountryIso3] ?? {}) as Partial<Record<ResearchBuildingType, number>>;
  const researchPts   = Math.round(state.researchPoints?.[playerCountryIso3] ?? 0);
  const queue         = (state.buildingQueue ?? []).filter(
    (q: BuildingQueueItem) => q.countryIso3 === playerCountryIso3 && q.category === "research",
  );

  // Total research per tick
  const rpt =
    (resBuilds.library    ?? 0) * RESEARCH_BUILDING_DEFS.library.researchPerTick +
    (resBuilds.university ?? 0) * RESEARCH_BUILDING_DEFS.university.researchPerTick +
    (resBuilds.laboratory ?? 0) * RESEARCH_BUILDING_DEFS.laboratory.researchPerTick;

  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* Research stats */}
      <div className="bg-violet-950/20 border border-violet-800/20 rounded p-2 flex justify-between items-center">
        <div>
          <p className="text-[9px] text-muted-foreground">Araştırma Puanı</p>
          <p className="text-sm font-bold text-violet-300">{researchPts.toLocaleString("tr-TR")}</p>
        </div>
        <div className="text-right">
          <p className="text-[9px] text-muted-foreground">Tur başı kazanım</p>
          <p className="text-xs font-mono text-violet-400">+{rpt} / tur</p>
        </div>
      </div>

      {/* Construction queue */}
      {queue.length > 0 && (
        <Section label="İnşaat Kuyruğu">
          {groupQueue(queue, (q) => q.buildingType).map((g) => (
            <QueueRow key={g.key}
              icon={RESEARCH_ICONS[g.key as ResearchBuildingType]}
              label={RESEARCH_BUILDING_DEFS[g.key as ResearchBuildingType]?.labelTr}
              ticks={g.firstTicks}
              count={g.count}
              color="violet"
            />
          ))}
        </Section>
      )}

      {/* Built buildings */}
      {RESEARCH_BUILDING_IDS.some((t) => (resBuilds[t] ?? 0) > 0) && (
        <Section label="Mevcut Binalar">
          {RESEARCH_BUILDING_IDS.filter((t) => (resBuilds[t] ?? 0) > 0).map((type) => (
            <BuiltRow key={type}
              icon={RESEARCH_ICONS[type]}
              label={RESEARCH_BUILDING_DEFS[type].labelTr}
              level={resBuilds[type] ?? 0}
              color="violet"
            />
          ))}
        </Section>
      )}

      {/* Build new */}
      <Section label="Araştırma Binası İnşa Et">
        {RESEARCH_BUILDING_IDS.map((type) => {
          const def  = RESEARCH_BUILDING_DEFS[type];
          const lvl  = resBuilds[type] ?? 0;
          const cost = researchBuildingCostForLevel(type, lvl);
          const inQ  = queue.some((q) => q.buildingType === type);
          return (
            <BuildRow key={type}
              icon={RESEARCH_ICONS[type]}
              label={def.labelTr}
              description={def.descriptionTr}
              level={lvl}
              cost={cost}
              treasury={treasury}
              canAfford={treasury >= cost}
              inQueue={inQ}
              fmtFull={fmtFull}
              onBuild={() => onBuildRequest(type, "research")}
            />
          );
        })}
      </Section>
    </div>
  );
}

// ── Shared micro-components ───────────────────────────────────────────────────

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold mb-1">{label}</p>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

function QueueRow({ icon, label, ticks, count = 1, color }: { icon: React.ReactNode; label: string; ticks: number; count?: number; color: string }) {
  return (
    <div className={`flex items-center justify-between text-[10px] px-2 py-1 rounded bg-${color}-950/20 border border-${color}-800/20`}>
      <span className="flex items-center gap-1.5 text-foreground/70 italic font-serif">
        {icon}
        {label}
        {count > 1 && <span className={`text-${color}-400 font-mono ml-0.5`}>×{count}</span>}
      </span>
      <span className={`text-${color}-400 font-mono`}>{ticks} tur kaldı</span>
    </div>
  );
}

function BuiltRow({ icon, label, level, color }: { icon: React.ReactNode; label: string; level: number; color: string }) {
  return (
    <div className="flex items-center justify-between px-2 py-1 rounded border border-border/20 bg-background/30">
      <span className="flex items-center gap-1.5 text-[10px] font-serif text-foreground/80">{icon}{label}</span>
      <span className={`text-[10px] text-${color}-400 font-mono`}>Seviye {level}</span>
    </div>
  );
}

function BuildRow({
  icon, label, description, level, cost, treasury, canAfford, inQueue, fmtFull, onBuild,
}: {
  icon: React.ReactNode; label: string; description: string;
  level: number; cost: number; treasury: number; canAfford: boolean; inQueue: boolean;
  fmtFull: (n: number) => string;
  onBuild: () => void;
}) {
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 rounded border border-border/20 hover:border-border/40 bg-background/20">
      {icon}
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-serif text-foreground/80 leading-tight">{label}</p>
        <p className="text-[9px] text-muted-foreground leading-tight truncate">{description}</p>
      </div>
      <span className="text-[9px] text-muted-foreground font-mono shrink-0">Sv.{level}</span>
      <button
        className="text-[9px] px-1.5 py-0.5 rounded border border-amber-600/30 text-amber-400 hover:bg-amber-900/20 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        disabled={!canAfford || inQueue}
        title={canAfford ? `Maliyet: ${fmtFull(cost)} ₺ — Hazine: ${fmtGold(treasury)}` : `Yetersiz hazine (${fmtGold(treasury)})`}
        onClick={onBuild}
      >
        {inQueue ? "Kuyrukta" : fmtGold(cost)}
      </button>
    </div>
  );
}

function BonusLine({ label, value, color }: { label: string; value: string; color: string }) {
  const textColor = color === "green" ? "text-green-400" : color === "amber" ? "text-amber-400" : "text-orange-400";
  return (
    <div className="flex justify-between text-[9px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-mono ${textColor}`}>{value}</span>
    </div>
  );
}

function Feedback({ msg }: { msg: string }) {
  return (
    <p className={`text-[10px] text-center ${msg.startsWith("✓") ? "text-emerald-400" : "text-red-400"}`}>{msg}</p>
  );
}

// Export the icon for use in the tab bar
export const BuildingsTabIcon = <Hammer className="w-4 h-4" />;
