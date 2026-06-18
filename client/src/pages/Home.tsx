import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 2048 Game - Faithful clone of Gabriele Cirulli's original
 * 
 * Key animation approach:
 * - Tiles have PERSISTENT IDs that survive across moves
 * - React transitions the transform property as the tile's row/col changes
 * - New tiles spawn with scale(0)->scale(1) animation
 * - Merged tiles get a pop (scale 1->1.2->1) animation
 * - Slide duration: 100ms ease-in-out (from original CSS)
 * - Appear: 200ms ease with 100ms delay
 * - Pop: 200ms ease with 100ms delay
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

// Tile state with persistent identity
interface TileState {
  id: number;
  value: number;
  row: number;
  col: number;
  animClass: "" | "new" | "merged";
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

// The core move logic operates on a "tile map" to preserve identities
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
  mergedIds: Set<number>; // IDs that were consumed in merges (to remove)
  newMergedTiles: TileRef[]; // newly created merged tiles (for pop anim)
}

function moveTileGrid(tileGrid: TileGrid, direction: "up" | "down" | "left" | "right"): MoveOutput {
  const newTileGrid = emptyTileGrid();
  const numGrid = createEmptyGrid();
  let score = 0;
  let moved = false;
  const mergedIds = new Set<number>();
  const newMergedTiles: TileRef[] = [];

  // Process each line
  for (let i = 0; i < 4; i++) {
    // Extract line of TileRefs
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

    // Filter non-null
    const filtered = line.filter((t) => t !== null) as TileRef[];

    // Slide and merge
    const result: TileRef[] = [];
    let j = 0;
    while (j < filtered.length) {
      if (j + 1 < filtered.length && filtered[j].value === filtered[j + 1].value) {
        // Merge: create new tile with combined value, consume both old IDs
        const mergedValue = filtered[j].value * 2;
        const newTile: TileRef = { id: genId(), value: mergedValue };
        result.push(newTile);
        score += mergedValue;
        mergedIds.add(filtered[j].id);
        mergedIds.add(filtered[j + 1].id);
        newMergedTiles.push(newTile);
        j += 2;
      } else {
        result.push(filtered[j]);
        j += 1;
      }
    }

    // Pad with nulls
    while (result.length < 4) result.push(null as any);

    // Check if moved
    for (let k = 0; k < 4; k++) {
      const orig = line[k];
      const res = result[k];
      if ((orig === null) !== (res === null)) { moved = true; break; }
      if (orig && res && orig.id !== res.id) { moved = true; break; }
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

  return { tileGrid: newTileGrid, numGrid, score, moved, mergedIds, newMergedTiles };
}

// Board dimensions (original: 500px, 15px padding, 15px gaps, 4x4)
const BOARD_SIZE = 500;
const PADDING = 15;
const GAP = 15;
const CELL_SIZE = (BOARD_SIZE - PADDING * 2 - GAP * 3) / 4; // ~106.25
const TILE_SIZE = 107;

function tilePos(row: number, col: number): { x: number; y: number } {
  return {
    x: PADDING + col * (CELL_SIZE + GAP),
    y: PADDING + row * (CELL_SIZE + GAP),
  };
}

export default function Home() {
  const [tiles, setTiles] = useState<TileState[]>([]);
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

  // Convert tileGrid to renderable TileState[]
  function tileGridToStates(tg: TileGrid, animOverrides: Map<number, "" | "new" | "merged">): TileState[] {
    const states: TileState[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const ref = tg[r][c];
        if (ref) {
          states.push({
            id: ref.id,
            value: ref.value,
            row: r,
            col: c,
            animClass: animOverrides.get(ref.id) || "",
          });
        }
      }
    }
    return states;
  }

  const initGame = useCallback(() => {
    const tg = emptyTileGrid();
    const ng = createEmptyGrid();

    // Add two random tiles
    for (let n = 0; n < 2; n++) {
      const empty = getEmptyCells(ng);
      if (empty.length === 0) break;
      const [r, c] = empty[Math.floor(Math.random() * empty.length)];
      const val = Math.random() < 0.9 ? 2 : 4;
      ng[r][c] = val;
      tg[r][c] = { id: genId(), value: val };
    }

    tileGridRef.current = tg;
    setNumGrid(ng);
    setScore(0);
    setGameOver(false);
    setGameWon(false);
    setKeepPlaying(false);
    setScoreAdd(null);

    const anims = new Map<number, "" | "new" | "merged">();
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        if (tg[r][c]) anims.set(tg[r][c]!.id, "new");

    setTiles(tileGridToStates(tg, anims));
  }, []);

  useEffect(() => { initGame(); }, [initGame]);

  const handleMove = useCallback((direction: "up" | "down" | "left" | "right") => {
    if (moving.current) return;
    if (gameOver || (gameWon && !keepPlaying)) return;

    const result = moveTileGrid(tileGridRef.current, direction);
    if (!result.moved) return;

    moving.current = true;

    // Phase 1: Slide tiles to new positions (100ms)
    // We keep the old tiles but update their positions to trigger CSS transition
    tileGridRef.current = result.tileGrid;
    setNumGrid(result.numGrid);

    // Build intermediate state: old tiles at new positions + merged tiles hidden initially
    // Actually we need to show the sliding tiles moving, then after 100ms show merges and new tile
    const slideAnims = new Map<number, "" | "new" | "merged">();
    setTiles(tileGridToStates(result.tileGrid, slideAnims));

    // Update score immediately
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

    // Phase 2: After slide completes, add pop animation to merged tiles + spawn new tile
    setTimeout(() => {
      // Add new random tile
      const empty = getEmptyCells(result.numGrid);
      if (empty.length > 0) {
        const [nr, nc] = empty[Math.floor(Math.random() * empty.length)];
        const nv = Math.random() < 0.9 ? 2 : 4;
        result.numGrid[nr][nc] = nv;
        const newTileRef: TileRef = { id: genId(), value: nv };
        result.tileGrid[nr][nc] = newTileRef;
        tileGridRef.current = result.tileGrid;
        setNumGrid([...result.numGrid]);

        // Set animations
        const anims = new Map<number, "" | "new" | "merged">();
        anims.set(newTileRef.id, "new");
        for (const mt of result.newMergedTiles) {
          anims.set(mt.id, "merged");
        }
        setTiles(tileGridToStates(result.tileGrid, anims));

        // Check game state
        if (!keepPlaying && hasWon(result.numGrid)) {
          setGameWon(true);
        } else if (!canMove(result.numGrid)) {
          setGameOver(true);
        }
      }

      moving.current = false;
    }, 170); // after 150ms spring slide completes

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

  return (
    <div style={{
      margin: 0, padding: 0, background: "#faf8ef", color: "#776e65",
      fontFamily: '"Clear Sans", "Helvetica Neue", Arial, sans-serif',
      fontSize: "18px", minHeight: "100vh", display: "flex", flexDirection: "column",
      alignItems: "center", paddingTop: "40px", paddingBottom: "40px",
    }}>
      {/* Header */}
      <div style={{ width: BOARD_SIZE, marginBottom: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <h1 style={{ fontSize: "80px", fontWeight: "bold", margin: 0, lineHeight: "80px", color: "#776e65" }}>
            2048
          </h1>
          <div style={{ display: "flex", gap: "5px" }}>
            {/* Score box */}
            <ScoreBox label="SCORE" value={score} addition={scoreAdd} />
            {/* Best box */}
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
        {tiles.map((tile) => {
          const colors = getTileStyle(tile.value);
          const pos = tilePos(tile.row, tile.col);
          const fontSize = getTileFontSize(tile.value);
          const glow = getTileGlow(tile.value);

          return (
            <div
              key={tile.id}
              style={{
                position: "absolute",
                width: TILE_SIZE, height: TILE_SIZE,
                transform: `translate(${pos.x}px, ${pos.y}px)`,
                transition: "transform 150ms cubic-bezier(0.25, 1.2, 0.5, 1)",
                zIndex: tile.animClass === "merged" ? 20 : 10,
              }}
            >
              <div
                className={tile.animClass === "new" ? "tile-appear" : tile.animClass === "merged" ? "tile-pop" : ""}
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
            </div>
          );
        })}

        {/* Game Over */}
        {gameOver && (
          <div style={overlayStyle("#rgba(238,228,218,0.5)")}>
            <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: "#776e65" }}>Game over!</p>
            <button onClick={initGame} style={{ ...buttonStyle, marginTop: "30px" }}>Try again</button>
          </div>
        )}

        {/* Win */}
        {gameWon && !keepPlaying && (
          <div style={overlayStyle("rgba(237,194,46,0.5)")}>
            <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: "#f9f6f2" }}>You win!</p>
            <div style={{ marginTop: "30px", display: "flex", gap: "9px" }}>
              <button onClick={() => setKeepPlaying(true)} style={buttonStyle}>Keep going</button>
              <button onClick={initGame} style={buttonStyle}>Try again</button>
            </div>
          </div>
        )}
      </div>

      {/* Instructions */}
      <p style={{ marginTop: "20px", color: "#776e65", textAlign: "center", maxWidth: BOARD_SIZE }}>
        <strong>HOW TO PLAY:</strong> Use your <strong>arrow keys</strong> to move the tiles.
        When two tiles with the same number touch, they <strong>merge into one!</strong>
      </p>

      {/* Animations CSS */}
      <style>{`
        @keyframes tile-appear-anim {
          0% { transform: scale(0); opacity: 0; }
          50% { transform: scale(1.1); opacity: 1; }
          70% { transform: scale(0.95); }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes tile-pop-anim {
          0% { transform: scale(1); }
          20% { transform: scale(1.3); }
          40% { transform: scale(0.92); }
          60% { transform: scale(1.08); }
          80% { transform: scale(0.98); }
          100% { transform: scale(1); }
        }
        @keyframes score-move-up {
          0% { transform: translateY(0); opacity: 1; }
          100% { transform: translateY(-30px); opacity: 0; }
        }
        @keyframes overlay-fade {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        .tile-appear {
          animation: tile-appear-anim 300ms cubic-bezier(0.34, 1.56, 0.64, 1) 80ms both;
        }
        .tile-pop {
          animation: tile-pop-anim 400ms cubic-bezier(0.34, 1.56, 0.64, 1) 80ms both;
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
      padding: "10px 20px 10px 20px", minWidth: "65px", textAlign: "center",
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

function overlayStyle(bg: string): React.CSSProperties {
  return {
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
    background: bg, zIndex: 100, display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", borderRadius: "6px",
    animation: "overlay-fade 800ms ease 200ms both",
  };
}
