import { useEffect, useRef, useCallback, useState } from "react";

/**
 * Spider-Man Free-Roam Swing Experience v4
 * 
 * Style: Spider-Verse + Ditko + MCU
 * - Diagonal hatching shadows that fade from dark to light
 * - Ben-Day dots that shrink from highlight center to midtone
 * - Multi-pass cel-shaded rendering (shadow layer → fill → ink outline)
 * - Chromatic aberration on far depth layer
 * - Vignette, lens flare, speed lines
 * 
 * Character: Articulated IK limbs (shoulder→elbow→wrist, hip→knee→ankle)
 * Physics: Dual web pendulum, constant forward momentum, ground bounce
 * World: Dense NYC, unique Marvel buildings (appear once), procedural variety
 * Camera: Zoomed in for detail, character proportionally smaller
 */

// ─── Audio ───────────────────────────────────────────────────────────────────

class SFX {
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
    g.gain.setValueAtTime(0.08, c.currentTime);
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
    g.gain.setValueAtTime(0.06, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.08);
    o.start(c.currentTime); o.stop(c.currentTime + 0.08);
  }
  whoosh(speed: number) {
    const c = this.getCtx();
    const len = Math.floor(c.sampleRate * 0.025);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 500 + speed * 0.5; f.Q.value = 1.2;
    const g = c.createGain();
    src.connect(f); f.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(Math.min(speed / 5000, 0.03), c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.025);
    src.start(c.currentTime); src.stop(c.currentTime + 0.025);
  }
}
const sfx = new SFX();

// ─── Types ───────────────────────────────────────────────────────────────────

interface V2 { x: number; y: number; }

interface WebLine { anchor: V2; ropeLen: number; initialLen: number; age: number; hand: "right" | "left"; }

interface Building {
  x: number; w: number; h: number;
  type: "skyscraper" | "brownstone" | "bodega" | "glass" | "brick" | "church" | "diner" | "walkup" | "marvel" | "laundromat" | "shop" | "pharmacy" | "parking" | "landmark";
  marvelName?: string;
  landmarkId?: string; // "empire_state" | "chrysler" | "times_square"
  color: string; accentColor: string;
  floors: number;
  hasFireEscape: boolean;
  hasAwning: boolean;
  awningColor: string;
  hasDoorman: boolean;
  groundFloor: "storefront" | "restaurant" | "garage" | "lobby" | "none";
  signText: string; signColor: string;
  windowStyle: number; // 0-3
  roofStyle: number; // 0-3
  setbacks: number[]; // heights at which the building steps back (art deco style)
}

interface StreetProp {
  x: number;
  type: "lamp" | "hydrant" | "trash" | "car" | "mailbox" | "tree" | "bench";
  color: string;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; size: number; }

interface TrafficCar {
  x: number;
  lane: number; // 0=near lane (right-moving), 1=far lane (left-moving)
  vx: number;
  color: string;
  type: "sedan" | "taxi" | "suv";
  w: number;
  h: number;
}

interface GameState {
  px: number; py: number;
  vx: number; vy: number;
  webs: WebLine[];
  onGround: boolean;
  buildings: Building[];
  streetProps: StreetProp[];
  traffic: TrafficCar[];
  particles: Particle[];
  camX: number; camY: number;
  time: number;
  genX: number;
  lastTap: number;
  walkPhase: number;
  swingPhase: number;
  bodyAngle: number;    // Current body rotation angle (persists, allows full 360 flips)
  angularVel: number;   // Angular velocity (rad/s) - builds during swing, carries into freefall
  handWorldPositions: { right: V2; left: V2 }; // Actual rendered hand positions in screen space
  usedMarvelNames: Set<string>;
  // Dive mechanics
  timeDilation: number;      // Current time scale (1.0 = normal, 0.85 = slow)
  dilationTimer: number;     // Countdown for dilation effect
  diveBoostArmed: boolean;   // True when player released at apex and is diving
  diveHeight: number;        // Y position when dive started (to measure fall distance)
}

// ─── Constants ───────────────────────────────────────────────────────────────

const GRAVITY = 1600; // Stronger gravity for more dramatic drops before tension catches
const MIN_VX = 180;
const GROUND_Y_OFFSET = 100;
const MAX_WEBS = 2;
const ROPE_MAX = 650; // Longer webs for bigger arcs
const ROPE_MIN = 60;
const JUMP_VY = -500;
const DOUBLE_TAP_MS = 250;
const ZOOM = 1.65;
const MAX_GAP = 120; // Tighter gaps for denser city feel
const MIN_BUILDING_H = 700; // Base height for tall buildings (proper NYC scale)
const MAX_BUILDING_H = 1800; // Tall skyscrapers — Manhattan scale (must be tall enough for full swing arcs)
const SHORT_BUILDING_H = 250; // Short buildings (diners, laundromats, corner stores) — still taller than swing radius

const MARVEL_BUILDINGS: { name: string; type: "marvel"; minW: number; minH: number; color: string; accent: string; desc: string }[] = [
  { name: "FISK TOWER", type: "marvel", minW: 160, minH: 600, color: "#1a1a2a", accent: "#8b7355", desc: "brutalist" },
  { name: "OSCORP", type: "marvel", minW: 140, minH: 550, color: "#0a2a1a", accent: "#33cc66", desc: "glass" },
  { name: "DAILY BUGLE", type: "marvel", minW: 120, minH: 450, color: "#3a2a1a", accent: "#ffcc00", desc: "brick" },
  { name: "STARK TOWER", type: "marvel", minW: 130, minH: 650, color: "#1a1a3a", accent: "#ff3333", desc: "sleek" },
  { name: "SANCTUM", type: "marvel", minW: 100, minH: 380, color: "#2a1a1a", accent: "#ff8800", desc: "ornate" },
  { name: "NELSON & MURDOCK", type: "marvel", minW: 80, minH: 300, color: "#2a2a1a", accent: "#cc9933", desc: "brownstone" },
  { name: "FEAST CENTER", type: "marvel", minW: 90, minH: 280, color: "#1a2a2a", accent: "#66ccff", desc: "community" },
  { name: "RAVENCROFT", type: "marvel", minW: 150, minH: 500, color: "#0a0a1a", accent: "#9933cc", desc: "gothic" },
];

// NYC Landmarks - unique one-off buildings with distinctive silhouettes
const NYC_LANDMARKS: { id: string; name: string; w: number; h: number; color: string; accent: string }[] = [
  { id: "empire_state", name: "EMPIRE STATE", w: 140, h: 1100, color: "#2a2a3a", accent: "#ffcc44" },
  { id: "chrysler", name: "CHRYSLER", w: 110, h: 950, color: "#3a3a4a", accent: "#cccccc" },
  { id: "times_square", name: "TIMES SQUARE", w: 180, h: 500, color: "#1a1a2a", accent: "#ff33ff" },
];
const usedLandmarks = new Set<string>();

const NYC_SIGNS = [
  "TONY'S DELI", "QUEENS LAUNDRY", "99¢ DREAMS", "JADE PALACE",
  "PETE'S COFFEE", "WASH N DRY", "CORNER BODEGA", "LUCKY NAILS",
  "SUBWAY", "PIZZA SLICE", "CHECKS CASHED", "24HR PHARMACY",
  "FRESH FISH", "GOOD EATS", "BARBER SHOP", "FLOWERS",
  "HARDWARE", "LIQUOR", "TACOS AL PASTOR", "HALAL FOOD",
];

const CAR_COLORS = ["#cc3333", "#3366cc", "#33aa33", "#ffcc00", "#555555", "#eeeeee", "#1a1a1a", "#cc6600"];

// ─── Seeded Random ───────────────────────────────────────────────────────────

function sr(seed: number): () => number {
  let s = seed | 0;
  return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}

// ─── IK Solver (2-bone) with anatomical joint constraints ─────────────────────
// Elbow: hinge joint, bends 0-145 degrees (cannot hyperextend)
// Knee: hinge joint, bends 0-140 degrees (cannot hyperextend backward)
// bendDir: +1 = joint bends in positive perpendicular direction, -1 = negative
// For arms: bendDir determines which side the elbow points (backward = correct)
// For legs: bendDir determines which side the knee points (forward = correct)

function solveIK2Bone(
  origin: V2, target: V2, bone1Len: number, bone2Len: number, bendDir: number
): { joint: V2; end: V2 } {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const maxReach = bone1Len + bone2Len;

  // Clamp target to max reach (leave 2% slack to avoid fully degenerate straight limb)
  let tx = target.x, ty = target.y;
  if (dist > maxReach * 0.98) {
    const ratio = (maxReach * 0.98) / dist;
    tx = origin.x + dx * ratio;
    ty = origin.y + dy * ratio;
  }
  // Minimum reach: joint cannot fold past ~145 degrees
  const minReach = Math.abs(bone1Len - bone2Len) + 2;
  const d = Math.max(minReach, Math.min(Math.sqrt((tx - origin.x) ** 2 + (ty - origin.y) ** 2), maxReach * 0.98));

  const angle = Math.atan2(ty - origin.y, tx - origin.x);

  // Law of cosines: angle at origin between bone1 and the line to target
  let cosA = (bone1Len * bone1Len + d * d - bone2Len * bone2Len) / (2 * bone1Len * d);
  cosA = Math.max(-1, Math.min(1, cosA));
  const jointAngle = angle + bendDir * Math.acos(cosA);

  const joint: V2 = {
    x: origin.x + Math.cos(jointAngle) * bone1Len,
    y: origin.y + Math.sin(jointAngle) * bone1Len,
  };

  return { joint, end: { x: tx, y: ty } };
}

// ─── City Generation ─────────────────────────────────────────────────────────

function generateCity(
  startX: number, endX: number,
  existing: { buildings: Building[]; streetProps: StreetProp[] },
  usedMarvel: Set<string>
): { buildings: Building[]; streetProps: StreetProp[] } {
  const r = sr(Math.floor(startX / 41));
  const buildings = [...existing.buildings];
  const streetProps = [...existing.streetProps];

  // Building type distribution: NYC is mostly tall with occasional short ones
  // ~55% tall (skyscraper, glass, brick), ~30% medium (brownstone, walkup, church), ~15% short (bodega, diner, laundromat, shop, pharmacy)
  const tallTypes: Building["type"][] = ["skyscraper", "skyscraper", "skyscraper", "glass", "glass", "brick", "parking"];
  const medTypes: Building["type"][] = ["brownstone", "walkup", "church", "parking"];
  const shortTypes: Building["type"][] = ["bodega", "diner", "laundromat", "shop", "pharmacy"];
  let lastWasShort = false; // prevent consecutive short buildings
  const buildingTypes: Building["type"][] = tallTypes; // placeholder for type inference
  const buildingColors: Record<string, string[]> = {
    skyscraper: ["#1a1a2e", "#16213e", "#0f3460"],
    brownstone: ["#4a3020", "#5a3a2a", "#3a2515"],
    bodega: ["#2a3a2a", "#3a2a1a", "#1a2a3a"],
    glass: ["#1a2a3a", "#0a1a2a", "#1a1a2a"],
    brick: ["#5a2a1a", "#4a3020", "#6a3a2a"],
    church: ["#3a3a3a", "#2a2a2a", "#4a4a4a"],
    diner: ["#3a1a1a", "#1a3a3a", "#3a3a1a"],
    walkup: ["#3a2a20", "#4a3a2a", "#2a2a1a"],
    laundromat: ["#2a2a3a", "#1a2a2a", "#3a2a2a"],
    shop: ["#2a1a2a", "#1a2a1a", "#2a2a1a"],
    pharmacy: ["#1a2a2a", "#2a1a2a", "#1a1a2a"],
    parking: ["#2a2a2a", "#333333", "#1a1a1a"],
    landmark: ["#1a1a2e", "#16213e", "#0f3460"],
  };
  const AWNING_COLORS = ["#cc3333", "#336633", "#333399", "#993333", "#339933", "#996633", "#663399"];

  let x = startX;

  while (x < endX) {
    // Decide if this should be a Marvel building or NYC landmark (rare, unique)
    let bld: Building;
    const marvelChance = r();
    const availableMarvel = MARVEL_BUILDINGS.filter(m => !usedMarvel.has(m.name));
    const availableLandmarks = NYC_LANDMARKS.filter(l => !usedLandmarks.has(l.id));

    if (marvelChance < 0.08 && availableLandmarks.length > 0) {
      // NYC Landmark building
      const lm = availableLandmarks[Math.floor(r() * availableLandmarks.length)];
      usedLandmarks.add(lm.id);
      bld = {
        x, w: lm.w, h: lm.h,
        type: "landmark",
        landmarkId: lm.id,
        color: lm.color,
        accentColor: lm.accent,
        floors: Math.floor(lm.h / 35),
        hasFireEscape: false,
        hasAwning: false,
        awningColor: "",
        hasDoorman: true,
        groundFloor: "lobby" as const,
        signText: lm.name,
        signColor: lm.accent,
        windowStyle: Math.floor(r() * 4),
        roofStyle: 0,
        setbacks: lm.id === "empire_state" ? [lm.h * 0.5, lm.h * 0.7, lm.h * 0.85] : lm.id === "chrysler" ? [lm.h * 0.6, lm.h * 0.8] : [],
      };
    } else if (marvelChance < 0.25 && availableMarvel.length > 0) {
      const marvel = availableMarvel[Math.floor(r() * availableMarvel.length)];
      usedMarvel.add(marvel.name);
      const w = marvel.minW + r() * 40;
      const h = marvel.minH + r() * 100;
      bld = {
        x, w, h,
        type: "marvel",
        marvelName: marvel.name,
        color: marvel.color,
        accentColor: marvel.accent,
        floors: Math.floor(h / 35),
        hasFireEscape: false,
        hasAwning: false,
        awningColor: "",
        hasDoorman: true,
        groundFloor: "lobby" as const,
        signText: marvel.name,
        signColor: marvel.accent,
        windowStyle: Math.floor(r() * 4),
        roofStyle: Math.floor(r() * 4),
        setbacks: h > 500 ? [h * 0.6, h * 0.8] : [],
      };
    } else {
      // Pick type with distribution: 55% tall, 30% medium, 15% short (never consecutive short)
      let type: Building["type"];
      const typeRoll = r();
      if (lastWasShort || typeRoll < 0.55) {
        type = tallTypes[Math.floor(r() * tallTypes.length)];
        lastWasShort = false;
      } else if (typeRoll < 0.85) {
        type = medTypes[Math.floor(r() * medTypes.length)];
        lastWasShort = false;
      } else {
        type = shortTypes[Math.floor(r() * shortTypes.length)];
        lastWasShort = true;
      }
      const colors = buildingColors[type];
      const color = colors[Math.floor(r() * colors.length)];

      let w: number, h: number;
      switch (type) {
        case "skyscraper": w = 80 + r() * 120; h = MIN_BUILDING_H + r() * (MAX_BUILDING_H - MIN_BUILDING_H); break;
        case "brownstone": w = 50 + r() * 35; h = 450 + r() * 250; break;
        case "bodega": w = 35 + r() * 25; h = SHORT_BUILDING_H + r() * 100; break;
        case "glass": w = 100 + r() * 100; h = MIN_BUILDING_H + r() * 800; break;
        case "brick": w = 60 + r() * 60; h = MIN_BUILDING_H + r() * 500; break;
        case "church": w = 70 + r() * 40; h = 450 + r() * 200; break;
        case "diner": w = 45 + r() * 25; h = SHORT_BUILDING_H + r() * 80; break;
        case "walkup": w = 45 + r() * 30; h = 450 + r() * 300; break;
        case "laundromat": w = 50 + r() * 30; h = SHORT_BUILDING_H + r() * 80; break;
        case "shop": w = 35 + r() * 25; h = SHORT_BUILDING_H + r() * 90; break;
        case "pharmacy": w = 45 + r() * 25; h = SHORT_BUILDING_H + r() * 80; break;
        case "parking": w = 100 + r() * 60; h = 350 + r() * 200; break;
        default: w = 80; h = MIN_BUILDING_H; break;
      }

      const signIdx = Math.floor(r() * NYC_SIGNS.length);
      const signColors = ["#ff3333", "#33ff66", "#ffcc00", "#ff66cc", "#66ccff", "#ff8800"];

      // Short buildings get awnings (storefronts)
      const isShort = ["bodega", "diner", "laundromat", "shop", "pharmacy"].includes(type);
      const hasAwning = isShort && r() < 0.85;
      const isParking = type === "parking";

      // Ground floor type
      let groundFloor: Building["groundFloor"] = "none";
      if (isShort) groundFloor = r() < 0.6 ? "storefront" : "restaurant";
      else if (isParking) groundFloor = "garage";
      else if (h > 500 && r() < 0.4) groundFloor = "lobby";

      // Setbacks for tall buildings (art deco style)
      let setbacks: number[] = [];
      if (h > 600 && r() < 0.5) {
        setbacks = [h * (0.55 + r() * 0.1)];
        if (h > 800 && r() < 0.4) setbacks.push(h * (0.75 + r() * 0.1));
      }

      bld = {
        x, w, h, type, color,
        accentColor: signColors[Math.floor(r() * signColors.length)],
        floors: Math.floor(h / 35),
        hasFireEscape: r() < 0.5 && type !== "glass" && !isShort && !isParking,
        hasAwning,
        awningColor: AWNING_COLORS[Math.floor(r() * AWNING_COLORS.length)],
        hasDoorman: !isShort && !isParking && h > 400 && r() < 0.3,
        groundFloor,
        signText: NYC_SIGNS[signIdx],
        signColor: signColors[Math.floor(r() * signColors.length)],
        windowStyle: Math.floor(r() * 4),
        roofStyle: Math.floor(r() * 4),
        setbacks,
      };
    }

    buildings.push(bld);

    // Street props: dense population along building frontage AND in gaps
    const gap = 10 + r() * Math.min(MAX_GAP - 10, 60); // Tighter gaps for denser city

    // Props along the building frontage (every ~40-60px)
    const frontageStep = 40 + r() * 20;
    for (let fp = x + 15; fp < x + bld.w - 15; fp += frontageStep) {
      const roll = r();
      if (roll < 0.4) streetProps.push({ x: fp, type: "lamp", color: "#ffdd88" });
      else if (roll < 0.55) streetProps.push({ x: fp, type: "tree", color: "#225522" });
      else if (roll < 0.65) streetProps.push({ x: fp, type: "trash", color: "#447744" });
      else if (roll < 0.72) streetProps.push({ x: fp, type: "bench", color: "#664422" });
      else if (roll < 0.78) streetProps.push({ x: fp, type: "hydrant", color: "#cc2222" });
      else if (roll < 0.83) streetProps.push({ x: fp, type: "mailbox", color: "#2244aa" });
    }

    // Parked cars along curb (every ~80px on building frontage)
    for (let cp = x + 30; cp < x + bld.w - 30; cp += 60 + r() * 40) {
      if (r() < 0.6) streetProps.push({ x: cp, type: "car", color: CAR_COLORS[Math.floor(r() * CAR_COLORS.length)] });
    }

    // Props in the gap between buildings
    if (r() < 0.8) streetProps.push({ x: x + bld.w + gap * 0.3, type: "lamp", color: "#ffdd88" });
    if (r() < 0.4) streetProps.push({ x: x + bld.w + gap * 0.6, type: "hydrant", color: "#cc2222" });
    if (r() < 0.35) streetProps.push({ x: x + bld.w + gap * 0.5, type: "trash", color: "#447744" });
    if (r() < 0.3) streetProps.push({ x: x + bld.w + gap * 0.4, type: "mailbox", color: "#2244aa" });
    if (r() < 0.25) streetProps.push({ x: x + bld.w + gap * 0.7, type: "tree", color: "#225522" });
    if (r() < 0.2) streetProps.push({ x: x + bld.w + gap * 0.5, type: "bench", color: "#664422" });

    x += bld.w + gap;
  }

  return { buildings, streetProps };
}

