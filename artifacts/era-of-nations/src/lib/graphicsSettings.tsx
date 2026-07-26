import { createContext, useContext, useState, type ReactNode } from "react";

export type GraphicsQuality = "low" | "medium" | "high";

/** 0 means "unlimited" (rendering is only capped by the display's own
 *  refresh rate — we never fight the browser's compositor). */
export type FpsCap = 30 | 60 | 120 | 0;

export const FPS_CAP_OPTIONS: FpsCap[] = [30, 60, 120, 0];

interface GraphicsContextValue {
  quality: GraphicsQuality;
  setQuality: (q: GraphicsQuality) => void;
  maxFps: FpsCap;
  setMaxFps: (f: FpsCap) => void;
}

const QUALITY_STORAGE_KEY = "eon-graphics-quality";
const FPS_STORAGE_KEY = "eon-max-fps";

const GraphicsContext = createContext<GraphicsContextValue>({
  quality: "medium",
  setQuality: () => {},
  maxFps: 60,
  setMaxFps: () => {},
});

function readStoredQuality(): GraphicsQuality {
  const stored = localStorage.getItem(QUALITY_STORAGE_KEY);
  return stored === "low" || stored === "medium" || stored === "high" ? stored : "medium";
}

function readStoredFps(): FpsCap {
  const stored = Number(localStorage.getItem(FPS_STORAGE_KEY));
  return FPS_CAP_OPTIONS.includes(stored as FpsCap) ? (stored as FpsCap) : 60;
}

export function GraphicsProvider({ children }: { children: ReactNode }) {
  const [quality, setQualityState] = useState<GraphicsQuality>(readStoredQuality);
  const [maxFps, setMaxFpsState] = useState<FpsCap>(readStoredFps);

  const setQuality = (q: GraphicsQuality) => {
    localStorage.setItem(QUALITY_STORAGE_KEY, q);
    setQualityState(q);
  };

  const setMaxFps = (f: FpsCap) => {
    localStorage.setItem(FPS_STORAGE_KEY, String(f));
    setMaxFpsState(f);
  };

  return (
    <GraphicsContext.Provider value={{ quality, setQuality, maxFps, setMaxFps }}>
      {children}
    </GraphicsContext.Provider>
  );
}

export function useGraphics() {
  return useContext(GraphicsContext);
}

/** Frame budget in ms for a given cap; 0 (unlimited) → 0 budget (no throttle). */
export function frameBudgetMs(cap: FpsCap): number {
  return cap === 0 ? 0 : 1000 / cap;
}

/**
 * Derived per-effect toggles for the map renderer. Each flag gates a
 * specific expensive SVG technique (feTurbulence, mix-blend-mode, extra
 * animated passes, per-element filters) so GameMap can render a
 * meaningfully cheaper tree on "low"/"medium" without duplicating this
 * decision logic at every call site.
 */
export function graphicsFlags(quality: GraphicsQuality) {
  return {
    // Per-province feDropShadow + mix-blend-mode:multiply on the whole
    // provinces layer — forces the browser to rasterize/composite a group
    // covering every country every frame while panning/zooming.
    // Previously enabled on "medium" too, but this is the single most
    // expensive composite op on the map: the GPU must rasterize the entire
    // provinces group off-screen on every frame while panning/zooming.
    // Now restricted to "high" only so medium-quality users get a smooth
    // map without sacrificing the effect for users who explicitly asked for it.
    landRelief: quality === "high",
    // Per-text-element feGaussianBlur glow on every country/province label.
    labelGlow: quality === "high",
  };
}
