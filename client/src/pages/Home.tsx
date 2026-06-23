import { useEffect, useRef, useCallback } from "react";

/**
 * Spider-Man Free-Roam Swing Experience v3
 * 
 * Art: Spider-Verse style (hatching shadows, dot highlights, chromatic aberration BG)
 * Character: Ditko-accurate Spider-Man, procedural animation, web from wrists
 * Physics: Dual web system, pendulum swing, constant forward momentum
 * World: Dense street-level city, procedural signs/details, no floating grapple points
 * Input: Tap = shoot web (up to 2), Double-tap = release all
 * No death - floor bounce, always moving forward
 */

// ─── Audio ───────────────────────────────────────────────────────────────────

class Audio {
  private ctx: AudioContext | null = null;
  private getCtx(): AudioContext {
    if (!this.ctx) this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }
  webShoot() {
    const c = this.getCtx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.connect(g); g.connect(c.destination);
    o.type = "sine";
    o.frequency.setValueAtTime(300, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(1800, c.currentTime + 0.05);
    o.frequency.exponentialRampToValueAtTime(900, c.currentTime + 0.08);
    g.gain.setValueAtTime(0.1, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.1);
    o.start(c.currentTime); o.stop(c.currentTime + 0.1);
  }
  webRelease() {
    const c = this.getCtx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.connect(g); g.connect(c.destination);
    o.type = "triangle";
    o.frequency.setValueAtTime(1000, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(300, c.currentTime + 0.06);
    g.gain.setValueAtTime(0.07, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.08);
    o.start(c.currentTime); o.stop(c.currentTime + 0.08);
  }
  whoosh(speed: number) {
    const c = this.getCtx();
    const len = Math.floor(c.sampleRate * 0.03);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 600 + speed; f.Q.value = 1.5;
    const g = c.createGain();
    src.connect(f); f.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(Math.min(speed / 4000, 0.04), c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.03);
    src.start(c.currentTime); src.stop(c.currentTime + 0.03);
  }
}
const sfx = new Audio();

// ─── Types ───────────────────────────────────────────────────────────────────

interface V2 { x: number; y: number; }

interface WebLine {
  anchor: V2;
  ropeLen: number;
  age: number;
}

interface Building {
  x: number;
  w: number;
  h: number;
  floors: number;
  style: number; // 0-4 architectural variety
  color: string;
  hasFireEscape: boolean;
  hasAC: boolean;
  signText: string;
  signColor: string;
  hasBillboard: boolean;
  billboardColor: string;
}

interface StreetProp {
  x: number;
  type: "lamp" | "hydrant" | "trash" | "car" | "sign";
  color: string;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  size: number;
}

interface State {
  px: number; py: number;
  vx: number; vy: number;
  webs: WebLine[];
  onGround: boolean;
  buildings: Building[];
  streetProps: StreetProp[];
  particles: Particle[];
  camX: number;
  camY: number;
  time: number;
  genX: number;
  lastTap: number;
  // Procedural animation
  walkPhase: number;
  swingPhase: number;
  armReachL: V2;
  armReachR: V2;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const GRAVITY = 1600;
const MIN_VX = 200;
const GROUND_Y_OFFSET = 80; // distance from bottom of canvas
const MAX_WEBS = 2;
const ROPE_MAX = 400;
const ROPE_MIN = 60;
const JUMP_VY = -500;
const DOUBLE_TAP_MS = 250;

const SIGNS = [
  "DAILY BUGLE", "JOE'S PIZZA", "OSCORP", "PARKER PHOTO",
  "QUEENS DELI", "FISK TOWER", "STARK IND", "BODEGA CAT",
  "MIDTOWN HIGH", "ESU LABS", "NELSON & MURDOCK", "ALIAS INV",
  "RAVENCROFT", "FEAST", "F4 PLAZA", "SANCTUM",
];

const BILLBOARD_TEXTS = [
  "VISIT CONEY ISLAND", "ROXXON ENERGY", "DAMAGE CONTROL",
  "TRASK INDUSTRIES", "RAND CORP", "ALCHEMAX",
];

const CAR_COLORS = ["#cc3333", "#3366cc", "#33aa33", "#ffcc00", "#666666", "#ffffff", "#222222"];

// ─── Seeded Random ───────────────────────────────────────────────────────────

function sr(seed: number): () => number {
  let s = seed | 0;
  return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}

// ─── City Generation ─────────────────────────────────────────────────────────

function generateCity(startX: number, endX: number, existing: { buildings: Building[]; streetProps: StreetProp[] }) {
  const r = sr(Math.floor(startX / 37));
  const buildings = [...existing.buildings];
  const streetProps = [...existing.streetProps];

  const buildingColors = ["#1a1a2e", "#16213e", "#0f3460", "#1a0a2e", "#2d1b4e", "#1e1e3f", "#0a1628"];
  let x = startX;

  while (x < endX) {
    const w = 80 + r() * 120;
    const h = 200 + r() * 450;
    const floors = Math.floor(h / 40);
    const style = Math.floor(r() * 5);
    const color = buildingColors[Math.floor(r() * buildingColors.length)];
    const signIdx = Math.floor(r() * SIGNS.length);
    const signColors = ["#ff3333", "#33ff66", "#ffcc00", "#ff66cc", "#66ccff"];

    buildings.push({
      x, w, h, floors, style, color,
      hasFireEscape: r() < 0.4,
      hasAC: r() < 0.5,
      signText: SIGNS[signIdx],
      signColor: signColors[Math.floor(r() * signColors.length)],
      hasBillboard: r() < 0.15 && h > 350,
      billboardColor: `hsl(${Math.floor(r() * 360)}, 70%, 50%)`,
    });

    // Street props in the gap
    const gap = 30 + r() * 50;
    if (r() < 0.7) {
      streetProps.push({ x: x + w + gap * 0.3, type: "lamp", color: "#ffdd88" });
    }
    if (r() < 0.3) {
      streetProps.push({ x: x + w + gap * 0.6, type: "hydrant", color: "#cc2222" });
    }
    if (r() < 0.25) {
      streetProps.push({ x: x + w + gap * 0.5, type: "trash", color: "#447744" });
    }
    if (r() < 0.4) {
      streetProps.push({ x: x + w * 0.5, type: "car", color: CAR_COLORS[Math.floor(r() * CAR_COLORS.length)] });
    }
    if (r() < 0.2) {
      streetProps.push({ x: x + w + gap * 0.4, type: "sign", color: "#ffcc00" });
    }

    x += w + gap;
  }

  return { buildings, streetProps };
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const rafRef = useRef<number>(0);
  const lastTRef = useRef<number>(0);

  const init = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const city = generateCity(-200, 3000, { buildings: [], streetProps: [] });

    stateRef.current = {
      px: 200, py: canvas.height - GROUND_Y_OFFSET - 60,
      vx: 300, vy: 0,
      webs: [],
      onGround: true,
      buildings: city.buildings,
      streetProps: city.streetProps,
      particles: [],
      camX: 0, camY: 0,
      time: 0,
      genX: 3000,
      lastTap: 0,
      walkPhase: 0,
      swingPhase: 0,
      armReachL: { x: 0, y: 0 },
      armReachR: { x: 0, y: 0 },
    };
  }, []);

  const findGrapple = useCallback((state: State, canvas: HTMLCanvasElement): V2 | null => {
    const groundY = canvas.height - GROUND_Y_OFFSET;
    let best: V2 | null = null;
    let bestScore = -Infinity;

    for (const b of state.buildings) {
      const screenBx = b.x - state.camX;
      if (screenBx + b.w < -100 || screenBx > canvas.width + 200) continue;

      // Rooftop edges
      const roofY = groundY - b.h;
      const points: V2[] = [
        { x: b.x + 5, y: roofY },
        { x: b.x + b.w - 5, y: roofY },
        { x: b.x + b.w / 2, y: roofY },
      ];

      // Ledges at various heights
      if (b.h > 250) {
        points.push({ x: b.x + b.w - 3, y: roofY + b.h * 0.3 });
        points.push({ x: b.x + 3, y: roofY + b.h * 0.4 });
      }
      if (b.h > 400) {
        points.push({ x: b.x + b.w / 2, y: roofY + b.h * 0.2 });
      }

      // Fire escape points
      if (b.hasFireEscape) {
        for (let fy = 0.2; fy < 0.8; fy += 0.2) {
          points.push({ x: b.x + (b.style % 2 === 0 ? 8 : b.w - 8), y: roofY + b.h * fy });
        }
      }

      for (const p of points) {
        if (p.y >= state.py) continue; // must be above player
        const dx = p.x - state.px;
        const dy = p.y - state.py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > ROPE_MAX || dist < ROPE_MIN) continue;

        // Score: prefer ahead, above, and not too far
        const ahead = dx > 0 ? 80 : -20;
        const above = -dy * 0.4;
        const close = -dist * 0.3;
        const score = ahead + above + close;

        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }

    // If nothing found on buildings, create an off-screen anchor above and ahead
    if (!best) {
      best = {
        x: state.px + 200 + Math.random() * 100,
        y: state.py - 200 - Math.random() * 150,
      };
    }

    return best;
  }, []);

  const update = useCallback((dt: number) => {
    const state = stateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;
    dt = Math.min(dt, 0.033);
    state.time += dt;

    const groundY = canvas.height - GROUND_Y_OFFSET;

    // Gravity
    if (!state.onGround) {
      state.vy += GRAVITY * dt;
    }

    // Web constraints (dual web pendulum)
    if (state.webs.length > 0) {
      let nx = state.px + state.vx * dt;
      let ny = state.py + state.vy * dt;

      for (const web of state.webs) {
        web.age += dt;
        const dx = nx - web.anchor.x;
        const dy = ny - web.anchor.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > web.ropeLen) {
          const ratio = web.ropeLen / dist;
          nx = web.anchor.x + dx * ratio;
          ny = web.anchor.y + dy * ratio;
        }

        // Slight rope shortening (reel in)
        if (web.ropeLen > ROPE_MIN + 30) {
          web.ropeLen -= 20 * dt;
        }
      }

      state.vx = (nx - state.px) / dt;
      state.vy = (ny - state.py) / dt;
      state.px = nx;
      state.py = ny;
      state.onGround = false;
      state.swingPhase += dt * 3;
    } else {
      state.px += state.vx * dt;
      state.py += state.vy * dt;
    }

    // Constant forward momentum
    if (state.vx < MIN_VX) {
      state.vx += 300 * dt;
    }

    // Ground collision (bounce, no death)
    if (state.py >= groundY - 30) {
      state.py = groundY - 30;
      state.vy = 0;
      state.onGround = true;
      state.vx *= 0.98; // slight friction
      state.walkPhase += state.vx * dt * 0.01;

      // Release webs on ground
      if (state.webs.length > 0) {
        state.webs = [];
      }
    } else {
      state.onGround = false;
    }

    // Ceiling
    if (state.py < 20) {
      state.py = 20;
      state.vy = Math.abs(state.vy) * 0.2;
    }

    // Camera - closer, follows player with slight lead
    const targetCamX = state.px - canvas.width * 0.35;
    const targetCamY = Math.max(0, (state.py - canvas.height * 0.55)) * 0.5;
    state.camX += (targetCamX - state.camX) * 4 * dt;
    state.camY += (targetCamY - state.camY) * 2 * dt;

    // Procedural arm reach toward anchors
    if (state.webs.length >= 1) {
      const w0 = state.webs[0];
      state.armReachR = { x: w0.anchor.x - state.px, y: w0.anchor.y - state.py };
    }
    if (state.webs.length >= 2) {
      const w1 = state.webs[1];
      state.armReachL = { x: w1.anchor.x - state.px, y: w1.anchor.y - state.py };
    }

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
      p.life -= dt * 3;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // World gen
    if (state.px + 2000 > state.genX) {
      const city = generateCity(state.genX, state.genX + 2000, {
        buildings: state.buildings,
        streetProps: state.streetProps,
      });
      state.buildings = city.buildings;
      state.streetProps = city.streetProps;
      state.genX += 2000;
    }

    // Cull
    state.buildings = state.buildings.filter(b => b.x + b.w > state.camX - 200);
    state.streetProps = state.streetProps.filter(p => p.x > state.camX - 200);

    // Whoosh
    const speed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
    if (speed > 500 && Math.random() < 0.02) sfx.whoosh(speed);
  }, []);

