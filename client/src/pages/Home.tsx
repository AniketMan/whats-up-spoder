import { useEffect, useRef, useCallback, useState } from "react";

// ─── Audio Engine ────────────────────────────────────────────────────────────

class AudioEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  playAttach() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.1);
  }

  playRelease() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(1400, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);
  }

  playDeath() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(400, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  }

  playWhoosh(speed: number) {
    const ctx = this.getCtx();
    // White noise burst proportional to speed
    const bufferSize = ctx.sampleRate * 0.05;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 2000 + speed * 2;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(Math.min(speed / 2000, 0.08), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 0.05);
  }
}

const audio = new AudioEngine();

/**
 * Midnight Momentum — Physics-based swing game
 * 
 * Design: Geometric minimalism meets kinetic art
 * Physics: Constraint-based pendulum (Jamie Fristrom / Spider-Man 2 approach)
 * Input: Click/tap to attach, release to detach
 * Scoring: Distance traveled
 */

// ─── Constants ───────────────────────────────────────────────────────────────

const GRAVITY = 1800; // px/s^2
const MAX_ROPE_LENGTH = 300;
const MIN_ROPE_LENGTH = 80;
const PLAYER_RADIUS = 8;
const TRAIL_LENGTH = 40;
const BUILDING_SCROLL_SPEED = 1; // multiplier relative to player speed
const ATTACH_POINT_SPACING = 200; // horizontal spacing between grapple points
const ATTACH_POINT_Y_MIN = 60;
const ATTACH_POINT_Y_MAX = 200;
const INITIAL_VELOCITY_X = 200;

// Colors from design system
const COLORS = {
  bg: "#0a0e27",
  bgGradient: "#1a0533",
  player: "#ffffff",
  trail: "#00e5ff",
  rope: "rgba(0, 229, 255, 0.6)",
  ropeGlow: "rgba(0, 229, 255, 0.3)",
  building: "#151a2e",
  buildingEdge: "#2a3a5c",
  window: "#f5a623",
  score: "#ffffff",
  gameOver: "#ffffff",
  particle: "#00e5ff",
};

// ─── Types ───────────────────────────────────────────────────────────────────

