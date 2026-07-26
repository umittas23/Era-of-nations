import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { iso2ForCountry } from "@/lib/countryIso2";
import { leaderForCountry, leaderPhotoSrc, formatBirthDate } from "@/lib/countryLeaders";
import { useLanguage } from "@/lib/i18n";
import { getReligionForCountry } from "@workspace/game-engine";

interface CountryInfoPanelProps {
  countryIso3: string | null;
}

/**
 * Collapsible info panel shown on the country-selection screen. Slides in
 * from the left with a small toggle "notch" tab, showing the selected
 * country's flag and head of state/government. Re-opens automatically
 * whenever a new country is selected.
 */
export function CountryInfoPanel({ countryIso3 }: CountryInfoPanelProps) {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();

  useEffect(() => {
    if (countryIso3) setOpen(true);
  }, [countryIso3]);

  if (!countryIso3) return null;

  const name = countryDisplayName(countryIso3, countryIso3);
  const iso2 = iso2ForCountry(countryIso3);
  const leader = leaderForCountry(countryIso3);
  const photoSrc = leaderPhotoSrc(leader?.photo);
  const birthDate = formatBirthDate(leader?.birthDate, t.locale);
  const religion = getReligionForCountry(countryIso3);

  return (
    <div
      className="absolute top-4 left-0 z-20 flex items-stretch"
      style={{ maxWidth: "min(80vw, 320px)" }}
    >
      <div
        className={`bg-card/95 border border-l-0 border-border rounded-r-lg shadow-xl backdrop-blur-sm
          transition-[width,opacity] duration-300 ease-in-out overflow-hidden
          ${open ? "w-64 opacity-100" : "w-0 opacity-0"}`}
      >
        <div className="w-64 p-4 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            {iso2 ? (
              <span
                className={`fi fi-${iso2} rounded-sm shrink-0`}
                style={{ width: "40px", height: "28px" }}
                data-testid="img-country-flag"
              />
            ) : (
              <div className="w-10 h-7 rounded-sm bg-border/50 shrink-0" />
            )}
            <p className="font-serif text-foreground text-base leading-tight" data-testid="text-panel-country-name">
              {name}
            </p>
          </div>

          {/* ── Din ──────────────────────────────────────────── */}
          <div
            className="flex items-center gap-2 rounded-md px-2.5 py-1.5"
            style={{ background: "rgba(180,150,80,0.08)", border: "1px solid rgba(180,150,80,0.18)" }}
          >
            <span className="text-base leading-none">{religion.icon}</span>
            <div className="min-w-0">
              <p className="text-[10px] text-foreground/60 leading-none mb-0.5">{t.foreignInfo.religion}</p>
              <p className="text-xs text-foreground/90 font-medium leading-none truncate">
                {religion.religion} · <span className="font-normal text-foreground/70">{religion.sect}</span>
              </p>
            </div>
          </div>

          {leader ? (
            <div className="border-t border-border/60 pt-2.5 flex flex-col gap-2.5">
              {photoSrc && (
                <img
                  src={photoSrc}
                  alt={leader.name}
                  className="w-full h-44 object-cover object-top rounded-md border border-border/60"
                  data-testid="img-leader-photo"
                />
              )}
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{leader.title}</p>
                <p className="text-sm text-foreground font-medium" data-testid="text-panel-leader-name">
                  {leader.name}
                </p>
              </div>
              {birthDate && (
                <div className="text-xs text-muted-foreground space-y-0.5">
                  <p>
                    <span className="text-muted-foreground/70">{t.countryInfo.birthDate}:</span>{" "}
                    <span className="text-foreground/80">{birthDate}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground/70">{t.countryInfo.country}:</span>{" "}
                    <span className="text-foreground/80">{name}</span>
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="border-t border-border/60 pt-2.5">
              <p className="text-xs text-muted-foreground">{t.countryInfo.noLeaderInfo}</p>
            </div>
          )}
        </div>
      </div>

      <button
        className="self-start mt-3 flex items-center justify-center w-6 h-14 bg-card/95 border border-l-0 border-border rounded-r-md text-muted-foreground hover:text-primary transition-colors shadow-lg"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t.countryInfo.toggleClose : t.countryInfo.toggleOpen}
        data-testid="button-toggle-country-panel"
      >
        {open ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </button>
    </div>
  );
}
