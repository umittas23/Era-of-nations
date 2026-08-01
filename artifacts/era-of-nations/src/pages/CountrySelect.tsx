import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { ChevronLeft, ChevronRight, CloudFog, LogOut, Settings, Swords, Users } from "lucide-react";
import { GameMap } from "@/components/GameMap";
import { CountryInfoPanel } from "@/components/CountryInfoPanel";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { useSinglePlayerStore } from "@/lib/singlePlayerStore";
import { useLanguage } from "@/lib/i18n";
import type { Difficulty } from "@workspace/game-engine";

const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard", "very_hard"];

export default function CountrySelect() {
  const [, navigate] = useLocation();
  const [selected, setSelected] = useState<string | null>(null);
  const [fogOfWar, setFogOfWar] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [showSideMenu, setShowSideMenu] = useState(false);
  const [sidePanelTab, setSidePanelTab] = useState<"players" | "settings">("players");
  const start = useSinglePlayerStore((s) => s.start);
  const { t } = useLanguage();

  const handlePlay = () => {
    if (!selected) return;
    start(selected, { fogOfWar, difficulty });
    navigate("/oyun");
  };

  const diffLabel: Record<Difficulty, string> = {
    easy: t.countrySelect.diffEasy,
    normal: t.countrySelect.diffNormal,
    hard: t.countrySelect.diffHard,
    very_hard: t.countrySelect.diffVeryHard,
  };

  const diffDesc: Record<Difficulty, string> = {
    easy: t.countrySelect.diffEasyDesc,
    normal: t.countrySelect.diffNormalDesc,
    hard: t.countrySelect.diffHardDesc,
    very_hard: t.countrySelect.diffVeryHardDesc,
  };

  const diffColor: Record<Difficulty, string> = {
    easy: "border-emerald-500 bg-emerald-500/10 text-emerald-600",
    normal: "border-primary bg-primary/10 text-primary",
    hard: "border-orange-500 bg-orange-500/10 text-orange-600",
    very_hard: "border-red-500 bg-red-500/10 text-red-600",
  };

  const diffColorInactive = "border-border bg-card/40 text-muted-foreground hover:border-muted-foreground/50";

  return (
    <div className="relative h-screen w-full overflow-hidden bg-background">
      <div className="absolute inset-0 overflow-hidden">
        <GameMap
          className="w-full h-full"
          highlightCountryIso3={selected}
          countrySelectMode
          onProvinceClick={(_provinceId, countryIso3) =>
            setSelected(countryIso3)
          }
        />

        <button
          type="button"
          onClick={() => setShowSideMenu((open) => !open)}
          className="absolute top-1/2 z-30 flex h-16 w-10 -translate-y-1/2 items-center justify-center rounded-l-md border border-r-0 border-border bg-card/95 text-primary shadow-xl backdrop-blur hover:bg-accent focus:outline-none focus:ring-2 focus:ring-primary"
          style={{ right: showSideMenu ? "min(92vw, 25rem)" : 0 }}
          aria-label={showSideMenu ? t.lobby.closeMenu : t.lobby.openMenu}
          aria-expanded={showSideMenu}
          data-testid="button-country-side-menu"
        >
          {showSideMenu ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>

        {showSideMenu && (
          <aside
            className="absolute inset-y-0 right-0 z-20 flex w-[min(92vw,25rem)] flex-col gap-3 overflow-y-auto border-l border-border bg-background/95 p-3 pt-4 shadow-2xl backdrop-blur-md"
            aria-label={t.lobby.openMenu}
            data-testid="country-side-menu"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <p className="text-sm font-semibold uppercase tracking-wider text-primary">{t.lobby.gameMenu}</p>
              <button
                type="button"
                onClick={() => setShowSideMenu(false)}
                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label={t.lobby.closeMenu}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-md border border-border/60 bg-card/50 p-1">
              <button
                type="button"
                onClick={() => setSidePanelTab("players")}
                className={`flex items-center justify-center gap-2 rounded px-3 py-2 text-sm font-medium transition-colors ${
                  sidePanelTab === "players"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
                data-testid="button-country-players-tab"
              >
                <Users className="h-4 w-4" />
                {t.lobby.players}
              </button>
              <button
                type="button"
                onClick={() => setSidePanelTab("settings")}
                className={`flex items-center justify-center gap-2 rounded px-3 py-2 text-sm font-medium transition-colors ${
                  sidePanelTab === "settings"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
                data-testid="button-country-settings-tab"
              >
                <Settings className="h-4 w-4" />
                {t.countrySelect.settings}
              </button>
            </div>

            {sidePanelTab === "players" ? (
              <Card className="flex flex-col gap-3 border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t.lobby.selectedCountries}
                </p>
                {selected ? (
                  <div className="rounded-md bg-card/70 px-2.5 py-2 text-sm text-foreground">
                    {countryDisplayName(selected, selected)}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.countrySelect.selectFromMap}</p>
                )}
                <Button
                  disabled={!selected}
                  onClick={handlePlay}
                  data-testid="button-play"
                >
                  {t.countrySelect.play}
                </Button>
              </Card>
            ) : (
              <Card className="flex flex-col gap-4 border-border p-4">
                <div className="flex items-start gap-3">
                  <CloudFog className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">{t.countrySelect.fogOfWar}</p>
                    <p className="text-xs text-muted-foreground">{t.countrySelect.fogOfWarDesc}</p>
                  </div>
                  <Switch
                    checked={fogOfWar}
                    onCheckedChange={setFogOfWar}
                    data-testid="switch-fog-of-war"
                  />
                </div>
                <div className="border-t border-border/60 pt-3">
                  <div className="mb-2 flex items-center gap-2">
                    <Swords className="h-4 w-4 text-primary" />
                    <p className="text-sm font-medium text-foreground">{t.countrySelect.difficulty}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        data-testid={`difficulty-${d}`}
                        className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors text-left ${
                          difficulty === d ? diffColor[d] : diffColorInactive
                        }`}
                      >
                        <span className="block font-semibold">{diffLabel[d]}</span>
                        <span className="block text-[10px] leading-tight opacity-80 mt-0.5">{diffDesc[d]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </Card>
            )}
          </aside>
        )}

        <CountryInfoPanel countryIso3={selected} />
      </div>

      <Button
        variant="secondary"
        className="flex items-center gap-2 shadow-lg"
        onClick={() => navigate("/senaryo")}
        data-testid="button-exit"
        style={{ position: "fixed", left: 16, bottom: 16, zIndex: 10000 }}
      >
        <LogOut className="h-4 w-4" />
        {t.lobby.leave}
      </Button>
    </div>
  );
}
