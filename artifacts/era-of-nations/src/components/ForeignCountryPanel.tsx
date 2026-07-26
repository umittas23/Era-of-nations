import { useEffect, useState, useRef } from "react";
import {
  X,
  Swords,
  Handshake,
  Bird,
  TrendingUp,
  MessageSquareOff,
  Footprints,
  ScrollText,
  Globe2,
  Users,
  Info,
  MapPin,
  Landmark,
  BarChart3,
  Shield,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { CountryFlag } from "@/components/CountryFlag";
import { useLanguage } from "@/lib/i18n";
import { getReligionForCountry, type ReligionInfo } from "@workspace/game-engine";

export type DiplomacyAction =
  | "attack"
  | "alliance"
  | "break_alliance"
  | "call_ally"
  | "non_aggression"
  | "improve"
  | "insult"
  | "border_pass"
  | "ultimatum"
  | "peace_offer"
  | "trade";

export interface WarParty {
  iso3: string;
  nameOverride?: string;
  flagId?: string | null;
}

export interface ForeignCountryPanelState {
  iso3: string;
  nameOverride?: string;
  flagId?: string | null;
  leaderName?: string;
  /** Filename under /leaders/ (e.g. "TUR.jpg"), when a portrait is available. */
  leaderPhoto?: string;
  capital?: string;
  government?: string;
  provinceCount: number;
  totalPop: number;
  totalArmy: number;
  relation: number;
  alreadyAtWar: boolean;
  /** Whether we currently have an active alliance with this country. */
  alreadyAllied?: boolean;
  /** True if player is at war with ANY country (not necessarily this one) — enables call_ally. */
  playerIsAtWar?: boolean;
  /** Countries this foreign country is currently at war with. */
  warsAt?: WarParty[];
  /** Whether a border pass agreement currently exists between the player and this country. */
  hasBorderPass?: boolean;
  /** Override from game state (allows player-changed religions to show correctly). */
  religionOverride?: ReligionInfo;
}

interface ForeignCountryPanelProps {
  state: ForeignCountryPanelState;
  onClose: () => void;
  onAction: (action: DiplomacyAction) => void;
  /** Whether the player currently has an active border pass with this country. */
  hasBorderPass?: boolean;
}

/** Resolve leader photo URL from a filename (stored under /leaders/). */
function leaderPhotoUrl(photo: string): string {
  return `/leaders/${photo}`;
}

type TabId = "genel" | "diplomasi" | "bilgi";

function fmt(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)         return Math.round(n).toLocaleString();
  return n.toString();
}

