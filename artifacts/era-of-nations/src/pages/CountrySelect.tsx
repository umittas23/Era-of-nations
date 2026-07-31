import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, CloudFog, Swords } from "lucide-react";
import { GameMap } from "@/components/GameMap";
import { CountryInfoPanel } from "@/components/CountryInfoPanel";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { useSinglePlayerStore } from "@/lib/singlePlayerStore";
import { useLanguage } from "@/lib/i18n";
import type { Difficulty } from "@workspace/game-engine";

const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard", "very_hard"];

// Natural Earth gives the two Cyprus Sovereign Base Areas their own
// cartographic country codes, while the game engine treats them as provinces
// of the playable Cyprus countries.
const COUNTRY_SELECT_ISO_OVERRIDES: Record<string, string> = {
  ESB: "CYN", // Dhekelia → Northern Cyprus in the game data
  WSB: "CYP", // Akrotiri → Cyprus in the game data
};

export default function CountrySelect() {
  const [, navigate] = useLocation();
  const params = useParams<{ scenarioId: string }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [fogOfWar, setFogOfWar] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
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
    <div className="min-h-screen w-full bg-background flex flex-col px-4 py-6 gap-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/senaryo")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-serif text-primary tracking-wide">{t.countrySelect.title}</h1>
        <span className="text-sm text-muted-foreground ml-2">({params.scenarioId})</span>
      </div>

      <div className="relative flex-1 rounded-lg overflow-hidden border border-border">
        <GameMap
          className="w-full h-full min-h-[60vh]"
          highlightCountryIso3={selected}
          countrySelectMode
          onProvinceClick={(_provinceId, countryIso3) =>
            setSelected(COUNTRY_SELECT_ISO_OVERRIDES[countryIso3] ?? countryIso3)
          }
        />
        <CountryInfoPanel countryIso3={selected} />
      </div>

      <div className="rounded-lg border border-border bg-card/60 px-4 py-3 flex flex-col gap-3">
        <p className="text-xs font-serif uppercase tracking-widest text-primary">{t.countrySelect.settings}</p>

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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

      <div className="flex items-center justify-between">
        <p className="text-foreground font-serif text-lg" data-testid="text-selected-country">
          {selected ? countryDisplayName(selected, selected) : t.countrySelect.selectFromMap}
        </p>
        <Button size="lg" disabled={!selected} onClick={handlePlay} data-testid="button-play">
          {t.countrySelect.play}
        </Button>
      </div>
    </div>
  );
}
