/**
 * Füze Sistemi (Missiles Tab)
 *
 * Rules:
 *  - Füze Cephaneliği (Arsenal) required to store AND fire — built in Binalar → Askeri.
 *  - Füze Fabrikası required to produce missiles.
 *  - No pay-as-you-fire: must have inventory.
 *  - "Füzeler" sub-tab: per-type per-arsenal inventory + launch.
 *  - "Üretim" sub-tab: per-arsenal production queue management.
 */
import { useState } from "react";
import {
  Rocket,
  Target,
  Building2,
  Plus,
  X,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Package,
  Factory,
} from "lucide-react";
import {
  MISSILE_DEFS,
  MISSILE_TYPE_IDS,
  arsenalCostForLevel,
  PROVINCES_BY_ID,
  type MissileTypeId,
  type GameState,
  type MissileProductionQueueItem,
} from "@workspace/game-engine";

// ── Types ─────────────────────────────────────────────────────────────────────

export type MissileLaunchMode = { type: MissileTypeId; fromProvinceId: string };

interface MissilePanelProps {
  playerCountryIso3: string;
  state: GameState;
  /** Active targeting mode — null when not firing. */
  targetingMode: MissileLaunchMode | null;
  /** Called when player picks missile + source arsenal to arm. */
  onSelectTarget: (type: MissileTypeId, fromProvinceId: string) => void;
  onCancelTargeting: () => void;
  /** Queue missile production at a province arsenal */
  onEnqueueProduction?: (provinceId: string, type: MissileTypeId) => void;
  /** Cancel a queued production item */
  onCancelProduction?: (itemId: string) => void;
}

type SubTab = "fuzeler" | "uretim";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  return Math.round(n).toLocaleString("tr-TR");
}

function fmtTicks(ticks: number, speed: number): string {
  const secs = Math.ceil(ticks / Math.max(1, speed));
  if (secs >= 60) return `~${Math.ceil(secs / 60)}d`;
  return `${secs}s`;
}

function provLabel(pid: string): string {
  return PROVINCES_BY_ID.get(pid)?.name ?? pid.split("-").slice(0, 2).join("-");
}

// ── Main component ────────────────────────────────────────────────────────────

