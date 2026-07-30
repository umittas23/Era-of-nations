/**
 * ProvinceBuildPanel — Building popup for a specific owned province.
 * Appears when the player clicks "İnşa Et" on their own province info popup.
 * Shows available economy buildings + oil well (if oil province).
 */

import { useState } from "react";
import { X, Droplet, Wheat, ShoppingBag, Anchor, Construction } from "lucide-react";
import {
  ECONOMY_BUILDING_DEFS,
  ECONOMY_BUILDING_IDS,
  economyBuildingCostForLevel,
  OIL_PROVINCES,
  OIL_WELL_BASE_COST,
  PROVINCES_BY_ID,
  isPortAllowedProvince,
  type EconomyBuildingType,
  type GameState,
} from "@workspace/game-engine";

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)     return Math.round(n).toLocaleString();
  return Math.round(n).toString();
}

const ECO_ICONS: Record<EconomyBuildingType, React.ReactNode> = {
  farm:           <Wheat        className="w-3.5 h-3.5 text-green-400/80" />,
  marketplace:    <ShoppingBag  className="w-3.5 h-3.5 text-amber-400/80" />,
  port:           <Anchor       className="w-3.5 h-3.5 text-sky-400/80"   />,
  infrastructure: <Construction className="w-3.5 h-3.5 text-orange-400/80" />,
};

export interface ProvinceBuildActions {
  buildEconomyBuilding:  (type: EconomyBuildingType) => { ok: boolean; reason?: string };
  buildOilWell: (provinceId: string) => { ok: boolean; reason?: string };
}

interface ProvinceBuildPanelProps {
  provinceId: string;
  playerCountryIso3: string;
  state: GameState;
  actions: ProvinceBuildActions;
  onClose: () => void;
}

