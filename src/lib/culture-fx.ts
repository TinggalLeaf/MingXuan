export type CultureFxKind =
  | "seal"
  | "ink"
  | "bagua"
  | "coins"
  | "sticks"
  | "petals"
  | "butterfly"
  | "taiji"
  | "scroll"
  | "stars"
  | "brush"
  | "wuxing"
  | "coins-rain"
  | "lantern"
  | "clouds";

export interface CultureFxOptions {
  x?: number;
  y?: number;
  text?: string;
  subtitle?: string;
  duration?: number;
}

export const CULTURE_FX_EVENT = "mx-culture-fx";

export const CULTURE_FX_KINDS: readonly CultureFxKind[] = [
  "seal",
  "ink",
  "bagua",
  "coins",
  "sticks",
  "petals",
  "butterfly",
  "taiji",
  "scroll",
  "stars",
  "brush",
  "wuxing",
  "coins-rain",
  "lantern",
  "clouds",
];

export const CULTURE_FX_DEFAULT_DURATION: Record<CultureFxKind, number> = {
  seal: 1700,
  ink: 2500,
  bagua: 3000,
  coins: 3000,
  sticks: 3400,
  petals: 3800,
  butterfly: 3800,
  taiji: 2800,
  scroll: 3000,
  stars: 3200,
  brush: 3000,
  wuxing: 3200,
  "coins-rain": 4000,
  lantern: 4400,
  clouds: 3500,
};

export function triggerCultureFx(kind: CultureFxKind, opts: CultureFxOptions = {}): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  if (typeof CustomEvent === "undefined") return;
  window.dispatchEvent(new CustomEvent(CULTURE_FX_EVENT, { detail: { kind, ...opts } }));
}

export function isCultureFxReducedMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.dataset.reduceMotion === "true") {
    return true;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }
  return false;
}
