import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Sword,
  Globe2,
  FlaskConical,
  Map,
  TrendingUp,
  TrendingDown,
  MapPin,
  Landmark,
  Swords,
  Hammer,
  ArrowLeftRight,
  Rocket,
  Crown,
} from "lucide-react";
import { resolveCountryName, countryDisplayName } from "@/lib/countryNamesTr";
import { leaderForCountry, leaderPhotoSrc, formatBirthDate } from "@/lib/countryLeaders";
import { CountryFlag } from "@/components/CountryFlag";
import { countryEconomySnapshot, PROVINCES_BY_ID, GOVERNMENT_DEFS, type GovernmentTypeId, getEffectiveReligion, SELECTABLE_RELIGIONS, RELIGION_CHANGE_COST, RELIGION_CHANGE_COOLDOWN_TICKS, type ReligionInfo } from "@workspace/game-engine";
import type { GameState, TradeOffer } from "@workspace/game-engine";
import { GovernmentTab } from "@/components/GovernmentTab";
import { MilitaryTab, type MilitaryActions } from "@/components/MilitaryTab";
import { BuildingsTab, type BuildingActions, type BuildRequestCategory } from "@/components/BuildingsTab";
import { MissilePanel } from "@/components/MissilePanel";
import type { MissileTypeId } from "@workspace/game-engine";
import { COUNTRY_CAPITALS } from "@/lib/countryCapitals";
import { COUNTRY_GOVERNMENTS } from "@/lib/countryGovernments";
import { useLanguage } from "@/lib/i18n";

interface CountryGamePanelProps {
  playerCountryIso3: string;
  state: GameState;
  gameDayOffset: number;
  militaryActions: MilitaryActions;
  buildingActions: BuildingActions;
  /** All active wars across every country — used to show bot wars in Diplomacy tab */
  warsByCountry?: Record<string, string[]>;
  /** Bubbles up to Game.tsx / MultiplayerGame.tsx to enter map-based province-selection mode. */
  onBuildRequest: (type: string, category: BuildRequestCategory) => void;
  /** Incoming trade offers addressed to the player. */
  incomingOffers?: TradeOffer[];
  /** Outgoing pending trade offers from the player. */
  outgoingPending?: TradeOffer[];
  onAcceptOffer?: (offerId: string) => void;
  onRejectOffer?: (offerId: string) => void;
  onCounterOffer?: (offer: TradeOffer) => void;
  /** Active missile launch mode — includes source arsenal province. */
  missileLaunchMode?: { type: MissileTypeId; fromProvinceId: string } | null;
  /** Called when player picks a missile type + source arsenal to arm. */
  onStartMissileLaunch?: (type: MissileTypeId, fromProvinceId: string) => void;
  /** Cancel missile targeting mode. */
  onCancelMissileLaunch?: () => void;
  /** Queue missile production at a province arsenal. */
  onEnqueueMissileProduction?: (provinceId: string, type: MissileTypeId) => void;
  /** Cancel a queued missile production item. */
  onCancelMissileProduction?: (itemId: string) => void;
  /** Change the player country's government type. */
  onChangeGovernment?: (type: GovernmentTypeId) => { ok: boolean; reason?: string };
  /** Change the player country's state religion. */
  onChangeReligion?: (religion: ReligionInfo) => { ok: boolean; reason?: string };
}

type TabId = "ticaret" | "diplomasi" | "askeri" | "teknoloji" | "eyaletler" | "binalar" | "fuzeler";

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  return Math.round(n).toLocaleString();
}

