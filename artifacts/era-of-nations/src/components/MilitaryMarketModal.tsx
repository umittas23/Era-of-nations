/**
 * Askeri Ticaret Pazarı (Military Trade Market)
 * Global market for buying/selling infantry, tanks, aircraft, ships, and missiles.
 */
import { useState } from "react";
import {
  Sword, ShoppingCart, Tag, X, Plus, Filter, AlertTriangle,
  Shield, Rocket, Ship, Wind, Truck,
} from "lucide-react";
import {
  MISSILE_DEFS,
  type MilitaryMarketItemType,
  type MilitaryMarketListing,
  type GameState,
  countryMarketStock,
} from "@workspace/game-engine";

// ── Item metadata ─────────────────────────────────────────────────────────────

interface ItemMeta {
  label: string;
  emoji: string;
  category: "units" | "missiles";
  defaultPrice: number;
  icon: React.ReactNode;
  color: string;
}

const ITEM_META: Record<MilitaryMarketItemType, ItemMeta> = {
  weapon:             { label: "Silah",                      emoji: "⚔️",  category: "units",    defaultPrice: 2,     icon: <Sword  className="w-3 h-3" />, color: "text-amber-400" },
  tanks:              { label: "Tank",                       emoji: "🛡️", category: "units",    defaultPrice: 4,     icon: <Shield className="w-3 h-3" />, color: "text-orange-400" },
  armored_vehicle:    { label: "Zırhlı Araç",               emoji: "🚜",  category: "units",    defaultPrice: 3,     icon: <Truck  className="w-3 h-3" />, color: "text-green-400" },
  attack_helicopter:  { label: "Savaş Helikopteri",          emoji: "🚁",  category: "units",    defaultPrice: 10,    icon: <Wind   className="w-3 h-3" />, color: "text-teal-400" },
  aircraft:           { label: "Savaş Uçağı",               emoji: "✈️",  category: "units",    defaultPrice: 14,    icon: <Wind   className="w-3 h-3" />, color: "text-sky-400" },
  warships:           { label: "Savaş Gemisi",               emoji: "🚢",  category: "units",    defaultPrice: 14,    icon: <Ship   className="w-3 h-3" />, color: "text-blue-400" },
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
  onPostListing: (itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => { ok: boolean; reason?: string };
  onCancelListing: (listingId: string) => { ok: boolean; reason?: string };
  onBuyListing: (listingId: string, quantity: number) => { ok: boolean; reason?: string };
}

// ── Main component ────────────────────────────────────────────────────────────

export function MilitaryMarketModal({
  playerIso3,
  state,
  onClose,
  onPostListing,
  onCancelListing,
  onBuyListing,
}: MilitaryMarketModalProps) {
  const [view, setView] = useState<"market" | "sell">("market");
  const [filterCat, setFilterCat] = useState<"all" | "units" | "missiles">("all");
  const [flashMsg, setFlashMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Sell form state
  const [sellItem, setSellItem] = useState<MilitaryMarketItemType>("weapon");
  const [sellQty, setSellQty] = useState(50);
  const [sellPrice, setSellPrice] = useState(ITEM_META.weapon.defaultPrice);

  const playerGold = state.treasury?.[playerIso3] ?? 0;
  const listings = state.militaryMarket ?? [];

  const filtered = listings.filter((l) => {
    if (filterCat === "all") return true;
    return ITEM_META[l.itemType].category === filterCat;
  });

  const myListings = listings.filter((l) => l.sellerIso3 === playerIso3);
  const otherListings = filtered.filter((l) => l.sellerIso3 !== playerIso3);

  function flash(ok: boolean, text: string) {
    setFlashMsg({ ok, text });
    setTimeout(() => setFlashMsg(null), 3000);
  }

  function handleBuy(listing: MilitaryMarketListing, qty: number) {
    const result = onBuyListing(listing.id, qty);
    if (result.ok) flash(true, `${qty}x ${ITEM_META[listing.itemType].label} satın alındı!`);
    else flash(false, result.reason === "insufficient_gold" ? "Yetersiz altın!" : (result.reason ?? "Hata"));
  }

  function handleCancel(listingId: string) {
    const result = onCancelListing(listingId);
    if (result.ok) flash(true, "İlan iptal edildi, ürünler iade edildi.");
    else flash(false, result.reason ?? "Hata");
  }

  function handlePost() {
    if (sellQty <= 0 || sellPrice < 0) return flash(false, "Geçersiz miktar veya fiyat.");
    const result = onPostListing(sellItem, sellQty, sellPrice);
    if (result.ok) {
      flash(true, `${sellQty}x ${ITEM_META[sellItem].label} pazara eklendi!`);
      setView("market");
    } else {
      flash(false, result.reason === "insufficient_stock" ? "Yeterli stok yok!" : (result.reason ?? "Hata"));
    }
  }

  const myStock = countryMarketStock(state, playerIso3, sellItem);
  const sellCost = sellQty * sellPrice;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-amber-800/50 bg-zinc-950/95 shadow-2xl shadow-black/60 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-800/60 bg-amber-950/20 shrink-0">
          <ShoppingCart className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="font-serif font-bold text-amber-300 text-sm flex-1">Askeri Ticaret Pazarı</p>
          <div className="flex items-center gap-1 text-xs text-amber-200/70">
            <span>💰</span>
            <span className="font-mono font-bold text-amber-300">{fmt(playerGold)}</span>
          </div>
          <button onClick={onClose} className="ml-2 text-zinc-500 hover:text-zinc-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Flash message */}
        {flashMsg && (
          <div className={`px-4 py-2 text-xs font-semibold text-center shrink-0 ${flashMsg.ok ? "bg-green-900/40 text-green-300" : "bg-red-900/40 text-red-300"}`}>
            {flashMsg.text}
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-zinc-800/60 shrink-0">
          <button
            onClick={() => setView("market")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors
              ${view === "market" ? "bg-amber-950/30 text-amber-300 border-b-2 border-amber-500" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            <Filter className="w-3 h-3" />
            Pazar ({listings.length} ilan)
          </button>
          <button
            onClick={() => setView("sell")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors
              ${view === "sell" ? "bg-amber-950/30 text-amber-300 border-b-2 border-amber-500" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            <Tag className="w-3 h-3" />
            İlan Ver
          </button>
        </div>

        {/* Market view */}
        {view === "market" && (
          <div className="flex flex-col gap-3 p-4 overflow-y-auto min-h-0 flex-1">
            {/* Category filter */}
            <div className="flex gap-1">
              {(["all", "units", "missiles"] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilterCat(cat)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors
                    ${filterCat === cat ? "bg-amber-700/60 text-amber-100" : "bg-zinc-800/60 text-zinc-400 hover:text-zinc-200"}`}
                >
                  {cat === "all" ? "Tümü" : cat === "units" ? "Kara/Hava/Deniz" : "Füzeler"}
                </button>
              ))}
            </div>

            {/* My listings */}
            {myListings.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[9px] uppercase tracking-widest text-zinc-500">Benim İlanlarım</p>
                {myListings.map((l) => {
                  const meta = ITEM_META[l.itemType];
                  return (
                    <div key={l.id} className="rounded-lg border border-amber-800/40 bg-amber-950/15 p-2.5 flex items-center gap-2.5">
                      <span className="text-base">{meta.emoji}</span>
                      <div className="flex-1 min-w-0">
                        <p className={`text-[10px] font-bold ${meta.color}`}>{meta.label}</p>
                        <p className="text-[9px] text-zinc-400">{fmt(l.quantity)} adet · {fmt(l.pricePerUnit)} 💰/adet</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] font-mono font-bold text-amber-300">Toplam: {fmt(l.quantity * l.pricePerUnit)}</p>
                        <button
                          onClick={() => handleCancel(l.id)}
                          className="text-[8px] text-rose-400/70 hover:text-rose-300 underline transition-colors"
                        >
                          İptal Et
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Other listings */}
            {otherListings.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-[9px] uppercase tracking-widest text-zinc-500">Aktif İlanlar</p>
                {otherListings.map((l) => {
                  const meta = ITEM_META[l.itemType];
                  const totalCost = l.quantity * l.pricePerUnit;
                  const maxAffordable = Math.min(l.quantity, Math.floor(playerGold / l.pricePerUnit));
                  const canAfford = maxAffordable > 0;
                  const sellerOverride = state.countryOverrides?.[l.sellerIso3];
                  const sellerName = sellerOverride?.name ?? l.sellerIso3;
                  return (
                    <div
                      key={l.id}
                      className={`rounded-lg border p-2.5 flex items-center gap-2.5 transition-colors
                        ${canAfford ? "border-zinc-700/50 bg-zinc-900/40 hover:border-zinc-600/60" : "border-zinc-800/30 bg-zinc-900/20 opacity-60"}`}
                    >
                      <span className="text-base shrink-0">{meta.emoji}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className={`text-[10px] font-bold ${meta.color}`}>{meta.label}</p>
                          <span className="text-[8px] text-zinc-500">• {sellerName}</span>
                        </div>
                        <p className="text-[9px] text-zinc-400">{fmt(l.quantity)} adet · {fmt(l.pricePerUnit)} 💰/adet</p>
                        <p className="text-[8px] text-amber-300/70">Toplam: {fmt(totalCost)}</p>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          disabled={!canAfford}
                          onClick={() => handleBuy(l, l.quantity)}
                          className={`flex items-center gap-1 px-2 py-1 rounded text-[9px] font-bold transition-colors
                            ${canAfford ? "bg-amber-700/60 hover:bg-amber-600/70 text-amber-100 cursor-pointer" : "bg-zinc-700/30 text-zinc-500 cursor-not-allowed"}`}
                        >
                          <ShoppingCart className="w-2.5 h-2.5" />
                          Tümü Al
                        </button>
                        {maxAffordable > 0 && maxAffordable < l.quantity && (
                          <button
                            onClick={() => handleBuy(l, maxAffordable)}
                            className="flex items-center gap-1 px-2 py-1 rounded text-[9px] font-bold bg-zinc-700/50 hover:bg-zinc-600/60 text-zinc-200 cursor-pointer transition-colors"
                          >
                            {fmt(maxAffordable)} Al
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-zinc-500">
                <ShoppingCart className="w-8 h-8 opacity-30" />
                <p className="text-xs">
                  {listings.length > 0 ? "Bu kategoride ilan yok." : "Pazar boş. İlk ilanı sen ver!"}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Sell view */}
        {view === "sell" && (
          <div className="flex flex-col gap-4 p-4 overflow-y-auto min-h-0 flex-1">
            <p className="text-[9px] uppercase tracking-widest text-zinc-500">Askeri Ekipman Sat</p>

            {/* Item type selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] text-zinc-400">Ürün Türü</label>
              <div className="grid grid-cols-2 gap-1">
                {ALL_ITEM_TYPES.map((it) => {
                  const meta = ITEM_META[it];
                  const stock = countryMarketStock(state, playerIso3, it);
                  return (
                    <button
                      key={it}
                      onClick={() => {
                        setSellItem(it);
                        setSellPrice(meta.defaultPrice);
                        setSellQty(Math.min(50, stock));
                      }}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-left transition-colors
                        ${sellItem === it
                          ? "border-amber-600/60 bg-amber-950/30 text-amber-200"
                          : "border-zinc-700/40 bg-zinc-900/30 text-zinc-400 hover:border-zinc-600/50 hover:text-zinc-200"
                        }`}
                    >
                      <span className="text-xs shrink-0">{meta.emoji}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[9px] font-bold truncate">{meta.label}</p>
                        <p className="text-[8px] text-zinc-500">Stok: {fmt(stock)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-zinc-400">Miktar (Stok: {fmt(myStock)})</label>
              <input
                type="number"
                min={1}
                max={myStock}
                value={sellQty}
                onChange={(e) => setSellQty(Math.max(1, Math.min(myStock, parseInt(e.target.value) || 0)))}
                className="w-full bg-zinc-800/60 border border-zinc-600/40 rounded px-2 py-1.5 text-xs font-mono text-foreground"
              />
              {myStock < sellQty && (
                <p className="text-[9px] text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-2.5 h-2.5" />
                  Yeterli stok yok!
                </p>
              )}
            </div>

            {/* Price per unit */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-zinc-400">Birim Fiyatı (💰 altın)</label>
              <input
                type="number"
                min={0}
                value={sellPrice}
                onChange={(e) => setSellPrice(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full bg-zinc-800/60 border border-zinc-600/40 rounded px-2 py-1.5 text-xs font-mono text-foreground"
              />
              <p className="text-[9px] text-zinc-500">Önerilen: {fmt(ITEM_META[sellItem].defaultPrice)} · Toplam: {fmt(sellCost)} {sellPrice === 0 ? "— ücretsiz transfer" : "altın"}</p>
            </div>

            {/* Post button */}
            <button
              disabled={myStock < sellQty || sellQty <= 0 || sellPrice < 0}
              onClick={handlePost}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-colors
                ${myStock >= sellQty && sellQty > 0 && sellPrice >= 0
                  ? "bg-amber-700/70 hover:bg-amber-600/80 text-amber-100 cursor-pointer"
                  : "bg-zinc-700/30 text-zinc-500 cursor-not-allowed"}`}
            >
              <Plus className="w-3.5 h-3.5" />
              Pazara İlan Ver — {fmt(sellQty)}x {ITEM_META[sellItem].label}
            </button>

            <p className="text-[8px] text-zinc-600 text-center leading-relaxed">
              İlan verildiğinde ürünler envanterinden düşülür. İptal ettiğinde iade edilir. İlanlar 300 tur sonra otomatik sona erer.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
