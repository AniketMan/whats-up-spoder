import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 2048 Game - Faithful clone of Gabriele Cirulli's original
 * 
 * Design reference:
 * - Font: "Clear Sans", "Helvetica Neue", Arial, sans-serif
 * - Page bg: #faf8ef, text: #776e65
 * - Board bg: #bbada0, cell bg: rgba(238,228,218,0.35)
 * - Tile slide: 100ms ease-in-out
 * - New tile appear: 200ms ease (scale 0->1) with 100ms delay
 * - Merge pop: 200ms ease (scale 0->1.2->1) with 100ms delay
 * - 90% chance tile-2, 10% chance tile-4
 */

// Tile colors from original source
const TILE_COLORS: Record<number, { bg: string; text: string }> = {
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

const SUPER_TILE = { bg: "#3c3a32", text: "#f9f6f2" };

function getTileStyle(value: number) {
  return TILE_COLORS[value] || SUPER_TILE;
}

function getTileFontSize(value: number): string {
  if (value < 128) return "55px";
  if (value < 1024) return "45px";
  if (value < 8192) return "35px";
  return "30px";
}

// Glow for tiles >= 128
function getTileGlow(value: number): string {
  if (value < 128) return "none";
  const power = Math.log2(value);
  const intensity = (power - 6) / 7.94; // normalized 0-1
  const glowAlpha = Math.min(intensity * 0.55556, 0.55556);
  const insetAlpha = Math.min(intensity * 0.33333, 0.33333);
  return `0 0 30px 10px rgba(243,215,116,${glowAlpha.toFixed(4)}), inset 0 0 0 1px rgba(255,255,255,${insetAlpha.toFixed(4)})`;
}

// Types
interface Tile {
  id: number;
  value: number;
  row: number;
  col: number;
  isNew: boolean;
  isMerged: boolean;
  prevRow?: number;
  prevCol?: number;
}

type Grid = (number | null)[][];

let tileIdCounter = 0;
function nextTileId() {
  return ++tileIdCounter;
}

// Core game logic
function createEmptyGrid(): Grid {
  return Array.from({ length: 4 }, () => Array(4).fill(null));
}

function getEmptyCells(grid: Grid): [number, number][] {
  const cells: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === null) cells.push([r, c]);
    }
  }
  return cells;
}

function addRandomTile(grid: Grid): [number, number, number] | null {
  const empty = getEmptyCells(grid);
  if (empty.length === 0) return null;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const value = Math.random() < 0.9 ? 2 : 4;
  grid[r][c] = value;
  return [r, c, value];
}

function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => [...row]);
}

interface MoveResult {
  grid: Grid;
  score: number;
  moved: boolean;
  merges: [number, number][];
  movements: { fromR: number; fromC: number; toR: number; toC: number; value: number }[];
}

function slide(line: (number | null)[]): {
  result: (number | null)[];
  score: number;
  mergeIndices: number[];
  movements: { from: number; to: number }[];
} {
  // Remove nulls
  const filtered = line.filter((v) => v !== null) as number[];
  const result: (number | null)[] = [];
  let score = 0;
  const mergeIndices: number[] = [];
  const movements: { from: number; to: number }[] = [];

  // Track original positions of non-null values
  const originalPositions: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== null) originalPositions.push(i);
  }

  let i = 0;
  let resultIdx = 0;
  while (i < filtered.length) {
    if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
      // Merge
      const merged = filtered[i] * 2;
      result.push(merged);
      score += merged;
      mergeIndices.push(resultIdx);
      movements.push({ from: originalPositions[i], to: resultIdx });
      movements.push({ from: originalPositions[i + 1], to: resultIdx });
      i += 2;
    } else {
      result.push(filtered[i]);
      movements.push({ from: originalPositions[i], to: resultIdx });
      i += 1;
    }
    resultIdx++;
  }

  while (result.length < 4) result.push(null);

  return { result, score, mergeIndices, movements };
}

