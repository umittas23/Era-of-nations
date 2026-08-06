import { useState, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from "react";
import { createPortal } from "react-dom";
import {
  Menu, X, Save, Settings, LogOut, Trash2, ChevronLeft,
  Plus, Check, Globe, ChevronRight, RotateCcw, Users, Crown, CloudFog,
  ArrowRightLeft, Ban,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { getSaves, type SaveSlot } from "@/lib/singlePlayerStore";
import { hexToHsl, hslToHex } from "@/lib/colorUtils";
import { SELECTABLE_COLORS } from "@/lib/countryColors";
import { CountryFlag } from "@/components/CountryFlag";
import { historicalFlagsFor } from "@/lib/historicalFlags";
import { useLanguage } from "@/lib/i18n";
import { useGraphics, type GraphicsQuality, FPS_CAP_OPTIONS } from "@/lib/graphicsSettings";
import type { Lang } from "@/lib/translations";
import { SoundSettings } from "@/components/SoundSettings";

type View = "main" | "save" | "settings" | "country" | "players";

export interface PlayerInfo {
  player_id: string;
  name: string;
  is_admin: boolean;
  country_iso3: string | null;
}

export interface PlayersConfig {
  players: PlayerInfo[];
  hostPlayerId: string;
  myPlayerId: string;
  isAdmin: boolean;
  isOriginalHost: boolean;
  onTransfer: (target: PlayerInfo) => void;
  onKick: (target: PlayerInfo) => void;
  onBan: (target: PlayerInfo) => void;
  onReclaimAdmin: () => void;
}

export interface GamePanelSaveSlot {
  id: string;
  name: string;
  savedAt: string;
}

interface GamePanelProps {
  canSave?: boolean;
  onSave?: (overwriteId?: string) => void;
  onLoadSlot?: (slot: SaveSlot) => void;
  onDeleteSlot?: (id: string) => void;
  onExit: () => void;
  exitLabel?: string;
  loadSaveList?: () => GamePanelSaveSlot[] | Promise<GamePanelSaveSlot[]>;
  playerColor?: string | null;
  onPlayerColorChange?: (color: string) => void;
  /** Multiplayer-only: player management config */
  playersConfig?: PlayersConfig;
  /** Country identity (rename + historical flag) — resolved name/current override state */
  countryIso3?: string;
  countryName?: string;
  countryNameOverride?: string;
  countryFlagId?: string;
  onRenameCountry?: (name: string) => void;
  onChangeFlag?: (flagId: string | null) => void;
  /** Multiplayer-only: shared fog-of-war setting. */
  fogOfWar?: boolean;
  onFogOfWarChange?: (enabled: boolean) => void;
  fogOfWarChangeDisabled?: boolean;
}

export interface GamePanelHandle {
  openToView: (view: View) => void;
}

// ── Color Picker Modal ────────────────────────────────────────────────────────

const DEFAULT_HSL = { h: 210, s: 55, l: 45 };

function ColorPickerModal({
  currentColor,
  onSelect,
  onClose,
}: {
  currentColor?: string | null;
  onSelect: (hex: string) => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [hsl, setHsl] = useState(() => (currentColor ? hexToHsl(currentColor) : DEFAULT_HSL));
  const hex = hslToHex(hsl);

  const fieldRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<"field" | "hue" | null>(null);

  const updateFromField = useCallback((clientX: number, clientY: number) => {
    const el = fieldRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    setHsl((prev) => ({ ...prev, s: x * 100, l: (1 - y) * 100 }));
  }, []);

  const updateFromHue = useCallback((clientX: number) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHsl((prev) => ({ ...prev, h: x * 360 }));
  }, []);

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (dragging.current === "field") updateFromField(e.clientX, e.clientY);
      else if (dragging.current === "hue") updateFromHue(e.clientX);
    };
    const handleUp = () => { dragging.current = null; };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [updateFromField, updateFromHue]);

  const pureHueHex = hslToHex({ h: hsl.h, s: 100, l: 50 });

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      {/* Panel */}
      <div className="fixed z-[10001] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] bg-background border border-border rounded-xl shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <span className="font-serif text-primary tracking-widest text-sm uppercase">
            {t.panel.colorPickerTitle}
          </span>
          <button
            className="p-1 rounded hover:bg-border/60 text-muted-foreground transition-colors"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          {/* Saturation / Lightness field */}
          <div
            ref={fieldRef}
            className="relative w-full h-40 rounded-lg cursor-crosshair touch-none select-none"
            style={{
              backgroundColor: pureHueHex,
              backgroundImage:
                "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
            }}
            onPointerDown={(e) => {
              dragging.current = "field";
              updateFromField(e.clientX, e.clientY);
            }}
          >
            <div
              className="absolute w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${hsl.s}%`,
                top: `${100 - hsl.l}%`,
                backgroundColor: hex,
              }}
            />
          </div>

          {/* Hue slider */}
          <div
            ref={hueRef}
            className="relative w-full h-4 rounded-full cursor-pointer touch-none select-none"
            style={{
              background:
                "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
            }}
            onPointerDown={(e) => {
              dragging.current = "hue";
              updateFromHue(e.clientX);
            }}
          >
            <div
              className="absolute top-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${(hsl.h / 360) * 100}%`, backgroundColor: pureHueHex }}
            />
          </div>

          {/* Preview + hex value */}
          <div className="flex items-center gap-3 mt-1">
            <div
              className="w-10 h-10 rounded-lg border-2 border-border shrink-0"
              style={{ backgroundColor: hex }}
            />
            <span className="font-mono text-sm text-foreground uppercase tracking-wide">{hex}</span>
          </div>

          {/* Preset swatches for quick selection */}
          <div className="grid grid-cols-9 gap-1.5 max-h-28 overflow-y-auto pr-1">
            {SELECTABLE_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                aria-label={c.label}
                className="w-5 h-5 rounded-full border border-border/70 shrink-0 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary/60"
                style={{ backgroundColor: c.hex }}
                onClick={() => setHsl(hexToHsl(c.hex))}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-3 border-t border-border flex items-center justify-between gap-2">
          <button
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            onClick={() => { onSelect(""); onClose(); }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.panel.colorPickerReset}
          </button>
          <Button size="sm" onClick={() => { onSelect(hex); onClose(); }} data-testid="button-confirm-color">
            <Check className="w-3.5 h-3.5 mr-1" /> {t.panel.colorPickerApply}
          </Button>
        </div>
      </div>
    </>,
    document.body,
  );
}