interface Vec2 {
  x: number;
  y: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface Building {
  x: number;
  width: number;
  height: number;
  windows: { rx: number; ry: number }[]; // relative positions
  layer: number; // 0=far, 1=mid, 2=near
}

interface AttachPoint {
  x: number; // world x
  y: number; // screen y (fixed)
}

interface GameState {
  player: Vec2;
  velocity: Vec2;
  attached: boolean;
  tetherPoint: Vec2 | null;
  ropeLength: number;
  trail: TrailPoint[];
  particles: Particle[];
  score: number;
  bestScore: number;
  gameOver: boolean;
  started: boolean;
  cameraX: number;
  attachPoints: AttachPoint[];
  buildings: Building[];
  speed: number;
}

// ─── Utility Functions ───────────────────────────────────────────────────────

function vecLength(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

function vecNormalize(v: Vec2): Vec2 {
  const len = vecLength(v);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

function vecSub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Seeded random for deterministic building generation
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

// ─── Game Component ──────────────────────────────────────────────────────────

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameStateRef = useRef<GameState | null>(null);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const mouseDownRef = useRef<boolean>(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [started, setStarted] = useState(false);

  // Load best score from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("swing-best");
    if (saved) setBestScore(parseInt(saved, 10));
  }, []);

  // Generate buildings for a given x range
  const generateBuildings = useCallback((startX: number, endX: number, existing: Building[]): Building[] => {
    const rand = seededRandom(Math.floor(startX / 100));
    const buildings = [...existing];
    let x = startX;

    while (x < endX) {
      const width = 40 + rand() * 80;
      const layer = Math.floor(rand() * 3);
      const heightMultiplier = layer === 0 ? 0.3 : layer === 1 ? 0.6 : 1;
      const height = (100 + rand() * 300) * heightMultiplier;
      const windowCount = Math.floor((width * height) / 3000);
      const windows: { rx: number; ry: number }[] = [];
      for (let i = 0; i < windowCount; i++) {
        windows.push({ rx: rand(), ry: rand() });
      }
      buildings.push({ x, width, height, windows, layer });
      x += width + 10 + rand() * 30;
    }

    return buildings;
  }, []);

  // Generate attach points for a given x range
  const generateAttachPoints = useCallback((startX: number, endX: number, existing: AttachPoint[]): AttachPoint[] => {
    const points = [...existing];
    const rand = seededRandom(Math.floor(startX / ATTACH_POINT_SPACING));
    let x = startX;

    while (x < endX) {
      const y = ATTACH_POINT_Y_MIN + rand() * (ATTACH_POINT_Y_MAX - ATTACH_POINT_Y_MIN);
      points.push({ x, y });
      x += ATTACH_POINT_SPACING * (0.7 + rand() * 0.6);
    }

    return points;
  }, []);

  // Initialize game state
  const initGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const buildings = generateBuildings(-500, canvas.width + 1000, []);
    const attachPoints = generateAttachPoints(100, canvas.width + 2000, []);

    const state: GameState = {
      player: { x: 150, y: canvas.height * 0.4 },
      velocity: { x: INITIAL_VELOCITY_X, y: 0 },
      attached: false,
      tetherPoint: null,
      ropeLength: 0,
      trail: [],
      particles: [],
      score: 0,
      bestScore: parseInt(localStorage.getItem("swing-best") || "0", 10),
      gameOver: false,
      started: false,
      cameraX: 0,
      attachPoints,
      buildings,
      speed: 1,
    };

    gameStateRef.current = state;
    setGameOver(false);
    setScore(0);
    setStarted(false);
  }, [generateBuildings, generateAttachPoints]);

  // Find nearest attach point above player
  const findNearestAttachPoint = useCallback((state: GameState): AttachPoint | null => {
    let nearest: AttachPoint | null = null;
    let nearestDist = Infinity;

    const playerScreenX = state.player.x - state.cameraX;

    for (const point of state.attachPoints) {
      const screenX = point.x - state.cameraX;
      // Only consider points that are above and roughly ahead
      if (screenX < playerScreenX - 50 || screenX > playerScreenX + 350) continue;
      if (point.y > state.player.y) continue; // must be above

      const dx = point.x - state.player.x;
      const dy = point.y - state.player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < nearestDist && dist < MAX_ROPE_LENGTH && dist > MIN_ROPE_LENGTH) {
        nearestDist = dist;
        nearest = point;
      }
    }

    return nearest;
  }, []);

  // Spawn particles at position
  const spawnParticles = useCallback((state: GameState, x: number, y: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 200;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 0.5 + Math.random() * 0.5,
        size: 2 + Math.random() * 4,
      });
    }
  }, []);

  // Physics update
  const update = useCallback((dt: number) => {
    const state = gameStateRef.current;
    if (!state || state.gameOver || !state.started) return;

    // Cap dt to prevent spiral of death
    dt = Math.min(dt, 0.033);

    // Apply gravity
    state.velocity.y += GRAVITY * dt;

    // Apply constraint if attached
    if (state.attached && state.tetherPoint) {
      // Euler integration
      let testX = state.player.x + state.velocity.x * dt;
      let testY = state.player.y + state.velocity.y * dt;

      // Constraint: if distance > ropeLength, snap back
      const dx = testX - state.tetherPoint.x;
      const dy = testY - state.tetherPoint.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > state.ropeLength) {
        // Normalize and constrain
        const nx = dx / dist;
        const ny = dy / dist;
        testX = state.tetherPoint.x + nx * state.ropeLength;
        testY = state.tetherPoint.y + ny * state.ropeLength;

        // Update velocity to be tangent to the constraint circle
        state.velocity.x = (testX - state.player.x) / dt;
        state.velocity.y = (testY - state.player.y) / dt;
      }

      state.player.x = testX;
      state.player.y = testY;
    } else {
      // Free flight
      state.player.x += state.velocity.x * dt;
      state.player.y += state.velocity.y * dt;
    }

    // Update camera to follow player
    const canvas = canvasRef.current;
    if (canvas) {
      state.cameraX = state.player.x - canvas.width * 0.3;
    }

    // Update score (distance in meters)
    state.score = Math.max(state.score, Math.floor(state.player.x / 50));
    setScore(state.score);

    // Speed ramp
    state.speed = 1 + state.score / 500;

    // Update trail
    state.trail.unshift({ x: state.player.x, y: state.player.y, age: 0 });
    if (state.trail.length > TRAIL_LENGTH) state.trail.pop();
    for (const point of state.trail) {
      point.age += dt;
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 400 * dt; // particle gravity
      p.life -= dt / p.maxLife;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }

    // Generate more attach points and buildings as needed
    const furthestPoint = state.attachPoints.length > 0
      ? state.attachPoints[state.attachPoints.length - 1].x
      : 0;
    if (state.player.x + 2000 > furthestPoint) {
      state.attachPoints = generateAttachPoints(furthestPoint, furthestPoint + 2000, state.attachPoints);
    }

    const furthestBuilding = state.buildings.length > 0
      ? state.buildings[state.buildings.length - 1].x
      : 0;
    if (state.cameraX + 3000 > furthestBuilding) {
      state.buildings = generateBuildings(furthestBuilding, furthestBuilding + 2000, state.buildings);
    }

    // Cull old attach points and buildings
    state.attachPoints = state.attachPoints.filter(p => p.x > state.cameraX - 500);
    state.buildings = state.buildings.filter(b => b.x + b.width > state.cameraX - 500);

    // Check death (fell below screen)
    if (canvas && state.player.y > canvas.height + 50) {
      state.gameOver = true;
      setGameOver(true);
      audio.playDeath();
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        setBestScore(state.score);
        localStorage.setItem("swing-best", state.score.toString());
      }
    }

    // Periodic whoosh sound at high speed
    const speed = vecLength(state.velocity);
    if (speed > 600 && Math.random() < 0.05) {
      audio.playWhoosh(speed);
    }
  }, [generateAttachPoints, generateBuildings]);

  // Render
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const state = gameStateRef.current;
    if (!canvas || !ctx || !state) return;

    const w = canvas.width;
    const h = canvas.height;

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, COLORS.bg);
    bgGrad.addColorStop(1, COLORS.bgGradient);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Draw buildings (sorted by layer for depth)
    const sortedBuildings = [...state.buildings].sort((a, b) => a.layer - b.layer);
    for (const building of sortedBuildings) {
      const parallax = building.layer === 0 ? 0.2 : building.layer === 1 ? 0.5 : 0.8;
      const screenX = building.x - state.cameraX * parallax;

      // Skip if off screen
      if (screenX + building.width < -50 || screenX > w + 50) continue;

      const buildingY = h - building.height;
      const alpha = building.layer === 0 ? 0.3 : building.layer === 1 ? 0.6 : 1;

      // Building body
      ctx.globalAlpha = alpha;
      ctx.fillStyle = COLORS.building;
      ctx.fillRect(screenX, buildingY, building.width, building.height);

      // Edge highlight
      ctx.strokeStyle = COLORS.buildingEdge;
      ctx.lineWidth = 1;
      ctx.strokeRect(screenX, buildingY, building.width, building.height);

      // Windows
      for (const win of building.windows) {
        const wx = screenX + win.rx * (building.width - 6) + 3;
        const wy = buildingY + win.ry * (building.height - 10) + 5;
        ctx.fillStyle = COLORS.window;
        ctx.globalAlpha = alpha * (0.4 + Math.random() * 0.1); // slight flicker
        ctx.fillRect(wx, wy, 3, 3);
      }
      ctx.globalAlpha = 1;
    }

    // Draw trail
    for (let i = 1; i < state.trail.length; i++) {
      const point = state.trail[i];
      const prev = state.trail[i - 1];
      const alpha = 1 - i / state.trail.length;
      const screenX = point.x - state.cameraX;
      const prevScreenX = prev.x - state.cameraX;

      ctx.beginPath();
      ctx.moveTo(prevScreenX, prev.y);
      ctx.lineTo(screenX, point.y);
      ctx.strokeStyle = COLORS.trail;
      ctx.globalAlpha = alpha * 0.6;
      ctx.lineWidth = 3 * (1 - i / state.trail.length);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Draw rope
    if (state.attached && state.tetherPoint) {
      const playerScreenX = state.player.x - state.cameraX;
      const tetherScreenX = state.tetherPoint.x - state.cameraX;

      // Rope glow
      ctx.beginPath();
      ctx.moveTo(playerScreenX, state.player.y);
      ctx.lineTo(tetherScreenX, state.tetherPoint.y);
      ctx.strokeStyle = COLORS.ropeGlow;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Rope core
      ctx.beginPath();
      ctx.moveTo(playerScreenX, state.player.y);
      ctx.lineTo(tetherScreenX, state.tetherPoint.y);
      ctx.strokeStyle = COLORS.rope;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tether point indicator
      ctx.beginPath();
      ctx.arc(tetherScreenX, state.tetherPoint.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.trail;
      ctx.fill();
    }

    // Draw player
    const playerScreenX = state.player.x - state.cameraX;
    const speed = vecLength(state.velocity);
    const glowRadius = PLAYER_RADIUS + Math.min(speed / 100, 12);

    // Speed glow
    const glowGrad = ctx.createRadialGradient(
      playerScreenX, state.player.y, PLAYER_RADIUS,
      playerScreenX, state.player.y, glowRadius
    );
    glowGrad.addColorStop(0, "rgba(0, 229, 255, 0.4)");
    glowGrad.addColorStop(1, "rgba(0, 229, 255, 0)");
    ctx.beginPath();
    ctx.arc(playerScreenX, state.player.y, glowRadius, 0, Math.PI * 2);
    ctx.fillStyle = glowGrad;
    ctx.fill();

    // Player core
    ctx.beginPath();
    ctx.arc(playerScreenX, state.player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.player;
    ctx.shadowColor = COLORS.trail;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Draw particles
    for (const p of state.particles) {
      const px = p.x - state.cameraX;
      ctx.beginPath();
      ctx.arc(px, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.particle;
      ctx.globalAlpha = p.life;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // UI: Score
    ctx.font = "bold 24px 'JetBrains Mono', 'Space Mono', monospace";
    ctx.fillStyle = COLORS.score;
    ctx.globalAlpha = 0.9;
    ctx.fillText(`${state.score}m`, 24, 40);
    ctx.globalAlpha = 1;

    // Start screen
    if (!state.started) {
      ctx.fillStyle = "rgba(10, 14, 39, 0.7)";
      ctx.fillRect(0, 0, w, h);

      ctx.font = "bold 48px 'Outfit', 'Syne', sans-serif";
      ctx.fillStyle = COLORS.gameOver;
      ctx.textAlign = "center";
      ctx.fillText("MIDNIGHT", w / 2, h / 2 - 40);
      ctx.fillText("MOMENTUM", w / 2, h / 2 + 10);

      ctx.font = "16px 'JetBrains Mono', monospace";
      ctx.fillStyle = COLORS.trail;
      ctx.fillText("Click to swing. Release to fly.", w / 2, h / 2 + 60);
      ctx.textAlign = "left";
    }

    // Game over screen
    if (state.gameOver) {
      ctx.fillStyle = "rgba(10, 14, 39, 0.8)";
      ctx.fillRect(0, 0, w, h);

      ctx.font = "bold 36px 'Outfit', 'Syne', sans-serif";
      ctx.fillStyle = COLORS.gameOver;
      ctx.textAlign = "center";
      ctx.fillText(`${state.score}m`, w / 2, h / 2 - 20);

      ctx.font = "14px 'JetBrains Mono', monospace";
      ctx.fillStyle = COLORS.trail;
      ctx.fillText(`best: ${state.bestScore}m`, w / 2, h / 2 + 20);

      ctx.font = "18px 'Outfit', sans-serif";
      ctx.fillStyle = COLORS.gameOver;
      ctx.fillText("Again", w / 2, h / 2 + 70);
      ctx.textAlign = "left";
    }
  }, []);

  // Game loop
  const gameLoop = useCallback((timestamp: number) => {
    if (lastTimeRef.current === 0) lastTimeRef.current = timestamp;
    const dt = (timestamp - lastTimeRef.current) / 1000;
    lastTimeRef.current = timestamp;

    update(dt);
    render();

    animFrameRef.current = requestAnimationFrame(gameLoop);
  }, [update, render]);

  // Handle mouse/touch down — attach
  const handlePointerDown = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;

    mouseDownRef.current = true;

    if (state.gameOver) {
      initGame();
      // Start immediately on next click
      setTimeout(() => {
        const s = gameStateRef.current;
        if (s) {
          s.started = true;
          setStarted(true);
        }
      }, 50);
      return;
    }

    if (!state.started) {
      state.started = true;
      setStarted(true);
    }

    // Find nearest attach point and attach
    const attachPoint = findNearestAttachPoint(state);
    if (attachPoint) {
      state.attached = true;
      state.tetherPoint = { x: attachPoint.x, y: attachPoint.y };
      const dx = state.player.x - attachPoint.x;
      const dy = state.player.y - attachPoint.y;
      state.ropeLength = Math.sqrt(dx * dx + dy * dy);

      // Spawn attach particles
      spawnParticles(state, attachPoint.x, attachPoint.y, 5);
      audio.playAttach();
    }
  }, [initGame, findNearestAttachPoint, spawnParticles]);

  // Handle mouse/touch up — detach
  const handlePointerUp = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;

    mouseDownRef.current = false;

    if (state.attached && state.tetherPoint) {
      // Spawn release particles at player position
      spawnParticles(state, state.player.x, state.player.y, 8);

      // Add a small upward boost on release for game feel
      state.velocity.y -= 50;
      audio.playRelease();
    }

    state.attached = false;
    state.tetherPoint = null;
  }, [spawnParticles]);

  // Canvas setup and resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    resize();
    window.addEventListener("resize", resize);

    initGame();
    lastTimeRef.current = 0;
    animFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [initGame, gameLoop]);

  // Input listeners
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        handlePointerDown();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        handlePointerUp();
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [handlePointerDown, handlePointerUp]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        display: "block",
        cursor: "pointer",
        touchAction: "none",
      }}
    />
  );
}
