import { useEffect, useRef, useCallback } from "react";

/**
 * Spider-Man Free-Roam Swing Experience
 * 
 * Art Direction: Steve Ditko angular energy + MCU cinematic polish
 * - Heavy ink outlines, angular architecture, dramatic perspective
 * - Rich color grading, glow effects, depth layers, smooth motion
 * - Spider-Verse DNA: comic roots, cinematic execution
 * 
 * Gameplay: Sandbox — no death, no score, pure swing joy
 * Input: Single tap to attach/release (alternating)
 * Physics: Constraint-based pendulum with momentum preservation
 * 
 * Queued for end: Cool name + PS3 Spider-Man font
 */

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

  webShoot() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(2000, ctx.currentTime + 0.06);
    osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.12);
  }

  webRelease() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.1);
  }

  whoosh(speed: number) {
    const ctx = this.getCtx();
    const bufferSize = Math.floor(ctx.sampleRate * 0.04);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 800 + speed;
    filter.Q.value = 2;
    const gain = ctx.createGain();
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(Math.min(speed / 3000, 0.06), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 0.04);
  }
}

const audio = new AudioEngine();

// ─── Constants ───────────────────────────────────────────────────────────────

const GRAVITY = 1400;
const ROPE_MAX = 350;
const ROPE_MIN = 100;

const COLORS = {
  sky1: "#0d1b3e",
  sky2: "#1a0a2e",
  sky3: "#2d1b69",
  building: "#0a0a1a",
  buildingMid: "#12122a",
  buildingFar: "#1a1a3a",
  outline: "#ffffff",
  outlineGlow: "rgba(255, 255, 255, 0.3)",
  web: "#ffffff",
  webGlow: "rgba(180, 220, 255, 0.6)",
  windowWarm: "#ffaa33",
  windowCool: "#66ccff",
  windowPink: "#ff66aa",
  spidey: "#cc0000",
  spideyDark: "#8b0000",
  spideyBlue: "#1a3a8a",
  spideyBlueDark: "#0a1a4a",
  grappleNode: "#66ccff",
  grappleGlow: "rgba(102, 204, 255, 0.4)",
  trail: "rgba(200, 230, 255, 0.3)",
  halftone: "rgba(255, 255, 255, 0.03)",
  lensFlare: "rgba(255, 200, 100, 0.15)",
};

// ─── Types ───────────────────────────────────────────────────────────────────

interface Vec2 { x: number; y: number; }

interface Building {
  x: number;
  width: number;
  height: number;
  layer: number; // 0=far, 1=mid, 2=near
  style: number; // 0-3 different architectural styles
  windows: { rx: number; ry: number; color: number }[];
  hasWaterTower: boolean;
  hasAntenna: boolean;
}

interface GrapplePoint {
  x: number;
  y: number;
  onBuilding: boolean;
}

interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  color: string;
  size: number;
}

