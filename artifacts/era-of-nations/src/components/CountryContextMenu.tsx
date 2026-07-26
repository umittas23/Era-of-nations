import { useEffect, useRef } from "react";
import {
  Swords,
  Handshake,
  Bird,
  TrendingUp,
  MessageSquareOff,
  Footprints,
  ScrollText,
  X,
  Users,
  MapPin,
  Landmark,
  BarChart3,
} from "lucide-react";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { CountryFlag } from "@/components/CountryFlag";
import { useLanguage } from "@/lib/i18n";

export interface ContextMenuState {
  provinceId: string;
  ownerCountryIso3: string;
  x: number;
  y: number;
  /** True only if this country is already in atWarWith[] */
  alreadyAtWar: boolean;
  /** True if currently allied with this country */
  alreadyAllied?: boolean;
  /** True if player is currently at war with any country (used for call_ally visibility) */
  playerIsAtWar?: boolean;
  nameOverride?: string;
  flagId?: string | null;
  /** Relation score -100..+100 */
  relation: number;
  leaderName?: string;
  capital?: string;
  government?: string;
  provinceCount: number;
  totalPop: number;
  totalArmy: number;
}

export type DiplomacyAction =
  | "attack"
  | "alliance"
  | "break_alliance"
  | "call_ally"
  | "non_aggression"
  | "improve"
  | "insult"
  | "border_pass"
  | "ultimatum";

interface CountryContextMenuProps {
  state: ContextMenuState;
  onClose: () => void;
  onAction: (action: DiplomacyAction) => void;
}

const MENU_W = 340;

function clampPosition(
  x: number,
  y: number,
  vw: number,
  vh: number,
): { left: number; top: number } {
  const left = Math.max(8, Math.min(x - MENU_W - 6, vw - MENU_W - 8));
  const top  = Math.max(8, Math.min(y - 16, vh - 600));
  return { left, top };
}

function formatPop(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)         return Math.round(n / 1_000).toFixed(1).replace(/\.0$/, "") + " bin";
  return String(n);
}

function formatEconomy(army: number): string {
  const gdp = army * 120;
  if (gdp >= 1_000_000_000_000) return (gdp / 1_000_000_000_000).toFixed(1) + "T";
  if (gdp >= 1_000_000_000)     return (gdp / 1_000_000_000).toFixed(1) + "B";
  if (gdp >= 1_000_000)         return (gdp / 1_000_000).toFixed(1) + "M";
  return gdp.toLocaleString();
}

interface ActionBtn {
  action: DiplomacyAction;
  icon: React.ReactNode;
  label: string;
  accent: string;
  disabled?: boolean;
}

