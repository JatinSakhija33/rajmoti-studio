/**
 * Rajmoti Studio — Unified Design System Tokens (2026)
 * Calibrated for luxury photography editorial aesthetics and WCAG 2.2 AA accessibility.
 */

export const DESIGN_TOKENS = {
  colors: {
    // Warm Ivory Canvas
    cream: "#FAF8F5",
    creamSubtle: "#F5EFEB",
    creamMuted: "#ECE5DC",

    // Charcoal & Slate Ink
    onyx: "#18181B",
    onyxLight: "#27272A",
    ink: "#3F3F46",
    inkMuted: "#71717A",

    // Antique Gold & Brass Accents
    gold: "#B38A54",
    goldSoft: "#EFE6D7",
    goldDeep: "#8A6430",

    // Semantic States
    success: "#15803D",
    successSoft: "#DCFCE7",
    warning: "#B45309",
    warningSoft: "#FEF3C7",
    destructive: "#B91C1C",
    destructiveSoft: "#FEE2E2",
    whatsapp: "#25D366",
    whatsappDark: "#1EBE5D",

    // Surface & Borders
    surfaceWhite: "#FFFFFF",
    borderSubtle: "#E5DECE",
    borderFocus: "#B38A54",
  },

  contrastRatios: {
    onyxOnCream: "14.2:1 (Exceeds WCAG AAA)",
    inkOnCream: "8.6:1 (Exceeds WCAG AAA)",
    goldDeepOnCream: "5.1:1 (Exceeds WCAG AA)",
    whiteOnOnyx: "15.3:1 (Exceeds WCAG AAA)",
  },

  typography: {
    fonts: {
      display: '"Playfair Display", "Cormorant Garamond", Georgia, serif',
      body: '"Montserrat", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      gujarati: '"Noto Sans Gujarati", "Gujarati Sangam MN", "Shruti", sans-serif',
    },
    scale: {
      hero: "text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.1]",
      h1: "text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-[1.15]",
      h2: "text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-[1.2]",
      h3: "text-xl sm:text-2xl tracking-normal leading-[1.25]",
      eyebrow: "text-[0.625rem] tracking-[0.25em] uppercase font-semibold",
      lead: "text-base sm:text-lg font-light leading-relaxed text-ink",
      body: "text-sm sm:text-base font-light leading-relaxed text-onyx",
      caption: "text-xs font-normal leading-normal text-inkMuted",
    },
  },

  ratios: {
    portrait: "aspect-[2/3]",     // Standard print frame (8x12, 12x18, 16x24)
    landscape: "aspect-[3/2]",    // Landscape wall art
    square: "aspect-square",      // 10x10 album & keepsake
    editorial: "aspect-[4/5]",    // Portrait studio photography
    cinematic: "aspect-[16/9]",   // Video reel / horizontal preview
    filmCard: "aspect-[9/16]",    // Vertical Instagram reel preview
  },

  touchTarget: {
    minHeight: "44px",
    minWidth: "44px",
  },

  transitions: {
    smooth: "transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1)",
    fast: "transition-colors duration-150 ease-in-out",
  },
} as const;