interface GameState {
  player: Vec2;
  velocity: Vec2;
  swinging: boolean;
  anchor: Vec2 | null;
  ropeLen: number;
  trail: TrailPoint[];
  particles: Particle[];
  cameraX: number;
  cameraY: number;
  buildings: Building[];
  grapplePoints: GrapplePoint[];
  tapState: "ready" | "attached"; // alternating tap model
  worldGenX: number;
  time: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function vecLen(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

function seeded(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const rafRef = useRef<number>(0);
  const lastTRef = useRef<number>(0);

  const generateCity = useCallback((startX: number, endX: number, existing: { buildings: Building[]; grapplePoints: GrapplePoint[] }) => {
    const rand = seeded(Math.floor(startX / 50));
    const buildings = [...existing.buildings];
    const grapplePoints = [...existing.grapplePoints];
    let x = startX;

    while (x < endX) {
      const layer = rand() < 0.3 ? 0 : rand() < 0.6 ? 1 : 2;
      const baseWidth = layer === 0 ? 60 + rand() * 40 : layer === 1 ? 80 + rand() * 60 : 100 + rand() * 80;
      const baseHeight = layer === 0 ? 150 + rand() * 100 : layer === 1 ? 250 + rand() * 200 : 350 + rand() * 300;
      const style = Math.floor(rand() * 4);
      const windowCount = Math.floor((baseWidth * baseHeight) / 2000);
      const windows: { rx: number; ry: number; color: number }[] = [];
      for (let i = 0; i < windowCount; i++) {
        windows.push({
          rx: 0.05 + rand() * 0.9,
          ry: 0.05 + rand() * 0.9,
          color: rand() < 0.5 ? 0 : rand() < 0.7 ? 1 : 2,
        });
      }

      const building: Building = {
        x,
        width: baseWidth,
        height: baseHeight,
        layer,
        style,
        windows,
        hasWaterTower: layer === 2 && rand() < 0.3,
        hasAntenna: layer >= 1 && rand() < 0.2,
      };
      buildings.push(building);

      // Add grapple points on building edges and rooftops
      if (layer >= 1) {
        // Rooftop corners
        grapplePoints.push({ x: x + 10, y: baseHeight - 10, onBuilding: true });
        grapplePoints.push({ x: x + baseWidth - 10, y: baseHeight - 10, onBuilding: true });
        // Mid-height ledge
        if (baseHeight > 300) {
          grapplePoints.push({ x: x + baseWidth / 2, y: baseHeight * 0.6, onBuilding: true });
        }
      }
      if (layer === 2) {
        // Extra points for tall buildings
        grapplePoints.push({ x: x + baseWidth / 2, y: baseHeight + 20, onBuilding: true });
      }

      const gap = 20 + rand() * 40;
      x += baseWidth + gap;
    }

    // Add floating grapple points between buildings (sky anchors)
    for (let gx = startX; gx < endX; gx += 120 + Math.random() * 80) {
      const gy = 400 + Math.random() * 300;
      grapplePoints.push({ x: gx, y: gy, onBuilding: false });
    }

    return { buildings, grapplePoints };
  }, []);

  const initState = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const city = generateCity(-500, 3000, { buildings: [], grapplePoints: [] });

    const state: GameState = {
      player: { x: 300, y: canvas.height * 0.4 },
      velocity: { x: 300, y: 0 },
      swinging: false,
      anchor: null,
      ropeLen: 0,
      trail: [],
      particles: [],
      cameraX: 0,
      cameraY: 0,
      buildings: city.buildings,
      grapplePoints: city.grapplePoints,
      tapState: "ready",
      worldGenX: 3000,
      time: 0,
    };

    // Auto-attach to first available point so player starts swinging
    const firstPoint = city.grapplePoints.find(p => p.x > 250 && p.y > state.player.y);
    if (firstPoint) {
      state.swinging = true;
      state.anchor = { x: firstPoint.x, y: canvas.height - firstPoint.y };
      const dx = state.player.x - state.anchor.x;
      const dy = state.player.y - state.anchor.y;
      state.ropeLen = Math.sqrt(dx * dx + dy * dy);
      state.tapState = "attached";
    }

    stateRef.current = state;
  }, [generateCity]);

  const findBestGrapple = useCallback((state: GameState, canvas: HTMLCanvasElement): GrapplePoint | null => {
    let best: GrapplePoint | null = null;
    let bestScore = -Infinity;

    const groundY = canvas.height;

    for (const gp of state.grapplePoints) {
      const worldY = groundY - gp.y;
      // Must be above player
      if (worldY >= state.player.y) continue;

      const dx = gp.x - state.player.x;
      const dy = worldY - state.player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Must be within rope range
      if (dist > ROPE_MAX || dist < ROPE_MIN) continue;

      // Prefer points ahead and above
      const aheadBonus = dx > 0 ? 50 : 0;
      const distPenalty = dist * 0.5;
      const aboveBonus = Math.abs(dy) * 0.3;
      const score = aheadBonus + aboveBonus - distPenalty;

      if (score > bestScore) {
        bestScore = score;
        best = gp;
      }
    }

    return best;
  }, []);