export function ProvinceBuildPanel({ provinceId, playerCountryIso3, state, actions, onClose }: ProvinceBuildPanelProps) {
  const [msg, setMsg] = useState<string | null>(null);

  const staticProv  = PROVINCES_BY_ID.get(provinceId);
  const provinceName = staticProv?.name ?? provinceId;
  const isOilProvince = OIL_PROVINCES.has(provinceId);
  const isCoastal = isPortAllowedProvince(provinceId);

  const treasury    = state.treasury?.[playerCountryIso3] ?? 0;
  const ecoBuilds   = (state.economyBuildings?.[playerCountryIso3] ?? {}) as Partial<Record<EconomyBuildingType, number>>;
  const ecoQueue    = (state.buildingQueue ?? []).filter((q) => q.countryIso3 === playerCountryIso3 && q.category === "economy");

  const oilWellLevel = state.oilWells?.[provinceId] ?? 0;
  const oilWellCost  = Math.round(OIL_WELL_BASE_COST * Math.pow(1.5, oilWellLevel));
  const oilWellInQueue = false; // oil wells are instant

  function buildEco(type: EconomyBuildingType) {
    const res = actions.buildEconomyBuilding(type);
    setMsg(res.ok ? `✓ ${ECONOMY_BUILDING_DEFS[type].labelTr} başlatıldı` : `✗ ${res.reason ?? "Hata"}`);
    setTimeout(() => setMsg(null), 2500);
  }

  function buildWell() {
    const res = actions.buildOilWell(provinceId);
    const reasons: Record<string, string> = {
      not_owned: "Bu il size ait değil",
      no_oil: "Bu ilde petrol yok",
      insufficient_funds: "Yetersiz hazine",
    };
    setMsg(res.ok ? `✓ Petrol Sondajı Seviye ${oilWellLevel + 1} başlatıldı` : `✗ ${reasons[res.reason ?? ""] ?? res.reason ?? "Hata"}`);
    setTimeout(() => setMsg(null), 2500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center pb-24 px-4 pointer-events-none">
      <div
        className="pointer-events-auto w-full max-w-md rounded-xl overflow-hidden shadow-2xl"
        style={{
          background: "rgba(8,12,6,0.97)",
          border: "1px solid rgba(180,150,80,0.35)",
          boxShadow: "0 -4px 40px rgba(0,0,0,0.8)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-2.5"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.12) 0%, rgba(180,150,80,0.03) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.20)",
          }}
        >
          <p className="text-sm font-bold" style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}>
            🏗 {provinceName} — İnşa Et
          </p>
          <button onClick={onClose} className="text-zinc-600 hover:text-zinc-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 flex flex-col gap-4">
          {/* Oil Well section — only for oil provinces */}
          {isOilProvince && (
            <div>
              <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-2">⛽ Petrol Sondajı</p>
              <BuildItem
                icon={<Droplet className="w-3.5 h-3.5 text-blue-400" />}
                label="Petrol Sondajı"
                description={`+%${50} petrol üretimi / seviye · Mevcut: Sv.${oilWellLevel}`}
                level={oilWellLevel}
                cost={oilWellCost}
                canAfford={treasury >= oilWellCost}
                inQueue={oilWellInQueue}
                accent="blue"
                onBuild={buildWell}
              />
            </div>
          )}

          {/* Economy buildings */}
          <div>
            <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-2">🏛 Ekonomi Binaları</p>
            <div className="flex flex-col gap-1.5">
              {ECONOMY_BUILDING_IDS.map((type) => {
                const def  = ECONOMY_BUILDING_DEFS[type];
                const lvl  = ecoBuilds[type] ?? 0;
                const cost = economyBuildingCostForLevel(type, lvl);
                const inQ  = ecoQueue.some((q) => q.buildingType === type);
                // Port requires a coastal province
                const notCoastal = type === "port" && !isCoastal;
                return (
                  <BuildItem
                    key={type}
                    icon={ECO_ICONS[type]}
                    label={def.labelTr}
                    description={notCoastal ? "Yalnızca kıyı illerine inşa edilebilir" : def.descriptionTr}
                    level={lvl}
                    cost={cost}
                    canAfford={!notCoastal && treasury >= cost}
                    inQueue={inQ}
                    accent="amber"
                    disabledReason={notCoastal ? "Kıyı ili değil" : undefined}
                    onBuild={() => buildEco(type)}
                  />
                );
              })}
            </div>
          </div>

          {msg && (
            <p className={`text-[10px] text-center ${msg.startsWith("✓") ? "text-emerald-400" : "text-red-400"}`}>
              {msg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function BuildItem({
  icon, label, description, level, cost, canAfford, inQueue, accent, disabledReason, onBuild,
}: {
  icon: React.ReactNode; label: string; description: string;
  level: number; cost: number; canAfford: boolean; inQueue: boolean;
  accent: "blue" | "amber";
  disabledReason?: string;
  onBuild: () => void;
}) {
  const accentColor  = accent === "blue" ? "text-blue-400"  : "text-amber-400";
  const borderColor  = accent === "blue" ? "border-blue-600/30 hover:border-blue-500/50" : "border-amber-600/30 hover:border-amber-500/50";
  const disabledCls  = "disabled:opacity-40 disabled:cursor-not-allowed";
  const isDisabled   = !canAfford || inQueue || !!disabledReason;

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded border border-white/8 bg-white/3 hover:bg-white/5 transition-colors">
      {icon}
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-serif text-zinc-200 leading-tight">{label}</p>
        <p className="text-[9px] text-zinc-500 leading-tight truncate">{description}</p>
      </div>
      <span className="text-[9px] text-zinc-600 font-mono shrink-0">Sv.{level}</span>
      <button
        disabled={isDisabled}
        onClick={onBuild}
        className={`text-[9px] px-2 py-1 rounded border ${accentColor} ${borderColor} ${disabledCls} whitespace-nowrap shrink-0 transition-colors`}
        title={disabledReason ?? (canAfford ? `Maliyet: ${cost}₺` : "Yetersiz hazine")}
      >
        {inQueue ? "Kuyrukta" : disabledReason ? disabledReason : `${fmt(cost)}₺`}
      </button>
    </div>
  );
}