export function ForeignCountryPanel({ state, onClose, onAction, hasBorderPass }: ForeignCountryPanelProps) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<TabId>("genel");
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => { requestAnimationFrame(() => setVisible(true)); }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const name = state.nameOverride || countryDisplayName(state.iso3, state.iso3);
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

  const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "genel",     label: t.foreignPanel.general,   icon: <Globe2  className="w-4 h-4" /> },
    { id: "diplomasi", label: t.foreignPanel.diplomacy, icon: <Swords  className="w-4 h-4" /> },
    { id: "bilgi",     label: t.foreignPanel.info,      icon: <Info    className="w-4 h-4" /> },
  ];

  const DIPLOMACY_ACTIONS: {
    action: DiplomacyAction;
    icon: React.ReactNode;
    labelWar?: string;
    labelPeace?: string;
    label?: string;
    accent: string;
    isWar?: boolean;
    isActive?: boolean;
    activeLabel?: string;
    disabled?: boolean;
    /** Show only when at war */
    warOnly?: boolean;
    /** Show only when NOT at war */
    peaceOnly?: boolean;
  }[] = [
    { action: "attack",         icon: <Swords           className="w-4 h-4" />, labelWar: t.diplomacy.attackActive, labelPeace: t.diplomacy.attack,       accent: "#ef4444", isWar: true },
    { action: "peace_offer",    icon: <Handshake        className="w-4 h-4" />, label: "🤝 Barış Masası",           accent: "#4ade80", warOnly: true },
    ...(state.alreadyAllied ? [
      { action: "break_alliance" as DiplomacyAction, icon: <Shield className="w-4 h-4" />, label: t.diplomacy.breakAlliance, accent: "#4ade80", peaceOnly: true, isActive: true },
      // call_ally: show when we are allied with this country AND player is at war with someone else
      ...(state.playerIsAtWar && !state.alreadyAtWar ? [
        { action: "call_ally" as DiplomacyAction, icon: <Users className="w-4 h-4" />, label: t.diplomacy.callAlly, accent: "#60a5fa" },
      ] : []),
    ] : [
      { action: "alliance" as DiplomacyAction,       icon: <Handshake className="w-4 h-4" />, label: t.diplomacy.alliance, accent: "#f59e0b", peaceOnly: true },
    ]),
    { action: "non_aggression", icon: <Bird             className="w-4 h-4" />, label: t.diplomacy.nonAggression,   accent: "#f59e0b", peaceOnly: true },
    { action: "improve",        icon: <TrendingUp       className="w-4 h-4" />, label: t.diplomacy.improve,         accent: "#f59e0b" },
    { action: "insult",         icon: <MessageSquareOff className="w-4 h-4" />, label: t.diplomacy.insult,          accent: "#ef4444" },
    {
      action: "border_pass",
      icon: <Footprints className="w-4 h-4" />,
      label: hasBorderPass ? t.diplomacy.borderPassActive : t.diplomacy.borderPass,
      accent: hasBorderPass ? "#4ade80" : "#f59e0b",
      isActive: hasBorderPass,
      disabled: hasBorderPass || state.alreadyAtWar,
      peaceOnly: true,
    },
    { action: "ultimatum",      icon: <ScrollText       className="w-4 h-4" />, label: t.diplomacy.ultimatum,       accent: "#f59e0b", peaceOnly: true },
    { action: "trade",          icon: <ShoppingBag      className="w-4 h-4" />, label: "🛢 Petrol Ticareti",           accent: "#22d3ee", peaceOnly: true },
  ];

  return (
    <div
      className="absolute top-0 left-0 z-30 flex items-stretch h-full pointer-events-none"
      style={{ maxWidth: "min(85vw, 290px)" }}
    >
      <div
        ref={panelRef}
        className="pointer-events-auto flex flex-col shadow-2xl backdrop-blur-sm"
        style={{
          width: "280px",
          background: "rgba(12,12,18,0.97)",
          borderRight: "1px solid rgba(180,150,80,0.28)",
          transform: visible ? "translateX(0)" : "translateX(-100%)",
          transition: "transform 0.22s cubic-bezier(.4,0,.2,1)",
        }}
      >
        {/* ── Header ──────────────────────────────────────── */}
        <div
          className="flex-shrink-0"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.12) 0%, rgba(180,150,80,0.03) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.18)",
          }}
        >
          {/* Leader portrait banner (when photo available) */}
          {state.leaderPhoto && (
            <div className="relative w-full" style={{ height: "130px" }}>
              <img
                src={leaderPhotoUrl(state.leaderPhoto)}
                alt={state.leaderName ?? name}
                className="w-full h-full object-cover object-top"
                style={{ display: "block" }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
              {/* gradient overlay so text reads over the photo */}
              <div
                className="absolute inset-0"
                style={{
                  background: "linear-gradient(to top, rgba(10,10,18,0.92) 0%, rgba(10,10,18,0.3) 55%, transparent 100%)",
                }}
              />
              {/* close button top-right */}
              <button
                onClick={onClose}
                className="absolute top-2 right-2 text-zinc-400 hover:text-white transition-colors"
                style={{ background: "rgba(0,0,0,0.5)", borderRadius: "50%", padding: "3px" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
              {/* country name + leader at bottom of portrait */}
              <div className="absolute bottom-0 left-0 right-0 px-3 pb-2">
                <div className="flex items-end gap-2">
                  <CountryFlag
                    iso3={state.iso3}
                    flagId={state.flagId}
                    width={32}
                    height={22}
                    className="shrink-0 mb-0.5"
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-sm font-bold leading-tight truncate"
                      style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif", textShadow: "0 1px 4px #000" }}
                    >
                      {name.toLocaleUpperCase(t.locale)}
                    </p>
                    {state.leaderName && (
                      <p className="text-[10px] text-zinc-300 leading-tight truncate" style={{ textShadow: "0 1px 3px #000" }}>
                        {state.leaderName}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Compact header when no photo */}
          {!state.leaderPhoto && (
            <div className="px-3 pt-3 pb-2">
              <div className="flex items-start gap-2 mb-2">
                <CountryFlag
                  iso3={state.iso3}
                  flagId={state.flagId}
                  width={38}
                  height={26}
                  className="mt-0.5 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p
                    className="text-sm font-bold leading-tight truncate"
                    style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}
                  >
                    {name.toLocaleUpperCase(t.locale)}
                  </p>
                  {state.leaderName && (
                    <p className="text-[10px] text-zinc-400 leading-tight truncate mt-0.5">
                      {state.leaderName}
                    </p>
                  )}
                  {state.capital && (
                    <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                      📍 {state.capital}
                    </p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  className="shrink-0 text-zinc-600 hover:text-zinc-300 transition-colors mt-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Capital row (below portrait if photo exists) */}
          {state.leaderPhoto && state.capital && (
            <div className="px-3 pt-1.5 pb-0">
              <p className="text-[10px] text-zinc-500 leading-tight">📍 {state.capital}</p>
            </div>
          )}

          {/* Relation bar */}
          <div className={`flex items-center gap-2 px-3 ${state.leaderPhoto ? "pt-1.5 pb-2.5" : "pb-2.5"}`}>
            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${relBarPct}%`, background: relColor }}
              />
            </div>
            <span className="text-[10px] font-semibold whitespace-nowrap shrink-0" style={{ color: relColor }}>
              {rel > 0 ? "+" : ""}{rel} · {relLabel}
            </span>
          </div>
        </div>

        {/* ── Tabs ────────────────────────────────────────── */}
        <div
          className="flex-shrink-0 flex"
          style={{ borderBottom: "1px solid rgba(180,150,80,0.15)", background: "rgba(0,0,0,0.3)" }}
        >
          {TABS.map((tabItem) => (
            <button
              key={tabItem.id}
              onClick={() => setTab(tabItem.id)}
              className={[
                "flex-1 flex flex-col items-center gap-0.5 py-1.5 text-[9px] font-serif transition-colors",
                tab === tabItem.id
                  ? "border-b-2"
                  : "text-zinc-500 hover:text-zinc-300 border-b-2 border-transparent",
              ].join(" ")}
              style={tab === tabItem.id ? { color: "#e8d5a0", borderBottomColor: "#c8a855" } : undefined}
            >
              {tabItem.icon}
              <span className="leading-none">{tabItem.label}</span>
            </button>
          ))}
        </div>

        {/* ── Tab content ─────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto">
          {tab === "genel" && (
            <GenelTab
              alreadyAtWar={state.alreadyAtWar}
              onAction={(action) => {
                onAction(action);
                if (action === "attack") onClose();
              }}
              actions={DIPLOMACY_ACTIONS}
              hasBorderPass={hasBorderPass}
            />
          )}
          {tab === "diplomasi" && (
            <DiplomasiTab
              alreadyAtWar={state.alreadyAtWar}
              relation={rel}
              relLabel={relLabel}
              relColor={relColor}
              name={name}
              warsAt={state.warsAt ?? []}
            />
          )}
          {tab === "bilgi" && (
            <BilgiTab
              iso3={state.iso3}
              provinceCount={state.provinceCount}
              totalPop={state.totalPop}
              totalArmy={state.totalArmy}
              capital={state.capital}
              government={state.government}
              religionOverride={state.religionOverride}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Genel tab ───────────────────────────────────────────────────────────── */
function GenelTab({
  alreadyAtWar,
  onAction,
  actions,
  hasBorderPass,
}: {
  alreadyAtWar: boolean;
  onAction: (action: DiplomacyAction) => void;
  actions: { action: DiplomacyAction; icon: React.ReactNode; labelWar?: string; labelPeace?: string; label?: string; accent: string; isWar?: boolean; isActive?: boolean; disabled?: boolean; warOnly?: boolean; peaceOnly?: boolean }[];
  hasBorderPass?: boolean;
}) {
  return (
    <div className="py-1.5">
      {actions.map((btn) => {
        // Hide war-only actions when not at war, hide peace-only actions when at war
        if (btn.warOnly && !alreadyAtWar) return null;
        if (btn.peaceOnly && alreadyAtWar) return null;
        const label = btn.isWar
          ? alreadyAtWar ? btn.labelWar! : btn.labelPeace!
          : btn.label!;
        const disabled = btn.disabled ?? (btn.isWar === true && alreadyAtWar);
        const isActive = btn.isActive ?? false;
        return (
          <button
            key={btn.action}
            disabled={disabled}
            onClick={() => !disabled && onAction(btn.action)}
            className={[
              "flex items-center gap-3 w-full px-4 py-2.5 text-left text-[13px] transition-colors",
              disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-white/5",
            ].join(" ")}
          >
            <span
              className="shrink-0 w-7 h-7 flex items-center justify-center rounded"
              style={{
                background: disabled
                  ? isActive ? "rgba(74,222,128,0.12)" : "rgba(255,255,255,0.04)"
                  : "rgba(180,150,80,0.10)",
                color: disabled ? (isActive ? "#4ade80" : "#555") : btn.accent,
                border: `1px solid ${disabled ? (isActive ? "rgba(74,222,128,0.25)" : "rgba(255,255,255,0.06)") : "rgba(180,150,80,0.20)"}`,
              }}
            >
              {btn.icon}
            </span>
            <span
              style={{
                color: disabled ? (isActive ? "#4ade80" : "#555") : btn.accent,
                fontFamily: "'Georgia', serif",
                fontWeight: 500,
              }}
            >
              {label}
            </span>
            {isActive && (
              <span
                className="ml-auto text-[9px] px-1.5 py-0.5 rounded"
                style={{ background: "rgba(74,222,128,0.15)", color: "#4ade80", border: "1px solid rgba(74,222,128,0.25)" }}
              >
                ✓ AKTİF
              </span>
            )}
          </button>
        );
      })}
      {hasBorderPass && !alreadyAtWar && (
        <div
          className="mx-4 mt-1 mb-1 px-3 py-2 rounded text-[10px]"
          style={{ background: "rgba(74,222,128,0.07)", border: "1px solid rgba(74,222,128,0.20)", color: "#86efac" }}
        >
          🚶 Ordularınız bu ülkenin topraklarından serbestçe geçebilir.
        </div>
      )}
    </div>
  );
}

/* ── Diplomasi tab ──────────────────────────────────────────────────────── */
function DiplomasiTab({
  alreadyAtWar,
  relation,
  relLabel,
  relColor,
  name,
  warsAt,
}: {
  alreadyAtWar: boolean;
  relation: number;
  relLabel: string;
  relColor: string;
  name: string;
  warsAt: WarParty[];
}) {
  const { t } = useLanguage();

  const RELATION_SCALE = [
    { range: "75 → 100",   label: t.relation.ally,     color: "#4ade80" },
    { range: "30 → 74",    label: t.relation.friendly, color: "#86efac" },
    { range: "-10 → 29",   label: t.relation.neutral,  color: "#a1a1aa" },
    { range: "-40 → -11",  label: t.relation.tense,    color: "#fb923c" },
    { range: "-70 → -41",  label: t.relation.hostile,  color: "#f87171" },
    { range: "-100 → -71", label: t.relation.war,      color: "#ef4444" },
  ];

  return (
    <div className="px-3 py-3 flex flex-col gap-3">

      {/* Relation score card */}
      <div
        className="rounded-lg px-3 py-2.5 flex items-center gap-3"
        style={{ background: "rgba(180,150,80,0.07)", border: "1px solid rgba(180,150,80,0.15)" }}
      >
        <Globe2 className="w-5 h-5 shrink-0" style={{ color: relColor }} />
        <div>
          <p className="text-[9px] uppercase tracking-widest text-zinc-500">{t.relation.score}</p>
          <p className="text-lg font-bold font-mono leading-tight" style={{ color: relColor }}>
            {relation > 0 ? "+" : ""}{relation}
          </p>
          <p className="text-[10px]" style={{ color: relColor }}>{relLabel}</p>
        </div>
      </div>

      {/* Our war status with this country */}
      {alreadyAtWar ? (
        <div
          className="rounded-lg px-3 py-2.5 flex items-start gap-3"
          style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.30)" }}
        >
          <Swords className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-red-300" style={{ fontFamily: "'Georgia', serif" }}>
              {t.foreignPanel.activeWarWith}
            </p>
            <p className="text-[10px] text-red-400/70 mt-0.5">
              {t.foreignPanel.activeWarDesc(name)}
            </p>
          </div>
        </div>
      ) : (
        <div
          className="rounded-lg px-3 py-2.5 flex items-start gap-3"
          style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <Shield className="w-5 h-5 shrink-0 text-zinc-500 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-zinc-400" style={{ fontFamily: "'Georgia', serif" }}>
              {t.foreignPanel.peaceWith}
            </p>
            <p className="text-[10px] text-zinc-500 mt-0.5">
              {t.foreignPanel.peaceDesc(name)}
            </p>
          </div>
        </div>
      )}

      {/* This country's active wars */}
      <div>
        <p className="text-[9px] uppercase tracking-widest text-zinc-600 mb-1.5">
          {t.foreignPanel.activeWarsLabel(name)}
        </p>
        {warsAt.length === 0 ? (
          <div
            className="rounded-lg px-3 py-2 flex items-center gap-2"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
          >
            <Shield className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
            <span className="text-[10px] text-zinc-600">{t.foreignPanel.noWars}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {warsAt.map((enemy) => {
              const enemyName = enemy.nameOverride || countryDisplayName(enemy.iso3, enemy.iso3);
              return (
                <div
                  key={enemy.iso3}
                  className="rounded-lg px-2.5 py-1.5 flex items-center gap-2"
                  style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.22)" }}
                >
                  <Swords className="w-3 h-3 text-red-400 shrink-0" />
                  <CountryFlag
                    iso3={enemy.iso3}
                    flagId={enemy.flagId}
                    width={20}
                    height={14}
                    className="shrink-0"
                  />
                  <span
                    className="text-[11px] text-red-200 truncate"
                    style={{ fontFamily: "'Georgia', serif" }}
                  >
                    {enemyName}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Relation scale legend */}
      <div className="mt-1 flex flex-col gap-1">
        <p className="text-[9px] uppercase tracking-widest text-zinc-600">{t.relation.scale}</p>
        {RELATION_SCALE.map((row) => (
          <div key={row.range} className="flex items-center justify-between text-[10px]">
            <span className="font-mono text-zinc-600">{row.range}</span>
            <span style={{ color: row.color }}>{row.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Bilgi tab ──────────────────────────────────────────────────────────── */
function BilgiTab({
  iso3,
  provinceCount,
  totalPop,
  totalArmy,
  capital,
  government,
  religionOverride,
}: {
  iso3: string;
  provinceCount: number;
  totalPop: number;
  totalArmy: number;
  capital?: string;
  government?: string;
  religionOverride?: ReligionInfo;
}) {
  const { t } = useLanguage();
  const fmtFull = (n: number) => n.toLocaleString(t.locale);
  const rel = religionOverride ?? getReligionForCountry(iso3);

  const rows: { icon: React.ReactNode; label: string; value: string }[] = [
    { icon: <Users     className="w-3.5 h-3.5" />, label: t.foreignInfo.population, value: fmtFull(totalPop) },
    { icon: <Swords    className="w-3.5 h-3.5" />, label: t.foreignInfo.army,        value: fmtFull(totalArmy) },
    { icon: <BarChart3 className="w-3.5 h-3.5" />, label: t.foreignInfo.provinces,   value: provinceCount.toString() },
    ...(capital    ? [{ icon: <MapPin   className="w-3.5 h-3.5" />, label: t.foreignInfo.capital,    value: capital }] : []),
    ...(government ? [{ icon: <Landmark className="w-3.5 h-3.5" />, label: t.foreignInfo.government, value: government }] : []),
  ];

  return (
    <div className="px-3 py-3 flex flex-col gap-0">
      {rows.map((r, i) => (
        <div
          key={r.label}
          className="flex items-start gap-2.5 py-2.5"
          style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}
        >
          <span className="shrink-0 mt-0.5" style={{ color: "rgba(180,150,80,0.6)" }}>{r.icon}</span>
          <span className="text-[11px] text-zinc-500 w-20 shrink-0">{r.label}</span>
          <span className="text-[11px] text-zinc-200 font-serif flex-1 text-right break-words">
            {r.value}
          </span>
        </div>
      ))}

      {/* ── Din / Mezhep ────────────────────────────────────── */}
      <div
        className="mt-2 rounded-lg px-3 py-2.5"
        style={{ background: "rgba(180,150,80,0.06)", border: "1px solid rgba(180,150,80,0.15)" }}
      >
        <p className="text-[9px] uppercase tracking-widest text-zinc-600 mb-2">
          {t.foreignInfo.religion} & {t.foreignInfo.sect}
        </p>
        <div className="flex items-center gap-2.5">
          <span className="text-xl leading-none">{rel.icon}</span>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold leading-tight" style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}>
              {rel.religion}
            </p>
            <p className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{rel.sect}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
