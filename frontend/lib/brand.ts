/**
 * Central Keepers Adventures brand asset registry (Admin Portal).
 * Archive lockup — light = white mark, dark = black mark.
 */

export type BrandVariant = "complete" | "emblem" | "wordmark";
export type BrandTone = "light" | "dark";

/** width / height from brand-meta.json */
export const BRAND_ASPECT: Record<BrandVariant, number> = {
  complete: 4.0115,
  emblem: 1,
  wordmark: 4.0115,
};

export const BRAND_PATHS: Record<
  BrandVariant,
  Record<"light" | "dark", string>
> = {
  complete: {
    light: "/brand/logo-light.png",
    dark: "/brand/logo-dark.png",
  },
  emblem: {
    light: "/brand/app-icon.png",
    dark: "/brand/app-icon.png",
  },
  wordmark: {
    light: "/brand/logo-light.png",
    dark: "/brand/logo-dark.png",
  },
};

export const BRAND_ALT = "Keepers Adventures";

export const brandSrc = (
  variant: BrandVariant,
  tone: BrandTone,
): string => {
  // tone="dark" means rendered on a dark surface → light (white) mark
  return tone === "dark"
    ? BRAND_PATHS[variant].light
    : BRAND_PATHS[variant].dark;
};
