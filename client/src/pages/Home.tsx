import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

/**
 * 2048 Game - Faithful clone with physics-based spring animations via framer-motion
 * 
 * Animation approach:
 * - motion.div with layout="position" handles slide transitions via spring physics
 * - layoutId ties tile identity across renders so React/framer animates position changes
 * - Merge: tile arrives at position, then springs to 1.2x and back via scale spring
 * - New tile: springs from scale 0 to 1
 * - No setTimeout phasing — all reactive via framer-motion's layout animations
 */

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

function getTileGlow(value: number): string {
  if (value < 128) return "none";
  const power = Math.log2(value);
  const intensity = (power - 6) / 7.94;
  const glowAlpha = Math.min(intensity * 0.55556, 0.55556);
  const insetAlpha = Math.min(intensity * 0.33333, 0.33333);
  return `0 0 30px 10px rgba(243,215,116,${glowAlpha.toFixed(4)}), inset 0 0 0 1px rgba(255,255,255,${insetAlpha.toFixed(4)})`;
}

// Types
interface TileData {
  id: number;
  value: number;
  row: number;
  col: number;
  isNew: boolean;
  isMerged: boolean;
}

type Grid = (number | null)[][];

let nextId = 0;
function genId() { return ++nextId; }

function createEmptyGrid(): Grid {
  return Array.from({ length: 4 }, () => Array(4).fill(null));
}

function getEmptyCells(grid: Grid): [number, number][] {
  const cells: [number, number][] = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      if (grid[r][c] === null) cells.push([r, c]);
  return cells;
}

function canMove(grid: Grid): boolean {
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === null) return true;
      const v = grid[r][c];
      if (c < 3 && grid[r][c + 1] === v) return true;
      if (r < 3 && grid[r + 1][c] === v) return true;
    }
  return false;
}

function hasWon(grid: Grid): boolean {
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      if (grid[r][c] === 2048) return true;
  return false;
}

// Tile identity grid for tracking which tile is where
interface TileRef {
  id: number;
  value: number;
}

type TileGrid = (TileRef | null)[][];

function emptyTileGrid(): TileGrid {
  return Array.from({ length: 4 }, () => Array(4).fill(null));
}

interface MoveOutput {
  tileGrid: TileGrid;
  numGrid: Grid;
  score: number;
  moved: boolean;
  mergedTileIds: Set<number>;
}

function moveTileGrid(tileGrid: TileGrid, direction: "up" | "down" | "left" | "right"): MoveOutput {
  const newTileGrid = emptyTileGrid();
  const numGrid = createEmptyGrid();
  let score = 0;
  let moved = false;
  const mergedTileIds = new Set<number>();

  for (let i = 0; i < 4; i++) {
    let line: (TileRef | null)[] = [];
    if (direction === "left") {
      line = [tileGrid[i][0], tileGrid[i][1], tileGrid[i][2], tileGrid[i][3]];
    } else if (direction === "right") {
      line = [tileGrid[i][3], tileGrid[i][2], tileGrid[i][1], tileGrid[i][0]];
    } else if (direction === "up") {
      line = [tileGrid[0][i], tileGrid[1][i], tileGrid[2][i], tileGrid[3][i]];
    } else {
      line = [tileGrid[3][i], tileGrid[2][i], tileGrid[1][i], tileGrid[0][i]];
    }

    const filtered = line.filter((t) => t !== null) as TileRef[];
    const result: TileRef[] = [];

    let j = 0;
    while (j < filtered.length) {
      if (j + 1 < filtered.length && filtered[j].value === filtered[j + 1].value) {
        const mergedValue = filtered[j].value * 2;
        // NEW id so framer-motion mounts it fresh with pop animation
        const mergedTile: TileRef = { id: genId(), value: mergedValue };
        result.push(mergedTile);
        mergedTileIds.add(mergedTile.id);
        score += mergedValue;
        j += 2;
      } else {
        result.push(filtered[j]);
        j += 1;
      }
    }

    while (result.length < 4) result.push(null as any);

    // Check if moved
    for (let k = 0; k < 4; k++) {
      const orig = line[k];
      const res = result[k];
      if ((orig === null) !== (res === null)) { moved = true; }
      else if (orig && res && (orig.id !== res.id || orig.value !== res.value)) { moved = true; }
    }

    // Write back
    for (let k = 0; k < 4; k++) {
      let r: number, c: number;
      if (direction === "left") { r = i; c = k; }
      else if (direction === "right") { r = i; c = 3 - k; }
      else if (direction === "up") { r = k; c = i; }
      else { r = 3 - k; c = i; }
      newTileGrid[r][c] = result[k] || null;
      numGrid[r][c] = result[k] ? result[k].value : null;
    }
  }

  return { tileGrid: newTileGrid, numGrid, score, moved, mergedTileIds };
}