  const drawBuilding = useCallback((ctx: CanvasRenderingContext2D, b: Building, groundY: number, camX: number, _camY: number, time: number) => {
    const bx = b.x - camX;
    const by = groundY - b.h;

    // Building body
    ctx.fillStyle = b.color;
    ctx.fillRect(bx, by, b.w, b.h);

    // Spider-Verse shadow hatching (left side)
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, b.w * 0.35, b.h);
    ctx.clip();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1;
    for (let ly = by; ly < by + b.h; ly += 4) {
      ctx.beginPath();
      ctx.moveTo(bx, ly);
      ctx.lineTo(bx + b.w * 0.35, ly);
      ctx.stroke();
    }
    ctx.restore();

    // Highlight dots (right side, Spider-Verse Ben-Day)
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx + b.w * 0.7, by, b.w * 0.3, b.h);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let dx = 0; dx < b.w * 0.3; dx += 6) {
      for (let dy = 0; dy < b.h; dy += 6) {
        ctx.beginPath();
        ctx.arc(bx + b.w * 0.7 + dx, by + dy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Outline (thick, angular, Ditko)
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, b.w, b.h);

    // Windows - grid pattern
    const winW = 6;
    const winH = 8;
    const winGapX = b.w / (Math.floor(b.w / 20));
    const winGapY = 35;
    for (let wy = by + 20; wy < by + b.h - 30; wy += winGapY) {
      for (let wx = bx + 12; wx < bx + b.w - 12; wx += winGapX) {
        const lit = Math.sin(time * 2 + wx * 0.1 + wy * 0.05) > 0.3;
        if (lit) {
          ctx.fillStyle = Math.random() < 0.7 ? "#ffaa33" : Math.random() < 0.5 ? "#66ccff" : "#ff66aa";
          ctx.fillRect(wx, wy, winW, winH);
          // Window glow
          ctx.fillStyle = "rgba(255,200,100,0.05)";
          ctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.3)";
          ctx.fillRect(wx, wy, winW, winH);
        }
      }
    }

    // Fire escape
    if (b.hasFireEscape) {
      const feX = b.style % 2 === 0 ? bx + 5 : bx + b.w - 15;
      ctx.strokeStyle = "rgba(100,100,100,0.7)";
      ctx.lineWidth = 1.5;
      for (let fy = by + 40; fy < by + b.h - 20; fy += 50) {
        ctx.strokeRect(feX, fy, 10, 3);
        ctx.beginPath();
        ctx.moveTo(feX + 5, fy + 3);
        ctx.lineTo(feX + 5, fy + 50);
        ctx.stroke();
      }
    }

    // AC units
    if (b.hasAC) {
      for (let ay = by + 60; ay < by + b.h - 40; ay += 80 + Math.random() * 40) {
        const ax = bx + b.w - 12;
        ctx.fillStyle = "#555566";
        ctx.fillRect(ax, ay, 10, 8);
        ctx.strokeStyle = "rgba(255,255,255,0.1)";
        ctx.strokeRect(ax, ay, 10, 8);
      }
    }

    // Sign (neon style)
    if (b.h > 150) {
      const signY = by + b.h * 0.7;
      ctx.font = "bold 9px monospace";
      ctx.fillStyle = b.signColor;
      ctx.shadowColor = b.signColor;
      ctx.shadowBlur = 6;
      ctx.fillText(b.signText, bx + 8, signY);
      ctx.shadowBlur = 0;
    }

    // Billboard
    if (b.hasBillboard) {
      const bbY = by - 40;
      ctx.fillStyle = "#222";
      ctx.fillRect(bx + 10, bbY, b.w - 20, 35);
      ctx.strokeStyle = b.billboardColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 10, bbY, b.w - 20, 35);
      ctx.font = "bold 8px monospace";
      ctx.fillStyle = b.billboardColor;
      const bbText = BILLBOARD_TEXTS[Math.floor(b.x / 100) % BILLBOARD_TEXTS.length];
      ctx.fillText(bbText, bx + 15, bbY + 20);
    }

    // Water tower on tall buildings
    if (b.h > 400 && b.style < 2) {
      const wtX = bx + b.w * 0.3;
      const wtY = by - 20;
      ctx.fillStyle = "#3a2a1a";
      ctx.fillRect(wtX, wtY, b.w * 0.4, 18);
      // Legs
      ctx.strokeStyle = "#555";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(wtX + 5, wtY + 18); ctx.lineTo(wtX + 5, by);
      ctx.moveTo(wtX + b.w * 0.4 - 5, wtY + 18); ctx.lineTo(wtX + b.w * 0.4 - 5, by);
      ctx.stroke();
    }
  }, []);

  const drawStreetProp = useCallback((ctx: CanvasRenderingContext2D, prop: StreetProp, groundY: number, camX: number) => {
    const px = prop.x - camX;
    const py = groundY;

    switch (prop.type) {
      case "lamp":
        ctx.strokeStyle = "#555";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 60);
        ctx.lineTo(px + 8, py - 65);
        ctx.stroke();
        // Light glow
        ctx.fillStyle = "rgba(255,220,130,0.3)";
        ctx.beginPath();
        ctx.arc(px + 8, py - 65, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = prop.color;
        ctx.beginPath();
        ctx.arc(px + 8, py - 65, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "hydrant":
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 3, py - 14, 6, 14);
        ctx.fillRect(px - 5, py - 12, 10, 4);
        break;
      case "trash":
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 6, py - 16, 12, 16);
        ctx.fillStyle = "#333";
        ctx.fillRect(px - 7, py - 18, 14, 3);
        break;
      case "car":
        ctx.fillStyle = prop.color;
        // Body
        ctx.fillRect(px - 20, py - 12, 40, 10);
        // Roof
        ctx.fillRect(px - 10, py - 18, 20, 7);
        // Wheels
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(px - 12, py - 2, 4, 0, Math.PI * 2);
        ctx.arc(px + 12, py - 2, 4, 0, Math.PI * 2);
        ctx.fill();
        // Windshield
        ctx.fillStyle = "rgba(100,180,255,0.4)";
        ctx.fillRect(px - 9, py - 17, 8, 5);
        ctx.fillRect(px + 1, py - 17, 8, 5);
        break;
      case "sign":
        ctx.strokeStyle = "#666";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 35);
        ctx.stroke();
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 8, py - 40, 16, 10);
        ctx.font = "5px monospace";
        ctx.fillStyle = "#000";
        ctx.fillText("ONE", px - 5, py - 33);
        break;
    }
  }, []);

  const drawSpidey = useCallback((ctx: CanvasRenderingContext2D, state: State) => {
    const { px, py, vx, vy, onGround, webs, walkPhase, swingPhase } = state;
    const screenX = px - state.camX;
    const screenY = py - state.camY;

    ctx.save();
    ctx.translate(screenX, screenY);

    const speed = Math.sqrt(vx * vx + vy * vy);
    const moveAngle = Math.atan2(vy, vx);

    // Body rotation based on state
    let bodyRot = 0;
    if (!onGround && webs.length > 0) {
      bodyRot = moveAngle * 0.4;
    } else if (!onGround) {
      bodyRot = moveAngle * 0.2;
    }
    ctx.rotate(bodyRot);

    const scale = 2.2; // Bigger character for closer camera
    ctx.scale(scale, scale);

    // Speed glow
    if (speed > 400) {
      const gAlpha = Math.min((speed - 400) / 1500, 0.3);
      const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 25);
      glow.addColorStop(0, `rgba(200, 50, 50, ${gAlpha})`);
      glow.addColorStop(1, "rgba(200, 50, 50, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Procedural limb positions
    let armLAngle: number, armRAngle: number;
    let legLAngle: number, legRAngle: number;

    if (onGround) {
      // Walking animation
      armLAngle = Math.sin(walkPhase) * 0.6;
      armRAngle = -Math.sin(walkPhase) * 0.6;
      legLAngle = -Math.sin(walkPhase) * 0.5;
      legRAngle = Math.sin(walkPhase) * 0.5;
    } else if (webs.length > 0) {
      // Swing pose - arms reach toward anchors
      const swingOsc = Math.sin(swingPhase);
      armRAngle = webs.length >= 1 ? Math.atan2(state.armReachR.y, state.armReachR.x) - bodyRot : -1.2 + swingOsc * 0.3;
      armLAngle = webs.length >= 2 ? Math.atan2(state.armReachL.y, state.armReachL.x) - bodyRot : 0.8 + swingOsc * 0.2;
      legLAngle = 0.3 + swingOsc * 0.2;
      legRAngle = -0.2 + swingOsc * 0.15;
    } else {
      // Free fall pose
      armLAngle = -0.8;
      armRAngle = -1.0;
      legLAngle = 0.2;
      legRAngle = 0.3;
    }

    // ─── Draw character ───

    // Legs (blue)
    ctx.strokeStyle = "#1a3a8a";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";

    // Left leg
    ctx.save();
    ctx.rotate(legLAngle);
    ctx.beginPath();
    ctx.moveTo(-2, 8);
    ctx.lineTo(-4, 16);
    ctx.lineTo(-3, 22);
    ctx.stroke();
    // Hatching on leg shadow
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 0.5;
    for (let i = 10; i < 20; i += 2) {
      ctx.beginPath();
      ctx.moveTo(-5, i);
      ctx.lineTo(-2, i);
      ctx.stroke();
    }
    ctx.restore();

    // Right leg
    ctx.save();
    ctx.rotate(legRAngle);
    ctx.strokeStyle = "#1a3a8a";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(2, 8);
    ctx.lineTo(4, 16);
    ctx.lineTo(3, 22);
    ctx.stroke();
    ctx.restore();

    // Torso (red with web pattern)
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.5, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#cc0000";
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 0.3;
    // Web pattern lines on torso
    for (let i = -8; i <= 8; i += 3) {
      ctx.beginPath();
      ctx.moveTo(-5, i);
      ctx.lineTo(5, i);
      ctx.stroke();
    }
    // Vertical web lines
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, -8);
    ctx.lineTo(-4, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3, -8);
    ctx.lineTo(4, 8);
    ctx.stroke();

    // Shadow hatching on torso left
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.5, 9, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 0.7;
    for (let i = -9; i <= 9; i += 2) {
      ctx.beginPath();
      ctx.moveTo(-6, i);
      ctx.lineTo(-2, i);
      ctx.stroke();
    }
    ctx.restore();

    // Arms
    // Left arm
    ctx.save();
    ctx.rotate(armLAngle);
    ctx.strokeStyle = "#cc0000";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-14, -8);
    ctx.stroke();
    // Blue underarm
    ctx.strokeStyle = "#1a3a8a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -9);
    ctx.lineTo(-14, -7);
    ctx.stroke();
    ctx.restore();

    // Right arm
    ctx.save();
    ctx.rotate(armRAngle);
    ctx.strokeStyle = "#cc0000";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(10, -10);
    ctx.lineTo(14, -8);
    ctx.stroke();
    ctx.strokeStyle = "#1a3a8a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, -9);
    ctx.lineTo(14, -7);
    ctx.stroke();
    ctx.restore();

    // Head
    ctx.beginPath();
    ctx.ellipse(0, -12, 5, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#cc0000";
    ctx.fill();
    // Web pattern on head
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 0.3;
    for (let a = 0; a < Math.PI * 2; a += 0.5) {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(Math.cos(a) * 5, -12 + Math.sin(a) * 5.5);
      ctx.stroke();
    }
    // Concentric web rings
    for (let r = 2; r <= 5; r += 1.5) {
      ctx.beginPath();
      ctx.ellipse(0, -12, r, r * 1.1, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Eyes (large, angular, white - Ditko style)
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-3.5, -14);
    ctx.lineTo(-1.5, -16);
    ctx.lineTo(0, -13.5);
    ctx.lineTo(-2, -11.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 0.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1.5, -14);
    ctx.lineTo(3.5, -16);
    ctx.lineTo(5, -13.5);
    ctx.lineTo(3, -11.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }, []);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const state = stateRef.current;
    if (!canvas || !ctx || !state) return;

    const w = canvas.width;
    const h = canvas.height;
    const groundY = h - GROUND_Y_OFFSET;

    // ─── Sky ───
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0a0e27");
    sky.addColorStop(0.4, "#1a0a3e");
    sky.addColorStop(0.8, "#2d1b69");
    sky.addColorStop(1, "#1a0533");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Stars
    const starR = sr(77);
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 60; i++) {
      const sx = (starR() * w * 2 - state.camX * 0.01) % w;
      const sy = starR() * h * 0.35;
      ctx.globalAlpha = 0.2 + Math.sin(state.time * 1.5 + i * 0.7) * 0.15;
      ctx.fillRect(sx, sy, 1 + starR(), 1 + starR());
    }
    ctx.globalAlpha = 1;

    // ─── Far background buildings (with chromatic aberration) ───
    ctx.save();
    for (const b of state.buildings) {
      if (b.h < 300) {
        const farX = b.x - state.camX * 0.15;
        if (farX + b.w < -50 || farX > w + 50) continue;
        const farY = groundY - b.h * 0.4;
        // Chromatic aberration - RGB split
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = "rgba(255,50,50,0.3)";
        ctx.fillRect(farX - 2, farY, b.w * 0.7, b.h * 0.4);
        ctx.fillStyle = "rgba(50,50,255,0.3)";
        ctx.fillRect(farX + 2, farY, b.w * 0.7, b.h * 0.4);
        ctx.fillStyle = "#1a1a3a";
        ctx.globalAlpha = 0.25;
        ctx.fillRect(farX, farY, b.w * 0.7, b.h * 0.4);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // ─── Mid buildings ───
    for (const b of state.buildings) {
      if (b.h >= 200 && b.h < 350) {
        const midX = b.x - state.camX * 0.5;
        if (midX + b.w < -50 || midX > w + 50) continue;
        const midY = groundY - b.h * 0.7;
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(midX, midY, b.w * 0.85, b.h * 0.7);
        // Hatching
        ctx.strokeStyle = "rgba(0,0,0,0.2)";
        ctx.lineWidth = 0.5;
        for (let ly = midY; ly < midY + b.h * 0.25; ly += 3) {
          ctx.beginPath();
          ctx.moveTo(midX, ly);
          ctx.lineTo(midX + b.w * 0.3, ly);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;

    // ─── Near buildings (full detail) ───
    const nearBuildings = state.buildings.filter(b => {
      const bx = b.x - state.camX;
      return bx + b.w > -100 && bx < w + 100;
    });
    for (const b of nearBuildings) {
      drawBuilding(ctx, b, groundY, state.camX, state.camY, state.time);
    }

    // ─── Street / Ground ───
    // Sidewalk
    ctx.fillStyle = "#2a2a3a";
    ctx.fillRect(0, groundY, w, GROUND_Y_OFFSET);
    // Curb
    ctx.fillStyle = "#444455";
    ctx.fillRect(0, groundY, w, 3);
    // Road markings
    ctx.strokeStyle = "#ffcc00";
    ctx.lineWidth = 2;
    ctx.setLineDash([20, 15]);
    ctx.beginPath();
    ctx.moveTo(0, groundY + 40);
    ctx.lineTo(w, groundY + 40);
    ctx.stroke();
    ctx.setLineDash([]);

    // Street props
    for (const prop of state.streetProps) {
      const propScreenX = prop.x - state.camX;
      if (propScreenX < -50 || propScreenX > w + 50) continue;
      drawStreetProp(ctx, prop, groundY, state.camX);
    }

    // ─── Web lines ───
    for (let i = 0; i < state.webs.length; i++) {
      const web = state.webs[i];
      const ax = web.anchor.x - state.camX;
      const ay = web.anchor.y - state.camY;
      const playerScreenX = state.px - state.camX;
      const playerScreenY = state.py - state.camY;

      // Wrist position (procedural)
      const wristOffX = i === 0 ? 14 * 2.2 : -14 * 2.2;
      const wristOffY = -8 * 2.2;
      const wristX = playerScreenX + wristOffX * Math.cos(0);
      const wristY = playerScreenY + wristOffY;

      // Web glow
      ctx.beginPath();
      ctx.moveTo(wristX, wristY);
      // Catenary curve approximation
      const midX = (wristX + ax) / 2;
      const midY = (wristY + ay) / 2 + 15 * (1 - Math.min(web.age, 1));
      ctx.quadraticCurveTo(midX, midY, ax, ay);
      ctx.strokeStyle = "rgba(200,230,255,0.3)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Web line
      ctx.beginPath();
      ctx.moveTo(wristX, wristY);
      ctx.quadraticCurveTo(midX, midY, ax, ay);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Anchor burst
      ctx.beginPath();
      ctx.arc(ax, ay, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }

    // ─── Spider-Man ───
    drawSpidey(ctx, state);

    // ─── Particles ───
    for (const p of state.particles) {
      const ppx = p.x - state.camX;
      const ppy = p.y - state.camY;
      ctx.beginPath();
      ctx.arc(ppx, ppy, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,230,255,${p.life})`;
      ctx.fill();
    }

    // ─── Lens flare (MCU cinematic) ───
    const speed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
    if (speed > 500) {
      const fAlpha = Math.min((speed - 500) / 1500, 0.15);
      const flare = ctx.createRadialGradient(w * 0.75, h * 0.15, 0, w * 0.75, h * 0.15, 180);
      flare.addColorStop(0, `rgba(255,200,100,${fAlpha})`);
      flare.addColorStop(1, "rgba(255,200,100,0)");
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, w, h);
    }

    // ─── Vignette ───
    const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.85);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // ─── Speed lines (Spider-Verse) ───
    if (speed > 600) {
      const lineCount = Math.floor((speed - 600) / 100);
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.lineWidth = 1;
      for (let i = 0; i < Math.min(lineCount, 8); i++) {
        const lx = Math.random() * w;
        const ly = Math.random() * h;
        const len = 30 + Math.random() * 50;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - len, ly + len * 0.1);
        ctx.stroke();
      }
    }

    // ─── UI hint (fades) ───
    if (state.time < 5) {
      ctx.globalAlpha = Math.max(0, 1 - state.time / 5);
      ctx.font = "bold 14px monospace";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText("TAP TO SHOOT WEB  |  DOUBLE-TAP TO RELEASE", w / 2, h - 30);
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    }
  }, [drawBuilding, drawStreetProp, drawSpidey]);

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

    const now = performance.now();
    const timeSinceLast = now - state.lastTap;
    state.lastTap = now;

    // Double-tap: release all webs
    if (timeSinceLast < DOUBLE_TAP_MS && state.webs.length > 0) {
      state.webs = [];
      state.vy -= 100; // small upward kick on release
      state.vx *= 1.08; // momentum boost
      sfx.webRelease();
      // Particles
      for (let i = 0; i < 8; i++) {
        state.particles.push({
          x: state.px, y: state.py,
          vx: (Math.random() - 0.5) * 200,
          vy: -Math.random() * 200,
          life: 1, size: 2 + Math.random() * 3,
        });
      }
      return;
    }

    // Single tap: shoot web (up to MAX_WEBS)
    if (state.webs.length >= MAX_WEBS) {
      // Release oldest, then shoot new
      state.webs.shift();
      sfx.webRelease();
    }

    // Ground jump if on ground
    if (state.onGround) {
      state.vy = JUMP_VY;
      state.onGround = false;
    }

    const grapple = findGrapple(state, canvas);
    if (grapple) {
      const dx = state.px - grapple.x;
      const dy = state.py - grapple.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      state.webs.push({
        anchor: grapple,
        ropeLen: dist,
        age: 0,
      });
      sfx.webShoot();

      // Particles at anchor
      for (let i = 0; i < 5; i++) {
        state.particles.push({
          x: grapple.x, y: grapple.y,
          vx: (Math.random() - 0.5) * 150,
          vy: (Math.random() - 0.5) * 150,
          life: 1, size: 2 + Math.random() * 2,
        });
      }
    }
  }, [findGrapple]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    init();
    lastTRef.current = 0;
    rafRef.current = requestAnimationFrame(gameLoop);
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(rafRef.current);
    };
  }, [init, gameLoop]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onPointer = (e: PointerEvent) => { e.preventDefault(); handleTap(); };
    const onKey = (e: KeyboardEvent) => { if (e.code === "Space") { e.preventDefault(); handleTap(); } };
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
