/** Teklif gelen kutusu: askeri ekipman ve petrol ticaret teklifleri. */
import { useState } from "react";
import { Sword, ShoppingCart, X, Shield, Rocket, Ship, Wind, ArrowLeftRight } from "lucide-react";
import {
  MISSILE_DEFS,
  type MilitaryMarketItemType,
  type GameState,
  type TradeOffer,
} from "@workspace/game-engine";
import { CountryFlag } from "@/components/CountryFlag";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { ArmoredVehicleIcon } from "@/components/ArmoredVehicleIcon";

// ── Item metadata ─────────────────────────────────────────────────────────────

interface ItemMeta {
  label: string;
  emoji: React.ReactNode;
  category: "units" | "missiles";
  defaultPrice: number;
  icon: React.ReactNode;
  color: string;
}

const ITEM_META: Record<MilitaryMarketItemType, ItemMeta> = {
  weapon:             { label: "Silah",                      emoji: "⚔️",  category: "units",    defaultPrice: 2,     icon: <Sword  className="w-3 h-3" />, color: "text-amber-400" },
  tanks:              { label: "Tank",                       emoji: "🛡️", category: "units",    defaultPrice: 4,     icon: <Shield className="w-3 h-3" />, color: "text-orange-400" },
  armored_vehicle:    { label: "Zırhlı Araç",               emoji: <ArmoredVehicleIcon className="w-4 h-4 text-green-400" />, category: "units",    defaultPrice: 3,     icon: <ArmoredVehicleIcon className="w-3 h-3 text-green-400" />, color: "text-green-400" },
  attack_helicopter:  { label: "Savaş Helikopteri",          emoji: "🚁",  category: "units",    defaultPrice: 10,    icon: <Wind   className="w-3 h-3" />, color: "text-teal-400" },
  aircraft:           { label: "Savaş Uçağı",               emoji: "✈️",  category: "units",    defaultPrice: 14,    icon: <Wind   className="w-3 h-3" />, color: "text-sky-400" },
  warships:           { label: "Savaş Gemisi",               emoji: "🚢",  category: "units",    defaultPrice: 14,    icon: <Ship   className="w-3 h-3" />, color: "text-blue-400" },
  aircraft_carrier:   { label: "Uçak Gemisi",                emoji: "🛳️", category: "units",    defaultPrice: 45,    icon: <Ship   className="w-3 h-3" />, color: "text-violet-400" },
  missile_short_range:{ label: "Kısa Menzilli Füze",         emoji: "🚀",  category: "missiles", defaultPrice: MISSILE_DEFS.short_range.goldCost,  icon: <Rocket className="w-3 h-3" />, color: "text-yellow-400" },
  missile_cruise:     { label: "Seyir Füzesi",               emoji: "🚀",  category: "missiles", defaultPrice: MISSILE_DEFS.cruise.goldCost,        icon: <Rocket className="w-3 h-3" />, color: "text-orange-400" },
  missile_icbm:       { label: "Kıtalararası Balistik Füze", emoji: "🚀",  category: "missiles", defaultPrice: MISSILE_DEFS.icbm.goldCost,          icon: <Rocket className="w-3 h-3" />, color: "text-red-400" },
  missile_nuclear:    { label: "Nükleer Başlık",             emoji: "☢️",  category: "missiles", defaultPrice: MISSILE_DEFS.nuclear.goldCost,       icon: <Rocket className="w-3 h-3" />, color: "text-purple-400" },
};

const ALL_ITEM_TYPES = Object.keys(ITEM_META) as MilitaryMarketItemType[];

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  return Math.round(n).toLocaleString("tr-TR");
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface MilitaryMarketModalProps {
  playerIso3: string;
  state: GameState;
  onClose: () => void;
  /** Incoming military and oil offers addressed to the player. */
  incomingOffers?: TradeOffer[];
  /** Outgoing pending military and oil offers from the player. */
  outgoingPending?: TradeOffer[];
  onAcceptOffer?: (id: string) => void;
  onRejectOffer?: (id: string) => void;
  onCounterOffer?: (offer: TradeOffer) => void;
  onCounterMilitaryOffer?: (
    offer: TradeOffer,
    itemType: MilitaryMarketItemType,
    quantity: number,
    pricePerUnit: number,
  ) => void;
}