// ── Save Row ──────────────────────────────────────────────────────────────────

function SaveRow({
  slot, onDelete, onOverwrite, overwriteLabel, locale,
}: {
  slot: GamePanelSaveSlot;
  onDelete: () => void;
  onOverwrite?: () => void;
  overwriteLabel?: string;
  locale: string;
}) {
  const { t } = useLanguage();
  const date = new Date(slot.savedAt).toLocaleString(locale, {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <div className="rounded-md border border-border/50 bg-card/60 px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-serif text-foreground truncate">{slot.name}</p>
          <p className="text-xs text-muted-foreground">{date}</p>
        </div>
        <div className="flex gap-1 shrink-0">
          {onOverwrite && (
            <button
              className="p-1 rounded hover:bg-primary/20 text-primary transition-colors"
              onClick={onOverwrite}
              title={overwriteLabel ?? t.panel.overwriteLabel}
            >
              <Save className="w-4 h-4" />
            </button>
          )}
          <button
            className="p-1 rounded hover:bg-destructive/20 text-destructive transition-colors"
            onClick={onDelete}
            title="delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────

export const GamePanel = forwardRef<GamePanelHandle, GamePanelProps>(function GamePanel(
  {
    canSave, onSave, onDeleteSlot, onExit, exitLabel, loadSaveList,
    playerColor, onPlayerColorChange, playersConfig,
    countryIso3, countryName, countryNameOverride, countryFlagId, onRenameCountry, onChangeFlag,
    fogOfWar, onFogOfWarChange, fogOfWarChangeDisabled = false,
  },
  ref,
) {
  const { t, lang, setLang } = useLanguage();
  const { quality, setQuality, maxFps, setMaxFps } = useGraphics();
  const [open, setOpen]               = useState(false);
  const [view, setView]               = useState<View>("main");
  const [saves, setSaves]             = useState<GamePanelSaveSlot[]>([]);
  const [savedMsg, setSavedMsg]       = useState<string | null>(null);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [nameDraft, setNameDraft]     = useState(countryNameOverride ?? "");
  const savedMsgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setNameDraft(countryNameOverride ?? "");
  }, [countryNameOverride]);

  useImperativeHandle(ref, () => ({
    openToView: (v: View) => {
      setSaves([]);
      setView(v);
      setOpen(true);
    },
  }));

  const refreshSaves = async () => {
    const list = loadSaveList ? await loadSaveList() : getSaves();
    setSaves(list);
  };

  useEffect(() => {
    if (open) {
      setView("main");
      void refreshSaves();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const openSave = () => { void refreshSaves(); setView("save"); };

  const showSaved = (msg: string) => {
    setSavedMsg(msg);
    if (savedMsgTimer.current) clearTimeout(savedMsgTimer.current);
    savedMsgTimer.current = setTimeout(() => setSavedMsg(null), 2500);
  };

  const handleNewSave = () => {
    onSave?.();
    void refreshSaves();
    showSaved(t.panel.savedNew);
  };

  const handleOverwrite = (id: string) => {
    onSave?.(id);
    void refreshSaves();
    showSaved(t.panel.savedOverwrite);
  };

  const handleDelete = (id: string) => {
    onDeleteSlot?.(id);
    void refreshSaves();
  };

  const resolvedExitLabel = exitLabel ?? t.panel.menu;

  const viewTitle: Record<View, string> = {
    main: t.panel.menu,
    save: t.panel.save,
    settings: t.panel.settings,
    country: t.panel.country,
    players: t.panel.players,
  };

  const selectedColorLabel = playerColor ? playerColor.toUpperCase() : null;

  const overlay = open ? (
    <>
      <div
        className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm"
        onClick={() => setOpen(false)}
      />

      <div className="fixed top-0 right-0 z-[9999] h-full w-72 bg-background border-l border-border shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            {view !== "main" && (
              <button
                className="p-1 rounded hover:bg-border/60 text-muted-foreground transition-colors"
                onClick={() => setView("main")}
                title={t.panel.back}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <span className="font-serif text-primary tracking-widest text-sm uppercase">
              {viewTitle[view]}
            </span>
          </div>
          <button
            className="p-1 rounded hover:bg-border/60 text-muted-foreground transition-colors"
            onClick={() => setOpen(false)}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">

          {/* ── MAIN ── */}
          {view === "main" && (
            <div className="flex flex-col gap-2">
              {canSave && (
                <PanelBtn icon={<Save className="w-4 h-4" />} label={t.panel.save} onClick={openSave} locale={t.locale} />
              )}
              {playersConfig && (
                <PanelBtn
                  icon={<Users className="w-4 h-4" />}
                  label={`${t.panel.players} (${playersConfig.players.length})`}
                  onClick={() => setView("players")}
                  suffix={<ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                  locale={t.locale}
                />
              )}
              <PanelBtn
                icon={<Globe className="w-4 h-4" />}
                label={t.panel.country}
                onClick={() => setView("country")}
                suffix={<ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                locale={t.locale}
              />
              <PanelBtn
                icon={<Settings className="w-4 h-4" />}
                label={t.panel.settings}
                onClick={() => setView("settings")}
                suffix={<ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                locale={t.locale}
              />
              <div className="h-px bg-border my-2" />
              <PanelBtn
                icon={<LogOut className="w-4 h-4" />}
                label={resolvedExitLabel}
                onClick={() => { setOpen(false); onExit(); }}
                danger
                locale={t.locale}
              />
            </div>
          )}

          {/* ── SAVE ── */}
          {view === "save" && (
            <div className="flex flex-col gap-3">
              {savedMsg && (
                <div className="rounded-md bg-primary/10 border border-primary/30 px-3 py-2 text-sm text-primary font-serif">
                  {savedMsg}
                </div>
              )}
              <Button className="w-full gap-2" onClick={handleNewSave}>
                <Plus className="w-4 h-4" /> {t.panel.newSave}
              </Button>
              {saves.length > 0 ? (
                <>
                  <p className="text-xs text-muted-foreground mt-1 border-t border-border/40 pt-3">
                    {t.panel.overwriteExisting}
                  </p>
                  <div className="flex flex-col gap-2">
                    {saves.map((s) => (
                      <SaveRow
                        key={s.id}
                        slot={s}
                        onOverwrite={() => handleOverwrite(s.id)}
                        onDelete={() => handleDelete(s.id)}
                        overwriteLabel={t.panel.overwriteLabel}
                        locale={t.locale}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground text-center py-2">
                  {t.panel.noSaves}
                </p>
              )}
            </div>
          )}

          {/* ── COUNTRY SETTINGS ── */}
          {view === "country" && (
            <div className="flex flex-col gap-5">
              {/* Color row */}
              {onPlayerColorChange ? (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2 mb-4">
                    {t.panel.countryMapColor}
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      className="relative w-12 h-12 rounded-lg border-2 border-border hover:border-primary transition-colors shadow-md shrink-0 focus:outline-none focus:ring-2 focus:ring-primary"
                      style={{ backgroundColor: playerColor ?? "#888888" }}
                      onClick={() => setColorPickerOpen(true)}
                      title={t.panel.colorPickerTitle}
                    >
                      <span className="absolute bottom-0.5 right-0.5 bg-background/80 rounded text-[9px] leading-none px-0.5 font-bold text-foreground">
                        ✎
                      </span>
                    </button>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-serif text-foreground">
                        {selectedColorLabel ?? t.panel.colorDefault}
                      </p>
                      <button
                        className="text-xs text-primary underline hover:text-primary/80 transition-colors mt-0.5"
                        onClick={() => setColorPickerOpen(true)}
                      >
                        {t.panel.colorChange}
                      </button>
                    </div>
                  </div>

                  {playerColor && (
                    <button
                      className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      onClick={() => onPlayerColorChange("")}
                    >
                      <RotateCcw className="w-3 h-3" /> {t.panel.colorReset}
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t.panel.colorNoMode}</p>
              )}

              {/* Country name */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2 mb-3">
                  {t.panel.countryName}
                </p>
                {onRenameCountry ? (
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder={countryName ?? ""}
                      maxLength={40}
                      className="w-full px-3 py-2 rounded-md border border-border bg-card/60 text-sm text-foreground font-serif focus:outline-none focus:ring-2 focus:ring-primary"
                      data-testid="input-country-name"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        className="flex-1 gap-1.5"
                        disabled={!nameDraft.trim() || nameDraft.trim() === countryNameOverride}
                        onClick={() => {
                          onRenameCountry(nameDraft.trim());
                          showSaved(t.panel.nameUpdated);
                        }}
                        data-testid="button-save-country-name"
                      >
                        <Check className="w-3.5 h-3.5" /> {t.panel.apply}
                      </Button>
                      {countryNameOverride && (
                        <button
                          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2"
                          onClick={() => {
                            onRenameCountry("");
                            setNameDraft("");
                          }}
                        >
                          <RotateCcw className="w-3 h-3" /> {t.panel.reset}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.panel.nameNoMode}</p>
                )}
              </div>

              {/* Flag picker */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2 mb-3">
                  {t.panel.flag}
                </p>
                {onChangeFlag && countryIso3 ? (
                  historicalFlagsFor(countryIso3).length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      <FlagOption
                        selected={!countryFlagId}
                        label={t.panel.flagDefault}
                        onClick={() => onChangeFlag(null)}
                      >
                        <CountryFlag iso3={countryIso3} width={40} height={28} />
                      </FlagOption>
                      {historicalFlagsFor(countryIso3).map((f) => (
                        <FlagOption
                          key={f.id}
                          selected={countryFlagId === f.id}
                          label={f.label}
                          onClick={() => onChangeFlag(f.id)}
                        >
                          <CountryFlag iso3={countryIso3} flagId={f.id} width={40} height={28} />
                        </FlagOption>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">{t.panel.flagNoAlternative}</p>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">{t.panel.flagNoMode}</p>
                )}
              </div>
            </div>
          )}

          {/* ── SETTINGS ── */}
          {view === "settings" && (
            <div className="flex flex-col gap-4">
              {/* Language */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                  {t.panel.language}
                </p>
                <div className="flex gap-2 mt-3">
                  {(["tr", "en"] as Lang[]).map((l) => (
                    <button
                      key={l}
                      className={`px-3 py-1.5 rounded-md text-sm border transition-colors font-mono ${
                        lang === l
                          ? "border-primary bg-primary/20 text-primary"
                          : "border-border/50 text-muted-foreground hover:border-primary/50"
                      }`}
                      onClick={() => setLang(l)}
                    >
                      {l === "tr" ? "Türkçe" : "English"}
                    </button>
                  ))}
                </div>
              </div>
              {/* Graphics quality */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                  {t.panel.graphics}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  {t.panel.graphicsDesc}
                </p>
                <div className="flex gap-2 mt-3">
                  {([
                    ["low", t.panel.graphicsLow],
                    ["medium", t.panel.graphicsMedium],
                    ["high", t.panel.graphicsHigh],
                  ] as [GraphicsQuality, string][]).map(([q, label]) => (
                    <button
                      key={q}
                      className={`px-3 py-1.5 rounded-md text-sm border transition-colors font-mono ${
                        quality === q
                          ? "border-primary bg-primary/20 text-primary"
                          : "border-border/50 text-muted-foreground hover:border-primary/50"
                      }`}
                      onClick={() => setQuality(q)}
                      data-testid={`button-graphics-${q}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {/* FPS cap */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                  {t.panel.fpsCap}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  {t.panel.fpsCapDesc}
                </p>
                <div className="flex gap-2 mt-3">
                  {FPS_CAP_OPTIONS.map((cap) => (
                    <button
                      key={cap}
                      className={`px-3 py-1.5 rounded-md text-sm border transition-colors font-mono ${
                        maxFps === cap
                          ? "border-primary bg-primary/20 text-primary"
                          : "border-border/50 text-muted-foreground hover:border-primary/50"
                      }`}
                      onClick={() => setMaxFps(cap)}
                      data-testid={`button-fps-${cap === 0 ? "unlimited" : cap}`}
                    >
                      {cap === 0 ? t.panel.fpsCapUnlimited : cap}
                    </button>
                  ))}
                </div>
              </div>
              {/* Game Speed */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                  {t.panel.gameSpeed}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  {t.panel.gameSpeedDesc}
                </p>
              </div>
              {onFogOfWarChange && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                    {t.panel.multiplayerSettings}
                  </p>
                  <div className="mt-3 flex items-start gap-3">
                    <CloudFog className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-foreground">{t.panel.fogOfWar}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{t.panel.fogOfWarDesc}</p>
                      {fogOfWarChangeDisabled && (
                        <p className="mt-1 text-[10px] text-muted-foreground">{t.panel.adminRequired}</p>
                      )}
                    </div>
                    <Switch
                      checked={fogOfWar ?? false}
                      onCheckedChange={onFogOfWarChange}
                      disabled={fogOfWarChangeDisabled}
                      aria-label={t.panel.fogOfWar}
                      data-testid="switch-multiplayer-fog-of-war"
                    />
                  </div>
                </div>
              )}
              {/* Sound */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                  {t.panel.sound}
                </p>
                <div className="mt-3">
                  <SoundSettings />
                </div>
              </div>
            </div>
          )}

          {/* ── PLAYERS ── */}
          {view === "players" && playersConfig && (
            <PlayersView config={playersConfig} />
          )}
        </div>
      </div>

      {/* Color picker modal */}
      {colorPickerOpen && (
        <ColorPickerModal
          currentColor={playerColor}
          onSelect={onPlayerColorChange ?? (() => {})}
          onClose={() => setColorPickerOpen(false)}
        />
      )}
    </>
  ) : null;

  return (
    <>
      <button
        className="flex items-center gap-1.5 h-9 px-2.5 rounded-md border border-border/60 bg-card/80 hover:bg-card text-foreground transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-label={t.panel.menu}
        data-testid="button-game-panel"
      >
        {open ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        <span className="text-xs font-serif tracking-wide hidden sm:inline">{t.panel.menu}</span>
      </button>

      {createPortal(overlay, document.body)}
    </>
  );
});

// ── Players View ─────────────────────────────────────────────────────────────

function PlayersView({ config }: { config: PlayersConfig }) {
  const { t } = useLanguage();
  const { players, myPlayerId, isAdmin, isOriginalHost, onTransfer, onKick, onBan, onReclaimAdmin } = config;

  return (
    <div className="flex flex-col gap-3">
      {isOriginalHost && !isAdmin && (
        <button
          className="flex items-center gap-2 w-full px-3 py-2 rounded-md text-xs font-serif bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-colors"
          onClick={onReclaimAdmin}
        >
          <Crown className="w-3.5 h-3.5 shrink-0" />
          {t.panel.reclaimAdmin}
        </button>
      )}

      <p className="text-xs text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
        {t.panel.playersInRoom}
      </p>

      <div className="flex flex-col gap-2">
        {players.map((p) => {
          const isMe = p.player_id === myPlayerId;
          const isTarget = !isMe;
          return (
            <div
              key={p.player_id}
              className="rounded-md border border-border/50 bg-card/60 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {p.is_admin && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                    <span className="text-sm font-serif text-foreground truncate">
                      {p.name}
                      {isMe && <span className="text-muted-foreground text-xs ml-1">{t.panel.me}</span>}
                    </span>
                  </div>
                  {p.country_iso3 && (
                    <p className="text-xs text-muted-foreground">{p.country_iso3}</p>
                  )}
                </div>

                {isAdmin && isTarget && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      className="p-1 rounded hover:bg-primary/20 text-primary transition-colors"
                      title={t.panel.transferAdmin}
                      onClick={() => onTransfer(p)}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      className="p-1 rounded hover:bg-orange-500/20 text-orange-400 transition-colors"
                      title={t.panel.kick}
                      onClick={() => onKick(p)}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      className="p-1 rounded hover:bg-destructive/20 text-destructive transition-colors"
                      title={t.panel.ban}
                      onClick={() => onBan(p)}
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!isAdmin && (
        <p className="text-xs text-muted-foreground text-center pt-1">
          {t.panel.adminRequired}
        </p>
      )}
    </div>
  );
}

// ── Flag Option ───────────────────────────────────────────────────────────────

function FlagOption({
  selected, label, onClick, children,
}: {
  selected: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className={`flex flex-col items-center gap-1 p-2 rounded-md border transition-colors ${
        selected ? "border-primary bg-primary/10" : "border-border/50 bg-card/60 hover:border-primary/50"
      }`}
      onClick={onClick}
      title={label}
    >
      {children}
      <span className="text-[10px] text-muted-foreground text-center leading-tight line-clamp-2">{label}</span>
    </button>
  );
}

// ── Panel Button ──────────────────────────────────────────────────────────────

function PanelBtn({
  icon, label, onClick, danger, suffix, locale,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  suffix?: React.ReactNode;
  locale: string;
}) {
  return (
    <button
      className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-sm font-serif tracking-wide transition-colors text-left
        ${danger
          ? "text-destructive hover:bg-destructive/10 border border-destructive/30"
          : "text-foreground hover:bg-border/60 border border-border/40"
        }`}
      onClick={onClick}
    >
      <span className={danger ? "text-destructive" : "text-primary"}>{icon}</span>
      <span className="flex-1">{label.toLocaleUpperCase(locale)}</span>
      {suffix}
    </button>
  );
}