function moveGrid(grid: Grid, direction: "up" | "down" | "left" | "right"): MoveResult {
  const newGrid = cloneGrid(grid);
  let totalScore = 0;
  let moved = false;
  const merges: [number, number][] = [];
  const movements: MoveResult["movements"] = [];

  for (let i = 0; i < 4; i++) {
    let line: (number | null)[] = [];

    if (direction === "left") {
      line = [newGrid[i][0], newGrid[i][1], newGrid[i][2], newGrid[i][3]];
    } else if (direction === "right") {
      line = [newGrid[i][3], newGrid[i][2], newGrid[i][1], newGrid[i][0]];
    } else if (direction === "up") {
      line = [newGrid[0][i], newGrid[1][i], newGrid[2][i], newGrid[3][i]];
    } else {
      line = [newGrid[3][i], newGrid[2][i], newGrid[1][i], newGrid[0][i]];
    }

    const { result, score, mergeIndices, movements: lineMoves } = slide(line);
    totalScore += score;

    // Check if line changed
    for (let j = 0; j < 4; j++) {
      if (line[j] !== result[j]) moved = true;
    }

    // Write back and record movements
    for (let j = 0; j < 4; j++) {
      let r: number, c: number;
      if (direction === "left") {
        r = i; c = j;
      } else if (direction === "right") {
        r = i; c = 3 - j;
      } else if (direction === "up") {
        r = j; c = i;
      } else {
        r = 3 - j; c = i;
      }
      newGrid[r][c] = result[j];
    }

    // Record merges
    for (const mi of mergeIndices) {
      let r: number, c: number;
      if (direction === "left") { r = i; c = mi; }
      else if (direction === "right") { r = i; c = 3 - mi; }
      else if (direction === "up") { r = mi; c = i; }
      else { r = 3 - mi; c = i; }
      merges.push([r, c]);
    }

    // Record movements
    for (const lm of lineMoves) {
      let fromR: number, fromC: number, toR: number, toC: number;
      if (direction === "left") {
        fromR = i; fromC = lm.from; toR = i; toC = lm.to;
      } else if (direction === "right") {
        fromR = i; fromC = 3 - lm.from; toR = i; toC = 3 - lm.to;
      } else if (direction === "up") {
        fromR = lm.from; fromC = i; toR = lm.to; toC = i;
      } else {
        fromR = 3 - lm.from; fromC = i; toR = 3 - lm.to; toC = i;
      }
      const val = grid[fromR][fromC];
      if (val !== null) {
        movements.push({ fromR, fromC, toR, toC, value: val });
      }
    }
  }

  return { grid: newGrid, score: totalScore, moved, merges, movements };
}

function canMove(grid: Grid): boolean {
  // Check for empty cells
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === null) return true;
    }
  }
  // Check for adjacent equal tiles
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = grid[r][c];
      if (c < 3 && grid[r][c + 1] === val) return true;
      if (r < 3 && grid[r + 1][c] === val) return true;
    }
  }
  return false;
}

function hasWon(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 2048) return true;
    }
  }
  return false;
}

