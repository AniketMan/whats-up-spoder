/**
 * Tile — Pure Presentation Component
 *
 * Receives primitive values only. No domain objects.
 * Renders a single animated tile at the given position.
 */

import { motion } from "framer-motion";
import { tokens, getTileColors, getTileFontSize, getTileGlow, computeCellSize } from "../tokens";

interface TileProps {
  id: number;
  value: number;
  row: number;
  col: number;
  isNew: boolean;
  isMerged: boolean;
}

const CELL_SIZE = computeCellSize();

function computePosition(row: number, col: number): { x: number; y: number } {
  return {
    x: tokens.spacing.boardPadding + col * (CELL_SIZE + tokens.spacing.cellGap),
    y: tokens.spacing.boardPadding + row * (CELL_SIZE + tokens.spacing.cellGap),
  };
}

export function Tile({ value, row, col, isNew, isMerged }: TileProps) {
  const pos = computePosition(row, col);
  const colors = getTileColors(value);
  const fontSize = getTileFontSize(value);
  const glow = getTileGlow(value);

  const initialAnimation = isNew || isMerged
    ? { scale: 0, x: pos.x, y: pos.y }
    : false;

  const transitionConfig = isNew
    ? { scale: tokens.animation.appear, x: tokens.animation.slide, y: tokens.animation.slide }
    : isMerged
    ? { scale: tokens.animation.pop, x: tokens.animation.slide, y: tokens.animation.slide }
    : { x: tokens.animation.slide, y: tokens.animation.slide };

  return (
    <motion.div
      initial={initialAnimation}
      animate={{ x: pos.x, y: pos.y, scale: 1 }}
      transition={transitionConfig}
      style={{
        position: "absolute",
        width: CELL_SIZE,
        height: CELL_SIZE,
        zIndex: isMerged ? 20 : 10,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: tokens.size.borderRadius.cell,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: colors.bg,
          color: colors.text,
          fontWeight: "bold",
          fontSize,
          boxShadow: glow,
        }}
      >
        {value}
      </div>
    </motion.div>
  );
}
