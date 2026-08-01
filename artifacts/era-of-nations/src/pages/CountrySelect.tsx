import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, CloudFog, Settings, Swords } from "lucide-react";
import { GameMap } from "@/components/GameMap";
import { CountryInfoPanel } from "@/components/CountryInfoPanel";
import { useSinglePlayerStore } from "@/lib/singlePlayerStore";
import { useLanguage } from "@/lib/i18n";
import type { Difficulty } from "@workspace/game-engine";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard", "very_hard"];

export default function CountrySelect() {
  const [, navigate] = useLocation();
  const [selected, setSelected] = useState<string | null>(null);
  const [fogOfWar, setFogOfWar] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [showSettings, setShowSettings] = useState(false);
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
      <Button
        variant="ghost"
        size="icon"
        className="absolute left-3 top-3 z-30 bg-background/70 shadow-lg backdrop-blur-sm"
        onClick={() => navigate("/senaryo")}
        aria-label="Geri"
        data-testid="button-back"
      >
          <ArrowLeft className="w-5 h-5" />
      </Button>

      <div className="absolute inset-0 overflow-hidden">
        <GameMap
          className="w-full h-full"
          highlightCountryIso3={selected}
          countrySelectMode
          onProvinceClick={(_provinceId, countryIso3) =>
            setSelected(countryIso3)
          }
        />
        <div className="absolute left-14 top-3 z-30">
          <Popover open={showSettings} onOpenChange={setShowSettings}>
            <PopoverTrigger asChild>
              <Button
                variant={showSettings ? "default" : "secondary"}
                size="sm"
                className="flex items-center gap-2 shadow-lg"
                data-testid="button-country-settings"
              >
                <Settings className="w-4 h-4" />
                {t.countrySelect.settings}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="start"
              className="w-[min(90vw,30rem)] max-h-[min(70vh,34rem)] overflow-y-auto p-4"
            >
              <div className="flex flex-col gap-4">
                <p className="text-xs font-serif uppercase tracking-widest text-primary">
                  {t.countrySelect.settings}
                </p>

                {/* Fog of War */}
                <div className="flex items-center gap-3">
                  <CloudFog className="w-4 h-4 text-primary shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground">{t.countrySelect.fogOfWar}</p>
                    <p className="text-xs text-muted-foreground">{t.countrySelect.fogOfWarDesc}</p>
                  </div>
                  <Switch
                    checked={fogOfWar}
                    onCheckedChange={setFogOfWar}
                    data-testid="switch-fog-of-war"
                  />
                </div>

                {/* Difficulty */}
                <div className="flex items-start gap-3">
                  <Swords className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground mb-2">{t.countrySelect.difficulty}</p>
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
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        <CountryInfoPanel countryIso3={selected} />
      </div>

      <Button
        className="absolute right-3 top-3 z-30 shadow-lg"
        size="sm"
        disabled={!selected}
        onClick={handlePlay}
        style={{ position: "absolute", right: 12, top: 12 }}
        data-testid="button-play"
      >
          {t.countrySelect.play}
      </Button>
    </div>
  );
}
