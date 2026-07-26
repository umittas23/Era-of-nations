import { useState } from "react";
import { iso2ForCountry } from "@/lib/countryIso2";
import { findHistoricalFlag, historicalFlagSrc } from "@/lib/historicalFlags";

interface CountryFlagProps {
  iso3: string;
  /** Chosen historical flag id (from GameState.countryOverrides[iso3].flagId), if any. */
  flagId?: string | null;
  width: number;
  height: number;
  className?: string;
}

/**
 * Renders a country's flag — either the player-chosen historical/alternate
 * flag (a static image asset) or the default current-day flag via the
 * `flag-icons` CSS package. Single source of truth so every flag render site
 * (header, side panel, province popups, context menus) picks up overrides
 * consistently.
 *
 * Falls back to the CSS flag if the image asset fails to load.
 */
export function CountryFlag({ iso3, flagId, width, height, className }: CountryFlagProps) {
  const [imgError, setImgError] = useState(false);

  const historical = findHistoricalFlag(iso3, flagId);

  if (historical && !imgError) {
    return (
      <img
        src={historicalFlagSrc(historical.file)}
        alt={historical.label}
        title={historical.label}
        className={`object-cover rounded-sm shrink-0 ${className ?? ""}`}
        style={{ width, height }}
        onError={() => setImgError(true)}
      />
    );
  }

  const iso2 = iso2ForCountry(iso3);
  if (!iso2) {
    return <div className={`rounded-sm bg-border/50 shrink-0 ${className ?? ""}`} style={{ width, height }} />;
  }
  return (
    <span
      className={`fi fi-${iso2} rounded-sm shrink-0 ${className ?? ""}`}
      style={{ width, height }}
    />
  );
}