// ── Main component ────────────────────────────────────────────────────────────

export function MilitaryMarketModal({
  playerIso3,
  state,
  onClose,
  incomingOffers = [],
  outgoingPending = [],
  onAcceptOffer,
  onRejectOffer,
  onCounterOffer,
  onCounterMilitaryOffer,
}: MilitaryMarketModalProps) {
  const [view, setView] = useState<"military" | "petrol">("military");
  const pendingCount = incomingOffers.filter((o) => o.status === "pending").length;
  const [counterTarget, setCounterTarget] = useState<TradeOffer | null>(null);
  const [counterItem, setCounterItem] = useState<MilitaryMarketItemType>("weapon");
  const [counterQty, setCounterQty] = useState(1);
  const [counterPrice, setCounterPrice] = useState(2);

  const playerGold = state.treasury?.[playerIso3] ?? 0;
  const militaryIncoming = incomingOffers.filter((o) => o.kind === "military");
  const militaryOutgoing = outgoingPending.filter((o) => o.kind === "military");
  const oilIncoming = incomingOffers.filter((o) => o.kind !== "military");
  const oilOutgoing = outgoingPending.filter((o) => o.kind !== "military");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-amber-800/50 bg-zinc-950/95 shadow-2xl shadow-black/60 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-800/60 bg-amber-950/20 shrink-0">
          <ShoppingCart className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="font-serif font-bold text-amber-300 text-sm flex-1">Ticaret</p>
          <div className="flex items-center gap-1 text-xs text-amber-200/70">
            <span>💰</span>
            <span className="font-mono font-bold text-amber-300">{fmt(playerGold)}</span>
          </div>
          <button onClick={onClose} className="ml-2 text-zinc-500 hover:text-zinc-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800/60 shrink-0">
          <button
            onClick={() => setView("military")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors
              ${view === "military" ? "bg-amber-950/30 text-amber-300 border-b-2 border-amber-500" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            <Sword className="w-3 h-3" />
            Askeri
            {militaryIncoming.filter((o) => o.status === "pending").length > 0 && (
              <span className="min-w-[14px] h-[14px] rounded-full bg-red-500 text-[8px] font-bold text-white flex items-center justify-center px-0.5">
                {militaryIncoming.filter((o) => o.status === "pending").length}
              </span>
            )}
          </button>
          <button
            onClick={() => setView("petrol")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors
              ${view === "petrol" ? "bg-amber-950/30 text-amber-300 border-b-2 border-amber-500" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            <span className="text-sm leading-none">⛽</span>
            Petrol
            {oilIncoming.filter((o) => o.status === "pending").length > 0 && (
              <span className="min-w-[14px] h-[14px] rounded-full bg-red-500 text-[8px] font-bold text-white flex items-center justify-center px-0.5">
                {oilIncoming.filter((o) => o.status === "pending").length}
              </span>
            )}
          </button>
        </div>

        {/* Military offers view */}
        {view === "military" && (
          <div className="flex flex-col gap-2 p-4 overflow-y-auto min-h-0 flex-1">
            {militaryIncoming.length === 0 && militaryOutgoing.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-zinc-500">
                <Sword className="w-8 h-8 opacity-30" />
                <p className="text-xs">Aktif askeri teklif yok</p>
                <p className="text-[10px] text-zinc-600 text-center">
                  Ülkeler çıkarlarına göre size otomatik satış veya satın alma teklifleri yapabilir.
                </p>
              </div>
            ) : (
              <>
                {militaryIncoming.map((offer) => {
                  const itemType = offer.militaryItemType;
                  const meta = itemType ? ITEM_META[itemType] : undefined;
                  const isPending = offer.status === "pending";

                  // AI sizden satın almak istiyorsa: fromIso3=AI, seller=player, buyer=AI
                  const isAIBuyRequest =
                    offer.militaryBuyerIso3 === offer.fromIso3 &&
                    offer.militarySellerIso3 === offer.toIso3;

                  const aiIso3    = offer.fromIso3;
                  const aiOver    = state.countryOverrides?.[aiIso3];
                  const aiName    = aiOver?.name ?? countryDisplayName(aiIso3, aiIso3);
                  const sellerIso = offer.militarySellerIso3 ?? offer.fromIso3;
                  const buyerIso  = offer.militaryBuyerIso3  ?? offer.toIso3;
                  const sellerName = state.countryOverrides?.[sellerIso]?.name ?? countryDisplayName(sellerIso, sellerIso);
                  const buyerName  = state.countryOverrides?.[buyerIso]?.name  ?? countryDisplayName(buyerIso, buyerIso);
                  const totalCost  = (offer.militaryPricePerUnit ?? 0) * (offer.militaryQuantity ?? 0);

                  return (
                    <div
                      key={offer.id}
                      className={`rounded-lg border p-2.5 flex flex-col gap-1.5 ${
                        offer.status === "accepted"
                          ? "border-emerald-800/40 bg-emerald-950/20"
                          : offer.status === "rejected"
                          ? "border-red-800/30 bg-red-950/10"
                          : isAIBuyRequest
                          ? "border-blue-800/40 bg-blue-950/10"
                          : "border-amber-800/40 bg-amber-950/10"
                      }`}
                    >
                      {/* Başlık satırı */}
                      <div className="flex items-center gap-1.5">
                        <CountryFlag iso3={aiIso3} flagId={aiOver?.flagId} width={16} height={11} />
                        <span className={`text-[10px] font-bold ${meta?.color ?? "text-amber-300"}`}>
                          {meta?.emoji ?? "⚔"} {meta?.label ?? "Askeri ekipman"}
                        </span>
                        {isAIBuyRequest ? (
                          <span className="text-[9px] text-blue-400 font-semibold bg-blue-900/30 rounded px-1 leading-tight">
                            {aiName} satın almak istiyor
                          </span>
                        ) : (
                          <span className="text-[9px] text-amber-400/60 truncate flex-1">
                            {sellerName} → {buyerName}
                          </span>
                        )}
                        {!isPending && (
                          <span className={`text-[9px] font-bold ml-auto ${offer.status === "accepted" ? "text-emerald-400" : "text-red-400"}`}>
                            {offer.status === "accepted" ? "✓ Kabul" : "✗ Ret"}
                          </span>
                        )}
                      </div>

                      {/* Miktar ve fiyat */}
                      <div className="text-[10px] text-zinc-400 flex flex-col gap-0.5 pl-0.5">
                        {isAIBuyRequest ? (
                          <>
                            <span>
                              Senin stoğundan{" "}
                              <span className="text-blue-300 font-bold">{fmt(offer.militaryQuantity ?? 0)} {meta?.label ?? "adet"}</span>{" "}
                              alınır
                            </span>
                            <span>
                              Hazinene{" "}
                              <span className="text-amber-300 font-bold">{fmt(totalCost)} 💰 altın</span>{" "}
                              geçer · birim fiyat: {fmt(offer.militaryPricePerUnit ?? 0)}
                            </span>
                          </>
                        ) : (
                          <>
                            <span>
                              <span className="text-amber-300 font-bold">{fmt(offer.militaryQuantity ?? 0)} adet</span>{" "}
                              teslim edilir
                            </span>
                            <span>
                              Toplam:{" "}
                              <span className="text-amber-300 font-bold">{fmt(totalCost)} 💰</span>
                              {" "}· birim: {fmt(offer.militaryPricePerUnit ?? 0)}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Aksiyon butonları */}
                      {isPending && (
                        <div className="flex gap-1 mt-0.5">
                          <button
                            onClick={() => onAcceptOffer?.(offer.id)}
                            className="flex-1 py-1 rounded text-[10px] font-bold bg-emerald-700/70 hover:bg-emerald-600/80 text-emerald-100"
                          >
                            Kabul
                          </button>
                          <button
                            onClick={() => onRejectOffer?.(offer.id)}
                            className="flex-1 py-1 rounded text-[10px] font-bold bg-red-900/50 hover:bg-red-800/60 text-red-300"
                          >
                            Ret
                          </button>
                          {/* Karşı teklif sadece AI satış tekliflerinde gösterilir */}
                          {!isAIBuyRequest && (
                            <button
                              onClick={() => {
                                setCounterTarget(offer);
                                setCounterItem(itemType ?? "weapon");
                                setCounterQty(offer.militaryQuantity ?? 1);
                                setCounterPrice(offer.militaryPricePerUnit ?? 1);
                              }}
                              className="flex-1 py-1 rounded text-[10px] font-bold bg-zinc-700/50 hover:bg-zinc-600/60 text-zinc-200"
                            >
                              Karşı teklif
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {militaryOutgoing.length > 0 && (
                  <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mt-1">Gönderilen Askeri Teklifler</p>
                )}
                {militaryOutgoing.map((offer) => {
                  const itemType = offer.militaryItemType;
                  const meta = itemType ? ITEM_META[itemType] : undefined;
                  const target = state.countryOverrides?.[offer.toIso3]?.name ?? countryDisplayName(offer.toIso3, offer.toIso3);
                  return (
                    <div key={offer.id} className="rounded-lg border border-zinc-700/40 bg-zinc-900/30 p-2.5 flex items-center gap-2">
                      <span className="text-base">{meta?.emoji ?? "⚔"}</span>
                      <div className="flex-1">
                        <p className="text-[10px] font-bold text-zinc-300">{meta?.label ?? "Askeri ekipman"}</p>
                        <p className="text-[9px] text-zinc-500">{target} · {fmt(offer.militaryQuantity ?? 0)} adet · bekliyor</p>
                      </div>
                      <span className="text-[9px] text-amber-400/70">Bekliyor</span>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}

        {counterTarget && (
          <div className="mx-4 mb-3 rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 flex flex-col gap-2">
            <p className="text-[10px] uppercase tracking-widest text-amber-300 font-bold">Askeri karşı teklif</p>
            <select value={counterItem} onChange={(e) => setCounterItem(e.target.value as MilitaryMarketItemType)} className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[10px] text-zinc-200">
              {ALL_ITEM_TYPES.map((item) => <option key={item} value={item}>{ITEM_META[item].label}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={1} value={counterQty} onChange={(e) => setCounterQty(Math.max(1, Number(e.target.value) || 1))} className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[10px] text-zinc-200" placeholder="Miktar" />
              <input type="number" min={0} value={counterPrice} onChange={(e) => setCounterPrice(Math.max(0, Number(e.target.value) || 0))} className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[10px] text-zinc-200" placeholder="Birim fiyat" />
            </div>
            <div className="flex gap-2">
              <button onClick={() => { onCounterMilitaryOffer?.(counterTarget, counterItem, counterQty, counterPrice); setCounterTarget(null); }} className="flex-1 rounded bg-amber-700/70 py-1 text-[10px] font-bold text-amber-100">Gönder</button>
              <button onClick={() => setCounterTarget(null)} className="rounded bg-zinc-800 px-3 py-1 text-[10px] text-zinc-300">Vazgeç</button>
            </div>
          </div>
        )}

        {/* Ticaret (Oil trade offers) view */}
        {view === "petrol" && (
          <div className="flex flex-col gap-2 p-4 overflow-y-auto min-h-0 flex-1">
            {oilIncoming.length === 0 && oilOutgoing.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-zinc-500">
                <ArrowLeftRight className="w-8 h-8 opacity-30" />
                <p className="text-xs">Aktif ticaret teklifi yok</p>
                <p className="text-[10px] text-zinc-600 text-center">
                  Ülkeler petrol fazlalarına veya ihtiyaçlarına göre otomatik teklif yapar.
                </p>
              </div>
            ) : (
              <>
                {pendingCount > 0 && (
                  <p className="text-[9px] uppercase tracking-widest text-amber-400 font-bold flex items-center gap-1 mb-1">
                    <ArrowLeftRight className="w-3 h-3" />
                    {pendingCount} bekleyen teklif
                  </p>
                )}
                {oilIncoming.map((offer) => {
                  const fromOverride = state.countryOverrides?.[offer.fromIso3];
                  const fromName = fromOverride?.name ?? countryDisplayName(offer.fromIso3, offer.fromIso3);
                  const isPending = offer.status === "pending";
                  // AI sizden petrol satın almak istiyorsa buyOil > 0
                  const isAIBuying = offer.buyOil > 0 && offer.sellOil === 0;
                  return (
                    <div
                      key={offer.id}
                      className={`rounded-lg border p-2.5 flex flex-col gap-1.5 ${
                        offer.status === "accepted"
                          ? "border-emerald-800/40 bg-emerald-950/20"
                          : offer.status === "rejected"
                          ? "border-red-800/30 bg-red-950/10"
                          : isAIBuying
                          ? "border-blue-800/40 bg-blue-950/10"
                          : "border-amber-800/30 bg-amber-950/10"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <CountryFlag iso3={offer.fromIso3} flagId={fromOverride?.flagId} width={16} height={11} />
                        <span className="text-[10px] font-serif text-zinc-200 truncate flex-1">{fromName}</span>
                        {isAIBuying && isPending && (
                          <span className="text-[9px] text-blue-400 font-semibold bg-blue-900/30 rounded px-1">petrol satın almak istiyor</span>
                        )}
                        {!isPending && (
                          <span className={`text-[9px] font-bold ${offer.status === "accepted" ? "text-emerald-400" : "text-red-400"}`}>
                            {offer.status === "accepted" ? "✓ Kabul" : "✗ Ret"}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-400 flex flex-col gap-0.5 pl-0.5">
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
                            onClick={() => onAcceptOffer?.(offer.id)}
                            className="flex-1 py-1 rounded text-[10px] font-bold bg-emerald-700/70 hover:bg-emerald-600/80 text-emerald-100 transition-colors"
                          >
                            Kabul
                          </button>
                          <button
                            onClick={() => onRejectOffer?.(offer.id)}
                            className="flex-1 py-1 rounded text-[10px] font-bold bg-red-900/50 hover:bg-red-800/60 text-red-300 transition-colors"
                          >
                            Ret
                          </button>
                          {!isAIBuying && (
                            <button
                              onClick={() => onCounterOffer?.(offer)}
                              className="flex-1 py-1 rounded text-[10px] font-bold bg-zinc-700/50 hover:bg-zinc-600/60 text-zinc-200 transition-colors"
                            >
                              Karşı
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {oilOutgoing.length > 0 && (
                  <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mt-1">
                    Gönderilen Teklifler
                  </p>
                )}
                {oilOutgoing.map((offer) => {
                  const toOverride = state.countryOverrides?.[offer.toIso3];
                  const toName = toOverride?.name ?? countryDisplayName(offer.toIso3, offer.toIso3);
                  return (
                    <div key={offer.id} className="rounded-lg border border-zinc-700/40 bg-zinc-900/30 p-2.5 flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <CountryFlag iso3={offer.toIso3} flagId={toOverride?.flagId} width={16} height={11} />
                        <span className="text-[10px] font-serif text-zinc-400 truncate flex-1">{toName}</span>
                        <span className="text-[9px] text-amber-400/70">⏳ Bekliyor</span>
                      </div>
                      <div className="text-[10px] text-zinc-500 flex flex-col gap-0.5 pl-0.5">
                        {offer.sellOil > 0 && <span>🛢 Sen <span className="text-blue-300">{offer.sellOil}</span> petrol sat → <span className="text-amber-300">{fmt(offer.goldReceived)}</span> altın al</span>}
                        {offer.buyOil > 0 && <span>🛢 Sen <span className="text-blue-300">{offer.buyOil}</span> petrol al → <span className="text-amber-300">{fmt(offer.goldPaid)}</span> altın öde</span>}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