// Board dimensions
const BOARD_SIZE = 500;
const PADDING = 15;
const GAP = 15;
const CELL_SIZE = (BOARD_SIZE - PADDING * 2 - GAP * 3) / 4;
const TILE_SIZE = 107;

function tilePos(row: number, col: number): { x: number; y: number } {
  return {
    x: PADDING + col * (CELL_SIZE + GAP),
    y: PADDING + row * (CELL_SIZE + GAP),
  };
}

// Spring configs
const slideSpring = { type: "spring" as const, stiffness: 800, damping: 50, mass: 0.8 };
const popSpring = { type: "spring" as const, stiffness: 400, damping: 10, mass: 0.5 };
const appearSpring = { type: "spring" as const, stiffness: 500, damping: 20, mass: 0.5 };

export default function Home() {
  const [tiles, setTiles] = useState<TileData[]>([]);
  const [numGrid, setNumGrid] = useState<Grid>(createEmptyGrid);
  const tileGridRef = useRef<TileGrid>(emptyTileGrid());
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    const s = localStorage.getItem("2048-best");
    return s ? parseInt(s, 10) : 0;
  });
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [scoreAdd, setScoreAdd] = useState<{ value: number; key: number } | null>(null);
  const scoreKey = useRef(0);
  const moving = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function buildTileList(tg: TileGrid, mergedIds: Set<number>, newIds: Set<number>): TileData[] {
    const list: TileData[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const ref = tg[r][c];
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

  const initGame = useCallback(() => {
    const tg = emptyTileGrid();
    const ng = createEmptyGrid();
    const newIds = new Set<number>();

    for (let n = 0; n < 2; n++) {
      const empty = getEmptyCells(ng);
      if (empty.length === 0) break;
      const [r, c] = empty[Math.floor(Math.random() * empty.length)];
      const val = Math.random() < 0.9 ? 2 : 4;
      ng[r][c] = val;
      const id = genId();
      tg[r][c] = { id, value: val };
      newIds.add(id);
    }

    tileGridRef.current = tg;
    setNumGrid(ng);
    setScore(0);
    setGameOver(false);
    setGameWon(false);
    setKeepPlaying(false);
    setScoreAdd(null);
    setTiles(buildTileList(tg, new Set(), newIds));
  }, []);

  useEffect(() => { initGame(); }, [initGame]);

  const handleMove = useCallback((direction: "up" | "down" | "left" | "right") => {
    if (moving.current) return;
    if (gameOver || (gameWon && !keepPlaying)) return;

    const result = moveTileGrid(tileGridRef.current, direction);
    if (!result.moved) return;

    moving.current = true;
    tileGridRef.current = result.tileGrid;
    setNumGrid(result.numGrid);

    // Immediately update tile positions — framer-motion handles the spring animation
    // No new tile yet, just slide existing ones
    setTiles(buildTileList(result.tileGrid, result.mergedTileIds, new Set()));

    // Update score
    if (result.score > 0) {
      setScore((prev) => {
        const newScore = prev + result.score;
        if (newScore > bestScore) {
          setBestScore(newScore);
          localStorage.setItem("2048-best", String(newScore));
        }
        return newScore;
      });
      scoreKey.current++;
      setScoreAdd({ value: result.score, key: scoreKey.current });
    }

    // Spawn new tile after a brief moment (let the slide spring start)
    // Using requestAnimationFrame + small delay so the spring is already in motion
    requestAnimationFrame(() => {
      setTimeout(() => {
        const empty = getEmptyCells(result.numGrid);
        if (empty.length > 0) {
          const [nr, nc] = empty[Math.floor(Math.random() * empty.length)];
          const nv = Math.random() < 0.9 ? 2 : 4;
          result.numGrid[nr][nc] = nv;
          const newId = genId();
          result.tileGrid[nr][nc] = { id: newId, value: nv };
          tileGridRef.current = result.tileGrid;
          setNumGrid([...result.numGrid.map(r => [...r])]);

          const newIds = new Set<number>([newId]);
          setTiles(buildTileList(result.tileGrid, result.mergedTileIds, newIds));

          if (!keepPlaying && hasWon(result.numGrid)) {
            setGameWon(true);
          } else if (!canMove(result.numGrid)) {
            setGameOver(true);
          }
        }
        moving.current = false;
      }, 80); // minimal delay — just enough for the slide spring to begin
    });
  }, [numGrid, gameOver, gameWon, keepPlaying, bestScore]);

  // Keyboard
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const map: Record<string, "up" | "down" | "left" | "right"> = {
        ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
      };
      if (map[e.key]) {
        e.preventDefault();
        handleMove(map[e.key]);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleMove]);

  // Touch
  const onTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const dx = e.changedTouches[0].clientX - touchStart.current.x;
    const dy = e.changedTouches[0].clientY - touchStart.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      handleMove(dx > 0 ? "right" : "left");
    } else {
      handleMove(dy > 0 ? "down" : "up");
    }
    touchStart.current = null;
  };

  // Responsive scaling: fit both width and height of viewport, no scroll ever
  const [scaleFactor, setScaleFactor] = useState(1);
  const contentRef = useRef<HTMLDivElement>(null);
  const CONTENT_WIDTH = BOARD_SIZE + 40;
  const CONTENT_HEIGHT = 740; // approximate total content height (header + board + instructions + padding)

  useEffect(() => {
    function computeScale() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scaleX = vw < CONTENT_WIDTH ? (vw - 16) / BOARD_SIZE : 1;
      const scaleY = vh < CONTENT_HEIGHT ? vh / CONTENT_HEIGHT : 1;
      setScaleFactor(Math.min(scaleX, scaleY, 1));
    }
    computeScale();
    window.addEventListener("resize", computeScale);
    return () => window.removeEventListener("resize", computeScale);
  }, []);

  return (
    <div style={{
      margin: 0, padding: 0, background: "#faf8ef", color: "#776e65",
      fontFamily: '"Clear Sans", "Helvetica Neue", Arial, sans-serif',
      fontSize: "18px", height: "100vh", width: "100vw",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      overflow: "hidden", position: "fixed", top: 0, left: 0,
    }}>
    <div ref={contentRef} style={{
      transform: `scale(${scaleFactor})`,
      transformOrigin: "center center",
      display: "flex", flexDirection: "column", alignItems: "center",
    }}>
      {/* Header */}
      <div style={{ width: BOARD_SIZE, marginBottom: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <h1 style={{ fontSize: "80px", fontWeight: "bold", margin: 0, lineHeight: "80px", color: "#776e65" }}>
            2048
          </h1>
          <div style={{ display: "flex", gap: "5px" }}>
            <ScoreBox label="SCORE" value={score} addition={scoreAdd} />
            <ScoreBox label="BEST" value={bestScore} addition={null} />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px" }}>
          <p style={{ margin: 0, lineHeight: "1.65" }}>
            Join the numbers and get to the <strong>2048 tile!</strong>
          </p>
          <button onClick={initGame} style={buttonStyle}>New Game</button>
        </div>
      </div>

      {/* Game Board */}
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{
          position: "relative", width: BOARD_SIZE, height: BOARD_SIZE,
          background: "#bbada0", borderRadius: "6px",
          touchAction: "none", userSelect: "none",
        }}
      >
        {/* Background grid cells */}
        {Array.from({ length: 16 }).map((_, idx) => {
          const r = Math.floor(idx / 4);
          const c = idx % 4;
          const pos = tilePos(r, c);
          return (
            <div key={`cell-${idx}`} style={{
              position: "absolute", width: CELL_SIZE, height: CELL_SIZE,
              borderRadius: "3px", background: "rgba(238,228,218,0.35)",
              top: pos.y, left: pos.x,
            }} />
          );
        })}

        {/* Animated tiles */}
        <AnimatePresence>
          {tiles.map((tile) => {
            const colors = getTileStyle(tile.value);
            const pos = tilePos(tile.row, tile.col);
            const fontSize = getTileFontSize(tile.value);
            const glow = getTileGlow(tile.value);

            return (
              <motion.div
                key={tile.id}
                initial={
                  tile.isNew
                    ? { scale: 0, x: pos.x, y: pos.y }
                    : tile.isMerged
                    ? { scale: 0, x: pos.x, y: pos.y }
                    : false
                }
                animate={{
                  x: pos.x,
                  y: pos.y,
                  scale: 1,
                }}
                transition={
                  tile.isNew
                    ? { scale: appearSpring, x: slideSpring, y: slideSpring }
                    : tile.isMerged
                    ? { scale: popSpring, x: slideSpring, y: slideSpring }
                    : { x: slideSpring, y: slideSpring }
                }
                style={{
                  position: "absolute",
                  width: TILE_SIZE, height: TILE_SIZE,
                  zIndex: tile.isMerged ? 20 : 10,
                }}
              >
                <div
                  style={{
                    width: "100%", height: "100%",
                    borderRadius: "3px", display: "flex",
                    alignItems: "center", justifyContent: "center",
                    background: colors.bg, color: colors.text,
                    fontWeight: "bold", fontSize,
                    boxShadow: glow,
                  }}
                >
                  {tile.value}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Game Over */}
        {gameOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            style={overlayBase("rgba(238,228,218,0.73)")}
          >
            <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: "#776e65" }}>Game over!</p>
            <button onClick={initGame} style={{ ...buttonStyle, marginTop: "30px" }}>Try again</button>
          </motion.div>
        )}

        {/* Win */}
        {gameWon && !keepPlaying && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            style={overlayBase("rgba(237,194,46,0.5)")}
          >
            <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: "#f9f6f2" }}>You win!</p>
            <div style={{ marginTop: "30px", display: "flex", gap: "9px" }}>
              <button onClick={() => setKeepPlaying(true)} style={buttonStyle}>Keep going</button>
              <button onClick={initGame} style={buttonStyle}>Try again</button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Instructions */}
      <p style={{ marginTop: "20px", color: "#776e65", textAlign: "center", maxWidth: BOARD_SIZE }}>
        <strong>HOW TO PLAY:</strong> Use your <strong>arrow keys</strong> or <strong>swipe</strong> to move the tiles.
        When two tiles with the same number touch, they <strong>merge into one!</strong>
      </p>
    </div>{/* end scaling wrapper */}

      {/* Score animation CSS */}
      <style>{`
        @keyframes score-move-up {
          0% { transform: translateY(0); opacity: 1; }
          100% { transform: translateY(-30px); opacity: 0; }
        }
        .score-addition-anim {
          animation: score-move-up 600ms ease-in forwards;
        }
      `}</style>
    </div>
  );
}

