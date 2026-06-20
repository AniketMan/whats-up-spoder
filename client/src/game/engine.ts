/**
 * Game Engine — 2048
 *
 * Pure computation module. Zero side effects. Zero UI imports.
 * Every function takes input and returns output. No mutation of arguments.
 * State transitions happen at the source of truth (the hook that consumes this).
 */

// === Types ===

export type Direction = "up" | "down" | "left" | "right";

export interface TileRef {
  id: number;
  value: number;
}

export type TileGrid = (TileRef | null)[][];
export type NumGrid = (number | null)[][];

export interface MoveResult {
  tileGrid: TileGrid;
  numGrid: NumGrid;
  scoreGained: number;
  moved: boolean;
  mergedTileIds: Set<number>;
}

export interface SpawnResult {
  tileGrid: TileGrid;
  numGrid: NumGrid;
  spawnedId: number;
}

export interface GameState {
  tileGrid: TileGrid;
  numGrid: NumGrid;
  score: number;
  isOver: boolean;
  isWon: boolean;
}

// === ID Generator ===

let nextId = 0;

export function generateTileId(): number {
  return ++nextId;
}

export function resetIdCounter(): void {
  nextId = 0;
}

// === Grid Factories ===

export function createEmptyNumGrid(): NumGrid {
  return Array.from({ length: 4 }, () => Array(4).fill(null));
}

export function createEmptyTileGrid(): TileGrid {
  return Array.from({ length: 4 }, () => Array(4).fill(null));
}

// === Grid Queries ===

export function findEmptyCells(grid: NumGrid): [number, number][] {
  const cells: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === null) cells.push([r, c]);
    }
  }
  return cells;
}

export function checkCanMove(grid: NumGrid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === null) return true;
      const v = grid[r][c];
      if (c < 3 && grid[r][c + 1] === v) return true;
      if (r < 3 && grid[r + 1][c] === v) return true;
    }
  }
  return false;
}

export function checkHasWon(grid: NumGrid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 2048) return true;
    }
  }
  return false;
}

// === Core Move Logic ===

function extractLine(tileGrid: TileGrid, direction: Direction, lineIndex: number): (TileRef | null)[] {
  switch (direction) {
    case "left":
      return [tileGrid[lineIndex][0], tileGrid[lineIndex][1], tileGrid[lineIndex][2], tileGrid[lineIndex][3]];
    case "right":
      return [tileGrid[lineIndex][3], tileGrid[lineIndex][2], tileGrid[lineIndex][1], tileGrid[lineIndex][0]];
    case "up":
      return [tileGrid[0][lineIndex], tileGrid[1][lineIndex], tileGrid[2][lineIndex], tileGrid[3][lineIndex]];
    case "down":
      return [tileGrid[3][lineIndex], tileGrid[2][lineIndex], tileGrid[1][lineIndex], tileGrid[0][lineIndex]];
  }
}

function writeLineBack(
  newTileGrid: TileGrid,
  numGrid: NumGrid,
  direction: Direction,
  lineIndex: number,
  result: (TileRef | null)[]
): void {
  for (let k = 0; k < 4; k++) {
    let r: number, c: number;
    switch (direction) {
      case "left": r = lineIndex; c = k; break;
      case "right": r = lineIndex; c = 3 - k; break;
      case "up": r = k; c = lineIndex; break;
      case "down": r = 3 - k; c = lineIndex; break;
    }
    newTileGrid[r][c] = result[k];
    numGrid[r][c] = result[k] ? result[k]!.value : null;
  }
}

function collapseLine(line: (TileRef | null)[]): {
  result: (TileRef | null)[];
  scoreGained: number;
  mergedIds: number[];
  moved: boolean;
} {
  const filtered = line.filter((t): t is TileRef => t !== null);
  const result: (TileRef | null)[] = [];
  let scoreGained = 0;
  const mergedIds: number[] = [];

  let j = 0;
  while (j < filtered.length) {
    if (j + 1 < filtered.length && filtered[j].value === filtered[j + 1].value) {
      const mergedValue = filtered[j].value * 2;
      const mergedTile: TileRef = { id: generateTileId(), value: mergedValue };
      result.push(mergedTile);
      mergedIds.push(mergedTile.id);
      scoreGained += mergedValue;
      j += 2;
    } else {
      result.push(filtered[j]);
      j += 1;
    }
  }

  while (result.length < 4) result.push(null);

  // Determine if anything moved
  let moved = false;
  for (let k = 0; k < 4; k++) {
    const orig = line[k];
    const res = result[k];
    if ((orig === null) !== (res === null)) { moved = true; break; }
    if (orig && res && (orig.id !== res.id || orig.value !== res.value)) { moved = true; break; }
  }

  return { result, scoreGained, mergedIds, moved };
}

export function executeMove(tileGrid: TileGrid, direction: Direction): MoveResult {
  const newTileGrid = createEmptyTileGrid();
  const numGrid = createEmptyNumGrid();
  let totalScore = 0;
  let anyMoved = false;
  const mergedTileIds = new Set<number>();

  for (let i = 0; i < 4; i++) {
    const line = extractLine(tileGrid, direction, i);
    const { result, scoreGained, mergedIds, moved } = collapseLine(line);

    writeLineBack(newTileGrid, numGrid, direction, i, result);
    totalScore += scoreGained;
    if (moved) anyMoved = true;
    mergedIds.forEach((id) => mergedTileIds.add(id));
  }

  return {
    tileGrid: newTileGrid,
    numGrid,
    scoreGained: totalScore,
    moved: anyMoved,
    mergedTileIds,
  };
}

// === Tile Spawning ===

export function spawnRandomTile(tileGrid: TileGrid, numGrid: NumGrid): SpawnResult | null {
  const empty = findEmptyCells(numGrid);
  if (empty.length === 0) return null;

  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const value = Math.random() < 0.9 ? 2 : 4;
  const id = generateTileId();

  const newTileGrid = tileGrid.map((row) => [...row]);
  const newNumGrid = numGrid.map((row) => [...row]);

  newTileGrid[r][c] = { id, value };
  newNumGrid[r][c] = value;

  return { tileGrid: newTileGrid, numGrid: newNumGrid, spawnedId: id };
}

// === Game Initialization ===

export function createInitialState(): { tileGrid: TileGrid; numGrid: NumGrid; spawnedIds: number[] } {
  let tileGrid = createEmptyTileGrid();
  let numGrid = createEmptyNumGrid();
  const spawnedIds: number[] = [];

  for (let n = 0; n < 2; n++) {
    const result = spawnRandomTile(tileGrid, numGrid);
    if (result) {
      tileGrid = result.tileGrid;
      numGrid = result.numGrid;
      spawnedIds.push(result.spawnedId);
    }
  }

  return { tileGrid, numGrid, spawnedIds };
}
