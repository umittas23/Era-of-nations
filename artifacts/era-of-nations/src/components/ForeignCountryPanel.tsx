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
  ShoppingBag,
  Crown,
  Droplet,
  Coins,
  Package,
  ChevronRight,
  Wind,
  Ship,
  Rocket,
  Sword,
  Check,
  AlertCircle,
  Factory,
} from "lucide-react";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { CountryFlag } from "@/components/CountryFlag";
import { useLanguage } from "@/lib/i18n";
import {
  getReligionForCountry,
  type ReligionInfo,
  type GameState,
  type MilitaryMarketItemType,
  countryMarketStock,
  OIL_GOLD_RATE,
} from "@workspace/game-engine";
import { leaderPhotoSrc } from "@/lib/countryLeaders";
import { ArmoredVehicleIcon } from "@/components/ArmoredVehicleIcon";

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
  | "trade"
  | "foreign_factory";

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
  /** Full game state for the trade tab. */
  gameState?: GameState;
  /** Player's own ISO3 — required for trade tab. */
  playerIso3?: string;
  /** Propose oil trade offer (SP = pending offer, MP = bilateral). */
  onOilPropose?: (sellOil: number, buyOil: number, goldReceived: number, goldPaid: number) => { ok: boolean; reason?: string };
  /** Buy military items directly from target country. */
  onMilitaryBuy?: (itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => { ok: boolean; reason?: string };
  /** Sell military items directly to target country. */
  onMilitarySell?: (itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => { ok: boolean; reason?: string };
  /** If set, the panel opens on this tab immediately. */
  initialTab?: TabId;
}

export type TabId = "genel" | "diplomasi" | "ticaret" | "bilgi";

function fmt(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)         return Math.round(n).toLocaleString();
  return n.toString();
}

