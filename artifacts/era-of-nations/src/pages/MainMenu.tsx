import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Swords, Users, Landmark, BookMarked, Settings, LogOut, Crown, X, FolderOpen, Trash2, Volume2, Monitor, ShieldOff, UserX, Globe } from "lucide-react";
import { getSaves, useSinglePlayerStore, type SaveSlot } from "@/lib/singlePlayerStore";
import mainMenuBg from "@/assets/main-menu-bg.jpg";
import { useLanguage } from "@/lib/i18n";
import type { Lang } from "@/lib/translations";
import { useGraphics, type GraphicsQuality, FPS_CAP_OPTIONS } from "@/lib/graphicsSettings";
import { SoundSettings } from "@/components/SoundSettings";

function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t, lang, setLang } = useLanguage();
  const { quality, setQuality, maxFps, setMaxFps } = useGraphics();
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-background/95 border border-border rounded-xl shadow-2xl w-full max-w-sm p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-primary tracking-widest text-sm uppercase">{t.settings.title}</h2>
            <button className="p-1 rounded hover:bg-border text-muted-foreground" onClick={onClose}>
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col gap-3 text-sm text-muted-foreground">
            {/* Language */}
            <div className="flex items-center gap-3 py-2 border-b border-border/40">
              <Globe className="w-4 h-4 text-primary shrink-0" />
              <span className="flex-1">{t.settings.language}</span>
              <div className="flex gap-1">
                {(["tr", "en"] as Lang[]).map((l) => (
                  <button
                    key={l}
                    className={`px-2 py-0.5 rounded text-xs border transition-colors font-mono ${
                      lang === l
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-border/50 text-muted-foreground hover:border-primary/50"
                    }`}
                    onClick={() => setLang(l)}
                  >
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            {/* Sound */}
            <div className="flex items-center gap-3 py-2 border-b border-border/40">
              <Volume2 className="w-4 h-4 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                <p>{t.settings.sound}</p>
                <div className="mt-2"><SoundSettings compact /></div>
              </div>
            </div>
            {/* Graphics quality */}
            <div className="flex items-center gap-3 py-2 border-b border-border/40">
              <Monitor className="w-4 h-4 text-primary shrink-0" />
              <span className="flex-1">{t.settings.graphics}</span>
              <div className="flex gap-1">
                {([
                  ["low", t.settings.graphicsLow],
                  ["medium", t.settings.graphicsMedium],
                  ["high", t.settings.graphicsHigh],
                ] as [GraphicsQuality, string][]).map(([q, label]) => (
                  <button
                    key={q}
                    className={`px-2 py-0.5 rounded text-xs border transition-colors font-mono ${
                      quality === q
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-border/50 text-muted-foreground hover:border-primary/50"
                    }`}
                    onClick={() => setQuality(q)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {/* FPS cap */}
            <div className="flex items-center gap-3 py-2">
              <Monitor className="w-4 h-4 text-primary shrink-0" />
              <span className="flex-1">{t.settings.fpsCap}</span>
              <div className="flex gap-1">
                {FPS_CAP_OPTIONS.map((cap) => (
                  <button
                    key={cap}
                    className={`px-2 py-0.5 rounded text-xs border transition-colors font-mono ${
                      maxFps === cap
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-border/50 text-muted-foreground hover:border-primary/50"
                    }`}
                    onClick={() => setMaxFps(cap)}
                  >
                    {cap === 0 ? t.settings.fpsCapUnlimited : cap}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Button variant="secondary" className="w-full" onClick={onClose}>{t.settings.close}</Button>
        </div>
      </div>
    </>
  );
}

function LoadModal({ onClose }: { onClose: () => void }) {
  const [, navigate] = useLocation();
  const { t } = useLanguage();
  const loadFromSlot = useSinglePlayerStore((s) => s.loadFromSlot);
  const deleteSave   = useSinglePlayerStore((s) => s.deleteSave);
  const [saves, setSaves] = useState<SaveSlot[]>(() => getSaves());

  const handleLoad = (slot: SaveSlot) => {
    loadFromSlot(slot);
    navigate("/oyun");
  };

  const handleDelete = (id: string) => {
    deleteSave(id);
    setSaves(getSaves());
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-background/95 border border-border rounded-xl shadow-2xl w-full max-w-sm p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-primary tracking-widest text-sm uppercase">{t.load.title}</h2>
            <button className="p-1 rounded hover:bg-border text-muted-foreground" onClick={onClose}>
              <X className="w-4 h-4" />
            </button>
          </div>
          {saves.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">{t.load.noSaves}</p>
          ) : (
            <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
              {saves.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-md border border-border/50 bg-card/60 px-3 py-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-serif text-foreground truncate">{s.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(s.savedAt).toLocaleString(t.locale, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <button className="p-1 rounded hover:bg-primary/20 text-primary transition-colors" onClick={() => handleLoad(s)} title={t.load.delete}>
                    <FolderOpen className="w-4 h-4" />
                  </button>
                  <button className="p-1 rounded hover:bg-destructive/20 text-destructive transition-colors" onClick={() => handleDelete(s.id)} title={t.load.delete}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

type ExitReason = "banned" | "kicked" | null;

function ExitNoticeOverlay({ reason, onClose }: { reason: ExitReason; onClose: () => void }) {
  const { t } = useLanguage();
  if (!reason) return null;
  const isBanned = reason === "banned";
  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-md rounded-2xl shadow-2xl flex flex-col items-center text-center gap-6 p-8"
          style={{
            background: "rgba(12,8,8,0.97)",
            border: "2px solid rgba(239,68,68,0.55)",
            boxShadow: "0 0 60px rgba(239,68,68,0.25), 0 25px 50px rgba(0,0,0,0.8)",
          }}
        >
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center"
            style={{ background: "rgba(239,68,68,0.12)", border: "2px solid rgba(239,68,68,0.35)" }}
          >
            {isBanned
              ? <ShieldOff className="w-10 h-10 text-red-400" />
              : <UserX className="w-10 h-10 text-red-400" />}
          </div>
          <div className="flex flex-col gap-2">
            <p
              className="text-3xl font-bold"
              style={{ color: "#ef4444", fontFamily: "'Georgia', serif", letterSpacing: "0.05em" }}
            >
              {isBanned ? t.exit.banned : t.exit.kicked}
            </p>
            <p className="text-base font-semibold" style={{ color: "#f87171" }}>
              {isBanned ? t.exit.bannedDesc : t.exit.kickedDesc}
            </p>
          </div>
          <Button
            onClick={onClose}
            className="w-full mt-2 text-base py-3"
            style={{
              background: "rgba(239,68,68,0.18)",
              border: "1px solid rgba(239,68,68,0.45)",
              color: "#fca5a5",
            }}
          >
            {t.exit.ok}
          </Button>
        </div>
      </div>
    </>
  );
}

export default function MainMenu() {
  const [showLoad, setShowLoad] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [exitReason, setExitReason] = useState<ExitReason>(null);
  const { t } = useLanguage();

  useEffect(() => {
    const reason = sessionStorage.getItem("eon-exit-reason") as ExitReason;
    if (reason === "banned" || reason === "kicked") {
      sessionStorage.removeItem("eon-exit-reason");
      setExitReason(reason);
    }
  }, []);

  const handleExit = () => {
    window.close();
  };

  const MENU_ITEMS = [
    { label: t.menu.newGame,      href: "/senaryo", icon: Swords,     action: undefined },
    { label: t.menu.multiplayer,  href: "/coklu",   icon: Users,      action: undefined },
    { label: t.menu.load,         href: null,        icon: Landmark,   action: () => setShowLoad(true) },
    { label: t.menu.scenarios,    href: "/senaryo",  icon: BookMarked, action: undefined },
    { label: t.menu.settings,     href: null,        icon: Settings,   action: () => setShowSettings(true) },
    { label: t.menu.exit,         href: null,        icon: LogOut,     action: handleExit },
  ];

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden px-4">
      <img src={mainMenuBg} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/30 to-background/85" />
      <div className="absolute inset-0 bg-background/20" />


      <div className="relative z-10 flex flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-1">
          <Crown className="w-8 h-8 text-primary drop-shadow-[0_2px_8px_hsl(40_70%_30%/0.8)]" fill="currentColor" />
          <h1
            className="text-4xl sm:text-6xl font-serif tracking-widest text-primary drop-shadow-[0_2px_16px_hsl(40_70%_20%/0.9)] text-center"
            data-testid="text-title"
          >
            ERA OF NATIONS
          </h1>
          <div className="flex items-center gap-2 mt-1 text-primary/70">
            <span className="h-px w-16 bg-current" />
            <span className="text-xs">✦</span>
            <span className="h-px w-16 bg-current" />
          </div>
        </div>

        <nav className="flex flex-col gap-3 w-72 sm:w-80">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const content = (
              <Button
                variant="secondary"
                size="lg"
                disabled={!item.href && !item.action}
                className="w-full justify-start gap-3 border border-primary/40 bg-card/80 backdrop-blur-sm font-serif text-base tracking-wider hover-elevate active-elevate-2 disabled:opacity-50"
                data-testid={`button-menu-${item.label}`}
                onClick={item.action}
              >
                <Icon className="w-4 h-4 text-primary" />
                {item.label.toLocaleUpperCase(t.locale)}
              </Button>
            );
            return item.href ? (
              <Link key={item.label} href={item.href}>{content}</Link>
            ) : (
              <div key={item.label}>{content}</div>
            );
          })}
        </nav>
      </div>

      {showLoad && <LoadModal onClose={() => setShowLoad(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      <ExitNoticeOverlay reason={exitReason} onClose={() => setExitReason(null)} />
    </div>
  );
}