// Score box component
function ScoreBox({ label, value, addition }: { label: string; value: number; addition: { value: number; key: number } | null }) {
  return (
    <div style={{
      position: "relative", background: "#bbada0", borderRadius: "3px",
      padding: "10px 20px", minWidth: "65px", textAlign: "center",
    }}>
      <div style={{
        fontSize: "13px", fontWeight: "bold", letterSpacing: "0.5px",
        color: "#eee4da", textTransform: "uppercase", lineHeight: "1",
      }}>
        {label}
      </div>
      <div style={{
        fontSize: "25px", fontWeight: "bold", color: "white",
        lineHeight: "1.2", marginTop: "4px",
      }}>
        {value}
      </div>
      {addition && (
        <div
          key={addition.key}
          className="score-addition-anim"
          style={{
            position: "absolute", top: "50%", right: "10px",
            fontSize: "18px", fontWeight: "bold",
            color: "rgba(119,110,101,0.9)",
          }}
        >
          +{addition.value}
        </div>
      )}
    </div>
  );
}

const buttonStyle: React.CSSProperties = {
  background: "#8f7a66", borderRadius: "3px", padding: "0 20px",
  color: "#f9f6f2", border: "none", height: "40px", lineHeight: "42px",
  fontWeight: "bold", fontSize: "18px", cursor: "pointer",
  fontFamily: "inherit",
};

function overlayBase(bg: string): React.CSSProperties {
  return {
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
    background: bg, zIndex: 100, display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", borderRadius: "6px",
  };
}
