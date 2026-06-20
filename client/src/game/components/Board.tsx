/**
 * Board — Layout Container
 *
 * Responsibilities:
 * 1. Proposes size to children (fixed board dimensions)
 * 2. Places children within its bounds (absolute positioning for tiles)
 * 3. Owns spacing between children (padding, gap via tokens)
 *
 * Children: background cells (conservative), animated tiles (stubborn — fixed size, positioned)
 */

import { AnimatePresence } from "framer-motion";
import { tokens, computeCellSize } from "../tokens";
import { Tile } from "./Tile";
import type { TileViewModel } from "../useGameState";

interface BoardProps {
  tiles: TileViewModel[];
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
}

const CELL_SIZE = computeCellSize();

function computeCellPosition(row: number, col: number): { top: number; left: number } {
  return {
    top: tokens.spacing.boardPadding + row * (CELL_SIZE + tokens.spacing.cellGap),
    left: tokens.spacing.boardPadding + col * (CELL_SIZE + tokens.spacing.cellGap),
  };
}

export function Board({ tiles, onTouchStart, onTouchEnd }: BoardProps) {
  return (
    <div
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      style={{
        position: "relative",
        width: tokens.size.boardWidth,
        height: tokens.size.boardWidth,
        background: tokens.color.board.background,
        borderRadius: tokens.size.borderRadius.board,
        touchAction: "none",
        userSelect: "none",
      }}
    >
      {/* Background grid cells — conservative children */}
      {Array.from({ length: 16 }).map((_, idx) => {
        const r = Math.floor(idx / 4);
        const c = idx % 4;
        const pos = computeCellPosition(r, c);
        return (
          <div
            key={`cell-${idx}`}
            style={{
              position: "absolute",
              width: CELL_SIZE,
              height: CELL_SIZE,
              borderRadius: tokens.size.borderRadius.cell,
              background: tokens.color.board.cell,
              top: pos.top,
              left: pos.left,
            }}
          />
        );
      })}

      {/* Animated tiles — stubborn children (fixed size, spring-positioned) */}
      <AnimatePresence>
        {tiles.map((tile) => (
          <Tile
            key={tile.id}
            id={tile.id}
            value={tile.value}
            row={tile.row}
            col={tile.col}
            isNew={tile.isNew}
            isMerged={tile.isMerged}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
