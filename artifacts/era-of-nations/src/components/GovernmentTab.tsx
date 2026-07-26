import { useState } from "react";
import { Crown, CheckCircle2, AlertCircle, Coins, Timer } from "lucide-react";
import {
  GOVERNMENT_DEFS,
  ALL_GOVERNMENT_TYPES,
  GOVERNMENT_CHANGE_BASE_COST,
  GOVERNMENT_CHANGE_COOLDOWN_TICKS,
  type GovernmentTypeId,
  type GameState,
} from "@workspace/game-engine";

interface GovernmentTabProps {
  playerCountryIso3: string;
  state: GameState;
  onChangeGovernment: (type: GovernmentTypeId) => { ok: boolean; reason?: string };
}

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return Math.round(n / 1_000) + "K";
  return String(Math.round(n));
}

function BonusRow({ label, value, positive }: { label: string; value: number; positive: boolean }) {
  const sign = value >= 0 ? "+" : "";
  const pct = `${sign}${Math.round((value - 1) * 100)}%`;
  const isNeutral = Math.abs(value - 1) < 0.001;
  const color = isNeutral ? "text-muted-foreground" : positive ? "text-emerald-400" : "text-red-400";
  if (isNeutral) return null;
  return (
    <div className="flex items-center justify-between text-[10px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-mono font-bold ${color}`}>{pct}</span>
    </div>
  );
}

export function GovernmentTab({ playerCountryIso3, state, onChangeGovernment }: GovernmentTabProps) {
  const [confirming, setConfirming] = useState<GovernmentTypeId | null>(null);

  const currentType: GovernmentTypeId = state.governmentTypes?.[playerCountryIso3] ?? "cumhuriyet";
  const cooldownUntil = state.governmentCooldowns?.[playerCountryIso3] ?? 0;
  const currentTick = state.tick;
  const onCooldown = currentTick < cooldownUntil;
  const ticksLeft = onCooldown ? cooldownUntil - currentTick : 0;
  // Rough display: 1 tick ~ 1 day at speed 1
  const daysLeft = ticksLeft;
  const treasury = Math.round(state.treasury?.[playerCountryIso3] ?? 0);
  const canAfford = treasury >= GOVERNMENT_CHANGE_BASE_COST;

  function handleSelect(typeId: GovernmentTypeId) {
    if (typeId === currentType) return;
    if (onCooldown || !canAfford) return;
    setConfirming(typeId);
  }

  function handleConfirm() {
    if (!confirming) return;
    const result = onChangeGovernment(confirming);
    if (result.ok) {
      setConfirming(null);
    }
  }

  const currentDef = GOVERNMENT_DEFS[currentType];

  return (
    <div className="px-2 py-2 flex flex-col gap-2">
      {/* Current government */}
      <div
        className="rounded-lg px-3 py-2 border"
        style={{ borderColor: currentDef.color + "55", background: currentDef.color + "15" }}
      >
        <div className="flex items-center gap-1.5 mb-1">
          <Crown className="w-3 h-3 shrink-0" style={{ color: currentDef.color }} />
          <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Mevcut Yönetim</span>
        </div>
        <p className="text-sm font-serif font-bold" style={{ color: currentDef.color }}>{currentDef.name}</p>
        <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{currentDef.description}</p>
      </div>

      {/* Status bars */}
      <div className="flex gap-1.5">
        <div className={`flex items-center gap-1 text-[10px] px-2 py-1 rounded border flex-1 ${
          canAfford ? "border-amber-800/40 bg-amber-950/20" : "border-red-900/40 bg-red-950/20"
        }`}>
          <Coins className={`w-3 h-3 shrink-0 ${canAfford ? "text-amber-400" : "text-red-400"}`} />
          <span className={canAfford ? "text-amber-300" : "text-red-300"}>{fmt(treasury)}</span>
          <span className="text-muted-foreground">/ {fmt(GOVERNMENT_CHANGE_BASE_COST)}</span>
        </div>
        {onCooldown && (
          <div className="flex items-center gap-1 text-[10px] px-2 py-1 rounded border border-purple-800/40 bg-purple-950/20 flex-1">
            <Timer className="w-3 h-3 shrink-0 text-purple-400" />
            <span className="text-purple-300">{daysLeft} gün</span>
          </div>
        )}
      </div>

      {/* Government list */}
      <div className="flex flex-col gap-1">
        <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold">Yönetim Biçimleri</p>
        {ALL_GOVERNMENT_TYPES.map((typeId) => {
          const def = GOVERNMENT_DEFS[typeId];
          const isCurrent = typeId === currentType;
          const isConfirming = confirming === typeId;
          const disabled = isCurrent || onCooldown || !canAfford;

          return (
            <div
              key={typeId}
              className={`rounded-md border transition-all ${
                isCurrent
                  ? "border-opacity-60"
                  : isConfirming
                  ? "border-opacity-80"
                  : "border-border/40 bg-card/30"
              } ${!disabled && !isCurrent ? "cursor-pointer hover:border-opacity-60" : ""}`}
              style={isCurrent
                ? { borderColor: def.color + "88", background: def.color + "22" }
                : isConfirming
                ? { borderColor: def.color + "cc", background: def.color + "15" }
                : {}}
              onClick={() => !isConfirming && handleSelect(typeId)}
            >
              <div className="px-2.5 py-2">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-serif font-bold" style={{ color: def.color }}>
                      {def.name}
                    </span>
                    {isCurrent && <CheckCircle2 className="w-3 h-3" style={{ color: def.color }} />}
                  </div>
                  {!isCurrent && (
                    <span className="text-[9px] text-muted-foreground font-mono">
                      {fmt(def.changeCost)} 💰
                    </span>
                  )}
                </div>

                {/* Bonuses */}
                <div className="flex flex-col gap-0.5">
                  <BonusRow label="Tarım" value={def.bonuses.agriMult} positive={def.bonuses.agriMult >= 1} />
                  <BonusRow label="Ticaret" value={def.bonuses.tradeMult} positive={def.bonuses.tradeMult >= 1} />
                  <BonusRow label="Yönetim" value={def.bonuses.mgmtMult} positive={def.bonuses.mgmtMult <= 1} />
                  <BonusRow label="Ordu Bakım" value={def.bonuses.upkeepMult} positive={def.bonuses.upkeepMult <= 1} />
                  <BonusRow label="Araştırma" value={def.bonuses.researchMult} positive={def.bonuses.researchMult >= 1} />
                </div>

                {/* Confirm buttons */}
                {isConfirming && (
                  <div className="flex gap-1 mt-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleConfirm(); }}
                      className="flex-1 py-1 text-[10px] font-bold rounded transition-colors"
                      style={{ background: def.color + "33", color: def.color, border: `1px solid ${def.color}55` }}
                    >
                      Onayla ({fmt(GOVERNMENT_CHANGE_BASE_COST)} 💰)
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setConfirming(null); }}
                      className="px-2 py-1 text-[10px] text-muted-foreground bg-background/40 rounded border border-border/40 hover:bg-background/60 transition-colors"
                    >
                      İptal
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Info */}
      <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground bg-background/20 rounded px-2 py-1.5 border border-border/30">
        <AlertCircle className="w-3 h-3 shrink-0 mt-0.5 text-amber-400/60" />
        <span>
          Yönetim değiştirmek {fmt(GOVERNMENT_CHANGE_BASE_COST)} altın gerektirir ve {GOVERNMENT_CHANGE_COOLDOWN_TICKS} günlük bekleme süresi başlar.
        </span>
      </div>
    </div>
  );
}