export function MissilePanel({
  playerCountryIso3,
  state,
  targetingMode,
  onSelectTarget,
  onCancelTargeting,
  onEnqueueProduction,
  onCancelProduction,
}: MissilePanelProps) {
  const [subTab, setSubTab] = useState<SubTab>("fuzeler");

  const speed = state.speed ?? 1;
  const gold  = state.treasury?.[playerCountryIso3] ?? 0;

  // Arsenals owned by player
  const arsenalEntries = Object.entries((state.arsenals ?? {}) as Record<string, number>)
    .filter(([pid]) => state.provinces[pid]?.ownerCountryIso3 === playerCountryIso3)
    .sort(([a], [b]) => a.localeCompare(b));

  // Check missile factory
  const hasMissileFactory = ((state.militaryFactories as Record<string, Record<string, number>> | undefined)
    ?.[playerCountryIso3]?.missile_factory ?? 0) > 0;

  // Production queue for player's arsenals
  const myQueue = ((state.arsenalQueue ?? []) as MissileProductionQueueItem[])
    .filter((q) => state.provinces[q.provinceId]?.ownerCountryIso3 === playerCountryIso3);

  // Per-province prod queue lookup
  const queueByProvince = new Map<string, MissileProductionQueueItem[]>();
  for (const q of myQueue) {
    const arr = queueByProvince.get(q.provinceId) ?? [];
    arr.push(q);
    queueByProvince.set(q.provinceId, arr);
  }

  // ── Targeting mode ──────────────────────────────────────────────────────────
  if (targetingMode) {
    return (
      <div className="px-3 py-3 flex flex-col gap-3">
        <div className="rounded-lg border border-rose-600/60 bg-rose-950/30 p-4 flex flex-col items-center gap-2.5">
          <Target className="w-6 h-6 text-rose-300 animate-pulse" />
          <p className="text-xs font-bold text-rose-300">Hedef İl Seçin</p>
          <div className="flex items-center gap-1.5 text-[10px] text-rose-200/80">
            <span>{MISSILE_DEFS[targetingMode.type].emoji}</span>
            <span className="font-semibold">{MISSILE_DEFS[targetingMode.type].labelTr}</span>
          </div>
          <p className="text-[9px] text-violet-300/80">
            Kaynak cephanelik: 🏭 {provLabel(targetingMode.fromProvinceId)}
          </p>
          <p className="text-[9px] text-rose-300/60 text-center">
            Haritada düşman ili üzerine tıklayın.
          </p>
          <button
            onClick={onCancelTargeting}
            className="mt-0.5 text-[10px] text-rose-400/60 hover:text-rose-300 underline transition-colors"
          >
            İptal
          </button>
        </div>
      </div>
    );
  }

  // ── Sub-tab bar ─────────────────────────────────────────────────────────────
  const SUB_TABS: { id: SubTab; label: string; icon: React.ReactNode }[] = [
    { id: "fuzeler", label: "Füzeler", icon: <Package className="w-3 h-3" /> },
    { id: "uretim",  label: "Üretim",  icon: <Factory  className="w-3 h-3" /> },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Sub-tab row */}
      <div className="flex border-b border-border/40 bg-background/20 flex-shrink-0">
        {SUB_TABS.map((st) => (
          <button
            key={st.id}
            onClick={() => setSubTab(st.id)}
            className={`flex-1 flex items-center justify-center gap-1 text-[9px] font-bold py-1.5 transition-colors
              ${subTab === st.id
                ? "text-rose-400 border-b-2 border-rose-500 bg-rose-950/10"
                : "text-muted-foreground hover:text-foreground border-b-2 border-transparent"}`}
          >
            {st.icon}
            {st.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {subTab === "fuzeler" && (
          <FuzelerSubTab
            playerCountryIso3={playerCountryIso3}
            state={state}
            gold={gold}
            arsenalEntries={arsenalEntries}
            onSelectTarget={onSelectTarget}
          />
        )}
        {subTab === "uretim" && (
          <UretimSubTab
            playerCountryIso3={playerCountryIso3}
            state={state}
            speed={speed}
            gold={gold}
            arsenalEntries={arsenalEntries}
            hasMissileFactory={hasMissileFactory}
            queueByProvince={queueByProvince}
            onEnqueueProduction={onEnqueueProduction}
            onCancelProduction={onCancelProduction}
          />
        )}
      </div>
    </div>
  );
}

// ── "Füzeler" sub-tab: inventory overview + missile catalog ──────────────────

function FuzelerSubTab({
  state,
  gold,
  arsenalEntries,
  onSelectTarget,
}: {
  playerCountryIso3: string;
  state: GameState;
  gold: number;
  arsenalEntries: [string, number][];
  onSelectTarget: (type: MissileTypeId, fromProvinceId: string) => void;
}) {
  const hasArsenal = arsenalEntries.length > 0;

  // Build flat list of missiles in inventory
  const rows: { provinceId: string; level: number; type: MissileTypeId; count: number }[] = [];
  for (const [pid, level] of arsenalEntries) {
    const inv = (state.missileInventory?.[pid] ?? {}) as Partial<Record<MissileTypeId, number>>;
    for (const type of MISSILE_TYPE_IDS) {
      const count = inv[type] ?? 0;
      if (count > 0) rows.push({ provinceId: pid, level, type, count });
    }
  }

  const totalMissiles = rows.reduce((s, r) => s + r.count, 0);

  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Rocket className="w-4 h-4 text-rose-400 shrink-0" />
        <p className="text-[9px] uppercase tracking-widest text-rose-400 font-bold flex-1">
          Füze Sistemi
        </p>
        <span className="text-[9px] text-zinc-500 font-mono">💰 {fmt(gold)}</span>
      </div>

      {/* No arsenal notice */}
      {!hasArsenal && (
        <div className="flex items-start gap-1.5 rounded border border-amber-700/40 bg-amber-950/20 px-2 py-1.5">
          <AlertTriangle className="w-3 h-3 text-amber-400 mt-0.5 shrink-0" />
          <p className="text-[9px] text-amber-300/80 leading-relaxed">
            Fırlatmak için <span className="font-bold">Füze Cephaneliği</span> gereklidir.{" "}
            <span className="text-violet-400/80">Binalar → Askeri</span> sekmesinden inşa edin.
          </p>
        </div>
      )}

      {/* Summary chips — only if arsenal exists */}
      {hasArsenal && (
        <div className="flex gap-1.5 flex-wrap">
          <span className="text-[9px] bg-rose-900/30 border border-rose-700/30 text-rose-300 font-mono px-2 py-0.5 rounded-full">
            {totalMissiles} füze
          </span>
          <span className="text-[9px] bg-violet-900/20 border border-violet-700/20 text-violet-300/70 font-mono px-2 py-0.5 rounded-full">
            {arsenalEntries.length} cephanelik
          </span>
        </div>
      )}

      {/* Inventory rows — shown when there are missiles */}
      {rows.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[8px] uppercase tracking-widest text-zinc-500 font-bold">Envanter</p>
          {rows.map(({ provinceId, level, type, count }) => {
            const def = MISSILE_DEFS[type];
            return (
              <div
                key={`${provinceId}-${type}`}
                className="flex items-center gap-2 rounded-lg border border-zinc-700/40 bg-zinc-900/30 px-2.5 py-2"
              >
                <span className="text-base leading-none shrink-0">{def.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold text-foreground/85 truncate">{def.labelTr}</p>
                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                    <span className="text-[8px] text-violet-300/70 font-mono bg-violet-950/30 px-1 rounded">
                      🏭 {provLabel(provinceId)} Sv.{level}
                    </span>
                    <span className="text-[8px] text-muted-foreground">
                      Menzil: {def.range === Infinity ? "Küresel" : `≤${def.range} il`}
                    </span>
                  </div>
                </div>
                <span className="text-sm font-mono font-bold text-rose-300 shrink-0">×{count}</span>
                <button
                  onClick={() => onSelectTarget(type, provinceId)}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[9px] font-bold bg-rose-700/70 hover:bg-rose-600/80 text-rose-100 cursor-pointer transition-colors shrink-0"
                >
                  <Target className="w-3 h-3" />
                  Fırlat
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Missile type catalog — always visible */}
      <div className={rows.length > 0 ? "border-t border-zinc-800/40 pt-2" : ""}>
        <p className="text-[8px] uppercase tracking-widest text-zinc-500 font-bold mb-1.5">
          {rows.length > 0 ? "Füze Türleri" : "Mevcut Füze Türleri"}
        </p>
        <div className="flex flex-col gap-1">
          {MISSILE_TYPE_IDS.map((type) => {
            const def = MISSILE_DEFS[type];
            return (
              <div
                key={type}
                className="flex items-center gap-2 rounded border border-zinc-800/40 bg-zinc-900/20 px-2 py-1.5"
              >
                <span className="text-base leading-none shrink-0">{def.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-[9px] font-bold text-foreground/75 truncate">{def.labelTr}</p>
                  <p className="text-[8px] text-muted-foreground/70 leading-tight truncate">{def.descTr}</p>
                </div>
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span className="text-[8px] text-zinc-500 font-mono">
                    {def.range === Infinity ? "🌍 Küresel" : `📍 ≤${def.range} il`}
                  </span>
                  <span className="text-[8px] text-rose-400/60 font-mono">
                    💥 %{Math.round(def.armyDamageFrac * 100)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Arsenal list — read-only, shown when arsenals exist */}
      {hasArsenal && (
        <div className="border-t border-zinc-800/40 pt-2">
          <p className="text-[8px] uppercase tracking-widest text-zinc-600 font-bold mb-1.5">Cephanelikler</p>
          {arsenalEntries.map(([pid, level]) => {
            const inv = (state.missileInventory?.[pid] ?? {}) as Partial<Record<MissileTypeId, number>>;
            const total = MISSILE_TYPE_IDS.reduce((s, t) => s + (inv[t] ?? 0), 0);
            return (
              <div key={pid} className="flex items-center gap-1.5 px-1.5 py-1 rounded text-[9px]">
                <Building2 className="w-2.5 h-2.5 text-violet-400/60 shrink-0" />
                <span className="text-zinc-400 flex-1 truncate">{provLabel(pid)}</span>
                <span className="text-violet-400/60 font-mono">Sv.{level}</span>
                <span className="text-rose-400/60 font-mono">{total} füze</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── "Üretim" sub-tab: production queue per arsenal ────────────────────────────

function UretimSubTab({
  playerCountryIso3,
  state,
  speed,
  gold,
  arsenalEntries,
  hasMissileFactory,
  queueByProvince,
  onEnqueueProduction,
  onCancelProduction,
}: {
  playerCountryIso3: string;
  state: GameState;
  speed: number;
  gold: number;
  arsenalEntries: [string, number][];
  hasMissileFactory: boolean;
  queueByProvince: Map<string, MissileProductionQueueItem[]>;
  onEnqueueProduction?: (provinceId: string, type: MissileTypeId) => void;
  onCancelProduction?: (itemId: string) => void;
}) {
  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Factory className="w-4 h-4 text-violet-400 shrink-0" />
        <p className="text-[9px] uppercase tracking-widest text-violet-400 font-bold flex-1">
          Füze Üretimi
        </p>
        <span className="text-[9px] text-zinc-500 font-mono">💰 {fmt(gold)}</span>
      </div>

      {/* No missile factory warning */}
      {!hasMissileFactory && (
        <div className="flex items-start gap-1.5 rounded border border-amber-700/40 bg-amber-950/20 px-2 py-1.5">
          <AlertTriangle className="w-3 h-3 text-amber-400 mt-0.5 shrink-0" />
          <p className="text-[9px] text-amber-300/80 leading-relaxed">
            <span className="font-bold">Füze Fabrikası gerekli</span> — üretim yapabilmek için
            Binalar → Askeri sekmesinden Füze Fabrikası inşa edin.
          </p>
        </div>
      )}

      {/* Per-arsenal production panels */}
      {arsenalEntries.map(([pid, level]) => (
        <ArsenalProductionSection
          key={pid}
          provinceId={pid}
          level={level}
          state={state}
          speed={speed}
          hasMissileFactory={hasMissileFactory}
          queueItems={queueByProvince.get(pid) ?? []}
          onEnqueueProduction={onEnqueueProduction}
          onCancelProduction={onCancelProduction}
        />
      ))}
    </div>
  );
}

// ── Per-arsenal production section ───────────────────────────────────────────

interface ArsenalProductionSectionProps {
  provinceId: string;
  level: number;
  state: GameState;
  speed: number;
  hasMissileFactory: boolean;
  queueItems: MissileProductionQueueItem[];
  onEnqueueProduction?: (provinceId: string, type: MissileTypeId) => void;
  onCancelProduction?: (itemId: string) => void;
}

function ArsenalProductionSection({
  provinceId,
  level,
  state,
  speed,
  hasMissileFactory,
  queueItems,
  onEnqueueProduction,
  onCancelProduction,
}: ArsenalProductionSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [selectedType, setSelectedType] = useState<MissileTypeId>("short_range");

  const inv = (state.missileInventory?.[provinceId] ?? {}) as Partial<Record<MissileTypeId, number>>;
  const totalHere = MISSILE_TYPE_IDS.reduce((s, t) => s + (inv[t] ?? 0), 0);

  return (
    <div className="rounded-lg border border-violet-800/40 bg-violet-950/10 overflow-hidden">
      {/* Arsenal header */}
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-violet-950/20 border-b border-violet-800/30">
        <Building2 className="w-3 h-3 text-violet-400 shrink-0" />
        <p className="text-[10px] font-bold text-violet-300 flex-1 truncate">{provLabel(provinceId)}</p>
        <span className="text-[8px] text-violet-400/70 font-mono shrink-0">Sv.{level}</span>
        {totalHere > 0 && (
          <span className="text-[8px] bg-rose-900/40 border border-rose-700/40 text-rose-300 font-mono px-1 rounded-full shrink-0">
            {totalHere} füze
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1.5 p-2.5">
        {/* Current queue */}
        {queueItems.length > 0 && (
          <div className="flex flex-col gap-0.5">
            <p className="text-[8px] uppercase tracking-widest text-zinc-500 font-bold">Kuyruk</p>
            {queueItems.map((item) => {
              const def = MISSILE_DEFS[item.missileType as MissileTypeId];
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-1.5 rounded bg-zinc-800/50 border border-zinc-700/30 px-1.5 py-0.5"
                >
                  <span className="text-[9px]">{def.emoji}</span>
                  <span className="text-[9px] text-foreground/70 flex-1 truncate">{def.labelTr}</span>
                  <span className="text-[9px] text-violet-300 font-mono flex items-center gap-0.5">
                    <Clock className="w-2 h-2" />
                    {fmtTicks(item.ticksRemaining, speed)}
                  </span>
                  <button
                    onClick={() => onCancelProduction?.(item.id)}
                    className="text-zinc-500 hover:text-rose-400 transition-colors"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Produce button / form */}
        {hasMissileFactory ? (
          <div className="border-t border-zinc-700/30 pt-1.5">
            <button
              className="w-full flex items-center gap-1.5 py-0.5 text-left"
              onClick={() => setShowForm((v) => !v)}
            >
              <span className="text-[9px] text-zinc-400 uppercase tracking-widest font-bold flex-1">
                Füze Üret
              </span>
              {queueItems.length >= 5 && (
                <span className="text-[8px] text-red-400/70 font-mono">(dolu)</span>
              )}
              {showForm ? <ChevronUp className="w-2.5 h-2.5 text-zinc-500" /> : <ChevronDown className="w-2.5 h-2.5 text-zinc-500" />}
            </button>

            {showForm && (
              <div className="flex items-center gap-1 mt-1.5">
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value as MissileTypeId)}
                  className="flex-1 text-[9px] bg-zinc-800 border border-zinc-600/40 rounded px-1 py-0.5 text-foreground/80"
                >
                  {MISSILE_TYPE_IDS.map((t) => (
                    <option key={t} value={t}>
                      {MISSILE_DEFS[t].emoji} {MISSILE_DEFS[t].labelTr} ({MISSILE_DEFS[t].productionTicks}t)
                    </option>
                  ))}
                </select>
                <button
                  disabled={queueItems.length >= 5}
                  onClick={() => onEnqueueProduction?.(provinceId, selectedType)}
                  className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[8px] font-bold transition-colors shrink-0
                    ${queueItems.length < 5
                      ? "bg-violet-700/60 hover:bg-violet-600/70 text-violet-100 cursor-pointer"
                      : "bg-zinc-700/30 text-zinc-500 cursor-not-allowed"}`}
                >
                  <Plus className="w-2.5 h-2.5" />
                  Üret
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-[8px] text-amber-400/50 text-center">
            Üretim için Füze Fabrikası gerekli.
          </p>
        )}
      </div>
    </div>
  );
}
