import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { getMuted, getVolume, setMuted, setVolume, subscribeSoundSettings, unlockAudio } from "@/lib/soundEngine";
import { useLanguage } from "@/lib/i18n";

interface SoundSettingsProps {
  compact?: boolean;
}

export function SoundSettings({ compact = false }: SoundSettingsProps) {
  const { t } = useLanguage();
  const [muted, setMutedState]   = useState(getMuted);
  const [volume, setVolumeState] = useState(getVolume);

  useEffect(() => subscribeSoundSettings(() => {
    setMutedState(getMuted());
    setVolumeState(getVolume());
  }), []);

  const toggle = () => {
    unlockAudio();
    setMuted(!muted);
  };

  return (
    <div className={compact ? "flex items-center gap-2" : "flex flex-col gap-3"}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          className={`${compact ? "h-8 w-8" : "h-9 w-9"} shrink-0 rounded-md border border-border/50 bg-card/60 flex items-center justify-center text-primary hover:bg-primary/10 transition-colors`}
          aria-label={muted ? t.settings.soundOn : t.settings.soundOff}
          title={muted ? t.settings.soundOn : t.settings.soundOff}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        {compact && (
          <span className="text-xs text-muted-foreground">{Math.round(volume * 100)}%</span>
        )}
        {!compact && (
          <div className="flex-1 min-w-0">
            <p className="text-sm text-foreground">{t.settings.sound}</p>
            <p className="text-xs text-muted-foreground">{muted ? t.settings.soundOff : t.settings.soundOn}</p>
          </div>
        )}
      </div>
      {!muted && (
        <div className="flex items-center gap-2">
          <VolumeX className="w-3 h-3 text-muted-foreground shrink-0" />
          <input
            type="range" min="0" max="1" step="0.05" value={volume}
            onPointerDown={unlockAudio}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-full accent-[hsl(var(--primary))]"
            aria-label={t.settings.volume}
          />
          <Volume2 className="w-3 h-3 text-primary shrink-0" />
          <span className="w-9 text-right text-xs font-mono text-muted-foreground">{Math.round(volume * 100)}%</span>
        </div>
      )}
    </div>
  );
}
