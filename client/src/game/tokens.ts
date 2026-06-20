/**
 * Design Tokens — 2048 Game
 *
 * Two-tier token system:
 * - Primitive tokens: raw color/size values
 * - Semantic tokens: contextual mappings consumed by components
 *
 * No component should hardcode colors, sizes, or spacing.
 * All visual values flow through this file.
 */

// === Primitive Tokens ===

const palette = {
  warmCream: "#faf8ef",
  warmBrown: "#776e65",
  boardBrown: "#bbada0",
  cellBeige: "rgba(238,228,218,0.35)",
  lightBeige: "#eee4da",
  white: "#f9f6f2",
  buttonBrown: "#8f7a66",
  overlayLight: "rgba(238,228,218,0.73)",
  overlayGold: "rgba(237,194,46,0.5)",
} as const;

const tileColors: Record<number, { bg: string; text: string }> = {
  2: { bg: "#eee4da", text: "#776e65" },
  4: { bg: "#ede0c8", text: "#776e65" },
  8: { bg: "#f2b179", text: "#f9f6f2" },
  16: { bg: "#f59563", text: "#f9f6f2" },
  32: { bg: "#f67c5f", text: "#f9f6f2" },
  64: { bg: "#f65e3b", text: "#f9f6f2" },
  128: { bg: "#edcf72", text: "#f9f6f2" },
  256: { bg: "#edcc61", text: "#f9f6f2" },
  512: { bg: "#edc850", text: "#f9f6f2" },
  1024: { bg: "#edc53f", text: "#f9f6f2" },
  2048: { bg: "#edc22e", text: "#f9f6f2" },
};

const superTile = { bg: "#3c3a32", text: "#f9f6f2" };

// === Semantic Tokens ===

export const tokens = {
  color: {
    page: {
      background: palette.warmCream,
      foreground: palette.warmBrown,
    },
    board: {
      background: palette.boardBrown,
      cell: palette.cellBeige,
    },
    score: {
      background: palette.boardBrown,
      label: palette.lightBeige,
      value: palette.white,
    },
    button: {
      background: palette.buttonBrown,
      foreground: palette.white,
    },
    overlay: {
      gameOver: palette.overlayLight,
      win: palette.overlayGold,
    },
  },
  spacing: {
    boardPadding: 15,
    cellGap: 15,
    headerGap: 5,
    sectionGap: 10,
  },
  size: {
    boardWidth: 500,
    cellCount: 4,
    buttonHeight: 40,
    borderRadius: {
      board: 6,
      cell: 3,
      button: 3,
      score: 3,
    },
  },
  typography: {
    family: '"Clear Sans", "Helvetica Neue", Arial, sans-serif',
    title: { size: "80px", weight: "bold" as const, lineHeight: "80px" },
    tileSmall: "55px",
    tileMedium: "45px",
    tileLarge: "35px",
    tileXLarge: "30px",
    score: { label: "13px", value: "25px" },
    body: "18px",
    instruction: "18px",
  },
  animation: {
    slide: { type: "spring" as const, stiffness: 800, damping: 50, mass: 0.8 },
    pop: { type: "spring" as const, stiffness: 400, damping: 10, mass: 0.5 },
    appear: { type: "spring" as const, stiffness: 500, damping: 20, mass: 0.5 },
    overlay: { delay: 0.3, duration: 0.6 },
  },
} as const;

// === Derived Values ===

export function computeCellSize(): number {
  const { boardWidth, cellCount } = tokens.size;
  const { boardPadding, cellGap } = tokens.spacing;
  return (boardWidth - boardPadding * 2 - cellGap * (cellCount - 1)) / cellCount;
}

export function getTileColors(value: number): { bg: string; text: string } {
  return tileColors[value] || superTile;
}

export function getTileFontSize(value: number): string {
  if (value < 128) return tokens.typography.tileSmall;
  if (value < 1024) return tokens.typography.tileMedium;
  if (value < 8192) return tokens.typography.tileLarge;
  return tokens.typography.tileXLarge;
}

export function getTileGlow(value: number): string {
  if (value < 128) return "none";
  const power = Math.log2(value);
  const intensity = (power - 6) / 7.94;
  const glowAlpha = Math.min(intensity * 0.55556, 0.55556);
  const insetAlpha = Math.min(intensity * 0.33333, 0.33333);
  return `0 0 30px 10px rgba(243,215,116,${glowAlpha.toFixed(4)}), inset 0 0 0 1px rgba(255,255,255,${insetAlpha.toFixed(4)})`;
}
