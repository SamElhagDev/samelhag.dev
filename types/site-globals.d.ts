// Globals shared between the scripts in samelhag.dev/wwwroot/js, for the type check only (tsconfig.json).

interface SiteTheme {
  /** Value of a CSS custom property on :root, e.g. color('--bc-accent'). */
  color(name: string): string;
  /** A token (or #rrggbb) at the given opacity, as an rgba() string. */
  rgba(name: string, alpha: number): string;
  /** Blend of two tokens or #rrggbb colours; t = 0 gives a, 1 gives b. */
  mix(a: string, b: string, t: number): string;
}

interface Window {
  siteTheme: SiteTheme;
  HeatPhysics: any;
  HeatSimulation: { init(): void; dispose(): void; [key: string]: any };
  Blazor?: { addEventListener(name: string, callback: (...args: any[]) => void): void };
  katex?: any;
  renderMathInElement?: (element: Element, options?: object) => void;
}

// heat-physics.js also runs under Node (tests/simulation/validate.cjs) and exports itself there.
declare var module: { exports: unknown } | undefined;

interface Window {
  siteInterop: { renderMath(): Promise<void> };
  commandPalette: { open(): void; close(): void; toggle(): void; isMac: boolean };
}