export function CountryGamePanel({ playerCountryIso3, state, gameDayOffset, militaryActions, buildingActions, onBuildRequest, incomingOffers = [], outgoingPending = [], onAcceptOffer, onRejectOffer, onCounterOffer, missileLaunchMode = null, onStartMissileLaunch, onCancelMissileLaunch, onEnqueueMissileProduction, onCancelMissileProduction, warsByCountry, onChangeGovernment, onChangeReligion }: CountryGamePanelProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<TabId>("ticaret");
  const [govModalOpen, setGovModalOpen] = useState(false);
  const [relModalOpen, setRelModalOpen] = useState(false);

  const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "ticaret",    label: "Ticaret",          icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: "diplomasi",  label: t.tabs.diplomacy,  icon: <Globe2       className="w-4 h-4" /> },
    { id: "askeri",     label: t.tabs.military,   icon: <Sword        className="w-4 h-4" /> },
    { id: "fuzeler",    label: "Füzeler",          icon: <Rocket       className="w-4 h-4" /> },
    { id: "binalar",    label: "Binalar",          icon: <Hammer       className="w-4 h-4" /> },
    { id: "teknoloji",  label: t.tabs.technology, icon: <FlaskConical className="w-4 h-4" /> },
    { id: "eyaletler",  label: t.tabs.provinces,  icon: <Map          className="w-4 h-4" /> },
  ];

  const override = state.countryOverrides?.[playerCountryIso3];
  const name    = resolveCountryName(playerCountryIso3, state.countryOverrides);
  const leader  = leaderForCountry(playerCountryIso3);
  const leaderPhoto = leaderPhotoSrc(leader?.photo);
  const leaderBirthDate = formatBirthDate(leader?.birthDate, t.locale);

  const playerProvinces = useMemo(() =>
    Object.entries(state.provinces)
      .filter(([, p]) => p.ownerCountryIso3 === playerCountryIso3)
      .map(([id, p]) => ({
        id,
        name: PROVINCES_BY_ID.get(id)?.name ?? id,
        population: p.population,
        army: p.army,
      }))
      .sort((a, b) => b.population - a.population),
    [state, playerCountryIso3],
  );

  const totalPop   = useMemo(() => playerProvinces.reduce((s, p) => s + p.population, 0), [playerProvinces]);
  const totalArmy  = useMemo(() => playerProvinces.reduce((s, p) => s + p.army, 0), [playerProvinces]);
  const provCount  = playerProvinces.length;

  const eco = useMemo(() => countryEconomySnapshot(state, playerCountryIso3), [state, playerCountryIso3]);
  const agriIncome  = eco.agriculture;
  const tradeIncome = eco.trade;
  const totalIncome = agriIncome + tradeIncome;
  const armyExp     = eco.armyUpkeep;
  const mgmtExp     = eco.management;
  const totalExp    = armyExp + mgmtExp;
  const dailyBal    = eco.balance;
  const treasury    = eco.treasury;
  const diplomacy   = Math.min(999, Math.max(0, Math.round(provCount * 1.6)));
  const governance  = Math.min(20, Math.max(1, Math.round(10 - totalPop / 50_000_000)));

  const fmtFull = (n: number) => n.toLocaleString(t.locale);

  return (
    <div className="absolute top-0 left-0 z-20 flex items-stretch h-full" style={{ maxWidth: "min(85vw, 300px)" }}>
      {/* ── Slide panel ── */}
      <div
        className={`bg-card/96 border-r border-border shadow-2xl backdrop-blur-sm flex flex-col
          transition-[width,opacity] duration-300 ease-in-out overflow-hidden`}
        style={{ width: open ? "280px" : "0px", opacity: open ? 1 : 0, flexShrink: 0 }}
      >
        <div style={{ width: "280px" }} className="flex flex-col h-full">
          {/* Country header */}
          <div className="px-3 pt-3 pb-2 border-b border-border/50 bg-card/80 flex-shrink-0">
            <div className="flex items-center gap-2.5 mb-1.5">
              <CountryFlag iso3={playerCountryIso3} flagId={override?.flagId} width={36} height={25} />
              <div className="min-w-0 flex-1">
                <p className="font-serif text-primary text-sm font-bold leading-tight truncate" data-testid="text-panel-country-name">
                  {name.toLocaleUpperCase(t.locale)}
                </p>
                {leader && (
                  <p className="text-[10px] text-muted-foreground leading-tight truncate">
                    {leader.title}: <span className="text-foreground/80">{leader.name}</span>
                  </p>
                )}
              </div>
            </div>

            {leaderPhoto && (
              <div className="flex gap-2 mb-2">
                <img
                  src={leaderPhoto}
                  alt={leader?.name}
                  className="w-14 h-14 object-cover object-top rounded-md border border-border/60 shrink-0"
                  data-testid="img-leader-photo"
                />
                <div className="min-w-0 flex-1 text-[10px] text-muted-foreground leading-snug flex flex-col justify-center gap-0.5">
                  <p className="truncate"><span className="text-muted-foreground/70">{t.countryInfo.birthDate}:</span> <span className="text-foreground/80">{leaderBirthDate}</span></p>
                  <p className="truncate"><span className="text-muted-foreground/70">{leader?.title}:</span> <span className="text-foreground/80">{leader?.name}</span></p>
                  <p className="truncate"><span className="text-muted-foreground/70">{t.countryInfo.country}:</span> <span className="text-foreground/80">{name}</span></p>
                </div>
              </div>
            )}

            {/* Capital + Government + Religion */}
            <div className="flex flex-wrap gap-1.5 mb-2">
              {COUNTRY_CAPITALS[playerCountryIso3] && (
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground bg-background/30 rounded px-1.5 py-0.5">
                  <MapPin className="w-2.5 h-2.5 shrink-0 text-amber-400/60" />
                  <span className="truncate">{COUNTRY_CAPITALS[playerCountryIso3]}</span>
                </div>
              )}
              {(() => {
                const govTypeId = state.governmentTypes?.[playerCountryIso3] ?? "cumhuriyet";
                const govDef = GOVERNMENT_DEFS[govTypeId];
                const govLabel = govDef ? govDef.name : (COUNTRY_GOVERNMENTS[playerCountryIso3] ?? "");
                return govLabel ? (
                  <div
                    className="flex items-center gap-1 text-[10px] text-muted-foreground rounded px-1.5 py-0.5 min-w-0 cursor-pointer hover:opacity-80 transition-opacity"
                    style={{ background: (govDef?.color ?? "#6b7280") + "22", border: `1px solid ${(govDef?.color ?? "#6b7280")}33` }}
                    onClick={() => setGovModalOpen(true)}
                    title="Yönetim tipini değiştirmek için tıklayın"
                  >
                    <Crown className="w-2.5 h-2.5 shrink-0" style={{ color: govDef?.color ?? "#6b7280" }} />
                    <span className="truncate" style={{ color: govDef?.color ?? undefined }}>{govLabel}</span>
                  </div>
                ) : null;
              })()}
              {(() => {
                const rel = getEffectiveReligion(state.countryReligions, playerCountryIso3);
                return (
                  <div
                    className="flex items-center gap-1 text-[10px] text-muted-foreground rounded px-1.5 py-0.5 min-w-0 cursor-pointer hover:opacity-80 transition-opacity bg-background/30 border border-border/30"
                    onClick={() => setRelModalOpen(true)}
                    title="Din değiştirmek için tıklayın"
                  >
                    <span className="text-[10px] leading-none">{rel.icon}</span>
                    <span className="truncate">{rel.sect}</span>
                  </div>
                );
              })()}
            </div>

            {/* Quick stats row */}
            <div className="grid grid-cols-3 gap-1">
              <StatChip label={t.header.treasury}   value={fmt(treasury)}            color="amber" />
              <StatChip label={t.header.population} value={fmt(totalPop)}            color="blue" />
              <StatChip label={t.header.diplomacy}  value={diplomacy.toString()}     color="purple" />
            </div>
          </div>

          {/* Tabs + content — vertical sidebar layout */}
          <div className="flex flex-1 min-h-0">
            {/* Vertical tab rail */}
            <div className="flex flex-col border-r border-border/50 flex-shrink-0 bg-background/20" style={{ width: 56 }}>
              {TABS.map((tabItem) => (
                <button
                  key={tabItem.id}
                  onClick={() => setTab(tabItem.id)}
                  className={`flex flex-col items-center gap-0.5 py-2.5 px-1 text-[8px] font-serif transition-colors w-full
                    ${tab === tabItem.id
                      ? "text-primary bg-primary/10 border-r-2 border-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5 border-r-2 border-transparent"
                    }`}
                >
                  {tabItem.icon}
                  <span className="leading-none text-center" style={{ fontSize: 8 }}>{tabItem.label}</span>
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto min-w-0">
            {tab === "ticaret" && (
              <TicaretTab
                incomingOffers={incomingOffers}
                outgoingPending={outgoingPending}
                state={state}
                onAccept={onAcceptOffer ?? (() => {})}
                onReject={onRejectOffer ?? (() => {})}
                onCounter={onCounterOffer ?? (() => {})}
              />
            )}
            {tab === "askeri" && (
              <MilitaryTab playerCountryIso3={playerCountryIso3} state={state} fmtFull={fmtFull} actions={militaryActions} />
            )}
            {tab === "eyaletler" && (
              <EyaletlerTab provinces={playerProvinces.slice(0, 20)} />
            )}
            {tab === "diplomasi" && (
              <DiplomasiTab atWarWith={state.atWarWith ?? []} state={state} warsByCountry={warsByCountry} playerCountryIso3={playerCountryIso3} />
            )}
            {tab === "binalar" && (
              <BuildingsTab
                playerCountryIso3={playerCountryIso3}
                state={state}
                fmtFull={fmtFull}
                actions={buildingActions}
                onBuildRequest={onBuildRequest}
              />
            )}
            {tab === "fuzeler" && (
              <MissilePanel
                playerCountryIso3={playerCountryIso3}
                state={state}
                targetingMode={missileLaunchMode}
                onSelectTarget={(type, fromProv) => { onStartMissileLaunch?.(type, fromProv); }}
                onCancelTargeting={() => { onCancelMissileLaunch?.(); }}
                onEnqueueProduction={onEnqueueMissileProduction}
                onCancelProduction={onCancelMissileProduction}
              />
            )}
            {tab === "teknoloji" && (
              <div className="flex items-center justify-center h-32">
                <p className="text-xs text-muted-foreground">{t.panel2.comingSoon}</p>
              </div>
            )}
            </div>{/* tab content */}
          </div>{/* flex rail+content row */}

          {/* Province count footer — trade footer removed (trade is now a tab) */}
          <div className="border-t border-border/50 px-3 py-1.5 text-[10px] text-muted-foreground flex justify-between flex-shrink-0 bg-card/60">
            <span>{t.panel2.provinces(provCount)}</span>
            <span>{t.panel2.governance(governance)}</span>
          </div>

        </div>
      </div>

      {/* ── Notch tab ── */}
      <button
        className="self-start mt-20 flex items-center justify-center bg-card/95 border border-l-0 border-border
          rounded-r-md text-muted-foreground hover:text-primary transition-colors shadow-lg flex-shrink-0"
        style={{ width: 20, height: 56 }}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t.countryInfo.toggleClose : t.countryInfo.toggleOpen}
        data-testid="button-toggle-country-panel"
      >
        {open ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      </button>

      {/* ── Religion modal ── */}
      {relModalOpen && (
        <ReligionModal
          playerCountryIso3={playerCountryIso3}
          state={state}
          onChangeReligion={(rel) => {
            const result = (onChangeReligion ?? (() => ({ ok: false, reason: "not_supported" })))(rel);
            if (result.ok) setRelModalOpen(false);
            return result;
          }}
          onClose={() => setRelModalOpen(false)}
        />
      )}

      {/* ── Government modal ── */}
      {govModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          onClick={() => setGovModalOpen(false)}
        >
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div
            className="relative bg-card border border-border rounded-xl shadow-2xl w-80 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/50">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-primary" />
                <span className="text-sm font-serif font-bold text-foreground">Yönetim Biçimi</span>
              </div>
              <button
                onClick={() => setGovModalOpen(false)}
                className="text-muted-foreground hover:text-foreground transition-colors text-lg leading-none"
              >
                ×
              </button>
            </div>
            <div className="p-2">
              <GovernmentTab
                playerCountryIso3={playerCountryIso3}
                state={state}
                onChangeGovernment={(type) => {
                  const result = (onChangeGovernment ?? (() => ({ ok: false, reason: "not_supported" })))(type);
                  if (result.ok) setGovModalOpen(false);
                  return result;
                }}
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

/* ── Ticaret tab ── */

function TicaretTab({
  incomingOffers, outgoingPending, state, onAccept, onReject, onCounter,
}: {
  incomingOffers: TradeOffer[];
  outgoingPending: TradeOffer[];
  state: GameState;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onCounter: (offer: TradeOffer) => void;
}) {
  const totalItems = incomingOffers.length + outgoingPending.length;
  const pendingCount = incomingOffers.filter((o) => o.status === "pending").length;

  if (totalItems === 0) {
    return (
      <div className="px-3 py-6 flex flex-col items-center justify-center gap-2 text-center">
        <ArrowLeftRight className="w-8 h-8 text-muted-foreground/30" />
        <p className="text-xs text-muted-foreground">Aktif ticaret teklifi yok</p>
        <p className="text-[10px] text-muted-foreground/60">
          Başka bir ülkenin üzerine tıklayıp ticaret teklifinde bulunabilirsiniz.
        </p>
      </div>
    );
  }

  return (
    <div className="px-3 py-3 flex flex-col gap-2">
      {pendingCount > 0 && (
        <p className="text-[9px] uppercase tracking-widest text-amber-400 font-bold flex items-center gap-1 mb-1">
          <ArrowLeftRight className="w-3 h-3" />
          {pendingCount} bekleyen teklif
        </p>
      )}
      {incomingOffers.map((offer) => (
        <IncomingOfferCard key={offer.id} offer={offer} state={state} onAccept={onAccept} onReject={onReject} onCounter={onCounter} />
      ))}
      {outgoingPending.length > 0 && (
        <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold mt-1">
          Gönderilen Teklifler
        </p>
      )}
      {outgoingPending.map((offer) => (
        <OutgoingOfferCard key={offer.id} offer={offer} state={state} />
      ))}
    </div>
  );
}

function IncomingOfferCard({
  offer, state, onAccept, onReject, onCounter,
}: {
  offer: TradeOffer;
  state: GameState;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onCounter: (offer: TradeOffer) => void;
}) {
  const fromOverride = state.countryOverrides?.[offer.fromIso3];
  const fromName = fromOverride?.name ?? countryDisplayName(offer.fromIso3, offer.fromIso3);
  const isPending = offer.status === "pending";
  return (
    <div className={`rounded-lg border p-2 flex flex-col gap-1.5 ${
      offer.status === "accepted" ? "border-emerald-800/40 bg-emerald-950/20"
      : offer.status === "rejected" ? "border-red-800/30 bg-red-950/10"
      : "border-amber-800/30 bg-amber-950/10"
    }`}>
      <div className="flex items-center gap-1.5">
        <CountryFlag iso3={offer.fromIso3} flagId={fromOverride?.flagId} width={16} height={11} />
        <span className="text-[10px] font-serif text-foreground/80 truncate flex-1">{fromName}</span>
        {!isPending && (
          <span className={`text-[9px] font-bold ${offer.status === "accepted" ? "text-emerald-400" : "text-red-400"}`}>
            {offer.status === "accepted" ? "✓ Kabul" : "✗ Ret"}
          </span>
        )}
      </div>
      <div className="text-[10px] text-muted-foreground flex flex-col gap-0.5 pl-0.5">
        {offer.sellOil > 0 && (
          <span>🛢 <span className="text-blue-300">{offer.sellOil}</span> petrol satar → <span className="text-amber-300">{fmt(offer.goldReceived)}</span> altın ödersin</span>
        )}
        {offer.buyOil > 0 && (
          <span>🛢 Senden <span className="text-blue-300">{offer.buyOil}</span> petrol alır → <span className="text-amber-300">{fmt(offer.goldPaid)}</span> altın alırsın</span>
        )}
      </div>
      {isPending && (
        <div className="flex gap-1 mt-0.5">
          <button
            onClick={() => onAccept(offer.id)}
            className="flex-1 py-1 rounded text-[10px] font-bold bg-emerald-700/70 hover:bg-emerald-600/80 text-emerald-100 transition-colors"
          >
            Kabul
          </button>
          <button
            onClick={() => onReject(offer.id)}
            className="flex-1 py-1 rounded text-[10px] font-bold bg-red-900/50 hover:bg-red-800/60 text-red-300 transition-colors"
          >
            Ret
          </button>
          <button
            onClick={() => onCounter(offer)}
            className="flex-1 py-1 rounded text-[10px] font-bold bg-zinc-700/50 hover:bg-zinc-600/60 text-zinc-200 transition-colors"
          >
            Karşı
          </button>
        </div>
      )}
    </div>
  );
}

function OutgoingOfferCard({ offer, state }: { offer: TradeOffer; state: GameState }) {
  const toOverride = state.countryOverrides?.[offer.toIso3];
  const toName = toOverride?.name ?? countryDisplayName(offer.toIso3, offer.toIso3);
  return (
    <div className="rounded-lg border border-zinc-700/40 bg-zinc-900/30 p-2 flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <CountryFlag iso3={offer.toIso3} flagId={toOverride?.flagId} width={16} height={11} />
        <span className="text-[10px] font-serif text-foreground/70 truncate flex-1">{toName}</span>
        <span className="text-[9px] text-amber-400/70">⏳ Bekliyor</span>
      </div>
      <div className="text-[10px] text-muted-foreground flex flex-col gap-0.5 pl-0.5">
        {offer.sellOil > 0 && <span>🛢 Sen <span className="text-blue-300">{offer.sellOil}</span> petrol sat → <span className="text-amber-300">{fmt(offer.goldReceived)}</span> altın al</span>}
        {offer.buyOil > 0 && <span>🛢 Sen <span className="text-blue-300">{offer.buyOil}</span> petrol al → <span className="text-amber-300">{fmt(offer.goldPaid)}</span> altın öde</span>}
      </div>
    </div>
  );
}

/* ── Sub-components ── */

function StatChip({ label, value, color }: { label: string; value: string; color: "amber" | "blue" | "purple" }) {
  const colors = {
    amber:  "text-amber-400",
    blue:   "text-blue-400",
    purple: "text-purple-400",
  };
  return (
    <div className="bg-background/40 rounded px-1.5 py-1 text-center">
      <p className={`text-[11px] font-bold font-mono ${colors[color]}`}>{value}</p>
      <p className="text-[9px] text-muted-foreground leading-tight">{label}</p>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold mb-1">
      {children}
    </p>
  );
}

function MoneyRow({ label, value, positive }: { label: string; value: number; positive: boolean }) {
  const fmtFull = (n: number) => {
    const { t } = useLanguage();
    return n.toLocaleString(t.locale);
  };
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-foreground/80 font-serif">{label}</span>
      <span className={`font-mono tabular-nums ${positive ? "text-emerald-400" : "text-red-400"}`}>
        {positive ? "+" : "-"}{Math.abs(value).toLocaleString()}
      </span>
    </div>
  );
}

function EkonomiTab({
  agriIncome, tradeIncome, totalIncome,
  armyExp, mgmtExp, totalExp,
  dailyBal, treasury, fmtFull,
}: {
  agriIncome: number; tradeIncome: number; totalIncome: number;
  armyExp: number; mgmtExp: number; totalExp: number;
  dailyBal: number; treasury: number;
  fmtFull: (n: number) => string;
}) {
  const { t } = useLanguage();
  return (
    <div className="px-3 py-3 flex flex-col gap-4">
      {/* Treasury */}
      <div className="rounded-lg bg-amber-950/30 border border-amber-800/40 px-3 py-2 flex items-center gap-2">
        <Coins className="w-4 h-4 text-amber-400 shrink-0" />
        <div>
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">{t.eco.treasury}</p>
          <p className="text-sm font-mono font-bold text-amber-300">{fmtFull(treasury)} {t.eco.gold}</p>
        </div>
      </div>

      {/* Gelirler */}
      <div>
        <SectionTitle>
          <span className="flex items-center gap-1">
            <TrendingUp className="w-3 h-3 inline text-emerald-400" /> {t.eco.income}
          </span>
        </SectionTitle>
        <div className="flex flex-col gap-1 pl-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground/80 font-serif">{t.eco.agriculture}</span>
            <span className="font-mono tabular-nums text-emerald-400">+{fmtFull(agriIncome)}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground/80 font-serif">{t.eco.trade}</span>
            <span className="font-mono tabular-nums text-emerald-400">+{fmtFull(tradeIncome)}</span>
          </div>
          <div className="border-t border-border/30 pt-1 mt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-foreground/80 font-serif">{t.eco.total}</span>
              <span className="font-mono tabular-nums text-emerald-400">+{fmtFull(totalIncome)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Giderler */}
      <div>
        <SectionTitle>
          <span className="flex items-center gap-1">
            <TrendingDown className="w-3 h-3 inline text-red-400" /> {t.eco.expenses}
          </span>
        </SectionTitle>
        <div className="flex flex-col gap-1 pl-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground/80 font-serif">{t.eco.army}</span>
            <span className="font-mono tabular-nums text-red-400">-{fmtFull(armyExp)}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground/80 font-serif">{t.eco.management}</span>
            <span className="font-mono tabular-nums text-red-400">-{fmtFull(mgmtExp)}</span>
          </div>
          <div className="border-t border-border/30 pt-1 mt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-foreground/80 font-serif">{t.eco.total}</span>
              <span className="font-mono tabular-nums text-red-400">-{fmtFull(totalExp)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Balance */}
      <div className={`rounded-lg border px-3 py-2 flex items-center justify-between
        ${dailyBal >= 0
          ? "bg-emerald-950/30 border-emerald-800/40"
          : "bg-red-950/30 border-red-800/40"
        }`}
      >
        <span className="text-xs text-muted-foreground font-serif">{t.eco.balance}</span>
        <span className={`text-sm font-mono font-bold ${dailyBal >= 0 ? "text-emerald-300" : "text-red-300"}`}>
          {dailyBal >= 0 ? "+" : ""}{fmtFull(dailyBal)}
        </span>
      </div>
    </div>
  );
}

function DiplomasiTab({
  atWarWith, state, warsByCountry, playerCountryIso3,
}: {
  atWarWith: string[];
  state: GameState;
  warsByCountry?: Record<string, string[]>;
  playerCountryIso3: string;
}) {
  const { t } = useLanguage();

  // Build a de-duplicated list of bot-vs-bot (and bot-vs-player) wars excluding
  // wars the player is already involved in (those are shown in the top section).
  const worldWars = useMemo(() => {
    if (!warsByCountry) return [];
    const seen = new Set<string>();
    const result: Array<{ a: string; b: string }> = [];
    for (const [iso3, enemies] of Object.entries(warsByCountry)) {
      for (const enemy of enemies) {
        // skip if player is involved — those appear in the "your wars" section
        if (iso3 === playerCountryIso3 || enemy === playerCountryIso3) continue;
        const key = [iso3, enemy].sort().join(":");
        if (!seen.has(key)) {
          seen.add(key);
          result.push({ a: iso3, b: enemy });
        }
      }
    }
    return result;
  }, [warsByCountry, playerCountryIso3]);

  const hasPlayerWars = atWarWith.length > 0;
  const hasWorldWars  = worldWars.length > 0;

  if (!hasPlayerWars && !hasWorldWars) {
    return (
      <div className="px-3 py-4 flex flex-col gap-3">
        <div className="flex flex-col items-center justify-center gap-2 py-6">
          <Globe2 className="w-8 h-8 text-muted-foreground/30" />
          <p className="text-xs text-muted-foreground text-center">
            {t.panel2.noWarActive}
          </p>
          <p className="text-[10px] text-muted-foreground/60 text-center">
            {t.panel2.warHint.split("\n").map((line, i) => (
              <span key={i}>{line}{i === 0 ? <br /> : null}</span>
            ))}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-3 flex flex-col gap-3">
      {/* ── Player's own wars ── */}
      {hasPlayerWars && (
        <div className="flex flex-col gap-2">
          <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold flex items-center gap-1">
            <Swords className="w-3 h-3 text-red-400" />
            {t.panel2.activeWars(atWarWith.length)}
          </p>
          {atWarWith.map((iso3) => {
            const override = state.countryOverrides?.[iso3];
            const displayName = override?.name || countryDisplayName(iso3, iso3);
            let totalArmy = 0;
            for (const p of Object.values(state.provinces)) {
              if (p.ownerCountryIso3 === iso3) totalArmy += p.army;
            }
            return (
              <div
                key={iso3}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 border border-red-900/40 bg-red-950/20"
              >
                <CountryFlag iso3={iso3} flagId={override?.flagId} width={28} height={19} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-serif text-foreground truncate">{displayName}</p>
                  <p className="text-[10px] text-red-400/70">{t.panel2.soldiers(fmt(totalArmy))}</p>
                </div>
                <Swords className="w-3 h-3 text-red-500 shrink-0" />
              </div>
            );
          })}
        </div>
      )}

      {/* ── World wars (bot vs bot) ── */}
      {hasWorldWars && (
        <div className="flex flex-col gap-2">
          <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold flex items-center gap-1">
            <Globe2 className="w-3 h-3 text-orange-400" />
            DÜNYA SAVAŞLARI ({worldWars.length})
          </p>
          {worldWars.map(({ a, b }) => {
            const ovA = state.countryOverrides?.[a];
            const ovB = state.countryOverrides?.[b];
            const nameA = ovA?.name || countryDisplayName(a, a);
            const nameB = ovB?.name || countryDisplayName(b, b);
            return (
              <div
                key={`${a}:${b}`}
                className="flex items-center gap-1.5 rounded-md px-2 py-1.5 border border-orange-900/30 bg-orange-950/10"
              >
                <CountryFlag iso3={a} flagId={ovA?.flagId} width={22} height={15} />
                <span className="text-[10px] font-serif text-foreground/80 truncate flex-1 min-w-0">{nameA}</span>
                <span className="text-[9px] text-orange-400 font-bold shrink-0">VS</span>
                <span className="text-[10px] font-serif text-foreground/80 truncate flex-1 min-w-0 text-right">{nameB}</span>
                <CountryFlag iso3={b} flagId={ovB?.flagId} width={22} height={15} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Religion Modal ── */

function fmt2(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return Math.round(n / 1_000) + "K";
  return String(Math.round(n));
}

function ReligionModal({
  playerCountryIso3,
  state,
  onChangeReligion,
  onClose,
}: {
  playerCountryIso3: string;
  state: GameState;
  onChangeReligion: (rel: ReligionInfo) => { ok: boolean; reason?: string };
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState<ReligionInfo | null>(null);

  const current = getEffectiveReligion(state.countryReligions, playerCountryIso3);
  const cooldownUntil = state.religionCooldowns?.[playerCountryIso3] ?? 0;
  const onCooldown = state.tick < cooldownUntil;
  const ticksLeft = onCooldown ? cooldownUntil - state.tick : 0;
  const treasury = Math.round(state.treasury?.[playerCountryIso3] ?? 0);
  const canAfford = treasury >= RELIGION_CHANGE_COST;

  function isSame(a: ReligionInfo, b: ReligionInfo) {
    return a.religion === b.religion && a.sect === b.sect;
  }

  function handleSelect(rel: ReligionInfo) {
    if (isSame(rel, current) || onCooldown || !canAfford) return;
    setConfirming(rel);
  }

  function handleConfirm() {
    if (!confirming) return;
    const result = onChangeReligion(confirming);
    if (result.ok) setConfirming(null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative bg-card border border-border rounded-xl shadow-2xl w-80 max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50">
          <div className="flex items-center gap-2">
            <span className="text-base leading-none">{current.icon}</span>
            <span className="text-sm font-serif font-bold text-foreground">Devlet Dini</span>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors text-lg leading-none"
          >
            ×
          </button>
        </div>

        <div className="px-2 py-2 flex flex-col gap-2">
          {/* Current religion */}
          <div className="rounded-lg px-3 py-2 border border-amber-800/40 bg-amber-950/20">
            <p className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1">Mevcut Din</p>
            <div className="flex items-center gap-2">
              <span className="text-lg leading-none">{current.icon}</span>
              <div>
                <p className="text-sm font-serif font-bold text-amber-300">{current.religion}</p>
                <p className="text-[10px] text-muted-foreground">{current.sect}</p>
              </div>
            </div>
          </div>

          {/* Status bars */}
          <div className="flex gap-1.5">
            <div className={`flex items-center gap-1 text-[10px] px-2 py-1 rounded border flex-1 ${canAfford ? "border-amber-800/40 bg-amber-950/20" : "border-red-900/40 bg-red-950/20"}`}>
              <span className={canAfford ? "text-amber-300" : "text-red-300"}>{fmt2(treasury)}</span>
              <span className="text-muted-foreground">/ {fmt2(RELIGION_CHANGE_COST)} 💰</span>
            </div>
            {onCooldown && (
              <div className="flex items-center gap-1 text-[10px] px-2 py-1 rounded border border-purple-800/40 bg-purple-950/20 flex-1">
                <span className="text-purple-300">⏳ {ticksLeft} gün</span>
              </div>
            )}
          </div>

          {/* Religion list */}
          <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold px-1">Din Seç</p>
          <div className="flex flex-col gap-1">
            {SELECTABLE_RELIGIONS.map((rel) => {
              const isCurrentRel = isSame(rel, current);
              const isConfirming = confirming !== null && isSame(rel, confirming);
              const disabled = isCurrentRel || onCooldown || !canAfford;

              return (
                <div
                  key={`${rel.religion}:${rel.sect}`}
                  className={`rounded-md border px-2.5 py-2 transition-all ${
                    isCurrentRel
                      ? "border-amber-700/50 bg-amber-950/25"
                      : isConfirming
                      ? "border-emerald-700/60 bg-emerald-950/20"
                      : "border-border/40 bg-card/30"
                  } ${!disabled && !isCurrentRel ? "cursor-pointer hover:border-border/70" : ""}`}
                  onClick={() => !isConfirming && handleSelect(rel)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm leading-none">{rel.icon}</span>
                      <div>
                        <p className="text-[10px] font-serif font-bold text-foreground/90">{rel.religion}</p>
                        <p className="text-[9px] text-muted-foreground">{rel.sect}</p>
                      </div>
                    </div>
                    {isCurrentRel && <span className="text-[9px] text-amber-400">✓ Mevcut</span>}
                    {!isCurrentRel && <span className="text-[9px] text-muted-foreground font-mono">{fmt2(RELIGION_CHANGE_COST)} 💰</span>}
                  </div>
                  {isConfirming && (
                    <div className="flex gap-1 mt-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleConfirm(); }}
                        className="flex-1 py-1 text-[10px] font-bold rounded bg-emerald-800/60 hover:bg-emerald-700/70 text-emerald-100 transition-colors border border-emerald-700/40"
                      >
                        Onayla ({fmt2(RELIGION_CHANGE_COST)} 💰)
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
              );
            })}
          </div>

          {/* Info */}
          <div className="text-[10px] text-muted-foreground bg-background/20 rounded px-2 py-1.5 border border-border/30">
            Din değiştirmek {fmt2(RELIGION_CHANGE_COST)} altın gerektirir ve {RELIGION_CHANGE_COOLDOWN_TICKS} günlük bekleme süresi başlar.
          </div>
        </div>
      </div>
    </div>
  );
}

function EyaletlerTab({
  provinces,
}: {
  provinces: Array<{ id: string; name: string; population: number; army: number }>;
}) {
  return (
    <div className="px-2 py-2 flex flex-col gap-1">
      {provinces.map((p) => (
        <div
          key={p.id}
          className="flex items-center justify-between px-2 py-1.5 rounded-md border border-border/30 bg-card/40 hover:bg-card/60 transition-colors"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-serif text-foreground truncate">{p.name}</p>
          </div>
          <div className="flex gap-2.5 text-[10px] font-mono ml-2 shrink-0">
            <span className="text-blue-400" title="Pop">👥{fmt(p.population)}</span>
            <span className="text-red-400"  title="Army">⚔{fmt(p.army)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
