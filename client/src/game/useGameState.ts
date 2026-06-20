/**
 * useGameState — Single Source of Truth
 *
 * Manages all 2048 game state. Components fire callbacks to request changes.
 * Mutation happens here only. Pure engine functions compute transitions.
 * No UI logic, no rendering decisions, no styling.
 */

import { useCallback, useRef, useState } from "react";
import {
  type Direction,
  type TileGrid,
  type NumGrid,
  createInitialState,
  executeMove,
  spawnRandomTile,
  checkCanMove,
  checkHasWon,
} from "./engine";

// === View Model Types (what the UI consumes) ===

export interface TileViewModel {
  id: number;
  value: number;
  row: number;
  col: number;
  isNew: boolean;
  isMerged: boolean;
}

export interface ScoreAnimation {
  value: number;
  key: number;
}

export interface GameViewModel {
  tiles: TileViewModel[];
  score: number;
  bestScore: number;
  isOver: boolean;
  isWon: boolean;
  keepPlaying: boolean;
  scoreAnimation: ScoreAnimation | null;
}

// === Private Helpers ===

function buildTileViewModels(
  tileGrid: TileGrid,
  mergedIds: Set<number>,
  newIds: Set<number>
): TileViewModel[] {
  const list: TileViewModel[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const ref = tileGrid[r][c];
      if (ref) {
        list.push({
          id: ref.id,
          value: ref.value,
          row: r,
          col: c,
          isNew: newIds.has(ref.id),
          isMerged: mergedIds.has(ref.id),
        });
      }
    }
  }
  return list;
}

function loadBestScore(): number {
  const stored = localStorage.getItem("2048-best");
  return stored ? parseInt(stored, 10) : 0;
}

function persistBestScore(score: number): void {
  localStorage.setItem("2048-best", String(score));
}

// === Hook ===

export function useGameState() {
  const [tiles, setTiles] = useState<TileViewModel[]>([]);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(loadBestScore);
  const [isOver, setIsOver] = useState(false);
  const [isWon, setIsWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [scoreAnimation, setScoreAnimation] = useState<ScoreAnimation | null>(null);

  const tileGridRef = useRef<TileGrid>(null!);
  const numGridRef = useRef<NumGrid>(null!);
  const moveLock = useRef(false);
  const scoreKeyRef = useRef(0);

  // === Actions ===

  const startNewGame = useCallback(() => {
    const { tileGrid, numGrid, spawnedIds } = createInitialState();
    tileGridRef.current = tileGrid;
    numGridRef.current = numGrid;

    setScore(0);
    setIsOver(false);
    setIsWon(false);
    setKeepPlaying(false);
    setScoreAnimation(null);
    setTiles(buildTileViewModels(tileGrid, new Set(), new Set(spawnedIds)));
  }, []);

  const move = useCallback((direction: Direction) => {
    if (moveLock.current) return;
    if (isOver || (isWon && !keepPlaying)) return;

    const result = executeMove(tileGridRef.current, direction);
    if (!result.moved) return;

    moveLock.current = true;
    tileGridRef.current = result.tileGrid;
    numGridRef.current = result.numGrid;

    // Update tiles immediately (framer-motion handles spring animation)
    setTiles(buildTileViewModels(result.tileGrid, result.mergedTileIds, new Set()));

    // Update score
    if (result.scoreGained > 0) {
      setScore((prev) => {
        const newScore = prev + result.scoreGained;
        if (newScore > bestScore) {
          setBestScore(newScore);
          persistBestScore(newScore);
        }
        return newScore;
      });
      scoreKeyRef.current++;
      setScoreAnimation({ value: result.scoreGained, key: scoreKeyRef.current });
    }

    // Spawn new tile after slide spring begins
    requestAnimationFrame(() => {
      setTimeout(() => {
        const spawnResult = spawnRandomTile(result.tileGrid, result.numGrid);
        if (spawnResult) {
          tileGridRef.current = spawnResult.tileGrid;
          numGridRef.current = spawnResult.numGrid;

          const newIds = new Set<number>([spawnResult.spawnedId]);
          setTiles(buildTileViewModels(spawnResult.tileGrid, result.mergedTileIds, newIds));

          if (!keepPlaying && checkHasWon(spawnResult.numGrid)) {
            setIsWon(true);
          } else if (!checkCanMove(spawnResult.numGrid)) {
            setIsOver(true);
          }
        }
        moveLock.current = false;
      }, 80);
    });
  }, [isOver, isWon, keepPlaying, bestScore]);

  const continueAfterWin = useCallback(() => {
    setKeepPlaying(true);
  }, []);

  return {
    // View model
    tiles,
    score,
    bestScore,
    isOver,
    isWon,
    keepPlaying,
    scoreAnimation,
    // Actions
    startNewGame,
    move,
    continueAfterWin,
  };
}