  const spawnWebParticles = useCallback((state: GameState, x: number, y: number) => {
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 150;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 1,
        color: COLORS.webGlow,
        size: 2 + Math.random() * 3,
      });
    }
  }, []);

  const update = useCallback((dt: number) => {
    const state = stateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;

    dt = Math.min(dt, 0.033);
    state.time += dt;

    const groundY = canvas.height;

    // Gravity
    state.velocity.y += GRAVITY * dt;

    if (state.swinging && state.anchor) {
      // Integrate position
      let nx = state.player.x + state.velocity.x * dt;
      let ny = state.player.y + state.velocity.y * dt;

      // Rope constraint
      const dx = nx - state.anchor.x;
      const dy = ny - state.anchor.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > state.ropeLen) {
        const ratio = state.ropeLen / dist;
        nx = state.anchor.x + dx * ratio;
        ny = state.anchor.y + dy * ratio;

        // Tangent velocity (preserve momentum along arc)
        state.velocity.x = (nx - state.player.x) / dt;
        state.velocity.y = (ny - state.player.y) / dt;
      }

      state.player.x = nx;
      state.player.y = ny;

      // Rope shortening for dynamic feel (reel in slightly)
      if (state.ropeLen > ROPE_MIN + 50) {
        state.ropeLen -= 30 * dt;
      }
    } else {
      // Free flight
      state.player.x += state.velocity.x * dt;
      state.player.y += state.velocity.y * dt;
    }

    // Floor bounce (no death — just bounce back up)
    if (state.player.y > groundY - 40) {
      state.player.y = groundY - 40;
      state.velocity.y = -Math.abs(state.velocity.y) * 0.6;
      state.velocity.x *= 0.9;
      // Auto-detach on ground hit
      if (state.swinging) {
        state.swinging = false;
        state.anchor = null;
        state.tapState = "ready";
      }
    }

    // Ceiling soft limit
    if (state.player.y < 30) {
      state.player.y = 30;
      state.velocity.y = Math.abs(state.velocity.y) * 0.3;
    }

    // Minimum forward velocity (keep the experience moving)
    if (state.velocity.x < 150) {
      state.velocity.x += 200 * dt;
    }

    // Camera follows player smoothly
    const targetCamX = state.player.x - canvas.width * 0.3;
    const targetCamY = Math.max(0, state.player.y - canvas.height * 0.5);
    state.cameraX += (targetCamX - state.cameraX) * 3 * dt;
    state.cameraY += (targetCamY - state.cameraY) * 2 * dt;

    // Trail
    state.trail.unshift({ x: state.player.x, y: state.player.y, alpha: 1 });
    if (state.trail.length > 30) state.trail.pop();
    for (const t of state.trail) t.alpha -= dt * 3;
    state.trail = state.trail.filter(t => t.alpha > 0);

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt * 2.5;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // World generation
    if (state.player.x + 2000 > state.worldGenX) {
      const newCity = generateCity(state.worldGenX, state.worldGenX + 2000, {
        buildings: state.buildings,
        grapplePoints: state.grapplePoints,
      });
      state.buildings = newCity.buildings;
      state.grapplePoints = newCity.grapplePoints;
      state.worldGenX += 2000;
    }

    // Cull behind camera
    state.buildings = state.buildings.filter(b => b.x + b.width > state.cameraX - 300);
    state.grapplePoints = state.grapplePoints.filter(p => p.x > state.cameraX - 300);

    // Whoosh at speed
    const speed = vecLen(state.velocity);
    if (speed > 500 && Math.random() < 0.03) {
      audio.whoosh(speed);
    }
  }, [generateCity]);

  const drawSpidey = useCallback((ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number, swinging: boolean) => {
    const angle = Math.atan2(vy, vx);
    const speed = Math.sqrt(vx * vx + vy * vy);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * 0.3); // Subtle body rotation toward velocity

    // Body silhouette — angular Ditko-inspired pose
    const armSpread = swinging ? 0.8 : 0.4;
    const legSpread = swinging ? 0.6 : 0.3;
    const bodyScale = 1.2;

    ctx.scale(bodyScale, bodyScale);

    // Speed glow
    if (speed > 300) {
      const glowSize = 15 + (speed / 100);
      const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, glowSize);
      glow.addColorStop(0, "rgba(200, 50, 50, 0.3)");
      glow.addColorStop(1, "rgba(200, 50, 50, 0)");
      ctx.beginPath();
      ctx.arc(0, 0, glowSize, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
    }

    // Torso
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.spidey;
    ctx.fill();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.ellipse(0, -13, 5, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.spidey;
    ctx.fill();
    ctx.stroke();

    // Eyes (Ditko large angular white eyes)
    ctx.beginPath();
    ctx.moveTo(-3, -14);
    ctx.lineTo(-1, -16);
    ctx.lineTo(0, -14);
    ctx.lineTo(-1, -12);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(1, -14);
    ctx.lineTo(3, -16);
    ctx.lineTo(4, -14);
    ctx.lineTo(3, -12);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Arms
    ctx.beginPath();
    ctx.moveTo(-3, -5);
    ctx.lineTo(-12 * armSpread, -15 * armSpread);
    ctx.lineTo(-15 * armSpread, -12 * armSpread);
    ctx.strokeStyle = COLORS.spideyBlue;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(3, -5);
    ctx.lineTo(12 * armSpread, -8 * armSpread);
    ctx.lineTo(16 * armSpread, -5 * armSpread);
    ctx.strokeStyle = COLORS.spideyBlue;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Legs
    ctx.beginPath();
    ctx.moveTo(-2, 8);
    ctx.lineTo(-6 * legSpread, 18);
    ctx.lineTo(-5 * legSpread, 22);
    ctx.strokeStyle = COLORS.spideyBlue;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(2, 8);
    ctx.lineTo(8 * legSpread, 16);
    ctx.lineTo(9 * legSpread, 20);
    ctx.strokeStyle = COLORS.spideyBlue;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Web pattern on torso (Ditko signature)
    ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
    ctx.lineWidth = 0.5;
    for (let i = -8; i <= 8; i += 4) {
      ctx.beginPath();
      ctx.moveTo(-6, i);
      ctx.lineTo(6, i);
      ctx.stroke();
    }

    ctx.restore();
  }, []);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const state = stateRef.current;
    if (!canvas || !ctx || !state) return;

    const w = canvas.width;
    const h = canvas.height;

    // Sky gradient — deep cinematic
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, COLORS.sky1);
    sky.addColorStop(0.5, COLORS.sky2);
    sky.addColorStop(1, COLORS.sky3);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Halftone overlay (Ditko texture)
    ctx.globalAlpha = 0.04;
    for (let hx = 0; hx < w; hx += 8) {
      for (let hy = 0; hy < h; hy += 8) {
        if ((hx + hy) % 16 === 0) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(hx, hy, 2, 2);
        }
      }
    }
    ctx.globalAlpha = 1;

    // Stars
    const starSeed = seeded(42);
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 80; i++) {
      const sx = (starSeed() * w * 3 - state.cameraX * 0.02) % w;
      const sy = starSeed() * h * 0.5;
      const ss = 0.5 + starSeed() * 1.5;
      ctx.globalAlpha = 0.3 + Math.sin(state.time * 2 + i) * 0.2;
      ctx.fillRect(sx, sy, ss, ss);
    }
    ctx.globalAlpha = 1;

    // Buildings sorted by layer (far to near)
    const sorted = [...state.buildings].sort((a, b) => a.layer - b.layer);

    for (const b of sorted) {
      const parallax = b.layer === 0 ? 0.15 : b.layer === 1 ? 0.5 : 0.85;
      const sx = b.x - state.cameraX * parallax;
      if (sx + b.width < -50 || sx > w + 50) continue;

      const by = h - b.height;
      const alpha = b.layer === 0 ? 0.4 : b.layer === 1 ? 0.7 : 1;
      const fillColor = b.layer === 0 ? COLORS.buildingFar : b.layer === 1 ? COLORS.buildingMid : COLORS.building;

      ctx.globalAlpha = alpha;

      // Building body
      ctx.fillStyle = fillColor;
      ctx.fillRect(sx, by, b.width, b.height);

      // Angular Ditko outline (thick white edge)
      if (b.layer >= 1) {
        ctx.strokeStyle = COLORS.outlineGlow;
        ctx.lineWidth = b.layer === 2 ? 2 : 1;
        ctx.strokeRect(sx, by, b.width, b.height);
      }

      // Windows — warm/cool/pink mix
      for (const win of b.windows) {
        const wx = sx + win.rx * (b.width - 8) + 4;
        const wy = by + win.ry * (b.height - 12) + 6;
        const wColor = win.color === 0 ? COLORS.windowWarm : win.color === 1 ? COLORS.windowCool : COLORS.windowPink;
        const flicker = 0.5 + Math.sin(state.time * 3 + win.rx * 10 + win.ry * 7) * 0.2;
        ctx.globalAlpha = alpha * flicker;
        ctx.fillStyle = wColor;
        ctx.fillRect(wx, wy, 3, 4);

        // Window glow
        if (b.layer === 2 && Math.random() < 0.01) {
          ctx.globalAlpha = 0.1;
          ctx.fillRect(wx - 2, wy - 2, 7, 8);
        }
      }

      // Water tower
      if (b.hasWaterTower) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#2a1a0a";
        ctx.fillRect(sx + b.width * 0.3, by - 25, b.width * 0.4, 20);
        ctx.fillRect(sx + b.width * 0.35, by - 35, 3, 12);
        ctx.fillRect(sx + b.width * 0.6, by - 35, 3, 12);
        ctx.strokeStyle = COLORS.outlineGlow;
        ctx.lineWidth = 0.5;
        ctx.strokeRect(sx + b.width * 0.3, by - 25, b.width * 0.4, 20);
      }

      // Antenna
      if (b.hasAntenna) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = COLORS.outline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + b.width / 2, by);
        ctx.lineTo(sx + b.width / 2, by - 30);
        ctx.stroke();
        // Blinking light
        if (Math.sin(state.time * 4) > 0.5) {
          ctx.fillStyle = "#ff3333";
          ctx.beginPath();
          ctx.arc(sx + b.width / 2, by - 30, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    // Grapple points (visible glowing nodes)
    for (const gp of state.grapplePoints) {
      const parallax = 0.85;
      const gpx = gp.x - state.cameraX * parallax;
      const gpy = h - gp.y;
      if (gpx < -20 || gpx > w + 20) continue;

      const pulse = 0.6 + Math.sin(state.time * 4 + gp.x * 0.01) * 0.4;

      // Outer glow
      ctx.beginPath();
      ctx.arc(gpx, gpy, 8 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.grappleGlow;
      ctx.fill();

      // Core
      ctx.beginPath();
      ctx.arc(gpx, gpy, 3, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.grappleNode;
      ctx.globalAlpha = 0.7 + pulse * 0.3;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Trail
    for (let i = 1; i < state.trail.length; i++) {
      const t = state.trail[i];
      const prev = state.trail[i - 1];
      const tx = t.x - state.cameraX * 0.85;
      const px = prev.x - state.cameraX * 0.85;
      ctx.beginPath();
      ctx.moveTo(px, prev.y);
      ctx.lineTo(tx, t.y);
      ctx.strokeStyle = COLORS.trail;
      ctx.globalAlpha = t.alpha * 0.5;
      ctx.lineWidth = 2 * t.alpha;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Web line
    if (state.swinging && state.anchor) {
      const px = state.player.x - state.cameraX * 0.85;
      const ax = state.anchor.x - state.cameraX * 0.85;

      // Web glow
      ctx.beginPath();
      ctx.moveTo(px, state.player.y);
      ctx.lineTo(ax, state.anchor.y);
      ctx.strokeStyle = COLORS.webGlow;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Web line
      ctx.beginPath();
      ctx.moveTo(px, state.player.y);
      ctx.lineTo(ax, state.anchor.y);
      ctx.strokeStyle = COLORS.web;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Anchor point burst
      ctx.beginPath();
      ctx.arc(ax, state.anchor.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.web;
      ctx.fill();
    }

    // Player (Spider-Man)
    const playerScreenX = state.player.x - state.cameraX * 0.85;
    drawSpidey(ctx, playerScreenX, state.player.y, state.velocity.x, state.velocity.y, state.swinging);

    // Particles
    for (const p of state.particles) {
      const ppx = p.x - state.cameraX * 0.85;
      ctx.beginPath();
      ctx.arc(ppx, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Lens flare when moving fast (MCU cinematic touch)
    const speed = vecLen(state.velocity);
    if (speed > 400) {
      const flareAlpha = Math.min((speed - 400) / 1000, 0.2);
      const flareGrad = ctx.createRadialGradient(w * 0.7, h * 0.2, 0, w * 0.7, h * 0.2, 200);
      flareGrad.addColorStop(0, `rgba(255, 200, 100, ${flareAlpha})`);
      flareGrad.addColorStop(1, "rgba(255, 200, 100, 0)");
      ctx.fillStyle = flareGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Vignette (cinematic framing)
    const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.9);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.4)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    // Minimal UI — just a subtle "TAP" hint that fades
    if (state.time < 4) {
      ctx.globalAlpha = Math.max(0, 1 - state.time / 4);
      ctx.font = "14px monospace";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText("TAP TO SWING", w / 2, h - 40);
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    }
  }, [drawSpidey]);

  const gameLoop = useCallback((ts: number) => {
    if (lastTRef.current === 0) lastTRef.current = ts;
    const dt = (ts - lastTRef.current) / 1000;
    lastTRef.current = ts;

    update(dt);
    render();
    rafRef.current = requestAnimationFrame(gameLoop);
  }, [update, render]);

  const handleTap = useCallback(() => {
    const state = stateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;

    if (state.tapState === "ready") {
      // Attach to nearest grapple point
      const gp = findBestGrapple(state, canvas);
      if (gp) {
        const worldY = canvas.height - gp.y;
        state.anchor = { x: gp.x, y: worldY };
        const dx = state.player.x - gp.x;
        const dy = state.player.y - worldY;
        state.ropeLen = Math.sqrt(dx * dx + dy * dy);
        state.swinging = true;
        state.tapState = "attached";
        audio.webShoot();
        spawnWebParticles(state, gp.x, worldY);
      }
    } else {
      // Release
      state.swinging = false;
      state.anchor = null;
      state.tapState = "ready";
      audio.webRelease();

      // Boost on release (momentum preservation + small upward kick)
      state.velocity.y -= 80;
      state.velocity.x *= 1.05;
      spawnWebParticles(state, state.player.x, state.player.y);
    }
  }, [findBestGrapple, spawnWebParticles]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    initState();
    lastTRef.current = 0;
    rafRef.current = requestAnimationFrame(gameLoop);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(rafRef.current);
    };
  }, [initState, gameLoop]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onPointer = (e: PointerEvent) => {
      e.preventDefault();
      handleTap();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        handleTap();
      }
    };

    canvas.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);

    return () => {
      canvas.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [handleTap]);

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
        cursor: "crosshair",
        touchAction: "none",
      }}
    />
  );
}