// Component
export default function Home() {
  const [grid, setGrid] = useState<Grid>(createEmptyGrid);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    const saved = localStorage.getItem("2048-best");
    return saved ? parseInt(saved, 10) : 0;
  });
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [scoreAdd, setScoreAdd] = useState<{ value: number; key: number } | null>(null);
  const scoreAddKey = useRef(0);
  const animating = useRef(false);

  // Touch handling
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const initGame = useCallback(() => {
    const newGrid = createEmptyGrid();
    addRandomTile(newGrid);
    addRandomTile(newGrid);

    const initialTiles: Tile[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (newGrid[r][c] !== null) {
          initialTiles.push({
            id: nextTileId(),
            value: newGrid[r][c]!,
            row: r,
            col: c,
            isNew: true,
            isMerged: false,
          });
        }
      }
    }

    setGrid(newGrid);
    setTiles(initialTiles);
    setScore(0);
    setGameOver(false);
    setGameWon(false);
    setKeepPlaying(false);
    setScoreAdd(null);
  }, []);

  useEffect(() => {
    initGame();
  }, [initGame]);

  const handleMove = useCallback(
    (direction: "up" | "down" | "left" | "right") => {
      if (animating.current) return;
      if (gameOver || (gameWon && !keepPlaying)) return;

      const result = moveGrid(grid, direction);
      if (!result.moved) return;

      animating.current = true;

      // Update tiles with movement info
      const newTiles: Tile[] = [];
      const mergeSet = new Set(result.merges.map(([r, c]) => `${r},${c}`));

      // Create tiles from the new grid state
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (result.grid[r][c] !== null) {
            const isMerged = mergeSet.has(`${r},${c}`);
            // Find where this tile came from
            const movement = result.movements.find(
              (m) => m.toR === r && m.toC === c
            );
            newTiles.push({
              id: nextTileId(),
              value: result.grid[r][c]!,
              row: r,
              col: c,
              isNew: false,
              isMerged,
              prevRow: movement ? movement.fromR : r,
              prevCol: movement ? movement.fromC : c,
            });
          }
        }
      }

      setTiles(newTiles);
      setGrid(result.grid);

      // Update score
      if (result.score > 0) {
        const newScore = score + result.score;
        setScore(newScore);
        scoreAddKey.current++;
        setScoreAdd({ value: result.score, key: scoreAddKey.current });
        if (newScore > bestScore) {
          setBestScore(newScore);
          localStorage.setItem("2048-best", String(newScore));
        }
      }

      // Add new tile after animation
      setTimeout(() => {
        const gridCopy = cloneGrid(result.grid);
        const newTileInfo = addRandomTile(gridCopy);

        if (newTileInfo) {
          const [nr, nc, nv] = newTileInfo;
          setTiles((prev) => [
            ...prev.map((t) => ({ ...t, isNew: false, isMerged: false, prevRow: undefined, prevCol: undefined })),
            {
              id: nextTileId(),
              value: nv,
              row: nr,
              col: nc,
              isNew: true,
              isMerged: false,
            },
          ]);
          setGrid(gridCopy);

          // Check game state
          if (!keepPlaying && hasWon(gridCopy)) {
            setGameWon(true);
          } else if (!canMove(gridCopy)) {
            setGameOver(true);
          }
        }

        animating.current = false;
      }, 150);
    },
    [grid, score, bestScore, gameOver, gameWon, keepPlaying]
  );

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const dirMap: Record<string, "up" | "down" | "left" | "right"> = {
          ArrowUp: "up",
          ArrowDown: "down",
          ArrowLeft: "left",
          ArrowRight: "right",
        };
        handleMove(dirMap[e.key]);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleMove]);

  // Touch controls
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStart.current.x;
    const dy = touch.clientY - touchStart.current.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) < 30) return; // Too short

    if (absDx > absDy) {
      handleMove(dx > 0 ? "right" : "left");
    } else {
      handleMove(dy > 0 ? "down" : "up");
    }
    touchStart.current = null;
  };

  // Cell size calculations (matching original: 500px board, 15px padding, 15px gaps)
  const BOARD_SIZE = 500;
  const PADDING = 15;
  const GAP = 15;
  const CELL_SIZE = (BOARD_SIZE - PADDING * 2 - GAP * 3) / 4; // ~106.25px
  const TILE_SIZE = 107;

  function getTileTransform(row: number, col: number): string {
    const x = PADDING + col * (CELL_SIZE + GAP);
    const y = PADDING + row * (CELL_SIZE + GAP);
    return `translate(${x}px, ${y}px)`;
  }

  return (
    <div
      style={{
        margin: 0,
        padding: 0,
        background: "#faf8ef",
        color: "#776e65",
        fontFamily: '"Clear Sans", "Helvetica Neue", Arial, sans-serif',
        fontSize: "18px",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        paddingTop: "40px",
        paddingBottom: "40px",
      }}
    >
      {/* Header */}
      <div style={{ width: BOARD_SIZE, marginBottom: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <h1
            style={{
              fontSize: "80px",
              fontWeight: "bold",
              margin: 0,
              lineHeight: "80px",
              color: "#776e65",
            }}
          >
            2048
          </h1>
          <div style={{ display: "flex", gap: "5px" }}>
            {/* Score */}
            <div
              style={{
                position: "relative",
                background: "#bbada0",
                padding: "15px 25px",
                borderRadius: "3px",
                color: "white",
                fontWeight: "bold",
                fontSize: "25px",
                textAlign: "center",
                minWidth: "60px",
                height: "25px",
                lineHeight: "25px",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  width: "100%",
                  top: "5px",
                  left: 0,
                  textTransform: "uppercase",
                  fontSize: "13px",
                  lineHeight: "13px",
                  color: "#eee4da",
                }}
              >
                SCORE
              </div>
              <div style={{ marginTop: "10px" }}>{score}</div>
              {scoreAdd && (
                <div
                  key={scoreAdd.key}
                  style={{
                    position: "absolute",
                    right: "30px",
                    top: "25px",
                    color: "rgba(119,110,101,0.9)",
                    fontSize: "25px",
                    fontWeight: "bold",
                    animation: "moveUp 600ms ease-in forwards",
                  }}
                >
                  +{scoreAdd.value}
                </div>
              )}
            </div>
            {/* Best */}
            <div
              style={{
                position: "relative",
                background: "#bbada0",
                padding: "15px 25px",
                borderRadius: "3px",
                color: "white",
                fontWeight: "bold",
                fontSize: "25px",
                textAlign: "center",
                minWidth: "60px",
                height: "25px",
                lineHeight: "25px",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  width: "100%",
                  top: "5px",
                  left: 0,
                  textTransform: "uppercase",
                  fontSize: "13px",
                  lineHeight: "13px",
                  color: "#eee4da",
                }}
              >
                BEST
              </div>
              <div style={{ marginTop: "10px" }}>{bestScore}</div>
            </div>
          </div>
        </div>

        {/* Subtitle + New Game */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px" }}>
          <p style={{ margin: 0, lineHeight: "1.65" }}>
            Join the numbers and get to the <strong>2048 tile!</strong>
          </p>
          <button
            onClick={initGame}
            style={{
              background: "#8f7a66",
              borderRadius: "3px",
              padding: "0 20px",
              color: "#f9f6f2",
              border: "none",
              height: "40px",
              lineHeight: "42px",
              fontWeight: "bold",
              fontSize: "18px",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            New Game
          </button>
        </div>
      </div>

      {/* Game Board */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          position: "relative",
          width: BOARD_SIZE,
          height: BOARD_SIZE,
          background: "#bbada0",
          borderRadius: "6px",
          padding: 0,
          boxSizing: "border-box",
          touchAction: "none",
          userSelect: "none",
        }}
      >
        {/* Grid cells (background) */}
        {Array.from({ length: 4 }).map((_, r) =>
          Array.from({ length: 4 }).map((_, c) => (
            <div
              key={`cell-${r}-${c}`}
              style={{
                position: "absolute",
                width: CELL_SIZE,
                height: CELL_SIZE,
                borderRadius: "3px",
                background: "rgba(238,228,218,0.35)",
                top: PADDING + r * (CELL_SIZE + GAP),
                left: PADDING + c * (CELL_SIZE + GAP),
              }}
            />
          ))
        )}

        {/* Tiles */}
        {tiles.map((tile) => {
          const style = getTileStyle(tile.value);
          const fontSize = getTileFontSize(tile.value);
          const glow = getTileGlow(tile.value);

          let animClass = "";
          if (tile.isNew) animClass = "tile-new";
          else if (tile.isMerged) animClass = "tile-merged";

          // Calculate position
          const transform = getTileTransform(tile.row, tile.col);

          // For sliding animation, start at previous position
          const startTransform =
            tile.prevRow !== undefined && tile.prevCol !== undefined
              ? getTileTransform(tile.prevRow, tile.prevCol)
              : transform;

          return (
            <div
              key={tile.id}
              className={animClass}
              style={{
                position: "absolute",
                width: TILE_SIZE,
                height: TILE_SIZE,
                transform,
                transition: tile.prevRow !== undefined ? "transform 100ms ease-in-out" : "none",
                zIndex: tile.isMerged ? 20 : 10,
              }}
            >
              <div
                className={animClass ? `${animClass}-inner` : ""}
                style={{
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                  lineHeight: `${TILE_SIZE}px`,
                  borderRadius: "3px",
                  background: style.bg,
                  color: style.text,
                  textAlign: "center",
                  fontWeight: "bold",
                  fontSize,
                  boxShadow: glow,
                }}
              >
                {tile.value}
              </div>
            </div>
          );
        })}

        {/* Game Over Overlay */}
        {gameOver && (
          <div
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              background: "rgba(238,228,218,0.5)",
              zIndex: 100,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "6px",
              animation: "fadeIn 800ms ease 200ms both",
            }}
          >
            <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: "#776e65" }}>
              Game over!
            </p>
            <button
              onClick={initGame}
              style={{
                marginTop: "30px",
                background: "#8f7a66",
                borderRadius: "3px",
                padding: "0 20px",
                color: "#f9f6f2",
                border: "none",
                height: "40px",
                lineHeight: "42px",
                fontWeight: "bold",
                fontSize: "18px",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Try again
            </button>
          </div>
        )}

        {/* Win Overlay */}
        {gameWon && !keepPlaying && (
          <div
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              background: "rgba(237,194,46,0.5)",
              zIndex: 100,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "6px",
              animation: "fadeIn 800ms ease 200ms both",
            }}
          >
            <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: "#f9f6f2" }}>
              You win!
            </p>
            <div style={{ marginTop: "30px", display: "flex", gap: "9px" }}>
              <button
                onClick={() => setKeepPlaying(true)}
                style={{
                  background: "#8f7a66",
                  borderRadius: "3px",
                  padding: "0 20px",
                  color: "#f9f6f2",
                  border: "none",
                  height: "40px",
                  lineHeight: "42px",
                  fontWeight: "bold",
                  fontSize: "18px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Keep going
              </button>
              <button
                onClick={initGame}
                style={{
                  background: "#8f7a66",
                  borderRadius: "3px",
                  padding: "0 20px",
                  color: "#f9f6f2",
                  border: "none",
                  height: "40px",
                  lineHeight: "42px",
                  fontWeight: "bold",
                  fontSize: "18px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Try again
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Instructions */}
      <p style={{ marginTop: "20px", color: "#776e65", textAlign: "center", maxWidth: BOARD_SIZE }}>
        <strong>HOW TO PLAY:</strong> Use your <strong>arrow keys</strong> to move the tiles.
        When two tiles with the same number touch, they <strong>merge into one!</strong>
      </p>

      {/* CSS Animations */}
      <style>{`
        @keyframes moveUp {
          0% { top: 25px; opacity: 1; }
          100% { top: -50px; opacity: 0; }
        }
        @keyframes fadeIn {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        @keyframes appear {
          0% { opacity: 0; transform: scale(0); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes pop {
          0% { transform: scale(0); }
          50% { transform: scale(1.2); }
          100% { transform: scale(1); }
        }
        .tile-new .tile-new-inner,
        .tile-new > div {
          animation: appear 200ms ease 100ms backwards;
        }
        .tile-merged .tile-merged-inner,
        .tile-merged > div {
          animation: pop 200ms ease 100ms backwards;
        }
      `}</style>
    </div>
  );
}