// ─── Rendering Helpers ───────────────────────────────────────────────────────

/** Diagonal hatching that fades from dark to light */
function drawDiagonalHatch(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  maxAlpha: number, spacing: number
) {
  // No clip rect -- lines fade smoothly via alpha gradient.
  // Lines are darkest at the shadow origin (left edge) and fade to zero
  // toward the right. Vertical edges also fade (top/bottom) so there's
  // never a hard boundary.
  const diagLen = w + h;
  for (let i = 0; i < diagLen; i += spacing) {
    // Horizontal progress: 0 at left edge (darkest), 1 at right edge (invisible)
    const hProgress = i / diagLen;
    // Core fade: strongest at origin, fading toward light side
    const coreFade = 1 - hProgress;
    // Edge softness: fade out near top and bottom boundaries
    // Compute where this line intersects the region
    const lineStartX = Math.max(x, x + i - h);
    const lineEndX = Math.min(x + w, x + i);
    if (lineStartX >= lineEndX) continue;

    // Draw the line in short segments with per-segment alpha for soft edges
    const segCount = Math.max(1, Math.ceil((lineEndX - lineStartX) / 6));
    const segLen = (lineEndX - lineStartX) / segCount;

    for (let s = 0; s < segCount; s++) {
      const sx = lineStartX + s * segLen;
      const ex = sx + segLen;
      let sy = y + (i - (sx - x));
      let ey = y + (i - (ex - x));
      // Clamp to rect bounds
      if (sy < y || ey < y || sy > y + h || ey > y + h) continue;

      // Vertical edge fade: how close to top/bottom boundary
      const midY = (sy + ey) / 2;
      const vertDist = Math.min(midY - y, y + h - midY);
      const vertFade = Math.min(1, vertDist / (h * 0.15)); // soft 15% edge

      // Horizontal edge fade: how close to right boundary
      const midX = (sx + ex) / 2;
      const horizDist = (x + w) - midX;
      const horizFade = Math.min(1, horizDist / (w * 0.2)); // soft 20% right edge

      const alpha = maxAlpha * coreFade * vertFade * horizFade;
      if (alpha < 0.015) continue;

      ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }
}

/** Ben-Day dots: largest at highlight center, smoothly shrinking to nothing at edges.
 *  No hard clip boundary -- dots simply become radius 0 before reaching any edge. */
function drawBenDayDots(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  maxRadius: number, spacing: number, color: string
) {
  // Highlight center: upper-right quadrant (where light hits)
  const cx = x + w * 0.7;
  const cy = y + h * 0.3;
  // Max distance from center to farthest corner
  const maxDist = Math.sqrt(w * w + h * h) * 0.6;

  for (let dy = 0; dy < h; dy += spacing) {
    for (let dx = 0; dx < w; dx += spacing) {
      const px = x + dx;
      const py = y + dy;

      // Distance from highlight center determines dot size
      const dist = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
      const distFade = 1 - (dist / maxDist);

      // Edge proximity fade: dots shrink near all 4 edges (never escape bounds)
      const edgeL = dx / (w * 0.2);
      const edgeR = (w - dx) / (w * 0.2);
      const edgeT = dy / (h * 0.15);
      const edgeB = (h - dy) / (h * 0.15);
      const edgeFade = Math.min(1, edgeL, edgeR, edgeT, edgeB);

      const radius = maxRadius * Math.max(0, distFade) * Math.max(0, edgeFade);
      if (radius < 0.2) continue;

      // Alpha also fades with distance for extra softness
      const alpha = Math.min(1, distFade * 1.2) * Math.max(0, edgeFade);
      if (alpha < 0.05) continue;

      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** Multi-pass cel-shaded outline: shadow → fill → ink */
function drawCelShape(
  ctx: CanvasRenderingContext2D,
  drawFn: (ctx: CanvasRenderingContext2D) => void,
  fillColor: string, outlineColor: string, shadowOffset: number
) {
  // Shadow layer
  ctx.save();
  ctx.translate(shadowOffset, shadowOffset);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  drawFn(ctx);
  ctx.fill();
  ctx.restore();

  // Fill
  ctx.fillStyle = fillColor;
  drawFn(ctx);
  ctx.fill();

  // Ink outline (thicker)
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2.5;
  drawFn(ctx);
  ctx.stroke();
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const rafRef = useRef<number>(0);
  const lastTRef = useRef<number>(0);
  const [paused, setPaused] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const pausedRef = useRef(false);
  const debugRef = useRef(false);

  // Keep refs in sync with state for use inside callbacks
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { debugRef.current = debugMode; }, [debugMode]);

  const init = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const usedMarvel = new Set<string>();
    const city = generateCity(-200, 3000, { buildings: [], streetProps: [] }, usedMarvel);

    stateRef.current = {
      px: 200, py: (canvas.height / (window.devicePixelRatio || 1)) / ZOOM - GROUND_Y_OFFSET - 30, // on ground (groundY - feetOffset)
      vx: 250, vy: 0,
      webs: [],
      onGround: true,
      buildings: city.buildings,
      streetProps: city.streetProps,
      traffic: [],
      particles: [],
      camX: 0, camY: 0,
      time: 0,
      genX: 3000,
      lastTap: 0,
      walkPhase: 0,
      swingPhase: 0,
      bodyAngle: 0,
      angularVel: 0,
      handWorldPositions: { right: { x: 0, y: 0 }, left: { x: 0, y: 0 } },
      usedMarvelNames: usedMarvel,
      timeDilation: 1.0,
      dilationTimer: 0,
      diveBoostArmed: false,
      diveHeight: 0,
    };
  }, []);

  const findGrapple = useCallback((state: GameState, canvas: HTMLCanvasElement): V2 | null => {
    const groundY = (canvas.height / (window.devicePixelRatio || 1)) / ZOOM - GROUND_Y_OFFSET;
    let best: V2 | null = null;
    let bestScore = -Infinity;

    for (const b of state.buildings) {
      const screenBx = b.x - state.camX;
      if (screenBx + b.w < -200 || screenBx > (canvas.width / (window.devicePixelRatio || 1)) / ZOOM + 300) continue;

      const roofY = groundY - b.h;
      const points: V2[] = [
        // Rooftop edges (ON the roof, not above it)
        { x: b.x + 5, y: roofY + 2 },
        { x: b.x + b.w - 5, y: roofY + 2 },
        { x: b.x + b.w / 2, y: roofY + 2 },
        // Upper ledges (on the building face)
        { x: b.x + b.w - 3, y: roofY + b.h * 0.15 },
        { x: b.x + 3, y: roofY + b.h * 0.15 },
        // Mid-building cornices
        { x: b.x + b.w / 2, y: roofY + b.h * 0.3 },
        { x: b.x + 5, y: roofY + b.h * 0.35 },
        { x: b.x + b.w - 5, y: roofY + b.h * 0.35 },
      ];

      if (b.h > 400) {
        // Tall buildings get more anchor points along the face
        points.push({ x: b.x + b.w / 2, y: roofY + b.h * 0.1 });
        points.push({ x: b.x + b.w - 5, y: roofY + b.h * 0.2 });
        points.push({ x: b.x + 5, y: roofY + b.h * 0.45 });
        points.push({ x: b.x + b.w * 0.25, y: roofY + b.h * 0.15 });
        points.push({ x: b.x + b.w * 0.75, y: roofY + b.h * 0.25 });
      }

      // Setback ledge anchors (art deco steps)
      if (b.setbacks && b.setbacks.length > 0) {
        for (const sbH of b.setbacks) {
          const sbY = groundY - sbH;
          points.push({ x: b.x + 10, y: sbY });
          points.push({ x: b.x + b.w - 10, y: sbY });
          points.push({ x: b.x + b.w / 2, y: sbY });
        }
      }

      // Landmark-specific anchors
      if (b.type === "landmark") {
        // Extra points along the full height for very tall landmarks
        for (let frac = 0.1; frac < 0.8; frac += 0.15) {
          points.push({ x: b.x + b.w * 0.3, y: roofY + b.h * frac });
          points.push({ x: b.x + b.w * 0.7, y: roofY + b.h * frac });
        }
      }

      if (b.hasFireEscape) {
        for (let fy = 0.12; fy < 0.6; fy += 0.12) {
          points.push({ x: b.x + 8, y: roofY + b.h * fy });
        }
      }

      for (const p of points) {
        if (p.y >= state.py - 20) continue;
        const dx = p.x - state.px;
        const dy = p.y - state.py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > ROPE_MAX || dist < ROPE_MIN) continue;

        const ahead = dx > 0 ? 100 : -30;
        const above = -dy * 0.5;
        const close = -dist * 0.2;
        const score = ahead + above + close;

        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }

    // NO off-screen fallback — only building anchors
    return best;
  }, []);

  const update = useCallback((dt: number) => {
    const state = stateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;
    dt = Math.min(dt, 0.033);
    state.time += dt;

    const groundY = (canvas.height / (window.devicePixelRatio || 1)) / ZOOM - GROUND_Y_OFFSET;

    // Time dilation decay
    if (state.dilationTimer > 0) {
      state.dilationTimer -= dt;
      if (state.dilationTimer <= 0) {
        state.dilationTimer = 0;
        state.timeDilation = 1.0;
      }
    }

    // Gravity with dive ramp: when in freefall (no webs) and falling fast, increase gravity
    // This creates the "gut-drop" roller coaster feel
    if (!state.onGround) {
      let gravMult = 1.0;
      // Dive ramp: if no webs and falling (vy > 200), ramp gravity up to 1.4x
      if (state.webs.length === 0 && state.vy > 200) {
        gravMult = 1.0 + Math.min((state.vy - 200) / 600, 0.4); // 1.0 to 1.4x
      }
      state.vy += GRAVITY * gravMult * dt;
    }

    // Web physics: rope with slack and tension
    // When distance < ropeLen: no constraint (freefall with slack)
    // When distance >= ropeLen: tension force pulls toward arc (pendulum)
    // This gives the "drop then catch" feel instead of rigid stick behavior
    if (state.webs.length > 0) {
      // Apply velocity first (freefall portion)
      state.px += state.vx * dt;
      state.py += state.vy * dt;

      for (const web of state.webs) {
        web.age += dt;
        const dx = state.px - web.anchor.x;
        const dy = state.py - web.anchor.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > web.ropeLen) {
          // Rope is taut: apply tension constraint
          // Position correction: snap back to rope length
          const nx = dx / dist;
          const ny = dy / dist;
          state.px = web.anchor.x + nx * web.ropeLen;
          state.py = web.anchor.y + ny * web.ropeLen;

          // Velocity correction: remove radial component (keep tangential)
          // This converts linear momentum into angular momentum (pendulum)
          const radialVel = state.vx * nx + state.vy * ny;
          if (radialVel > 0) {
            // Only remove outward radial velocity (tension can't push)
            state.vx -= radialVel * nx;
            state.vy -= radialVel * ny;
          }

          // Slight centripetal boost for satisfying swing speed
          const tangentialSpeed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
          if (tangentialSpeed > 50) {
            state.vx *= 1.001;
            state.vy *= 1.001;
          }
        }
        // else: rope has slack, no constraint applied (character falls freely)

        // Reel-in: slowly shorten rope at 3px/s until it reaches 75% of initial length
        const reelTarget = web.initialLen * 0.75;
        if (web.ropeLen > reelTarget) {
          web.ropeLen = Math.max(reelTarget, web.ropeLen - 3 * dt);
        }
      }

      state.onGround = false;
      state.swingPhase += dt * 3;

      // While attached to web: body orientation combines hanging + lean toward travel direction
      // The web-holding arm should be the LEADING arm (facing direction of travel)
      if (state.webs.length > 0) {
        const web = state.webs[0];
        const dx = state.px - web.anchor.x;
        const dy = state.py - web.anchor.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 1) {
          // Base: hang from rope (feet away from anchor)
          const hangAngle = Math.atan2(dy, dx) - Math.PI / 2;
          // Lean: tilt body toward velocity direction so web arm leads
          // When moving right fast, lean right (positive rotation)
          // When moving left fast, lean left (negative rotation)
          const speed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
          const velAngle = Math.atan2(state.vy, state.vx);
          // Lean amount scales with speed (more speed = more lean)
          const leanAmount = Math.min(speed / 600, 0.6);
          // Blend hang angle with velocity-based lean
          // At low speed: mostly hang. At high speed: lean into travel direction
          let targetAngle = hangAngle + Math.sin(velAngle - hangAngle) * leanAmount;
          state.bodyAngle = targetAngle;
        }
        // Kill angular velocity while attached (rope prevents spinning)
        state.angularVel = 0;
      }
    } else {
      state.px += state.vx * dt;
      state.py += state.vy * dt;
      // In freefall: angular velocity persists from release seed
      // Very light drag so flips complete naturally without fighting
      state.angularVel *= (1 - 0.3 * dt); // gentle drag, won't kill a flip mid-rotation
    }

    // Integrate body angle from angular velocity
    state.bodyAngle += state.angularVel * dt;

    // On ground: quickly return to upright
    if (state.onGround) {
      state.bodyAngle *= (1 - 8 * dt); // fast decay to 0
      state.angularVel = 0;
    }

    // Forward momentum
    if (state.vx < MIN_VX) {
      state.vx += 250 * dt;
    }

    // Ground collision: character origin is at torso center, feet extend below
    // The feet position depends on body angle. When upright (angle=0), feet are directly below.
    // When rotated, the effective vertical extent is reduced by cos(angle).
    // Use the full upright offset as the collision boundary (most generous) so he never clips through.
    // At 0.95 scale: hip(8) + thigh(11) + shin(10) + foot(2.5) ≈ 31.5 * 0.95 ≈ 30
    const feetOffset = 30;
    // Near-ground detection: start correcting body angle when close to ground
    const nearGroundThreshold = groundY - feetOffset - 40;
    if (state.py >= nearGroundThreshold && state.webs.length === 0) {
      // Gradually snap body upright as we approach ground
      const groundProximity = Math.min(1, (state.py - nearGroundThreshold) / 40);
      state.bodyAngle *= (1 - groundProximity * 0.3);
      state.angularVel *= (1 - groundProximity * 0.5);
    }
    if (state.py >= groundY - feetOffset) {
      state.py = groundY - feetOffset;
      if (state.vy > 100) {
        // Small bounce only on hard landing
        state.vy = -Math.abs(state.vy) * 0.15;
      } else {
        state.vy = 0;
      }
      state.onGround = true;
      state.bodyAngle = 0; // Snap upright on ground
      state.angularVel = 0;
      state.vx *= 0.98;
      state.walkPhase += state.vx * dt * 0.012;
      if (state.webs.length > 0) state.webs = [];
    } else {
      state.onGround = false;
    }

    // Ceiling
    if (state.py < 10) { state.py = 10; state.vy = Math.abs(state.vy) * 0.1; }

    // Camera (zoomed in, follows with lead)
    const targetCamX = state.px - ((canvas.width / (window.devicePixelRatio || 1)) / ZOOM) * 0.3;
    // Vertical camera: only track upward when player is above 35% of screen height
    const zh_cam = (canvas.height / (window.devicePixelRatio || 1)) / ZOOM;
    const groundY_cam = zh_cam - GROUND_Y_OFFSET;
    const screenThreshold = groundY_cam * 0.35; // start tracking when player is above this world-Y
    const targetCamY = state.py < screenThreshold ? state.py - screenThreshold : 0;
    state.camY += (targetCamY - state.camY) * 2.5 * dt;
    state.camX += (targetCamX - state.camX) * 3.5 * dt;

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 400 * dt; p.life -= dt * 3;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // World gen
    if (state.px + 2000 > state.genX) {
      const city = generateCity(state.genX, state.genX + 2000, {
        buildings: state.buildings, streetProps: state.streetProps,
      }, state.usedMarvelNames);
      state.buildings = city.buildings;
      state.streetProps = city.streetProps;
      state.genX += 2000;
    }

    // ─── Traffic: spawn, move, cull ───
    // Spawn new traffic cars ahead of camera
    const trafficViewRight = state.camX + (canvas.width / (window.devicePixelRatio || 1)) / ZOOM + 200;
    const trafficViewLeft = state.camX - 200;
    if (state.traffic.length < 12) {
      // Spawn from right side (near lane, moving right) or left side (far lane, moving left)
      if (Math.random() < 0.4 * dt * 60) {
        const lane = Math.random() < 0.5 ? 0 : 1;
        const spawnX = lane === 0 ? trafficViewRight + Math.random() * 100 : trafficViewLeft - Math.random() * 100;
        const baseSpeed = 120 + Math.random() * 130;
        const vx = lane === 0 ? -baseSpeed : baseSpeed; // lane 0 comes from right (oncoming), lane 1 goes right
        const types: TrafficCar["type"][] = ["sedan", "sedan", "taxi", "suv"];
        const type = types[Math.floor(Math.random() * types.length)];
        const color = type === "taxi" ? "#ffcc00" : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];
        const w = type === "suv" ? 48 : 38;
        const h = type === "suv" ? 16 : 12;
        state.traffic.push({ x: spawnX, lane, vx, color, type, w, h });
      }
    }
    // Move traffic
    for (const car of state.traffic) {
      car.x += car.vx * dt;
    }
    // Cull traffic that left the view
    state.traffic = state.traffic.filter(c => c.x > state.camX - 400 && c.x < state.camX + (canvas.width / (window.devicePixelRatio || 1)) / ZOOM + 400);

    // Cull behind camera
    state.buildings = state.buildings.filter(b => b.x + b.w > state.camX - 300);
    state.streetProps = state.streetProps.filter(p => p.x > state.camX - 300);

    // Whoosh
    const speed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
    if (speed > 450 && Math.random() < 0.015) sfx.whoosh(speed);
  }, []);

  const drawBuilding = useCallback((ctx: CanvasRenderingContext2D, b: Building, groundY: number, camX: number, time: number) => {
    const bx = b.x - camX;
    const by = groundY - b.h;

    // ─── Multi-pass: Drop shadow (offset right+down = light from upper-left... 
    //     Actually: light source is upper-RIGHT (moon). Shadow falls LEFT+DOWN.
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(bx - 3, by + 3, b.w, b.h);

    // ─── Fill ───
    ctx.fillStyle = b.color;
    ctx.fillRect(bx, by, b.w, b.h);

    // ─── Brick texture for brick-type buildings ───
    if (b.type === "brick" || b.type === "brownstone") {
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 0.4;
      const brickH = 6, brickW = 14;
      for (let row = 0; row < Math.floor(b.h / brickH); row++) {
        const yy = by + row * brickH;
        // Horizontal mortar line
        ctx.beginPath();
        ctx.moveTo(bx, yy); ctx.lineTo(bx + b.w, yy);
        ctx.stroke();
        // Vertical mortar (offset every other row)
        const offset = (row % 2) * (brickW / 2);
        for (let col = 0; col < Math.ceil(b.w / brickW) + 1; col++) {
          const xx = bx + col * brickW + offset;
          if (xx > bx && xx < bx + b.w) {
            ctx.beginPath();
            ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + brickH);
            ctx.stroke();
          }
        }
      }
    }

    // ─── Building surface texture: procedural jitter/noise ───
    // Gives the building a hand-painted, messy brush feel
    const rng = sr(Math.floor(b.x * 7.3 + b.h * 2.1));
    ctx.globalAlpha = 0.12;
    // Horizontal streaks (like weathering)
    for (let ty = 0; ty < b.h; ty += 3 + rng() * 4) {
      const streak = rng();
      if (streak > 0.4) continue;
      const sx = bx + rng() * b.w * 0.3;
      const sw = b.w * (0.2 + rng() * 0.6);
      ctx.fillStyle = rng() > 0.5 ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.15)";
      ctx.fillRect(sx, by + ty, sw, 1 + rng() * 2);
    }
    // Vertical drip marks
    for (let i = 0; i < 6; i++) {
      const dx = bx + rng() * b.w;
      const dh = 20 + rng() * 60;
      const dy = by + rng() * (b.h - dh);
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.fillRect(dx, dy, 1, dh);
    }
    // Color variation patches
    for (let i = 0; i < 4; i++) {
      const px = bx + rng() * (b.w - 20);
      const py2 = by + rng() * (b.h - 30);
      const pw = 10 + rng() * 25;
      const ph = 10 + rng() * 25;
      ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,200,0.06)" : "rgba(0,0,50,0.08)";
      ctx.fillRect(px, py2, pw, ph);
    }
    ctx.globalAlpha = 1;

    // ─── Diagonal hatching (shadow side = LEFT, where light doesn't reach) ───
    drawDiagonalHatch(ctx, bx, by, b.w * 0.35, b.h, 0.35, 3.5);

    // ─── Ben-Day dots (highlight side = RIGHT, where moonlight hits) ───
    drawBenDayDots(ctx, bx + b.w * 0.55, by, b.w * 0.45, b.h, 1.8, 6, "rgba(255,255,255,0.07)")

    // ─── Ink outline ───
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, b.w, b.h);

    // ─── Windows (world-space anchored: use building x + grid col/row for stable pattern) ───
    const winSpacingX = b.windowStyle < 2 ? 14 : 18;
    const winSpacingY = 30;
    const winW = b.windowStyle < 2 ? 6 : 10;
    const winH = b.windowStyle < 2 ? 8 : 12;
    const nCols = Math.floor((b.w - 20) / winSpacingX);
    const nRows = Math.floor((b.h - 50) / winSpacingY);

    for (let row = 0; row < nRows; row++) {
      for (let col = 0; col < nCols; col++) {
        // Stable lit/unlit based on building world position + grid index
        const seed = b.x * 0.13 + col * 7.3 + row * 4.7;
        const lit = Math.sin(seed) > 0.15;
        const drawX = bx + 10 + col * winSpacingX;
        const drawY = by + 20 + row * winSpacingY;
        const cx = drawX + winW / 2;
        const cy = drawY + winH / 2;
        if (lit) {
          // Radial glow (like lamp lights) - warm bloom emanating from window
          const warmth = Math.sin(seed * 2.1 + 0.5);
          const baseColor = warmth > 0.3 ? [255, 204, 68] : warmth > -0.2 ? [68, 170, 255] : [255, 102, 136];
          // Outer glow halo
          const glowR = Math.max(winW, winH) * 1.2;
          const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
          glow.addColorStop(0, `rgba(${baseColor[0]},${baseColor[1]},${baseColor[2]},0.6)`);
          glow.addColorStop(0.4, `rgba(${baseColor[0]},${baseColor[1]},${baseColor[2]},0.25)`);
          glow.addColorStop(1, `rgba(${baseColor[0]},${baseColor[1]},${baseColor[2]},0)`);
          ctx.fillStyle = glow;
          ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);
          // Window core (bright center)
          ctx.fillStyle = `rgba(${Math.min(255, baseColor[0] + 40)},${Math.min(255, baseColor[1] + 40)},${Math.min(255, baseColor[2] + 40)},0.9)`;
          ctx.fillRect(drawX, drawY, winW, winH);
          // Window panes (mullion grid) on ~40% of lit windows
          if (Math.sin(seed * 3.3) > 0.2) {
            ctx.strokeStyle = "rgba(0,0,0,0.4)";
            ctx.lineWidth = 0.5;
            // Vertical mullion
            ctx.beginPath();
            ctx.moveTo(drawX + winW / 2, drawY);
            ctx.lineTo(drawX + winW / 2, drawY + winH);
            ctx.stroke();
            // Horizontal mullion
            ctx.beginPath();
            ctx.moveTo(drawX, drawY + winH / 2);
            ctx.lineTo(drawX + winW, drawY + winH / 2);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = "rgba(10,10,20,0.5)";
          ctx.fillRect(drawX, drawY, winW, winH);
          // Dark window panes visible
          ctx.strokeStyle = "rgba(40,40,60,0.4)";
          ctx.lineWidth = 0.4;
          ctx.strokeRect(drawX, drawY, winW, winH);
          if (Math.sin(seed * 3.3) > 0.1) {
            ctx.beginPath();
            ctx.moveTo(drawX + winW / 2, drawY);
            ctx.lineTo(drawX + winW / 2, drawY + winH);
            ctx.stroke();
          }
        }
      }
    }

    // ─── Fire escape ───
    if (b.hasFireEscape) {
      const feX = bx + 8;
      ctx.strokeStyle = "#333";
      ctx.lineWidth = 1.5;
      for (let fy = by + 50; fy < by + b.h - 40; fy += 50) {
        // Platform
        ctx.beginPath();
        ctx.moveTo(feX, fy); ctx.lineTo(feX + 18, fy);
        ctx.stroke();
        // Railing
        ctx.beginPath();
        ctx.moveTo(feX, fy); ctx.lineTo(feX, fy - 12);
        ctx.moveTo(feX + 18, fy); ctx.lineTo(feX + 18, fy - 12);
        ctx.stroke();
        // Ladder
        ctx.beginPath();
        ctx.moveTo(feX + 7, fy); ctx.lineTo(feX + 7, fy + 45);
        ctx.moveTo(feX + 11, fy); ctx.lineTo(feX + 11, fy + 45);
        ctx.stroke();
      }
    }

    // ─── Ground floor rendering (diverse storefronts, restaurants, garages, lobbies) ───
    const gfY = by + b.h - 45; // ground floor zone (bottom 45px)
    const gfH = 45;

    if (b.groundFloor === "garage" || b.type === "parking") {
      // Parking garage: striped gate, dark interior
      ctx.fillStyle = "#111";
      ctx.fillRect(bx + 4, gfY + 5, b.w - 8, gfH - 5);
      // Horizontal stripes (yellow/black gate)
      for (let sy = gfY + 8; sy < gfY + gfH - 2; sy += 6) {
        ctx.fillStyle = sy % 12 < 6 ? "#ccaa00" : "#222";
        ctx.fillRect(bx + 4, sy, b.w - 8, 3);
      }
      // "PARKING" sign
      ctx.font = "bold 6px monospace";
      ctx.fillStyle = "#ffcc00";
      ctx.fillText("PARKING", bx + b.w / 2 - 18, gfY + 3);
      // Gate outline
      ctx.strokeStyle = "#444";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + 4, gfY + 5, b.w - 8, gfH - 5);
    } else if (b.groundFloor === "lobby") {
      // Lobby: glass doors, marble-ish floor, canopy
      const lobbyW = Math.min(b.w - 10, 50);
      const lobbyX = bx + (b.w - lobbyW) / 2;
      // Canopy
      ctx.fillStyle = "#222";
      ctx.fillRect(lobbyX - 5, gfY, lobbyW + 10, 4);
      // Glass doors
      ctx.fillStyle = "rgba(80,120,160,0.5)";
      ctx.fillRect(lobbyX, gfY + 5, lobbyW, gfH - 8);
      // Door frame
      ctx.strokeStyle = "#888";
      ctx.lineWidth = 1;
      ctx.strokeRect(lobbyX, gfY + 5, lobbyW, gfH - 8);
      // Center divider
      ctx.beginPath();
      ctx.moveTo(lobbyX + lobbyW / 2, gfY + 5);
      ctx.lineTo(lobbyX + lobbyW / 2, gfY + gfH - 3);
      ctx.stroke();
      // Interior light
      const lobbyGlow = ctx.createLinearGradient(lobbyX, gfY + 5, lobbyX, gfY + gfH);
      lobbyGlow.addColorStop(0, "rgba(255,220,150,0.2)");
      lobbyGlow.addColorStop(1, "rgba(255,200,100,0.05)");
      ctx.fillStyle = lobbyGlow;
      ctx.fillRect(lobbyX, gfY + 5, lobbyW, gfH - 8);
    } else if (b.groundFloor === "restaurant") {
      // Restaurant: large window, warm interior, table silhouettes
      ctx.fillStyle = "rgba(40,30,20,0.8)";
      ctx.fillRect(bx + 4, gfY + 8, b.w - 8, gfH - 10);
      // Warm interior glow
      const restGlow = ctx.createLinearGradient(bx + 4, gfY + 8, bx + 4, gfY + gfH);
      restGlow.addColorStop(0, "rgba(255,180,80,0.3)");
      restGlow.addColorStop(1, "rgba(200,100,30,0.1)");
      ctx.fillStyle = restGlow;
      ctx.fillRect(bx + 4, gfY + 8, b.w - 8, gfH - 10);
      // Table silhouettes
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      for (let tx = bx + 10; tx < bx + b.w - 15; tx += 18) {
        ctx.fillRect(tx, gfY + gfH - 14, 8, 2); // table top
        ctx.fillRect(tx + 3, gfY + gfH - 12, 2, 8); // table leg
      }
      // Window frame
      ctx.strokeStyle = "#333";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 4, gfY + 8, b.w - 8, gfH - 10);
    } else if (b.groundFloor === "storefront" || b.hasAwning) {
      // Storefront with awning
      const awningY = gfY;
      const awningW = b.w - 6;
      const awningH = 10;
      ctx.fillStyle = b.awningColor;
      ctx.beginPath();
      ctx.moveTo(bx + 3, awningY);
      ctx.lineTo(bx + 3 + awningW, awningY);
      ctx.lineTo(bx + 3 + awningW - 3, awningY + awningH);
      ctx.lineTo(bx + 6, awningY + awningH);
      ctx.closePath();
      ctx.fill();
      // Stripes
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.lineWidth = 0.6;
      for (let s = 0; s < Math.floor(awningW / 7); s++) {
        if (s % 2 === 0) continue;
        const sx = bx + 3 + s * 7;
        ctx.beginPath(); ctx.moveTo(sx, awningY); ctx.lineTo(sx - 1, awningY + awningH); ctx.stroke();
      }
      ctx.strokeStyle = "#000"; ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(bx + 3, awningY); ctx.lineTo(bx + 3 + awningW, awningY);
      ctx.lineTo(bx + 3 + awningW - 3, awningY + awningH); ctx.lineTo(bx + 6, awningY + awningH);
      ctx.closePath(); ctx.stroke();
      // Plate glass window below awning
      const sfWinY = awningY + awningH + 2;
      const sfWinH = gfH - awningH - 5;
      if (sfWinH > 4) {
        ctx.fillStyle = "rgba(60,80,100,0.6)";
        ctx.fillRect(bx + 5, sfWinY, b.w - 10, sfWinH);
        const intGlow = ctx.createLinearGradient(bx + 5, sfWinY, bx + 5, sfWinY + sfWinH);
        intGlow.addColorStop(0, "rgba(255,200,100,0.15)");
        intGlow.addColorStop(1, "rgba(255,150,50,0.05)");
        ctx.fillStyle = intGlow;
        ctx.fillRect(bx + 5, sfWinY, b.w - 10, sfWinH);
        ctx.strokeStyle = "#222"; ctx.lineWidth = 0.6;
        ctx.strokeRect(bx + 5, sfWinY, b.w - 10, sfWinH);
      }
    }

    // ─── Doorman (tall buildings with lobbies) ───
    if (b.hasDoorman) {
      const dmX = bx + b.w / 2 + 28;
      const dmY = by + b.h - 18;
      // Body (dark uniform)
      ctx.fillStyle = "#1a1a2a";
      ctx.fillRect(dmX - 3, dmY, 6, 14);
      // Head
      ctx.fillStyle = "#dda";
      ctx.beginPath(); ctx.arc(dmX, dmY - 2, 3, 0, Math.PI * 2); ctx.fill();
      // Cap
      ctx.fillStyle = "#333";
      ctx.fillRect(dmX - 3, dmY - 5, 6, 3);
    }

    // ─── Storefront sign for short buildings ───
    if ((b.groundFloor === "storefront" || b.groundFloor === "restaurant" || b.hasAwning) && b.h <= 200) {
      const storeSignY = by + 6;
      ctx.font = "bold 6px monospace";
      ctx.fillStyle = b.signColor;
      ctx.shadowColor = b.signColor;
      ctx.shadowBlur = 5;
      ctx.fillText(b.signText, bx + 4, storeSignY + 7);
      ctx.shadowBlur = 0;
    }

    // ─── Sign (neon) with radial glow and dot halo ───
    if (b.h > 200) {
      const signY = by + b.h * 0.75;
      const signX = bx + 8;
      const textWidth = b.signText.length * 6; // approximate
      // Radial glow behind sign (like lamp treatment)
      const signCX = signX + textWidth / 2;
      const signGlow = ctx.createRadialGradient(signCX, signY - 4, 0, signCX, signY - 4, textWidth * 0.7);
      signGlow.addColorStop(0, b.signColor + "44");
      signGlow.addColorStop(0.5, b.signColor + "18");
      signGlow.addColorStop(1, b.signColor + "00");
      ctx.fillStyle = signGlow;
      ctx.beginPath(); ctx.arc(signCX, signY - 4, textWidth * 0.7, 0, Math.PI * 2); ctx.fill();
      // Ben-Day dots around sign glow
      drawBenDayDots(ctx, signX - 5, signY - 12, textWidth + 10, 16, 1, 4, b.signColor + "15");
      // Neon text
      ctx.font = "bold 9px monospace";
      ctx.fillStyle = b.signColor;
      ctx.shadowColor = b.signColor;
      ctx.shadowBlur = 8;
      ctx.fillText(b.signText, signX, signY);
      ctx.shadowBlur = 0;
    }

    // ─── Marvel building special features (prominent, unique) ───
    if (b.type === "marvel" && b.marvelName) {
      // Large illuminated sign at top (much bigger, glowing)
      ctx.font = "bold 14px monospace";
      ctx.fillStyle = b.accentColor;
      ctx.shadowColor = b.accentColor;
      ctx.shadowBlur = 18;
      ctx.fillText(b.marvelName, bx + 10, by + 22);
      ctx.fillText(b.marvelName, bx + 10, by + 22); // double-draw for glow intensity
      ctx.shadowBlur = 0;

      // Accent border glow (top and bottom)
      ctx.fillStyle = b.accentColor;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(bx, by, b.w, 3);
      ctx.fillRect(bx, by + b.h - 3, b.w, 3);
      ctx.globalAlpha = 1;

      // Vertical accent stripes on edges
      ctx.fillStyle = b.accentColor;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(bx, by, 3, b.h);
      ctx.fillRect(bx + b.w - 3, by, 3, b.h);
      ctx.globalAlpha = 1;

      // Unique architectural detail per building
      if (b.marvelName === "FISK TOWER") {
        // Brutalist horizontal slabs
        ctx.fillStyle = "rgba(139,115,85,0.15)";
        for (let sl = by + 40; sl < by + b.h - 20; sl += 25) {
          ctx.fillRect(bx, sl, b.w, 3);
        }
      } else if (b.marvelName === "OSCORP") {
        // Green glow from top floors
        const grd = ctx.createLinearGradient(bx, by, bx, by + b.h * 0.3);
        grd.addColorStop(0, "rgba(51,204,102,0.15)");
        grd.addColorStop(1, "rgba(51,204,102,0)");
        ctx.fillStyle = grd;
        ctx.fillRect(bx, by, b.w, b.h * 0.3);
      } else if (b.marvelName === "DAILY BUGLE") {
        // Globe/sphere on roof
        ctx.fillStyle = "#ffcc00";
        ctx.beginPath(); ctx.arc(bx + b.w / 2, by - 8, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bx + b.w / 2, by - 8, 6, 0, Math.PI * 2); ctx.stroke();
        // Horizontal line through globe
        ctx.beginPath(); ctx.moveTo(bx + b.w / 2 - 6, by - 8); ctx.lineTo(bx + b.w / 2 + 6, by - 8); ctx.stroke();
      } else if (b.marvelName === "STARK TOWER") {
        // Arc reactor glow at top
        const arcX = bx + b.w / 2, arcY = by + 40;
        ctx.beginPath(); ctx.arc(arcX, arcY, 8, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(100,200,255,0.3)"; ctx.fill();
        ctx.beginPath(); ctx.arc(arcX, arcY, 4, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(100,200,255,0.6)"; ctx.fill();
        ctx.strokeStyle = "rgba(100,200,255,0.8)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(arcX, arcY, 8, 0, Math.PI * 2); ctx.stroke();
      } else if (b.marvelName === "SANCTUM") {
        // Accurate Sanctum Sanctorum: Victorian brownstone
        // Pointed roof (mansard style with dormers)
        ctx.fillStyle = "#2a1a0a";
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + b.w / 2, by - 25);
        ctx.lineTo(bx + b.w, by);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5; ctx.stroke();
        // Dormer windows on roof
        for (let di = 0; di < 2; di++) {
          const dx = bx + b.w * 0.3 + di * b.w * 0.4;
          ctx.fillStyle = "#1a0a00";
          ctx.beginPath();
          ctx.moveTo(dx - 5, by - 5);
          ctx.lineTo(dx, by - 14);
          ctx.lineTo(dx + 5, by - 5);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#ffcc44";
          ctx.fillRect(dx - 2, by - 9, 4, 4);
        }
        // Round Seal of Vishanti window (large, centered, ornate)
        const sealX = bx + b.w / 2, sealY = by + b.h * 0.25;
        const sealR = Math.min(b.w * 0.2, 18);
        // Outer ornate ring
        ctx.strokeStyle = b.accentColor; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2); ctx.stroke();
        // Inner ring
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sealX, sealY, sealR * 0.7, 0, Math.PI * 2); ctx.stroke();
        // Radiating lines (mystical symbol)
        ctx.lineWidth = 1;
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
          ctx.beginPath();
          ctx.moveTo(sealX + Math.cos(a) * sealR * 0.3, sealY + Math.sin(a) * sealR * 0.3);
          ctx.lineTo(sealX + Math.cos(a) * sealR * 0.9, sealY + Math.sin(a) * sealR * 0.9);
          ctx.stroke();
        }
        // Center eye glow
        const eyeGlow = ctx.createRadialGradient(sealX, sealY, 0, sealX, sealY, sealR * 0.4);
        eyeGlow.addColorStop(0, "rgba(255,170,0,0.5)");
        eyeGlow.addColorStop(1, "rgba(255,170,0,0)");
        ctx.fillStyle = eyeGlow;
        ctx.beginPath(); ctx.arc(sealX, sealY, sealR * 0.4, 0, Math.PI * 2); ctx.fill();
        // Victorian ornate trim (horizontal bands)
        ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bx, by + b.h * 0.45); ctx.lineTo(bx + b.w, by + b.h * 0.45); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx, by + b.h * 0.7); ctx.lineTo(bx + b.w, by + b.h * 0.7); ctx.stroke();
        // Arched doorway at bottom center
        const doorX = bx + b.w / 2 - 10, doorY = by + b.h - 40;
        ctx.fillStyle = "#1a0a00";
        ctx.fillRect(doorX, doorY + 8, 20, 32);
        ctx.beginPath();
        ctx.arc(doorX + 10, doorY + 8, 10, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
        ctx.strokeRect(doorX, doorY + 8, 20, 32);
        ctx.beginPath(); ctx.arc(doorX + 10, doorY + 8, 10, Math.PI, 0); ctx.stroke();
        // Bay windows on sides
        for (let side = 0; side < 2; side++) {
          const bwx = side === 0 ? bx + 8 : bx + b.w - 22;
          for (let bwy = by + b.h * 0.5; bwy < by + b.h - 50; bwy += 35) {
            ctx.fillStyle = "#ffcc44";
            ctx.fillRect(bwx, bwy, 14, 18);
            // Arched top
            ctx.beginPath(); ctx.arc(bwx + 7, bwy, 7, Math.PI, 0); ctx.fill();
            ctx.strokeStyle = "#3a2a1a"; ctx.lineWidth = 1;
            ctx.strokeRect(bwx, bwy, 14, 18);
            ctx.beginPath(); ctx.arc(bwx + 7, bwy, 7, Math.PI, 0); ctx.stroke();
            // Divider
            ctx.beginPath(); ctx.moveTo(bwx + 7, bwy - 5); ctx.lineTo(bwx + 7, bwy + 18); ctx.stroke();
          }
        }
      } else if (b.marvelName === "RAVENCROFT") {
        // Gothic pointed arches at top
        ctx.strokeStyle = b.accentColor; ctx.lineWidth = 1.5;
        for (let gi = 0; gi < 3; gi++) {
          const gx = bx + 15 + gi * (b.w - 30) / 3;
          ctx.beginPath();
          ctx.moveTo(gx, by + 30);
          ctx.lineTo(gx + 10, by + 15);
          ctx.lineTo(gx + 20, by + 30);
          ctx.stroke();
        }
      }
    }

    // ─── Landmark building special features ───
    if (b.type === "landmark" && b.landmarkId) {
      // Setback rendering (art deco stepped silhouette)
      if (b.setbacks.length > 0) {
        for (let si = 0; si < b.setbacks.length; si++) {
          const sbH = b.setbacks[si];
          const sbY = by + b.h - sbH;
          const inset = (si + 1) * 12;
          // Stepped ledge
          ctx.fillStyle = b.color;
          ctx.fillRect(bx + inset, sbY, b.w - inset * 2, 4);
          ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
          ctx.strokeRect(bx + inset, sbY, b.w - inset * 2, 4);
        }
      }

      if (b.landmarkId === "empire_state") {
        // Art deco crown + antenna spire
        const spireBase = by + 20;
        // Antenna
        ctx.strokeStyle = "#888"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bx + b.w / 2, spireBase); ctx.lineTo(bx + b.w / 2, by - 60); ctx.stroke();
        // Blinking red light at tip
        if (Math.sin(time * 2.5) > 0) {
          ctx.fillStyle = "#ff0000";
          ctx.beginPath(); ctx.arc(bx + b.w / 2, by - 60, 3, 0, Math.PI * 2); ctx.fill();
        }
        // Crown (tapered top section)
        ctx.fillStyle = "#3a3a4a";
        ctx.beginPath();
        ctx.moveTo(bx + 20, spireBase);
        ctx.lineTo(bx + b.w / 2 - 8, by);
        ctx.lineTo(bx + b.w / 2 + 8, by);
        ctx.lineTo(bx + b.w - 20, spireBase);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5; ctx.stroke();
        // Horizontal art deco bands
        ctx.strokeStyle = b.accentColor; ctx.lineWidth = 1;
        for (let band = by + 40; band < by + b.h * 0.4; band += 30) {
          ctx.beginPath(); ctx.moveTo(bx + 5, band); ctx.lineTo(bx + b.w - 5, band); ctx.stroke();
        }
        // Name
        ctx.font = "bold 10px monospace";
        ctx.fillStyle = b.accentColor;
        ctx.shadowColor = b.accentColor; ctx.shadowBlur = 10;
        ctx.fillText("EMPIRE STATE", bx + 10, by + b.h * 0.5);
        ctx.shadowBlur = 0;
      } else if (b.landmarkId === "chrysler") {
        // Art deco sunburst crown (triangular arches)
        const crownY = by;
        const crownH = 50;
        // Stainless steel triangular arches
        ctx.fillStyle = "#aaaacc";
        for (let arch = 0; arch < 5; arch++) {
          const archW = b.w * (0.8 - arch * 0.12);
          const archX = bx + (b.w - archW) / 2;
          const archY = crownY + arch * 8;
          ctx.beginPath();
          ctx.moveTo(archX, archY + crownH - arch * 8);
          ctx.lineTo(archX + archW / 2, archY);
          ctx.lineTo(archX + archW, archY + crownH - arch * 8);
          ctx.closePath();
          ctx.globalAlpha = 0.3 + arch * 0.1;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        // Spire
        ctx.strokeStyle = "#ccc"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bx + b.w / 2, crownY); ctx.lineTo(bx + b.w / 2, crownY - 40); ctx.stroke();
        // Eagle gargoyles (simplified)
        for (let side = 0; side < 2; side++) {
          const ex = side === 0 ? bx + 10 : bx + b.w - 18;
          ctx.fillStyle = "#888";
          ctx.beginPath();
          ctx.moveTo(ex, crownY + crownH + 5);
          ctx.lineTo(ex + 4, crownY + crownH - 5);
          ctx.lineTo(ex + 8, crownY + crownH + 5);
          ctx.closePath(); ctx.fill();
        }
        // Name
        ctx.font = "bold 9px monospace";
        ctx.fillStyle = "#ddd";
        ctx.shadowColor = "#fff"; ctx.shadowBlur = 6;
        ctx.fillText("CHRYSLER", bx + b.w / 2 - 22, by + b.h * 0.4);
        ctx.shadowBlur = 0;
      } else if (b.landmarkId === "times_square") {
        // LED billboards covering the facade
        const billboardColors = ["#ff0066", "#00ccff", "#ffcc00", "#33ff66", "#ff33ff", "#ff6600"];
        const rng2 = sr(Math.floor(b.x * 3.7));
        for (let bby = by + 20; bby < by + b.h - 60; bby += 40 + rng2() * 30) {
          const bbW = 30 + rng2() * (b.w - 50);
          const bbX = bx + 5 + rng2() * (b.w - bbW - 10);
          const bbH = 25 + rng2() * 20;
          const bbColor = billboardColors[Math.floor(rng2() * billboardColors.length)];
          // Billboard glow
          ctx.fillStyle = bbColor;
          ctx.globalAlpha = 0.6;
          ctx.fillRect(bbX, bby, bbW, bbH);
          ctx.globalAlpha = 1;
          // Bright center
          ctx.fillStyle = bbColor;
          ctx.globalAlpha = 0.9;
          ctx.fillRect(bbX + 2, bby + 2, bbW - 4, bbH - 4);
          ctx.globalAlpha = 1;
          // Random "ad" text
          ctx.font = "bold 7px monospace";
          ctx.fillStyle = "#fff";
          const ads = ["BROADWAY", "COCA-COLA", "SAMSUNG", "NEWS", "LIVE", "NYC", "SHOW"];
          ctx.fillText(ads[Math.floor(rng2() * ads.length)], bbX + 4, bby + bbH / 2 + 3);
        }
        // Scrolling ticker at bottom
        ctx.fillStyle = "#111";
        ctx.fillRect(bx, by + b.h - 55, b.w, 12);
        ctx.font = "bold 5px monospace";
        ctx.fillStyle = "#ffcc00";
        ctx.fillText("BREAKING NEWS \u2022 SPIDER-MAN SPOTTED IN MIDTOWN \u2022", bx + 3, by + b.h - 47);
      }
    }

    // ─── Setback rendering for non-landmark buildings ───
    if (b.type !== "landmark" && b.setbacks.length > 0) {
      for (let si = 0; si < b.setbacks.length; si++) {
        const sbH = b.setbacks[si];
        const sbY = by + b.h - sbH;
        const inset = (si + 1) * 10;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx + inset, sbY - 2, b.w - inset * 2, 4);
        ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 0.8;
        ctx.strokeRect(bx + inset, sbY - 2, b.w - inset * 2, 4);
      }
    }

    // ─── Roof details ───
    switch (b.roofStyle) {
      case 0: // Water tower
        if (b.h > 400) {
          ctx.fillStyle = "#3a2a1a";
          ctx.fillRect(bx + b.w * 0.3, by - 18, b.w * 0.4, 16);
          ctx.strokeStyle = "#222";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bx + b.w * 0.35, by); ctx.lineTo(bx + b.w * 0.35, by - 2);
          ctx.moveTo(bx + b.w * 0.65, by); ctx.lineTo(bx + b.w * 0.65, by - 2);
          ctx.stroke();
        }
        break;
      case 1: // Antenna
        ctx.strokeStyle = "#555";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx + b.w / 2, by);
        ctx.lineTo(bx + b.w / 2, by - 25);
        ctx.stroke();
        // Blinking light
        if (Math.sin(time * 3) > 0) {
          ctx.fillStyle = "#ff0000";
          ctx.beginPath();
          ctx.arc(bx + b.w / 2, by - 25, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 2: // AC units
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = "#444";
          ctx.fillRect(bx + 10 + i * 25, by - 8, 18, 8);
          ctx.strokeStyle = "#222";
          ctx.strokeRect(bx + 10 + i * 25, by - 8, 18, 8);
        }
        break;
    }
  }, []);

  const drawStreetProp = useCallback((ctx: CanvasRenderingContext2D, prop: StreetProp, groundY: number, camX: number) => {
    const px = prop.x - camX;
    const py = groundY;

    // Multi-pass: shadow → fill → outline
    switch (prop.type) {
      case "lamp": {
        // Shadow
        ctx.fillStyle = "rgba(0,0,0,0.15)";
        ctx.fillRect(px - 1 + 2, py - 68 + 2, 4, 70);
        // Pole (fill)
        ctx.fillStyle = "#333";
        ctx.fillRect(px - 1.5, py - 70, 3, 70);
        // Form-defining hatching on pole (left side = shadow, defines cylindrical form)
        drawDiagonalHatch(ctx, px - 1.5, py - 70, 1.5, 70, 0.3, 2);
        // Arm
        ctx.fillRect(px, py - 72, 12, 2.5);
        // Lamp housing (multi-layer glow)
        ctx.fillStyle = "rgba(255,220,100,0.15)";
        ctx.beginPath(); ctx.arc(px + 12, py - 72, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,220,100,0.3)";
        ctx.beginPath(); ctx.arc(px + 12, py - 72, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = prop.color;
        ctx.beginPath(); ctx.arc(px + 12, py - 72, 4, 0, Math.PI * 2); ctx.fill();
        // Ben-Day dots define the spherical light glow (cluster at center, fade outward)
        drawBenDayDots(ctx, px + 4, py - 80, 16, 16, 1.2, 3, "rgba(255,220,100,0.12)");
        // Ink outline
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, py); ctx.lineTo(px, py - 70); ctx.lineTo(px + 12, py - 72);
        ctx.stroke();
        break;
      }
      case "hydrant": {
        const shape = (c: CanvasRenderingContext2D) => {
          c.beginPath();
          c.moveTo(px - 4, py); c.lineTo(px - 4, py - 14);
          c.lineTo(px - 6, py - 14); c.lineTo(px - 6, py - 11);
          c.lineTo(px - 4, py - 11); c.lineTo(px - 3, py - 16);
          c.lineTo(px + 3, py - 16); c.lineTo(px + 4, py - 11);
          c.lineTo(px + 6, py - 11); c.lineTo(px + 6, py - 14);
          c.lineTo(px + 4, py - 14); c.lineTo(px + 4, py);
          c.closePath();
        };
        drawCelShape(ctx, shape, prop.color, "#000", 2);
        // Form hatching: left side defines the cylinder's shadow
        drawDiagonalHatch(ctx, px - 4, py - 16, 3, 16, 0.4, 2);
        // Highlight dots on right side define the curved lit surface
        drawBenDayDots(ctx, px + 1, py - 14, 4, 12, 0.8, 2.5, "rgba(255,100,100,0.12)");
        break;
      }
      case "car": {
        // Shadow
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.fillRect(px - 18, py - 2, 36, 4);
        // Body
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 20, py - 12, 40, 10);
        ctx.fillRect(px - 12, py - 19, 24, 8);
        // Form hatching on shadow side (left = receding plane)
        drawDiagonalHatch(ctx, px - 20, py - 12, 12, 10, 0.3, 2.5);
        // Dots on highlight side (right = lit surface, defines car body curve)
        drawBenDayDots(ctx, px + 5, py - 19, 12, 7, 0.9, 3, "rgba(255,255,255,0.09)");
        // Outline
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 20, py - 12, 40, 10);
        ctx.strokeRect(px - 12, py - 19, 24, 8);
        // Wheels
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(px - 12, py - 2, 4, 0, Math.PI * 2);
        ctx.arc(px + 12, py - 2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px - 12, py - 2, 4, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.arc(px + 12, py - 2, 4, 0, Math.PI * 2); ctx.stroke();
        // Windshield
        ctx.fillStyle = "rgba(100,180,255,0.5)";
        ctx.fillRect(px - 10, py - 18, 9, 6);
        ctx.fillRect(px + 1, py - 18, 9, 6);
        break;
      }
      case "mailbox": {
        ctx.fillStyle = "rgba(0,0,0,0.15)";
        ctx.fillRect(px - 5 + 2, py - 22 + 2, 10, 22);
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 5, py - 22, 10, 22);
        ctx.fillRect(px - 6, py - 24, 12, 4);
        // Ditko dots on mailbox
        drawBenDayDots(ctx, px - 3, py - 20, 8, 18, 1, 3, "rgba(255,255,255,0.1)");
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 5, py - 22, 10, 22);
        break;
      }
      case "tree": {
        ctx.fillStyle = "#3a2a1a";
        ctx.fillRect(px - 2, py - 30, 4, 30);
        // Hatching on trunk
        drawDiagonalHatch(ctx, px - 2, py - 30, 4, 30, 0.4, 2);
        ctx.fillStyle = prop.color;
        ctx.beginPath(); ctx.arc(px, py - 40, 14, 0, Math.PI * 2); ctx.fill();
        // Ben-Day dots on canopy highlight (upper-right = lit sphere surface)
        drawBenDayDots(ctx, px - 2, py - 52, 12, 12, 1.2, 3.5, "rgba(100,255,100,0.09)");
        // Hatching on canopy shadow (lower-left = receding sphere surface)
        drawDiagonalHatch(ctx, px - 14, py - 48, 10, 16, 0.3, 2.5);
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py - 40, 14, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case "bench": {
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 12, py - 10, 24, 3);
        ctx.fillRect(px - 12, py - 16, 24, 3);
        // Form hatching on seat underside (shadow defines depth)
        drawDiagonalHatch(ctx, px - 12, py - 10, 24, 3, 0.3, 2);
        ctx.fillStyle = "#222";
        ctx.fillRect(px - 10, py - 10, 2, 10);
        ctx.fillRect(px + 8, py - 10, 2, 10);
        // Dots on seat top (lit surface)
        drawBenDayDots(ctx, px - 10, py - 16, 20, 3, 0.6, 2.5, "rgba(255,255,255,0.08)");
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
        ctx.strokeRect(px - 12, py - 16, 24, 9);
        break;
      }
      case "trash": {
        ctx.fillStyle = "rgba(0,0,0,0.15)";
        ctx.fillRect(px - 5 + 2, py - 16 + 2, 10, 16);
        ctx.fillStyle = prop.color;
        ctx.fillRect(px - 5, py - 16, 10, 16);
        // Form hatching on left side (cylindrical shadow)
        drawDiagonalHatch(ctx, px - 5, py - 16, 4, 16, 0.35, 2);
        // Dots on right side (lit curved surface)
        drawBenDayDots(ctx, px + 1, py - 14, 4, 12, 0.7, 2.5, "rgba(255,255,255,0.08)");
        ctx.fillStyle = "#333";
        ctx.fillRect(px - 6, py - 18, 12, 3);
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 5, py - 16, 10, 16);
        break;
      }
    }
  }, []);

  const drawSpidey = useCallback((ctx: CanvasRenderingContext2D, state: GameState) => {
    const { px, py, vx, vy, onGround, webs, walkPhase, swingPhase } = state;
    const screenX = px - state.camX;
    const screenY = py - state.camY;

    ctx.save();
    ctx.translate(screenX, screenY);

    const speed = Math.sqrt(vx * vx + vy * vy);
    const moveAngle = Math.atan2(vy, vx);

    // Body rotation: uses persistent bodyAngle from physics update
    // This accumulates angular velocity during swings and carries into freefall
    // Allows full 360-degree flips when momentum is high enough
    const bodyRot = state.bodyAngle;
    ctx.rotate(bodyRot);

    const s = 0.95;
    ctx.scale(s, s);

    // ─── Bone lengths (human proportions: upper arm ≈ forearm, thigh > shin) ───
    const upperArm = 9, forearm = 8;
    const thigh = 11, shin = 10;

    // ─── Joint origins (shoulders wider than hips) ───
    const rShoulder: V2 = { x: 5, y: -7 };
    const lShoulder: V2 = { x: -5, y: -7 };
    const rHip: V2 = { x: 2.5, y: 8 };
    const lHip: V2 = { x: -2.5, y: 8 };

    // ─── IK Targets ───
    // Key anatomy rules:
    //   - Elbows ONLY bend backward (toward the spine/behind the body)
    //   - Knees ONLY bend forward (toward the front of the body)
    //   - In 2D side view: "backward" for elbows = positive Y (down/back)
    //     "forward" for knees = negative X (in front of hips)
    let rArmTarget: V2, lArmTarget: V2;
    let rLegTarget: V2, lLegTarget: V2;

    if (onGround) {
      const wk = walkPhase;
      // Arms: natural run swing (idle base: arms at sides, x:11/y:7)
      rArmTarget = { x: 11 + Math.sin(wk) * 4, y: 7 + Math.abs(Math.cos(wk)) * 2 };
      lArmTarget = { x: -11 - Math.sin(wk) * 4, y: 7 + Math.abs(Math.cos(wk + Math.PI)) * 2 };
      // Legs: stride forward/back (idle base: wider stance, x:7/y:31)
      rLegTarget = { x: 7 + Math.sin(wk) * 6, y: 31 };
      lLegTarget = { x: -7 - Math.sin(wk) * 6, y: 31 };
    } else if (webs.length > 0) {
      // SWINGING: Arms reach FULLY toward their web anchors
      // The arm IK target is placed at max reach distance in the direction of the anchor
      // This makes the arm fully extended (straight line from shoulder to hand to anchor)
      const armReach = upperArm + forearm; // max arm length

      // Find which web belongs to which hand
      const rWeb = webs.find(w => w.hand === "right");
      const lWeb = webs.find(w => w.hand === "left");

      if (rWeb) {
        // Right arm fully extends toward right web anchor
        const dir = Math.atan2(rWeb.anchor.y - py, rWeb.anchor.x - px) - bodyRot;
        rArmTarget = { x: rShoulder.x + Math.cos(dir) * armReach, y: rShoulder.y + Math.sin(dir) * armReach };
      } else {
        // No right web: free arm hangs at side/slightly back (never goes above shoulder)
        rArmTarget = { x: 13, y: -1 + Math.sin(swingPhase * 0.5) * 2 };
      }

      if (lWeb) {
        // Left arm fully extends toward left web anchor
        const dir = Math.atan2(lWeb.anchor.y - py, lWeb.anchor.x - px) - bodyRot;
        lArmTarget = { x: lShoulder.x + Math.cos(dir) * armReach, y: lShoulder.y + Math.sin(dir) * armReach };
      } else {
        // No left web: free arm hangs at side/slightly back (never goes above shoulder)
        lArmTarget = { x: -13, y: -1 + Math.sin(swingPhase * 0.6) * 2 };
      }

      // Legs: REAL pendulum pumping based on POSITION in the arc
      // Three key positions:
      //   - BOTTOM (directly below anchor): legs STRAIGHT DOWN (fully extended)
      //   - TOP FORWARD (ahead of anchor): tight tuck (knees to chest)
      //   - TOP BACKWARD (behind anchor): legs extended BEHIND (ski jumper)
      //
      // Use swing angle from vertical AND velocity direction for smooth transitions
      const primaryWeb = webs[0];
      const toPlayerX = px - primaryWeb.anchor.x;
      const toPlayerY = py - primaryWeb.anchor.y;
      // Swing angle: 0 = directly below anchor, positive = forward (right), negative = backward (left)
      const swingAngle = Math.atan2(toPlayerX, toPlayerY); // -PI..PI, 0 = bottom
      // Use raw angle (not tanh) for better range utilization
      // Normalize to -1..1 where ±0.8rad is considered "top"
      const normalizedAngle = Math.max(-1, Math.min(1, swingAngle / 0.8));

      // Key pose targets (from rig inspector):
      //   BOTTOM: RL(-6, 34) LL(-16, 31) — legs trailing behind/below
      //   FORWARD: RL(31, 6) LL(20, 12) — legs kicked forward
      //   BACK: RL(-8, 16) LL(-20, 25) — legs trailing behind
      // Smooth interpolation using normalizedAngle as blend factor
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

      if (normalizedAngle > 0.15) {
        // BOTTOM -> FORWARD: blend from bottom pose to forward pose
        const t = Math.min(1, (normalizedAngle - 0.15) / 0.85);
        // Ease-in-out for fluid motion
        const st = t * t * (3 - 2 * t);
        rLegTarget = { x: lerp(-6, 31, st), y: lerp(34, 6, st) };
        lLegTarget = { x: lerp(-16, 20, st), y: lerp(31, 12, st) };
      } else if (normalizedAngle < -0.15) {
        // BOTTOM -> BACK: blend from bottom pose to back pose
        const t = Math.min(1, (-normalizedAngle - 0.15) / 0.85);
        const st = t * t * (3 - 2 * t);
        rLegTarget = { x: lerp(-6, -8, st), y: lerp(34, 16, st) };
        lLegTarget = { x: lerp(-16, -20, st), y: lerp(31, 25, st) };
      } else {
        // BOTTOM of arc: dead center pose
        // Slight blend toward whichever side we're leaning
        const t = normalizedAngle / 0.15; // -1..1
        rLegTarget = { x: -6, y: 34 };
        lLegTarget = { x: -16, y: 31 };
      }
    } else {
      // FREEFALL: Arms UP and OUT (reaching to shoot), legs straight/together
      // This is the "falling through air" pose - NOT tucked, NOT sitting
      // Arms spread upward and outward (reaching/flailing)
      rArmTarget = { x: 10, y: -14 };
      lArmTarget = { x: -10, y: -14 };
      // Legs straight down and slightly back (streamlined fall)
      rLegTarget = { x: 2, y: 21 };
      lLegTarget = { x: -2, y: 21 };
    }

    // ─── Shoulder constraints: prevent criss-cross ───
    // Right arm cannot reach past the body's left side (target.x clamped >= shoulder.x - 2)
    // Left arm cannot reach past the body's right side (target.x clamped <= shoulder.x + 2)
    // Also clamp angle from shoulder to target within anatomical range:
    //   Right shoulder: -150° to +90° from horizontal (can't wrap behind back)
    //   Left shoulder: +90° to +330° (same constraint, mirrored)
    const clampArmTarget = (shoulder: V2, target: V2, isRight: boolean): V2 => {
      let tx = target.x, ty = target.y;
      // Prevent crossing midline
      if (isRight) {
        tx = Math.max(shoulder.x - 3, tx); // right arm can't go far left of center
      } else {
        tx = Math.min(shoulder.x + 3, tx); // left arm can't go far right of center
      }
      // Clamp reach angle from shoulder
      const dx = tx - shoulder.x;
      const dy = ty - shoulder.y;
      const angle = Math.atan2(dy, dx);
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Right arm: valid range is roughly -2.6 rad to +1.6 rad (above head to behind/below)
      // Left arm: valid range is roughly +1.5 rad to +5.8 rad (mirrored)
      let clampedAngle = angle;
      if (isRight) {
        clampedAngle = Math.max(-2.6, Math.min(1.6, angle));
      } else {
        // Left arm: valid range prevents going behind head
        // Clamp to roughly 1.5 to PI and -PI to -0.8 (tighter upper bound)
        if (angle > 0 && angle < 1.5) clampedAngle = 1.5;
        if (angle < 0 && angle > -0.8) clampedAngle = -0.8;
      }
      return { x: shoulder.x + Math.cos(clampedAngle) * dist, y: shoulder.y + Math.sin(clampedAngle) * dist };
    };

    // Only apply shoulder constraints when NOT holding webs
    // When holding a web, the arm MUST reach toward the anchor unclamped
    if (webs.length === 0 || !webs.find(w => w.hand === "right")) {
      rArmTarget = clampArmTarget(rShoulder, rArmTarget, true);
    }
    if (webs.length === 0 || !webs.find(w => w.hand === "left")) {
      lArmTarget = clampArmTarget(lShoulder, lArmTarget, false);
    }

    // Solve IK with correct bend directions:
    // Arms: elbows bend BACKWARD (away from front of body)
    //   In local space with body upright: right elbow bends toward +Y (down/back)
    //   Left elbow also bends toward +Y (down/back)
    //   bendDir 1 = joint bends in positive perpendicular = correct for both arms
    //     when target is above (reaching up), elbow goes back
    const rArm = solveIK2Bone(rShoulder, rArmTarget, upperArm, forearm, 1);
    const lArm = solveIK2Bone(lShoulder, lArmTarget, upperArm, forearm, 1);
    // Legs: knees ALWAYS bend FORWARD (toward front of body)
    //   When target is below hip, bendDir=-1 pushes knee in -X direction (forward in local space)
    //   This ensures knees never bend backward regardless of body rotation
    const rLeg = solveIK2Bone(rHip, rLegTarget, thigh, shin, -1);
    const lLeg = solveIK2Bone(lHip, lLegTarget, thigh, shin, -1);

    // Store hand world positions for web line rendering
    // IK endpoints are in local space (after translate + rotate + scale)
    // Convert back to screen space: worldPos = playerScreen + rotate(localPos * scale, bodyRot)
    const playerScreenX = px - state.camX;
    const playerScreenY = py - state.camY;
    const cosB = Math.cos(bodyRot);
    const sinB = Math.sin(bodyRot);
    const rHandLocal = rArm.end;
    const lHandLocal = lArm.end;
    state.handWorldPositions = {
      right: {
        x: playerScreenX + (rHandLocal.x * s * cosB - rHandLocal.y * s * sinB),
        y: playerScreenY + (rHandLocal.x * s * sinB + rHandLocal.y * s * cosB),
      },
      left: {
        x: playerScreenX + (lHandLocal.x * s * cosB - lHandLocal.y * s * sinB),
        y: playerScreenY + (lHandLocal.x * s * sinB + lHandLocal.y * s * cosB),
      },
    };

    // ─── Rendering ───

    // Speed glow
    if (speed > 350) {
      const gAlpha = Math.min((speed - 350) / 2000, 0.15);
      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
      glow.addColorStop(0, `rgba(200, 50, 50, ${gAlpha})`);
      glow.addColorStop(1, "rgba(200, 50, 50, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
    }

    // Limb drawing: tapered trapezoid segments (action-figure style)
    const drawLimb = (start: V2, joint: V2, end: V2, upperColor: string, lowerColor: string, upperW: number, lowerW: number) => {
      // Helper: draw a tapered quad between two points
      const drawSegment = (p1: V2, p2: V2, w1: number, w2: number, color: string, shadow?: boolean) => {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.1) return;
        // Perpendicular unit vector
        const nx = -dy / len;
        const ny = dx / len;
        const hw1 = w1 * 0.5;
        const hw2 = w2 * 0.5;
        const ox = shadow ? 1 : 0;
        const oy = shadow ? 1 : 0;
        ctx.beginPath();
        ctx.moveTo(p1.x + nx * hw1 + ox, p1.y + ny * hw1 + oy);
        ctx.lineTo(p2.x + nx * hw2 + ox, p2.y + ny * hw2 + oy);
        ctx.lineTo(p2.x - nx * hw2 + ox, p2.y - ny * hw2 + oy);
        ctx.lineTo(p1.x - nx * hw1 + ox, p1.y - ny * hw1 + oy);
        ctx.closePath();
        ctx.fillStyle = shadow ? "rgba(0,0,0,0.2)" : color;
        ctx.fill();
      };

      // Shadow pass
      drawSegment(start, joint, upperW, lowerW * 0.9, "", true);
      drawSegment(joint, end, lowerW * 0.9, lowerW * 0.7, "", true);

      // Upper segment (wider at origin, tapers toward joint)
      drawSegment(start, joint, upperW, lowerW * 0.9, upperColor);
      // Lower segment (tapers further toward end)
      drawSegment(joint, end, lowerW * 0.9, lowerW * 0.7, lowerColor);

      // Joint diamond (angular knee/elbow cap)
      const jSize = upperW * 0.35;
      ctx.fillStyle = upperColor;
      ctx.beginPath();
      ctx.moveTo(joint.x, joint.y - jSize);
      ctx.lineTo(joint.x + jSize, joint.y);
      ctx.lineTo(joint.x, joint.y + jSize);
      ctx.lineTo(joint.x - jSize, joint.y);
      ctx.closePath();
      ctx.fill();

      // Ink outline
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 0.8;
      // Upper outline
      const udx = joint.x - start.x, udy = joint.y - start.y;
      const ulen = Math.sqrt(udx * udx + udy * udy) || 1;
      const unx = -udy / ulen, uny = udx / ulen;
      const uhw1 = upperW * 0.5, uhw2 = lowerW * 0.9 * 0.5;
      ctx.beginPath();
      ctx.moveTo(start.x + unx * uhw1, start.y + uny * uhw1);
      ctx.lineTo(joint.x + unx * uhw2, joint.y + uny * uhw2);
      ctx.lineTo(joint.x - unx * uhw2, joint.y - uny * uhw2);
      ctx.lineTo(start.x - unx * uhw1, start.y - uny * uhw1);
      ctx.closePath();
      ctx.stroke();
      // Lower outline
      const ldx = end.x - joint.x, ldy = end.y - joint.y;
      const llen = Math.sqrt(ldx * ldx + ldy * ldy) || 1;
      const lnx = -ldy / llen, lny = ldx / llen;
      const lhw1 = lowerW * 0.9 * 0.5, lhw2 = lowerW * 0.7 * 0.5;
      ctx.beginPath();
      ctx.moveTo(joint.x + lnx * lhw1, joint.y + lny * lhw1);
      ctx.lineTo(end.x + lnx * lhw2, end.y + lny * lhw2);
      ctx.lineTo(end.x - lnx * lhw2, end.y - lny * lhw2);
      ctx.lineTo(joint.x - lnx * lhw1, joint.y - lny * lhw1);
      ctx.closePath();
      ctx.stroke();
    };

    // ─── Back legs (blue with darker blue lower) ───
    drawLimb(lHip, lLeg.joint, lLeg.end, "#1a3a8a", "#142d6a", 4.5, 3.5);
    drawLimb(rHip, rLeg.joint, rLeg.end, "#1a3a8a", "#142d6a", 4.5, 3.5);

    // Boot tops (red band at ankle)
    ctx.strokeStyle = "#cc0000"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(rLeg.end.x, rLeg.end.y, 3, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(lLeg.end.x, lLeg.end.y, 3, 0, Math.PI * 2); ctx.stroke();

    // Feet (red boots) - angular shape oriented toward knee-to-foot direction
    const drawBoot = (foot: V2, knee: V2) => {
      const angle = Math.atan2(foot.y - knee.y, foot.x - knee.x);
      ctx.save();
      ctx.translate(foot.x, foot.y);
      ctx.rotate(angle);
      // Angular boot shape: pointed toe, flat back
      ctx.fillStyle = "#cc0000";
      ctx.beginPath();
      ctx.moveTo(-2, -2.5);  // back top
      ctx.lineTo(4, -1.5);   // toe top
      ctx.lineTo(5, 0);      // toe point
      ctx.lineTo(4, 1.5);    // toe bottom
      ctx.lineTo(-2, 2.5);   // back bottom
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    };
    drawBoot(rLeg.end, rLeg.joint);
    drawBoot(lLeg.end, lLeg.joint);

    // ─── Torso (trapezoidal: wide shoulders, narrow waist) ───
    ctx.save();
    // Torso path: shoulders at -8, waist at -5 width, with slight curve
    const torsoPath = () => {
      ctx.beginPath();
      ctx.moveTo(-7, -9);   // left shoulder
      ctx.lineTo(7, -9);    // right shoulder
      ctx.lineTo(7.5, -6);  // right upper chest
      ctx.lineTo(6, 2);     // right ribs
      ctx.lineTo(5, 9);     // right hip
      ctx.lineTo(-5, 9);    // left hip
      ctx.lineTo(-6, 2);    // left ribs
      ctx.lineTo(-7.5, -6); // left upper chest
      ctx.closePath();
    };
    // Shadow
    ctx.save();
    ctx.translate(1, 1);
    torsoPath();
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fill();
    ctx.restore();
    // Main fill
    torsoPath();
    ctx.fillStyle = "#cc0000";
    ctx.fill();
    // Blue side panels (angular strips along sides)
    ctx.fillStyle = "#1a3a8a";
    ctx.beginPath();
    ctx.moveTo(-7, -9); ctx.lineTo(-7.5, -6); ctx.lineTo(-6, 2); ctx.lineTo(-5, 9);
    ctx.lineTo(-4, 9); ctx.lineTo(-5, 2); ctx.lineTo(-6, -6); ctx.lineTo(-5.5, -9);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(7, -9); ctx.lineTo(7.5, -6); ctx.lineTo(6, 2); ctx.lineTo(5, 9);
    ctx.lineTo(4, 9); ctx.lineTo(5, 2); ctx.lineTo(6, -6); ctx.lineTo(5.5, -9);
    ctx.closePath(); ctx.fill();
    // Clip detail rendering to torso shape
    ctx.save();
    torsoPath();
    ctx.clip();
    // Diagonal hatching on shadow side
    drawDiagonalHatch(ctx, -7.5, -9, 7, 18, 0.3, 2.5);
    // Ben-Day dots on highlight
    drawBenDayDots(ctx, 0, -9, 7.5, 18, 0.8, 3, "rgba(255,100,100,0.1)");
    // Web pattern (horizontal rings + vertical radials)
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 0.35;
    for (let i = -9; i <= 9; i += 3) {
      ctx.beginPath(); ctx.moveTo(-7, i); ctx.lineTo(7, i); ctx.stroke();
    }
    // Vertical center line
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.stroke();
    // Diagonal radials from center
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-6, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(6, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-5, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(5, 7); ctx.stroke();
    ctx.restore(); // end clip

    // Spider emblem (center chest)
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(0, -1, 1.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#000"; ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-1, -2); ctx.lineTo(-3.5, -4);
    ctx.moveTo(-1, -1); ctx.lineTo(-4, -1.5);
    ctx.moveTo(-1, 0); ctx.lineTo(-4, 1);
    ctx.moveTo(-1, 1); ctx.lineTo(-3, 3);
    ctx.moveTo(1, -2); ctx.lineTo(3.5, -4);
    ctx.moveTo(1, -1); ctx.lineTo(4, -1.5);
    ctx.moveTo(1, 0); ctx.lineTo(4, 1);
    ctx.moveTo(1, 1); ctx.lineTo(3, 3);
    ctx.stroke();

    // Ink outline
    ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
    torsoPath();
    ctx.stroke();
    ctx.restore();

    // ─── Arms (web-holding arm drawn LAST so it's in front) ───
    const drawArmWithGlove = (shoulder: V2, arm: { joint: V2; end: V2 }) => {
      drawLimb(shoulder, arm.joint, arm.end, "#cc0000", "#cc0000", 3.5, 3);
      // Glove (angular fist shape oriented along forearm)
      const handAngle = Math.atan2(arm.end.y - arm.joint.y, arm.end.x - arm.joint.x);
      ctx.save();
      ctx.translate(arm.end.x, arm.end.y);
      ctx.rotate(handAngle);
      ctx.fillStyle = "#cc0000";
      ctx.beginPath();
      ctx.moveTo(-2, -2.2);
      ctx.lineTo(2.5, -1.8);
      ctx.lineTo(3, 0);
      ctx.lineTo(2.5, 1.8);
      ctx.lineTo(-2, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 0.7;
      ctx.stroke();
      // Web-shooter band
      ctx.strokeStyle = "#333"; ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(-1, -2); ctx.lineTo(-1, 2);
      ctx.stroke();
      ctx.restore();
    };

    // Determine which arm is the "web arm" (should be drawn on top/in front)
    const rHasWeb = webs.some(w => w.hand === "right");
    const lHasWeb = webs.some(w => w.hand === "left");

    if (rHasWeb && !lHasWeb) {
      // Right arm is web arm: draw left (back) first, then right (front)
      drawArmWithGlove(lShoulder, lArm);
      drawArmWithGlove(rShoulder, rArm);
    } else if (lHasWeb && !rHasWeb) {
      // Left arm is web arm: draw right (back) first, then left (front)
      drawArmWithGlove(rShoulder, rArm);
      drawArmWithGlove(lShoulder, lArm);
    } else {
      // Both or neither: default order
      drawArmWithGlove(lShoulder, lArm);
      drawArmWithGlove(rShoulder, rArm);
    }

    // --- Head (angular egg shape: taller, slight point at crown) ---
    ctx.save();
    const headCX = 0, headCY = -14;
    // Head path: egg/angular shape - wider at jaw, narrower at crown
    const headPath = () => {
      ctx.beginPath();
      ctx.moveTo(headCX, headCY - 7.5);       // crown point
      ctx.bezierCurveTo(headCX + 3, headCY - 7, headCX + 5.5, headCY - 4, headCX + 5.5, headCY - 1); // right upper
      ctx.bezierCurveTo(headCX + 5.5, headCY + 2, headCX + 4.5, headCY + 5, headCX + 3, headCY + 6); // right jaw
      ctx.lineTo(headCX - 3, headCY + 6);     // chin
      ctx.bezierCurveTo(headCX - 4.5, headCY + 5, headCX - 5.5, headCY + 2, headCX - 5.5, headCY - 1); // left jaw
      ctx.bezierCurveTo(headCX - 5.5, headCY - 4, headCX - 3, headCY - 7, headCX, headCY - 7.5); // left upper
      ctx.closePath();
    };
    // Shadow
    ctx.save();
    ctx.translate(1.5, 0.5);
    headPath();
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fill();
    ctx.restore();
    // Fill
    headPath();
    ctx.fillStyle = "#cc0000";
    ctx.fill();
    // Clip details to head shape
    ctx.save();
    headPath();
    ctx.clip();
    // Hatching on left side of head
    drawDiagonalHatch(ctx, -5.5, headCY - 7.5, 5, 14, 0.25, 2);
    // Web pattern (radial lines from between eyes)
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 0.35;
    const eyeCenter = headCY;
    for (let a = 0; a < Math.PI * 2; a += 0.35) {
      ctx.beginPath();
      ctx.moveTo(headCX, eyeCenter);
      ctx.lineTo(headCX + Math.cos(a) * 6, eyeCenter + Math.sin(a) * 7.5);
      ctx.stroke();
    }
    // Concentric web rings
    for (let r = 2; r <= 5.5; r += 1.5) {
      ctx.beginPath(); ctx.ellipse(headCX, eyeCenter, r, r * 1.25, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore(); // end clip
    // Ink outline
    ctx.strokeStyle = "#000"; ctx.lineWidth = 1.8;
    headPath();
    ctx.stroke();

    // Eyes (large Ditko angular lenses with black border)
    // Left eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-4.5, -16); ctx.lineTo(-1.5, -18.5); ctx.lineTo(0.5, -14.5); ctx.lineTo(-2.5, -12.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.stroke();
    // Right eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(1.5, -16); ctx.lineTo(4.5, -18.5); ctx.lineTo(6, -14.5); ctx.lineTo(3, -12.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.stroke();

    ctx.restore();
    ctx.restore();
  }, []);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const state = stateRef.current;
    if (!canvas || !ctx || !state) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    // Clear
    ctx.clearRect(0, 0, w, h);

    // Apply zoom
    ctx.save();
    ctx.scale(ZOOM, ZOOM);

    const zw = w / ZOOM;
    const zh = h / ZOOM;
    const groundY = zh - GROUND_Y_OFFSET - state.camY;

    // ─── Sky ───
    const sky = ctx.createLinearGradient(0, 0, 0, zh);
    sky.addColorStop(0, "#060818");
    sky.addColorStop(0.3, "#0f0a2a");
    sky.addColorStop(0.7, "#1a1040");
    sky.addColorStop(1, "#0a0520");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, zw, zh);

    // Stars
    const starR = sr(77);
    for (let i = 0; i < 40; i++) {
      const sx = (starR() * zw * 3 - state.camX * 0.005) % zw;
      const sy = starR() * zh * 0.3;
      const twinkle = 0.15 + Math.sin(state.time * 1.2 + i * 0.9) * 0.1;
      ctx.fillStyle = `rgba(255,255,255,${twinkle})`;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    // ─── Far background (0.12x parallax) ─── Strong chromatic aberration + silhouettes
    const playerSpeed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
    const aberrationPx = 4 + Math.min(playerSpeed / 200, 4); // 4-8px based on speed

    for (const b of state.buildings) {
      const farScale = 0.45;
      const farX = (b.x - state.camX) * 0.12;
      const farW = b.w * farScale;
      if (farX + farW < -60 || farX > zw + 60) continue;
      const farH = b.h * 0.35;
      const farY = groundY - farH;

      // Chromatic aberration: colored fringe on edges only (not translucent fill)
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#ff2244";
      ctx.fillRect(farX - aberrationPx, farY, 3, farH); // left red fringe
      ctx.fillStyle = "#2244ff";
      ctx.fillRect(farX + farW + aberrationPx - 3, farY, 3, farH); // right blue fringe

      // Main silhouette - FULLY OPAQUE dark mass
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#0a0a18";
      ctx.fillRect(farX, farY, farW, farH);

      // Glowing window grid (world-space anchored to building)
      ctx.globalAlpha = 0.7;
      const fWinSpX = 8, fWinSpY = 10;
      const fColCount = Math.floor((farW - 8) / fWinSpX);
      const fRowCount = Math.floor((farH - 14) / fWinSpY);
      for (let row = 0; row < fRowCount; row++) {
        for (let col = 0; col < fColCount; col++) {
          // Use building world X + grid index for stable pseudo-random
          const seed = b.x * 0.1 + col * 3.7 + row * 2.3;
          if (Math.sin(seed) > 0.1) {
            const warmth = Math.sin(b.x * 0.03 + col * 1.1 + row * 0.7);
            ctx.fillStyle = warmth > 0.3 ? "#ffcc44" : warmth > -0.2 ? "#66ccff" : "#ff6688";
            ctx.fillRect(farX + 4 + col * fWinSpX, farY + 6 + row * fWinSpY, 3, 4);
          }
        }
      }
    }
    ctx.globalAlpha = 1;

    // ─── Mid background (0.4x parallax) ─── Colored building masses with windows
    for (const b of state.buildings) {
      const midScale = 0.65;
      const midX = (b.x - state.camX) * 0.4;
      const midW = b.w * midScale;
      if (midX + midW < -60 || midX > zw + 60) continue;
      const midH = b.h * 0.55;
      const midY = groundY - midH;

      // Chromatic fringe on edges only (half strength)
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#ff3366";
      ctx.fillRect(midX - aberrationPx * 0.4, midY, 2, midH);
      ctx.fillStyle = "#3366ff";
      ctx.fillRect(midX + midW + aberrationPx * 0.3, midY, 2, midH);

      // Building mass - OPAQUE
      ctx.globalAlpha = 1;
      ctx.fillStyle = b.color;
      ctx.fillRect(midX, midY, midW, midH);

      // Shadow hatching (left side)
      drawDiagonalHatch(ctx, midX, midY, midW * 0.3, midH, 0.2, 3.5);

      // Window grid (world-space anchored to building)
      ctx.globalAlpha = 0.8;
      const mWinSpX = 10, mWinSpY = 14;
      const mColCount = Math.floor((midW - 12) / mWinSpX);
      const mRowCount = Math.floor((midH - 22) / mWinSpY);
      for (let row = 0; row < mRowCount; row++) {
        for (let col = 0; col < mColCount; col++) {
          const seed = b.x * 0.07 + col * 2.1 + row * 1.7;
          if (Math.sin(seed) > 0.05) {
            const warmth = Math.sin(b.x * 0.02 + col * 0.8 + row * 0.5);
            ctx.fillStyle = warmth > 0.4 ? "#ffdd55" : warmth > -0.1 ? "#55bbff" : "#ff7799";
            ctx.fillRect(midX + 6 + col * mWinSpX, midY + 10 + row * mWinSpY, 4, 5);
          }
        }
      }

      // Ink edge (subtle)
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.strokeRect(midX, midY, midW, midH);
    }
    ctx.globalAlpha = 1;

    // ─── Near buildings ───
    for (const b of state.buildings) {
      const bx = b.x - state.camX;
      if (bx + b.w < -50 || bx > zw + 50) continue;
      drawBuilding(ctx, b, groundY, state.camX, state.time);
    }

    // ─── Street (scrolls with camera) ───

    // Sidewalk
    ctx.fillStyle = "#1a1a25";
    ctx.fillRect(0, groundY, zw, GROUND_Y_OFFSET);
    // Sidewalk texture (fixed in world space - panel joints)
    ctx.strokeStyle = "rgba(255,255,255,0.03)";
    ctx.lineWidth = 1;
    const sidewalkTile = 30;
    const firstSidewalkTile = Math.floor(state.camX / sidewalkTile) * sidewalkTile;
    for (let worldSX = firstSidewalkTile; worldSX < state.camX + zw + sidewalkTile; worldSX += sidewalkTile) {
      const screenSX = worldSX - state.camX;
      ctx.beginPath();
      ctx.moveTo(screenSX, groundY + 5);
      ctx.lineTo(screenSX, groundY + 18);
      ctx.stroke();
    }
    // Curb (multi-pass)
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(0, groundY + 2, zw, 4);
    ctx.fillStyle = "#333340";
    ctx.fillRect(0, groundY, zw, 4);
    ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, groundY + 4); ctx.lineTo(zw, groundY + 4); ctx.stroke();
    // Road
    ctx.fillStyle = "#111118";
    ctx.fillRect(0, groundY + 20, zw, GROUND_Y_OFFSET - 20);
    // Road texture (static grain - fixed in world space, scrolls with camera like buildings do)
    ctx.fillStyle = "rgba(255,255,255,0.015)";
    // Tile the road marks at fixed world positions, only draw those visible on screen
    const roadTileSize = 45;
    const firstTile = Math.floor(state.camX / roadTileSize) * roadTileSize;
    for (let worldX = firstTile; worldX < state.camX + zw + roadTileSize; worldX += roadTileSize) {
      const screenX = worldX - state.camX;
      // Use worldX for deterministic Y offsets (same mark always at same spot)
      const yOff1 = Math.abs(Math.sin(worldX * 0.37)) * 6;
      const yOff2 = Math.abs(Math.sin(worldX * 0.53)) * 5;
      ctx.fillRect(screenX, groundY + 25 + yOff1, 12, 1.5);
      ctx.fillRect(screenX + 15, groundY + 40 + yOff2, 8, 1);
    }
    // Dashed center line (scrolling)
    ctx.strokeStyle = "#ffcc00";
    ctx.lineWidth = 2;
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -state.camX;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 50);
    ctx.lineTo(zw, groundY + 50);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    // Manhole covers (scrolling)
    const manholeOffset = state.camX % 400;
    for (let mx = -manholeOffset; mx < zw + 400; mx += 400) {
      ctx.beginPath();
      ctx.arc(mx + 200, groundY + 55, 6, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(80,80,80,0.5)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mx + 197, groundY + 55);
      ctx.lineTo(mx + 203, groundY + 55);
      ctx.stroke();
    }

    // Street props
    for (const prop of state.streetProps) {
      const propScreenX = prop.x - state.camX;
      if (propScreenX < -30 || propScreenX > zw + 30) continue;
      drawStreetProp(ctx, prop, groundY, state.camX);
    }

    // ─── Moving Traffic ───
    for (const car of state.traffic) {
      const cx = car.x - state.camX;
      if (cx < -60 || cx > zw + 60) continue;
      // Lane Y positions: lane 0 = near (bottom), lane 1 = far (top)
      const laneY = car.lane === 0 ? groundY + 65 : groundY + 35;
      const facingRight = car.vx > 0;

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(cx - car.w / 2 + 2, laneY + 2, car.w, car.h * 0.4);

      // Body
      ctx.fillStyle = car.color;
      ctx.fillRect(cx - car.w / 2, laneY - car.h, car.w, car.h);
      // Roof (smaller rectangle on top)
      const roofInset = car.type === "suv" ? 6 : 5;
      ctx.fillStyle = car.color;
      ctx.fillRect(cx - car.w / 2 + roofInset, laneY - car.h - 6, car.w - roofInset * 2, 6);

      // Ditko treatment on traffic cars
      // Form hatching on shadow side (defines receding left plane)
      drawDiagonalHatch(ctx, cx - car.w / 2, laneY - car.h, car.w * 0.25, car.h, 0.25, 2);
      // Dots on highlight side (defines lit right surface curve)
      drawBenDayDots(ctx, cx + car.w * 0.15, laneY - car.h, car.w * 0.25, car.h, 0.8, 3, "rgba(255,255,255,0.07)");

      // Windshield
      ctx.fillStyle = "rgba(80,160,220,0.6)";
      const wsX = facingRight ? cx + car.w / 2 - roofInset - 8 : cx - car.w / 2 + roofInset;
      ctx.fillRect(wsX, laneY - car.h - 5, 8, 5);

      // Outline
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - car.w / 2, laneY - car.h, car.w, car.h);

      // Wheels
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(cx - car.w / 2 + 8, laneY, 3.5, 0, Math.PI * 2);
      ctx.arc(cx + car.w / 2 - 8, laneY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Headlights (radial glow like lamp lights + dot halo)
      const hlX = facingRight ? cx + car.w / 2 : cx - car.w / 2;
      const hlY = laneY - car.h * 0.5;
      // Radial glow (like lamp)
      const hlGlow = ctx.createRadialGradient(hlX, hlY, 0, hlX, hlY, 14);
      hlGlow.addColorStop(0, "rgba(255,255,220,0.9)");
      hlGlow.addColorStop(0.3, "rgba(255,255,180,0.4)");
      hlGlow.addColorStop(1, "rgba(255,255,150,0)");
      ctx.fillStyle = hlGlow;
      ctx.beginPath(); ctx.arc(hlX, hlY, 14, 0, Math.PI * 2); ctx.fill();
      // Core
      ctx.fillStyle = "#ffffee";
      ctx.beginPath(); ctx.arc(hlX, hlY, 2, 0, Math.PI * 2); ctx.fill();
      // Ben-Day dot halo around headlight
      drawBenDayDots(ctx, hlX - 8, hlY - 8, 16, 16, 1.2, 3.5, "rgba(255,255,200,0.15)");
      // Headlight beam cone
      ctx.fillStyle = "rgba(255,255,200,0.08)";
      ctx.beginPath();
      if (facingRight) {
        ctx.moveTo(hlX, hlY - 2);
        ctx.lineTo(hlX + 40, hlY - 10);
        ctx.lineTo(hlX + 40, hlY + 10);
        ctx.lineTo(hlX, hlY + 2);
      } else {
        ctx.moveTo(hlX, hlY - 2);
        ctx.lineTo(hlX - 40, hlY - 10);
        ctx.lineTo(hlX - 40, hlY + 10);
        ctx.lineTo(hlX, hlY + 2);
      }
      ctx.closePath();
      ctx.fill();
      // Dots in beam cone
      const beamStartX = facingRight ? hlX + 5 : hlX - 35;
      drawBenDayDots(ctx, beamStartX, hlY - 8, 30, 16, 0.8, 5, "rgba(255,255,200,0.06)");

      // Taillights (red glow on opposite side)
      const tlX = facingRight ? cx - car.w / 2 : cx + car.w / 2;
      ctx.fillStyle = "rgba(255,30,30,0.9)";
      ctx.beginPath();
      ctx.arc(tlX, laneY - car.h * 0.3, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.arc(tlX, laneY - car.h * 0.7, 2, 0, Math.PI * 2);
      ctx.fill();
      // Taillight glow
      ctx.fillStyle = "rgba(255,20,20,0.08)";
      ctx.beginPath();
      ctx.arc(tlX, laneY - car.h * 0.5, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // ─── Web lines ───
    for (let i = 0; i < state.webs.length; i++) {
      const web = state.webs[i];
      const ax = web.anchor.x - state.camX;
      const ay = web.anchor.y - state.camY;

      // Use the EXACT hand position computed by drawSpidey's IK solver
      // This guarantees the web line starts exactly where the rendered hand is
      const handPos = web.hand === "right" ? state.handWorldPositions.right : state.handWorldPositions.left;
      const handX = handPos.x;
      const handY = handPos.y;

      // Rope bending: sag based on slack (how much shorter the straight-line distance is vs ropeLen)
      const straightDist = Math.sqrt((handX - ax) * (handX - ax) + (handY - ay) * (handY - ay));
      const slack = Math.max(0, web.ropeLen - straightDist); // excess rope length
      // Sag direction: gravity pulls the midpoint down, velocity pushes it sideways
      const sagAmount = Math.min(slack * 0.6, 40); // cap visual sag
      // Perpendicular to the rope direction for wind/velocity influence
      const ropeDx = ax - handX;
      const ropeDy = ay - handY;
      const ropeAngle = Math.atan2(ropeDy, ropeDx);
      // Sag control point: midpoint + gravity sag + slight velocity offset
      const midX = (handX + ax) / 2 + Math.cos(ropeAngle + Math.PI / 2) * state.vx * 0.01;
      const midY = (handY + ay) / 2 + sagAmount + 4; // always sags down (gravity)

      // Glow
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(midX, midY, ax, ay);
      ctx.strokeStyle = "rgba(200,230,255,0.25)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Line
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(midX, midY, ax, ay);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Anchor point
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(ax, ay, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    // --- Spider-Man ---
    drawSpidey(ctx, state);

    // ─── Particles ───
    for (const p of state.particles) {
      const ppx = p.x - state.camX;
      const ppy = p.y - state.camY;
      ctx.beginPath();
      ctx.arc(ppx, ppy, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,230,255,${p.life * 0.8})`;
      ctx.fill();
    }

    ctx.restore(); // End zoom

    // ─── Post-processing (full res, outside zoom) ───

    // Lens flare
    const speed = Math.sqrt(state.vx * state.vx + state.vy * state.vy);
    if (speed > 450) {
      const fAlpha = Math.min((speed - 450) / 1800, 0.12);
      const flare = ctx.createRadialGradient(w * 0.8, h * 0.12, 0, w * 0.8, h * 0.12, 200);
      flare.addColorStop(0, `rgba(255,200,100,${fAlpha})`);
      flare.addColorStop(1, "rgba(255,200,100,0)");
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, w, h);
    }

    // Vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.9);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Speed lines
    if (speed > 550) {
      const lineCount = Math.min(Math.floor((speed - 550) / 80), 10);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < lineCount; i++) {
        const lx = Math.random() * w;
        const ly = Math.random() * h;
        const len = 40 + Math.random() * 60;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - len, ly + len * 0.05);
        ctx.stroke();
      }
    }

    // UI hint
    if (state.time < 4) {
      ctx.globalAlpha = Math.max(0, 1 - state.time / 4);
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText("TAP TO SHOOT WEB  |  DOUBLE-TAP TO RELEASE", w / 2, h - 25);
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    }

    // ─── Debug Overlay ───
    if (debugRef.current) {
      ctx.save();
      ctx.scale(ZOOM, ZOOM);
      const dbgGroundY = (h / ZOOM) - GROUND_Y_OFFSET - state.camY;

      // Ground line (bright green)
      ctx.strokeStyle = "#00ff00";
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, dbgGroundY);
      ctx.lineTo(w / ZOOM, dbgGroundY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Label
      ctx.font = "9px monospace";
      ctx.fillStyle = "#00ff00";
      ctx.fillText(`groundY: ${dbgGroundY.toFixed(0)}`, 5, dbgGroundY - 4);

      // Grapple points (all valid anchors on visible buildings)
      for (const b of state.buildings) {
        const screenBx = b.x - state.camX;
        if (screenBx + b.w < -200 || screenBx > w / ZOOM + 300) continue;

        const roofY = dbgGroundY - b.h;
        const points: V2[] = [
          { x: b.x + 5, y: roofY + 2 },
          { x: b.x + b.w - 5, y: roofY + 2 },
          { x: b.x + b.w / 2, y: roofY + 2 },
          { x: b.x + b.w - 3, y: roofY + b.h * 0.15 },
          { x: b.x + 3, y: roofY + b.h * 0.15 },
          { x: b.x + b.w / 2, y: roofY + b.h * 0.3 },
          { x: b.x + 5, y: roofY + b.h * 0.35 },
          { x: b.x + b.w - 5, y: roofY + b.h * 0.35 },
        ];
        if (b.h > 400) {
          points.push({ x: b.x + b.w / 2, y: roofY + b.h * 0.1 });
          points.push({ x: b.x + b.w - 5, y: roofY + b.h * 0.2 });
          points.push({ x: b.x + 5, y: roofY + b.h * 0.45 });
          points.push({ x: b.x + b.w * 0.25, y: roofY + b.h * 0.15 });
          points.push({ x: b.x + b.w * 0.75, y: roofY + b.h * 0.25 });
        }
        // Setback ledge anchors
        if (b.setbacks && b.setbacks.length > 0) {
          for (const sbH of b.setbacks) {
            const sbY = dbgGroundY - sbH;
            points.push({ x: b.x + 10, y: sbY });
            points.push({ x: b.x + b.w - 10, y: sbY });
            points.push({ x: b.x + b.w / 2, y: sbY });
          }
        }
        // Landmark-specific anchors
        if (b.type === "landmark") {
          for (let frac = 0.1; frac < 0.8; frac += 0.15) {
            points.push({ x: b.x + b.w * 0.3, y: roofY + b.h * frac });
            points.push({ x: b.x + b.w * 0.7, y: roofY + b.h * frac });
          }
        }
        if (b.hasFireEscape) {
          for (let fy = 0.12; fy < 0.6; fy += 0.12) {
            points.push({ x: b.x + 8, y: roofY + b.h * fy });
          }
        }

        for (const p of points) {
          const sx = p.x - state.camX;
          const sy = p.y - state.camY;
          // Check if in range
          const dx = p.x - state.px;
          const dy = p.y - state.py;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const inRange = dist <= ROPE_MAX && dist >= ROPE_MIN && p.y < state.py - 20;

          ctx.beginPath();
          ctx.arc(sx, sy, inRange ? 4 : 2.5, 0, Math.PI * 2);
          ctx.fillStyle = inRange ? "rgba(0,255,100,0.8)" : "rgba(255,100,0,0.5)";
          ctx.fill();
          ctx.strokeStyle = inRange ? "#00ff66" : "#ff6600";
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }

      // Player position marker
      const psx = state.px - state.camX;
      const psy = state.py - state.camY;
      ctx.strokeStyle = "#ff00ff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(psx - 8, psy); ctx.lineTo(psx + 8, psy);
      ctx.moveTo(psx, psy - 8); ctx.lineTo(psx, psy + 8);
      ctx.stroke();
      ctx.font = "8px monospace";
      ctx.fillStyle = "#ff00ff";
      ctx.fillText(`(${state.px.toFixed(0)}, ${state.py.toFixed(0)})`, psx + 10, psy - 4);
      ctx.fillText(`v: (${state.vx.toFixed(0)}, ${state.vy.toFixed(0)})`, psx + 10, psy + 6);
      ctx.fillText(`angle: ${(state.bodyAngle * 180 / Math.PI).toFixed(1)}°`, psx + 10, psy + 16);
      ctx.fillText(`angVel: ${state.angularVel.toFixed(2)}`, psx + 10, psy + 26);

      ctx.restore();
    }
  }, [drawBuilding, drawStreetProp, drawSpidey]);

  const gameLoop = useCallback((ts: number) => {
    if (lastTRef.current === 0) lastTRef.current = ts;
    let dt = (ts - lastTRef.current) / 1000;
    lastTRef.current = ts;
    if (!pausedRef.current) {
      // Apply time dilation (slow-mo at apex)
      const state = stateRef.current;
      if (state && state.timeDilation < 1.0) {
        dt *= state.timeDilation;
      }
      update(dt);
    }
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
      // SEED angular velocity from swing momentum before releasing
      // The faster you're swinging, the more spin you get on release
      const web = state.webs[0];
      const dx = state.px - web.anchor.x;
      const dy = state.py - web.anchor.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) {
        const nx = dx / dist;
        const ny = dy / dist;
        // Cross product in 2D: vx*ny - vy*nx gives tangential speed (signed)
        const tangentialSpeed = state.vx * ny - state.vy * nx;
        // Strong multiplier: big swings = big flips (5x for visible 360s)
        state.angularVel = (tangentialSpeed / dist) * 5.0;
      }
      state.webs = [];
      state.vy -= 120; // Stronger upward boost on release
      state.vx *= 1.15;

      // Apex time dilation: if releasing near the top of the arc (low vy),
      // trigger brief slow-mo so player can read the situation and time their next shot.
      // This is the "hang in the air" moment before the dive.
      if (Math.abs(state.vy) < 250 && state.py < (canvas.height / (window.devicePixelRatio || 1)) / ZOOM - GROUND_Y_OFFSET - 150) {
        state.timeDilation = 0.4; // 40% speed (dramatic slow-mo)
        state.dilationTimer = 0.5; // lasts 0.5s real time
        state.diveBoostArmed = true;
        state.diveHeight = state.py;
      }

      sfx.webRelease();
      for (let i = 0; i < 6; i++) {
        state.particles.push({
          x: state.px, y: state.py,
          vx: (Math.random() - 0.5) * 180,
          vy: -Math.random() * 180,
          life: 1, size: 2 + Math.random() * 2.5,
        });
      }
      return;
    }

    // Single tap: shoot web (release oldest web if at max)
    if (state.webs.length >= MAX_WEBS) {
      // Seed angular velocity from the released web's swing momentum
      const oldWeb = state.webs[0];
      const dx = state.px - oldWeb.anchor.x;
      const dy = state.py - oldWeb.anchor.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) {
        const nx = dx / dist;
        const ny = dy / dist;
        const tangentialSpeed = state.vx * ny - state.vy * nx;
        state.angularVel += (tangentialSpeed / dist) * 3.0;
      }
      state.webs.shift();
      sfx.webRelease();
    }

    // Ground jump
    if (state.onGround) {
      state.vy = JUMP_VY;
      state.onGround = false;
    }

    const grapple = findGrapple(state, canvas);
    if (grapple) {
      const dx = state.px - grapple.x;
      const dy = state.py - grapple.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Assign hand: use whichever hand is NOT already holding a web
      const usedHands = state.webs.map(w => w.hand);
      const hand: "right" | "left" = usedHands.includes("right") ? "left" : "right";
      state.webs.push({ anchor: grapple, ropeLen: dist, initialLen: dist, age: 0, hand });

      // Dive boost: if player armed the boost by releasing at apex and has fallen significantly,
      // reward with a speed multiplier on this swing. More fall distance = more boost.
      if (state.diveBoostArmed) {
        const fallDist = state.py - state.diveHeight; // positive = fell down
        if (fallDist > 80) {
          // Scale boost: 80px fall = 1.1x, 300px fall = 1.35x (capped)
          const boostMult = 1.0 + Math.min((fallDist - 80) / 700, 0.35);
          state.vx *= boostMult;
          state.vy *= boostMult;
        }
        state.diveBoostArmed = false;
        // End dilation immediately when web catches
        state.timeDilation = 1.0;
        state.dilationTimer = 0;
      }

      sfx.webShoot();
      for (let i = 0; i < 4; i++) {
        state.particles.push({
          x: grapple.x, y: grapple.y,
          vx: (Math.random() - 0.5) * 120,
          vy: (Math.random() - 0.5) * 120,
          life: 1, size: 1.5 + Math.random() * 2,
        });
      }
    }
  }, [findGrapple]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    init();
    lastTRef.current = 0;
    rafRef.current = requestAnimationFrame(gameLoop);
    return () => { window.removeEventListener("resize", resize); cancelAnimationFrame(rafRef.current); };
  }, [init, gameLoop]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onPointer = (e: PointerEvent) => { if (!pausedRef.current) { e.preventDefault(); handleTap(); } };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !pausedRef.current) { e.preventDefault(); handleTap(); }
      if (e.code === "Escape") { e.preventDefault(); setPaused(p => !p); }
    };
    canvas.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => { canvas.removeEventListener("pointerdown", onPointer); window.removeEventListener("keydown", onKey); };
  }, [handleTap]);

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{
          position: "fixed", top: 0, left: 0,
          width: "100vw", height: "100vh",
          display: "block", cursor: "crosshair", touchAction: "none",
        }}
      />
      {paused && (
        <div
          style={{
            position: "fixed", inset: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            background: "rgba(0,0,0,0.75)",
            backdropFilter: "blur(4px)",
            zIndex: 100,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setPaused(false); }}
        >
          <div style={{
            background: "#1a1a2e",
            border: "1px solid #333",
            borderRadius: 8,
            padding: "32px 40px",
            minWidth: 280,
            color: "#eee",
            fontFamily: "monospace",
          }}>
            <h2 style={{ margin: "0 0 24px", fontSize: 20, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", textAlign: "center" }}>
              PAUSED
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, cursor: "pointer" }}>
                <span style={{ fontSize: 13 }}>Debug Mode</span>
                <input
                  type="checkbox"
                  checked={debugMode}
                  onChange={(e) => setDebugMode(e.target.checked)}
                  style={{ width: 18, height: 18, cursor: "pointer", accentColor: "#00ff66" }}
                />
              </label>
              <p style={{ fontSize: 10, color: "#888", margin: 0 }}>
                Shows ground line, grapple points (green=in range, orange=out of range), player position, velocity, and body angle.
              </p>
              <hr style={{ border: "none", borderTop: "1px solid #333", margin: "8px 0" }} />
              <button
                onClick={() => setPaused(false)}
                style={{
                  background: "#333", border: "1px solid #555", borderRadius: 4,
                  color: "#fff", padding: "10px 16px", cursor: "pointer",
                  fontSize: 13, fontFamily: "monospace", letterSpacing: 1,
                }}
              >
                RESUME (ESC)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