export function ForeignCountryPanel({
  state,
  onClose,
  onAction,
  hasBorderPass,
  gameState,
  playerIso3,
  onOilPropose,
  onMilitaryBuy,
  onMilitarySell,
  initialTab,
}: ForeignCountryPanelProps) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<TabId>(initialTab ?? "genel");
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

  const canTrade = !state.alreadyAtWar && !!gameState && !!playerIso3;

  const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "genel",     label: t.foreignPanel.general,   icon: <Globe2     className="w-4 h-4" /> },
    { id: "diplomasi", label: t.foreignPanel.diplomacy, icon: <Swords     className="w-4 h-4" /> },
    { id: "ticaret",   label: "Ticaret",                icon: <ShoppingBag className="w-4 h-4" /> },
    { id: "bilgi",     label: t.foreignPanel.info,      icon: <Info       className="w-4 h-4" /> },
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
    { action: "foreign_factory" as DiplomacyAction, icon: <Factory className="w-4 h-4" />, label: "Yabancı Fabrika Kur", accent: "#a78bfa", peaceOnly: true },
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
          className="flex-shrink-0 px-3 pt-3 pb-2.5"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.12) 0%, rgba(180,150,80,0.03) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.18)",
          }}
        >
          {/* Flag + Country name + close */}
          <div className="flex items-center gap-2 mb-1.5">
            <CountryFlag iso3={state.iso3} flagId={state.flagId} width={36} height={25} className="shrink-0" />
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
            </div>
            <button
              onClick={onClose}
              className="shrink-0 text-zinc-600 hover:text-zinc-300 transition-colors ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Leader photo + brief info row */}
          {state.leaderPhoto && (() => {
            const photoSrc = leaderPhotoSrc(state.leaderPhoto);
            return photoSrc ? (
              <div className="flex gap-2 mb-2">
                <img
                  src={photoSrc}
                  alt={state.leaderName ?? name}
                  className="w-14 h-14 object-cover object-top rounded-md shrink-0"
                  style={{ border: "1px solid rgba(180,150,80,0.3)" }}
                />
                <div className="min-w-0 flex-1 text-[10px] text-zinc-500 leading-snug flex flex-col justify-center gap-0.5">
                  {state.capital && (
                    <p className="truncate">
                      <span className="text-zinc-600">📍</span>{" "}
                      <span className="text-zinc-300">{state.capital}</span>
                    </p>
                  )}
                  {state.government && (
                    <p className="truncate">
                      <span className="text-zinc-600">🏛</span>{" "}
                      <span className="text-zinc-300">{state.government}</span>
                    </p>
                  )}
                  {(() => {
                    const rel2 = state.religionOverride ?? getReligionForCountry(state.iso3);
                    return (
                      <p className="truncate">
                        <span>{rel2.icon}</span>{" "}
                        <span className="text-zinc-300">{rel2.sect}</span>
                      </p>
                    );
                  })()}
                </div>
              </div>
            ) : null;
          })()}

          {/* Chips row: capital + government + religion (when no photo) */}
          {!state.leaderPhoto && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {state.capital && (
                <div className="flex items-center gap-1 text-[10px] text-zinc-500 bg-white/5 rounded px-1.5 py-0.5">
                  <MapPin className="w-2.5 h-2.5 shrink-0 text-amber-400/60" />
                  <span className="truncate">{state.capital}</span>
                </div>
              )}
              {state.government && (
                <div className="flex items-center gap-1 text-[10px] text-zinc-400 rounded px-1.5 py-0.5"
                  style={{ background: "rgba(180,150,80,0.12)", border: "1px solid rgba(180,150,80,0.22)" }}>
                  <Crown className="w-2.5 h-2.5 shrink-0 text-amber-400/70" />
                  <span className="truncate">{state.government}</span>
                </div>
              )}
              {(() => {
                const rel2 = state.religionOverride ?? getReligionForCountry(state.iso3);
                return (
                  <div className="flex items-center gap-1 text-[10px] text-zinc-400 rounded px-1.5 py-0.5 bg-white/5 border border-white/10">
                    <span className="text-[10px] leading-none">{rel2.icon}</span>
                    <span className="truncate">{rel2.sect}</span>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Relation bar */}
          <div className="flex items-center gap-2">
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
                if (action === "trade") { setTab("ticaret"); return; }
                onAction(action);
                if (action === "attack") onClose();
              }}
              actions={DIPLOMACY_ACTIONS}
              hasBorderPass={hasBorderPass}
              onOpenTrade={canTrade ? () => setTab("ticaret") : undefined}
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
          {tab === "ticaret" && (
            <TicaretTab
              targetIso3={state.iso3}
              targetName={name}
              targetFlagId={state.flagId}
              playerIso3={playerIso3 ?? ""}
              gameState={gameState}
              alreadyAtWar={state.alreadyAtWar}
              onOilPropose={onOilPropose}
              onMilitaryBuy={onMilitaryBuy}
              onMilitarySell={onMilitarySell}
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
  onOpenTrade,
}: {
  alreadyAtWar: boolean;
  onAction: (action: DiplomacyAction) => void;
  actions: { action: DiplomacyAction; icon: React.ReactNode; labelWar?: string; labelPeace?: string; label?: string; accent: string; isWar?: boolean; isActive?: boolean; disabled?: boolean; warOnly?: boolean; peaceOnly?: boolean }[];
  hasBorderPass?: boolean;
  onOpenTrade?: () => void;
}) {
  return (
    <div className="py-1.5">
      {actions.map((btn) => {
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
      {/* Trade shortcut button */}
      {onOpenTrade && !alreadyAtWar && (
        <button
          onClick={onOpenTrade}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-[13px] transition-colors cursor-pointer hover:bg-white/5 mt-1"
        >
          <span
            className="shrink-0 w-7 h-7 flex items-center justify-center rounded"
            style={{ background: "rgba(34,211,238,0.10)", color: "#22d3ee", border: "1px solid rgba(34,211,238,0.20)" }}
          >
            <ShoppingBag className="w-4 h-4" />
          </span>
          <span style={{ color: "#22d3ee", fontFamily: "'Georgia', serif", fontWeight: 500 }}>
            🛢 Ticaret
          </span>
          <ChevronRight className="w-3.5 h-3.5 ml-auto text-zinc-600" />
        </button>
      )}
    </div>
  );
}

/* ── Ticaret tab ─────────────────────────────────────────────────────────── */

interface MilitaryItemMeta {
  label: string;
  emoji: React.ReactNode;
  icon: React.ReactNode;
  color: string;
  defaultPrice: number;
}

const MILITARY_ITEMS: { type: MilitaryMarketItemType; meta: MilitaryItemMeta }[] = [
  { type: "weapon",            meta: { label: "Silah",             emoji: "⚔️",  icon: <Sword  className="w-3 h-3" />, color: "#f59e0b", defaultPrice: 2  } },
  { type: "tanks",             meta: { label: "Tank",              emoji: "🛡️", icon: <Shield className="w-3 h-3" />, color: "#fb923c", defaultPrice: 4  } },
  { type: "armored_vehicle",   meta: { label: "Zırhlı Araç",       emoji: <ArmoredVehicleIcon className="w-4 h-4 text-green-400" />, icon: <ArmoredVehicleIcon className="w-3 h-3 text-green-400" />, color: "#4ade80", defaultPrice: 3  } },
  { type: "attack_helicopter", meta: { label: "Savaş Helikopteri", emoji: "🚁",  icon: <Wind   className="w-3 h-3" />, color: "#2dd4bf", defaultPrice: 10 } },
  { type: "aircraft",          meta: { label: "Savaş Uçağı",       emoji: "✈️",  icon: <Wind   className="w-3 h-3" />, color: "#38bdf8", defaultPrice: 14 } },
  { type: "warships",          meta: { label: "Savaş Gemisi",      emoji: "🚢",  icon: <Ship   className="w-3 h-3" />, color: "#818cf8", defaultPrice: 14 } },
  { type: "aircraft_carrier",  meta: { label: "Uçak Gemisi",       emoji: "🛳️", icon: <Ship   className="w-3 h-3" />, color: "#c084fc", defaultPrice: 45 } },
  { type: "missile_short_range", meta: { label: "Kısa Menzilli Füze",   emoji: "🚀", icon: <Rocket className="w-3 h-3" />, color: "#facc15", defaultPrice: 30 } },
  { type: "missile_cruise",      meta: { label: "Seyir Füzesi",         emoji: "🚀", icon: <Rocket className="w-3 h-3" />, color: "#fb923c", defaultPrice: 50 } },
];

function TicaretTab({
  targetIso3,
  targetName,
  targetFlagId,
  playerIso3,
  gameState,
  alreadyAtWar,
  onOilPropose,
  onMilitaryBuy,
  onMilitarySell,
}: {
  targetIso3: string;
  targetName: string;
  targetFlagId?: string | null;
  playerIso3: string;
  gameState?: GameState;
  alreadyAtWar: boolean;
  onOilPropose?: (sellOil: number, buyOil: number, goldReceived: number, goldPaid: number) => { ok: boolean; reason?: string };
  onMilitaryBuy?: (itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => { ok: boolean; reason?: string };
  onMilitarySell?: (itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => { ok: boolean; reason?: string };
}) {
  // ── Oil state ───────────────────────────────────────────
  const [sellOil,  setSellOil]  = useState(0);
  const [sellGold, setSellGold] = useState(0); // toplam altın (birim başına değil)
  const [buyOil,   setBuyOil]   = useState(0);
  const [buyGold,  setBuyGold]  = useState(0); // toplam altın (birim başına değil)
  // ── Military state ──────────────────────────────────────
  const [milItem,     setMilItem]    = useState<MilitaryMarketItemType>("weapon");
  const [milQty,      setMilQty]     = useState(1);
  const [milPrice,    setMilPrice]   = useState(2); // birim başına (dahili); UI toplam gösterir
  const [milSection,  setMilSection] = useState<"buy" | "sell">("buy");
  // ── Feedback ────────────────────────────────────────────
  const [oilMsg,  setOilMsg]  = useState<{ ok: boolean; text: string } | null>(null);
  const [milMsg,  setMilMsg]  = useState<{ ok: boolean; text: string } | null>(null);

  if (alreadyAtWar) {
    return (
      <div className="px-4 py-8 flex flex-col items-center gap-3 text-center">
        <Swords className="w-8 h-8 text-red-400/50" />
        <p className="text-[11px] text-zinc-500">Savaş sırasında ticaret yapılamaz.</p>
      </div>
    );
  }

  if (!gameState || !playerIso3) {
    return (
      <div className="px-4 py-8 flex flex-col items-center gap-3 text-center">
        <Package className="w-8 h-8 text-zinc-600" />
        <p className="text-[11px] text-zinc-500">Ticaret bilgisi yükleniyor...</p>
      </div>
    );
  }

  // ── Resource values ──────────────────────────────────────
  const playerOil  = Math.floor(gameState.oil?.[playerIso3]  ?? 0);
  const targetOil  = Math.floor(gameState.oil?.[targetIso3]  ?? 0);
  const playerGold = Math.floor(gameState.treasury?.[playerIso3] ?? 0);
  const targetGold = Math.floor(gameState.treasury?.[targetIso3] ?? 650);

  const canSellOil  = sellOil > 0 && sellGold > 0 && sellOil <= playerOil && sellGold <= targetGold;
  const canBuyOil   = buyOil  > 0 && buyGold  > 0 && buyOil  <= targetOil  && buyGold  <= playerGold;
  const canOilTrade = (canSellOil || canBuyOil) && !!onOilPropose;

  // ── Military item data ───────────────────────────────────
  const selectedMeta = MILITARY_ITEMS.find((m) => m.type === milItem)?.meta;
  const targetStock  = countryMarketStock(gameState, targetIso3, milItem);
  const playerStock  = countryMarketStock(gameState, playerIso3, milItem);
  const maxBuyQty    = Math.min(targetStock, Math.floor(playerGold / Math.max(1, milPrice)));
  const maxSellQty   = Math.min(playerStock, Math.floor(targetGold / Math.max(1, milPrice)));
  const totalCost    = Math.round(milQty * milPrice);

  const canMilBuy  = milSection === "buy"  && milQty > 0 && milQty <= targetStock && totalCost <= playerGold && !!onMilitaryBuy;
  const canMilSell = milSection === "sell" && milQty > 0 && milQty <= playerStock  && totalCost <= targetGold && !!onMilitarySell;
  const canMilTrade = canMilBuy || canMilSell;

  function handleOilTrade() {
    if (!onOilPropose) return;
    const res = onOilPropose(sellOil, buyOil, sellGold, buyGold);
    if (res.ok) {
      setOilMsg({ ok: true, text: "✓ Teklif gönderildi!" });
      setSellOil(0); setBuyOil(0);
    } else {
      const reasons: Record<string, string> = {
        insufficient_oil: "Yeterli petrolünüz yok",
        target_insufficient_oil: "Karşı tarafın petrolü yok",
        insufficient_funds: "Yeterli altınınız yok",
        target_insufficient_funds: "Karşı tarafın altını yok",
      };
      setOilMsg({ ok: false, text: "✗ " + (reasons[res.reason ?? ""] ?? res.reason ?? "Hata") });
    }
    setTimeout(() => setOilMsg(null), 2500);
  }

  function handleMilTrade() {
    let res: { ok: boolean; reason?: string };
    if (milSection === "buy" && onMilitaryBuy) {
      res = onMilitaryBuy(milItem, milQty, milPrice);
    } else if (milSection === "sell" && onMilitarySell) {
      res = onMilitarySell(milItem, milQty, milPrice);
    } else return;

    if (res.ok) {
      const dir = milSection === "buy" ? "satın alındı" : "satıldı";
      setMilMsg({ ok: true, text: `✓ ${milQty} ${selectedMeta?.label ?? milItem} ${dir}!` });
      setMilQty(1);
    } else {
      const reasons: Record<string, string> = {
        insufficient_gold: "Yeterli altınınız yok",
        insufficient_stock: "Yeterli stok yok",
        deduction_failed: "Stok yetersiz",
        target_insufficient_funds: "Hedefin altını yok",
      };
      setMilMsg({ ok: false, text: "✗ " + (reasons[res.reason ?? ""] ?? res.reason ?? "Hata") });
    }
    setTimeout(() => setMilMsg(null), 2500);
  }

  // ── Render ───────────────────────────────────────────────
  return (
    <div className="px-3 py-3 flex flex-col gap-4">

      {/* ─── Section: Petrol Ticareti ────────────────────── */}
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <Droplet className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">Petrol Ticareti</span>
        </div>

        {/* Resource balances */}
        <div className="grid grid-cols-2 gap-1 mb-2.5 text-[10px]">
          <div className="rounded px-2 py-1.5 flex flex-col gap-0.5" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <span className="text-zinc-600 text-[9px]">Sizin</span>
            <div className="flex items-center gap-1">
              <Droplet className="w-2.5 h-2.5 text-blue-400" />
              <span className="font-mono text-zinc-300">{fmt(playerOil)}</span>
            </div>
            <div className="flex items-center gap-1">
              <Coins className="w-2.5 h-2.5 text-amber-400" />
              <span className="font-mono text-zinc-300">{fmt(playerGold)}</span>
            </div>
          </div>
          <div className="rounded px-2 py-1.5 flex flex-col gap-0.5" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <div className="flex items-center gap-1 mb-0.5">
              <CountryFlag iso3={targetIso3} flagId={targetFlagId} width={16} height={11} />
              <span className="text-zinc-600 text-[9px] truncate">{targetName}</span>
            </div>
            <div className="flex items-center gap-1">
              <Droplet className="w-2.5 h-2.5 text-blue-400" />
              <span className="font-mono text-zinc-300">{fmt(targetOil)}</span>
            </div>
            <div className="flex items-center gap-1">
              <Coins className="w-2.5 h-2.5 text-amber-400" />
              <span className="font-mono text-zinc-300">{fmt(targetGold)}</span>
            </div>
          </div>
        </div>

        {/* Sell row */}
        <div className="mb-1.5">
          <span className="text-[10px] text-zinc-400 block mb-1">Siz Satarsınız (petrol → altın)</span>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[9px] text-zinc-600">Petrol miktarı</span>
              <div className="flex items-center gap-1">
                <Droplet className="w-2.5 h-2.5 text-blue-400 shrink-0" />
                <input
                  type="number" min={0} max={playerOil} step={1}
                  value={sellOil}
                  onChange={(e) => { setSellOil(Math.max(0, Math.min(playerOil, Math.round(Number(e.target.value) || 0)))); setSellGold(0); }}
                  className="w-full rounded px-2 py-1 text-[11px] font-mono text-zinc-200 bg-black/40 border border-white/10 focus:outline-none focus:border-blue-500/40"
                />
              </div>
              <span className="text-[9px] text-zinc-600">Maks: {playerOil}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[9px] text-zinc-600">Alacağınız altın</span>
              <div className="flex items-center gap-1">
                <Coins className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                <input
                  type="number" min={0} step={1}
                  value={sellGold}
                  onChange={(e) => setSellGold(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  disabled={sellOil === 0}
                  className="w-full rounded px-2 py-1 text-[11px] font-mono text-amber-400 bg-black/40 border border-amber-500/20 focus:outline-none focus:border-amber-500/50 disabled:opacity-40"
                />
              </div>
              {sellOil > 0 && sellGold > 0 && (
                <span className="text-[9px] text-zinc-600">{fmt(Math.round(sellGold / sellOil))}/birim</span>
              )}
            </div>
          </div>
          {sellOil > 0 && sellGold > targetGold && (
            <p className="text-[9px] text-red-400 mt-0.5">Karşı tarafın altını yetersiz ({fmt(targetGold)} mevcut)</p>
          )}
        </div>

        {/* Buy row */}
        <div className="mb-2.5">
          <span className="text-[10px] text-zinc-400 block mb-1">Siz Alırsınız (altın → petrol)</span>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[9px] text-zinc-600">Petrol miktarı</span>
              <div className="flex items-center gap-1">
                <Droplet className="w-2.5 h-2.5 text-blue-400 shrink-0" />
                <input
                  type="number" min={0} max={targetOil} step={1}
                  value={buyOil}
                  onChange={(e) => { setBuyOil(Math.max(0, Math.min(targetOil, Math.round(Number(e.target.value) || 0)))); setBuyGold(0); }}
                  className="w-full rounded px-2 py-1 text-[11px] font-mono text-zinc-200 bg-black/40 border border-white/10 focus:outline-none focus:border-blue-500/40"
                />
              </div>
              <span className="text-[9px] text-zinc-600">Maks: {targetOil}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[9px] text-zinc-600">Ödeyeceğiniz altın</span>
              <div className="flex items-center gap-1">
                <Coins className="w-2.5 h-2.5 text-red-400 shrink-0" />
                <input
                  type="number" min={0} step={1}
                  value={buyGold}
                  onChange={(e) => setBuyGold(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  disabled={buyOil === 0}
                  className="w-full rounded px-2 py-1 text-[11px] font-mono text-red-400 bg-black/40 border border-red-500/20 focus:outline-none focus:border-red-500/50 disabled:opacity-40"
                />
              </div>
              {buyOil > 0 && buyGold > 0 && (
                <span className="text-[9px] text-zinc-600">{fmt(Math.round(buyGold / buyOil))}/birim</span>
              )}
            </div>
          </div>
          {buyOil > 0 && buyGold > playerGold && (
            <p className="text-[9px] text-red-400 mt-0.5">Yeterli altınınız yok ({fmt(playerGold)} mevcut)</p>
          )}
        </div>

        {oilMsg && (
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded mb-2 text-[11px] ${oilMsg.ok ? "text-green-400" : "text-red-400"}`}
            style={{ background: oilMsg.ok ? "rgba(74,222,128,0.08)" : "rgba(239,68,68,0.08)" }}>
            {oilMsg.ok ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
            {oilMsg.text}
          </div>
        )}

        <button
          disabled={!canOilTrade}
          onClick={handleOilTrade}
          className="w-full py-1.5 rounded text-[11px] font-bold transition-colors"
          style={{
            background: canOilTrade ? "rgba(34,211,238,0.15)" : "rgba(255,255,255,0.04)",
            border: `1px solid ${canOilTrade ? "rgba(34,211,238,0.40)" : "rgba(255,255,255,0.08)"}`,
            color: canOilTrade ? "#22d3ee" : "#555",
            cursor: canOilTrade ? "pointer" : "not-allowed",
          }}
        >
          {sellOil > 0 && buyOil > 0 ? "↔ Takas Teklifi Gönder" :
           sellOil > 0 ? "Petrol Sat" :
           buyOil > 0 ? "Petrol Al" : "Miktar Belirle"}
        </button>
      </div>

      {/* ─── Divider ─────────────────────────────────────── */}
      <div style={{ borderTop: "1px solid rgba(180,150,80,0.12)" }} />

      {/* ─── Section: Askeri Ticaret ─────────────────────── */}
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <Sword className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">Askeri Ticaret</span>
        </div>

        {/* Buy / Sell toggle */}
        <div className="flex gap-1 mb-2.5 p-0.5 rounded" style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.06)" }}>
          {(["buy", "sell"] as const).map((dir) => (
            <button
              key={dir}
              onClick={() => { setMilSection(dir); setMilQty(1); }}
              className="flex-1 py-1 rounded text-[10px] font-bold transition-colors"
              style={{
                background: milSection === dir ? "rgba(180,150,80,0.18)" : "transparent",
                color: milSection === dir ? "#e8d5a0" : "#555",
              }}
            >
              {dir === "buy" ? "⬇ AL" : "⬆ SAT"}
            </button>
          ))}
        </div>

        {/* Item selector */}
        <div className="grid grid-cols-4 gap-1 mb-2.5">
          {MILITARY_ITEMS.map(({ type, meta }) => {
            const stock = milSection === "buy" ? countryMarketStock(gameState, targetIso3, type) : countryMarketStock(gameState, playerIso3, type);
            const active = milItem === type;
            return (
              <button
                key={type}
                onClick={() => { setMilItem(type); setMilQty(1); setMilPrice(meta.defaultPrice); }}
                title={`${meta.label} — Stok: ${stock}`}
                className="flex flex-col items-center gap-0.5 py-1.5 rounded transition-colors"
                style={{
                  background: active ? "rgba(180,150,80,0.15)" : "rgba(255,255,255,0.03)",
                  border: `1px solid ${active ? "rgba(180,150,80,0.35)" : "rgba(255,255,255,0.06)"}`,
                  opacity: stock === 0 && milSection === "buy" ? 0.35 : 1,
                }}
              >
                <span className="text-base leading-none">{meta.emoji}</span>
                <span className="text-[8px] text-zinc-500 leading-none">{stock}</span>
              </button>
            );
          })}
        </div>

        {/* Selected item details */}
        {selectedMeta && (
          <div className="rounded-lg px-2.5 py-2 mb-2" style={{ background: "rgba(180,150,80,0.06)", border: "1px solid rgba(180,150,80,0.15)" }}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold" style={{ color: selectedMeta.color, fontFamily: "'Georgia', serif" }}>
                {selectedMeta.emoji} {selectedMeta.label}
              </span>
              <div className="flex gap-2 text-[9px]">
                <span className="text-zinc-500">
                  {milSection === "buy" ? "🏳 Stok:" : "🎒 Stok:"}{" "}
                  <span className="text-zinc-300">
                    {milSection === "buy" ? targetStock : playerStock}
                  </span>
                </span>
              </div>
            </div>

            {/* Quantity */}
            <div className="mb-1.5">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[9px] text-zinc-500">Miktar</span>
                <span className="text-[9px] text-zinc-600">Maks: {milSection === "buy" ? targetStock : playerStock}</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number" min={0} step={1}
                  max={milSection === "buy" ? targetStock : playerStock}
                  value={milQty}
                  onChange={(e) => setMilQty(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  className="flex-1 rounded px-2 py-1 text-[11px] font-mono text-zinc-200 bg-black/40 border border-white/10 focus:outline-none focus:border-amber-500/40"
                />
                <span className="text-[9px] text-zinc-600 shrink-0">/ {milSection === "buy" ? targetStock : playerStock}</span>
              </div>
            </div>

            {/* Total price (not per-unit) */}
            <div className="mb-1">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[9px] text-zinc-500">Toplam Fiyat (altın)</span>
                <span className="text-[9px] text-zinc-600">Önerilen: {selectedMeta.defaultPrice * milQty} · birim: {selectedMeta.defaultPrice}</span>
              </div>
              <input
                type="number" min={0} step={1}
                value={totalCost}
                onChange={(e) => {
                  const newTotal = Math.max(0, Math.round(Number(e.target.value) || 0));
                  setMilPrice(milQty > 0 ? Math.max(1, Math.round(newTotal / milQty)) : newTotal);
                }}
                className="w-full rounded px-2 py-1 text-[11px] font-mono text-amber-400 bg-black/40 border border-amber-500/20 focus:outline-none focus:border-amber-500/50"
              />
              {milQty > 1 && (
                <span className="text-[9px] text-zinc-600">{fmt(milPrice)} altın/birim</span>
              )}
            </div>
          </div>
        )}

        {milMsg && (
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded mb-2 text-[11px] ${milMsg.ok ? "text-green-400" : "text-red-400"}`}
            style={{ background: milMsg.ok ? "rgba(74,222,128,0.08)" : "rgba(239,68,68,0.08)" }}>
            {milMsg.ok ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
            {milMsg.text}
          </div>
        )}

        <button
          disabled={!canMilTrade}
          onClick={handleMilTrade}
          className="w-full py-1.5 rounded text-[11px] font-bold transition-colors"
          style={{
            background: canMilTrade ? "rgba(180,150,80,0.18)" : "rgba(255,255,255,0.04)",
            border: `1px solid ${canMilTrade ? "rgba(180,150,80,0.40)" : "rgba(255,255,255,0.08)"}`,
            color: canMilTrade ? "#e8d5a0" : "#555",
            cursor: canMilTrade ? "pointer" : "not-allowed",
          }}
        >
          {milSection === "buy"
            ? (canMilBuy ? `${milQty} ${selectedMeta?.label ?? ""} Satın Al` : "Stok veya Altın Yetersiz")
            : (canMilSell ? `${milQty} ${selectedMeta?.label ?? ""} Sat` : "Stok veya Karşı Taraf Yetersiz")}
        </button>

        {/* Max capacity hint */}
        {milSection === "buy" && maxBuyQty > 0 && (
          <p className="text-[9px] text-zinc-600 mt-1 text-center">
            Altınla en fazla {maxBuyQty} adet alabilirsiniz
          </p>
        )}
        {milSection === "sell" && maxSellQty > 0 && (
          <p className="text-[9px] text-zinc-600 mt-1 text-center">
            Altınla en fazla {maxSellQty} adet satabilirsiniz
          </p>
        )}
      </div>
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
      {rows.map((r) => (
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