export function CountryContextMenu({
  state,
  onClose,
  onAction,
}: CountryContextMenuProps) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("mousedown", handleDown);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleDown);
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const { left, top } = clampPosition(state.x, state.y, vw, vh);

  const name = state.nameOverride || countryDisplayName(state.ownerCountryIso3, state.ownerCountryIso3);
  const rel  = Math.round(state.relation);

  function relationLabel(score: number): { label: string; color: string } {
    if (score >= 75)  return { label: t.relation.ally,     color: "#4ade80" };
    if (score >= 30)  return { label: t.relation.friendly, color: "#86efac" };
    if (score >= -10) return { label: t.relation.neutral,  color: "#a1a1aa" };
    if (score >= -40) return { label: t.relation.tense,    color: "#fb923c" };
    if (score >= -70) return { label: t.relation.hostile,  color: "#f87171" };
    return               { label: t.relation.war,         color: "#ef4444" };
  }

  const { label: relLabel, color: relColor } = relationLabel(rel);
  const relBarPct = ((rel + 100) / 200) * 100;

  const buttons: ActionBtn[] = [
    {
      action: "attack",
      icon: <Swords className="w-4 h-4" />,
      label: state.alreadyAtWar ? t.diplomacy.attackActive : t.diplomacy.attack,
      accent: "#ef4444",
      disabled: state.alreadyAtWar,
    },
    {
      action: state.alreadyAllied ? "break_alliance" : "alliance",
      icon: <Handshake className="w-4 h-4" />,
      label: state.alreadyAllied ? t.diplomacy.breakAlliance : t.diplomacy.alliance,
      accent: state.alreadyAllied ? "#4ade80" : "#fbbf24",
    },
    ...(state.alreadyAllied && !state.alreadyAtWar && state.playerIsAtWar ? [{
      action: "call_ally" as DiplomacyAction,
      icon: <Users className="w-4 h-4" />,
      label: t.diplomacy.callAlly,
      accent: "#60a5fa",
    }] : []),
    { action: "non_aggression", icon: <Bird className="w-4 h-4" />,             label: t.diplomacy.nonAggression,  accent: "#fbbf24" },
    { action: "improve",        icon: <TrendingUp className="w-4 h-4" />,       label: t.diplomacy.improve,        accent: "#fbbf24" },
    { action: "insult",         icon: <MessageSquareOff className="w-4 h-4" />, label: t.diplomacy.insult,         accent: "#ef4444" },
    { action: "border_pass",    icon: <Footprints className="w-4 h-4" />,       label: t.diplomacy.borderPass,     accent: "#fbbf24" },
    { action: "ultimatum",      icon: <ScrollText className="w-4 h-4" />,       label: t.diplomacy.ultimatum,      accent: "#fbbf24" },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-50 select-none"
      style={{ left, top, width: MENU_W }}
      data-testid="menu-diplomacy"
    >
      <div
        className="rounded-lg overflow-hidden shadow-2xl"
        style={{
          background: "rgba(10, 10, 14, 0.97)",
          border: "1px solid rgba(180, 150, 80, 0.35)",
          boxShadow: "0 0 0 1px rgba(180,150,80,0.08), 0 12px 48px rgba(0,0,0,0.9)",
        }}
      >
        {/* ── Title bar ─────────────────────────────────────────── */}
        <div
          className="flex items-center justify-between px-4 py-2.5"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.14) 0%, rgba(180,150,80,0.04) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.22)",
          }}
        >
          <div className="w-5" />
          <p
            className="text-sm font-bold tracking-widest uppercase"
            style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif", letterSpacing: "0.18em" }}
          >
            {t.diplomacy.title}
          </p>
          <button
            onClick={onClose}
            className="text-zinc-600 hover:text-zinc-300 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Country block ─────────────────────────────────────── */}
        <div className="px-4 pt-3 pb-2.5 flex gap-3">
          {/* Flag */}
          <div className="shrink-0 mt-0.5">
            <CountryFlag
              iso3={state.ownerCountryIso3}
              flagId={state.flagId}
              width={44}
              height={30}
            />
          </div>

          {/* Name + leader + province count */}
          <div className="flex-1 min-w-0">
            <p
              className="text-base font-bold leading-tight truncate"
              style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}
            >
              {name}
            </p>
            {state.leaderName && (
              <p className="text-xs text-zinc-400 mt-0.5 leading-tight truncate">
                {state.leaderName}
              </p>
            )}
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {t.contextMenu.provinces}: {state.provinceCount}
            </p>
          </div>

          {/* Relation score */}
          <div className="shrink-0 text-right">
            <p className="text-[10px] text-zinc-500 uppercase tracking-wide">{t.contextMenu.relation}</p>
            <p
              className="text-base font-bold leading-tight"
              style={{ color: relColor }}
            >
              {rel > 0 ? "+" : ""}{rel}
            </p>
            <p className="text-[10px] mt-0.5" style={{ color: relColor }}>
              {relLabel}
            </p>
          </div>
        </div>

        {/* Relation bar */}
        <div className="px-4 pb-3">
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${relBarPct}%`, background: relColor }}
            />
          </div>
        </div>

        {/* ── Stats row ─────────────────────────────────────────── */}
        <div
          className="grid grid-cols-4 border-t border-b"
          style={{ borderColor: "rgba(180,150,80,0.15)" }}
        >
          {[
            { icon: <Users className="w-3.5 h-3.5" />,    label: t.contextMenu.population, value: formatPop(state.totalPop) },
            { icon: <MapPin className="w-3.5 h-3.5" />,   label: t.contextMenu.capital,    value: state.capital ?? "—" },
            { icon: <Landmark className="w-3.5 h-3.5" />, label: t.contextMenu.government, value: state.government ?? "—" },
            { icon: <BarChart3 className="w-3.5 h-3.5" />,label: t.contextMenu.economy,    value: formatEconomy(state.totalArmy) },
          ].map((col) => (
            <div
              key={col.label}
              className="flex flex-col items-center py-2.5 px-1 gap-1"
              style={{ borderRight: "1px solid rgba(180,150,80,0.12)" }}
            >
              <span style={{ color: "rgba(180,150,80,0.7)" }}>{col.icon}</span>
              <span className="text-[9px] text-zinc-500 uppercase tracking-wide">{col.label}</span>
              <span
                className="text-[10px] font-semibold text-zinc-300 text-center leading-tight"
                style={{ maxWidth: "72px", wordBreak: "break-word" }}
              >
                {col.value}
              </span>
            </div>
          ))}
        </div>

        {/* ── Section label ─────────────────────────────────────── */}
        <div
          className="px-4 py-2"
          style={{ background: "rgba(180,150,80,0.06)", borderBottom: "1px solid rgba(180,150,80,0.12)" }}
        >
          <p
            className="text-[9px] uppercase tracking-widest text-center font-semibold"
            style={{ color: "rgba(180,150,80,0.7)", letterSpacing: "0.2em" }}
          >
            {t.diplomacy.actions}
          </p>
        </div>

        {/* ── Action buttons ─────────────────────────────────────── */}
        <div className="pb-2">
          {buttons.map((btn) => (
            <button
              key={btn.action}
              disabled={btn.disabled}
              onClick={() => {
                if (!btn.disabled) {
                  onAction(btn.action);
                  if (btn.action === "attack") onClose();
                }
              }}
              className={[
                "flex items-center gap-3 w-full px-4 py-2 text-left text-[13px] transition-colors",
                btn.disabled
                  ? "opacity-30 cursor-not-allowed"
                  : "cursor-pointer hover:bg-white/5",
              ].join(" ")}
            >
              <span
                className="shrink-0 w-7 h-7 flex items-center justify-center rounded"
                style={{
                  background: btn.disabled ? "rgba(255,255,255,0.04)" : "rgba(180,150,80,0.10)",
                  color: btn.disabled ? "#555" : btn.accent,
                  border: `1px solid ${btn.disabled ? "rgba(255,255,255,0.06)" : "rgba(180,150,80,0.20)"}`,
                }}
              >
                {btn.icon}
              </span>
              <span
                style={{
                  color: btn.disabled ? "#555" : btn.accent,
                  fontFamily: "'Georgia', serif",
                  fontWeight: 500,
                }}
              >
                {btn.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
