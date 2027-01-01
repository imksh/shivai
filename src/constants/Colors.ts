export const Colors = {
  light: {
    // Surfaces
    base100: "#FFFFFF",
    base200: "#F8FAFC",
    base300: "#E2E8F0",
    baseContent: "#0F172A",

    // Brand
    primary: "#3B82F6",
    primaryContent: "#FFFFFF",

    secondary: "#64748B",
    secondaryContent: "#FFFFFF",

    accent: "#14B8A6",
    accentContent: "#FFFFFF",

    // Neutral
    neutral: "#1E293B",
    neutralContent: "#FFFFFF",

    // Semantic
    info: "#0EA5E9",
    infoContent: "#FFFFFF",

    success: "#22C55E",
    successContent: "#FFFFFF",

    warning: "#F59E0B",
    warningContent: "#FFFFFF",

    error: "#EF4444",
    errorContent: "#FFFFFF",
  },

  dark: {
    // Surfaces (Instagram-style true black + neutral carbon charcoal)
    base100: "#000000",
    base200: "#121212",
    base300: "#262626",
    baseContent: "#C8CDD5",

    // Brand
    primary: "#3B82F6",
    primaryContent: "#F1F5F9",

    secondary: "#8E8E93",
    secondaryContent: "#000000",

    accent: "#2DD4BF",
    accentContent: "#000000",

    // Neutral
    neutral: "#C8CDD5",
    neutralContent: "#000000",

    // Semantic
    info: "#38BDF8",
    infoContent: "#000000",

    success: "#4ADE80",
    successContent: "#000000",

    warning: "#FBBF24",
    warningContent: "#000000",

    error: "#F87171",
    errorContent: "#FFFFFF",
  },
} as const;

export type ThemeColorScheme = keyof typeof Colors;

function hexToRgbTriplet(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `${r} ${g} ${b}`;
}

/**
 * Generates NativeWind CSS variable mappings directly from Colors[scheme]
 * so inline styles and Tailwind utility classes always stay 100% synchronized.
 */
export function getThemeCssVarMap(
  scheme: ThemeColorScheme = "light",
): Record<string, string> {
  const palette = Colors[scheme];
  return {
    "--color-base-100": hexToRgbTriplet(palette.base100),
    "--color-base-200": hexToRgbTriplet(palette.base200),
    "--color-base-300": hexToRgbTriplet(palette.base300),
    "--color-base-content": hexToRgbTriplet(palette.baseContent),
    "--color-primary": hexToRgbTriplet(palette.primary),
    "--color-primary-content": hexToRgbTriplet(palette.primaryContent),
    "--color-secondary": hexToRgbTriplet(palette.secondary),
    "--color-secondary-content": hexToRgbTriplet(palette.secondaryContent),
    "--color-accent": hexToRgbTriplet(palette.accent),
    "--color-accent-content": hexToRgbTriplet(palette.accentContent),
    "--color-neutral": hexToRgbTriplet(palette.neutral),
    "--color-neutral-content": hexToRgbTriplet(palette.neutralContent),
    "--color-info": hexToRgbTriplet(palette.info),
    "--color-info-content": hexToRgbTriplet(palette.infoContent),
    "--color-success": hexToRgbTriplet(palette.success),
    "--color-success-content": hexToRgbTriplet(palette.successContent),
    "--color-warning": hexToRgbTriplet(palette.warning),
    "--color-warning-content": hexToRgbTriplet(palette.warningContent),
    "--color-error": hexToRgbTriplet(palette.error),
    "--color-error-content": hexToRgbTriplet(palette.errorContent),
  };
}
