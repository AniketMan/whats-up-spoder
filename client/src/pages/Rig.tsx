import { useEffect, useRef, useState, useCallback } from "react";

/**
 * Character Rig Inspector
 * 
 * Uses the EXACT same character rendering as the game (drawSpidey).
 * IK targets are draggable via pointer events (works on desktop and touch).
 * Presets show key poses from gameplay.
 */

interface V2 { x: number; y: number; }

// Same IK solver as the game (Home.tsx)
function solveIK2Bone(
  origin: V2, target: V2, bone1Len: number, bone2Len: number, bendDir: number
): { joint: V2; end: V2 } {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const maxReach = bone1Len + bone2Len;

  let tx = target.x, ty = target.y;
  if (dist > maxReach * 0.98) {
    const ratio = (maxReach * 0.98) / dist;
    tx = origin.x + dx * ratio;
    ty = origin.y + dy * ratio;
  }
  const minReach = Math.abs(bone1Len - bone2Len) + 2;
  const d = Math.max(minReach, Math.min(Math.sqrt((tx - origin.x) ** 2 + (ty - origin.y) ** 2), maxReach * 0.98));

  const angle = Math.atan2(ty - origin.y, tx - origin.x);
  let cosA = (bone1Len * bone1Len + d * d - bone2Len * bone2Len) / (2 * bone1Len * d);
  cosA = Math.max(-1, Math.min(1, cosA));
  const jointAngle = angle + bendDir * Math.acos(cosA);

  const joint: V2 = {
    x: origin.x + Math.cos(jointAngle) * bone1Len,
    y: origin.y + Math.sin(jointAngle) * bone1Len,
  };
  return { joint, end: { x: tx, y: ty } };
}

// Same hatching as game
function drawDiagonalHatch(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  maxAlpha: number, spacing: number
) {
  const diagLen = w + h;
  for (let i = 0; i < diagLen; i += spacing) {
    const hProgress = i / diagLen;
    const coreFade = 1 - hProgress;
    const lineStartX = Math.max(x, x + i - h);
    const lineEndX = Math.min(x + w, x + i);
    if (lineStartX >= lineEndX) continue;

    const segCount = Math.max(1, Math.ceil((lineEndX - lineStartX) / 6));
    const segLen = (lineEndX - lineStartX) / segCount;

    for (let s = 0; s < segCount; s++) {
      const sx = lineStartX + s * segLen;
      const ex = sx + segLen;
      const sy = y + (i - (sx - x));
      const ey = y + (i - (ex - x));
      if (sy < y || ey < y || sy > y + h || ey > y + h) continue;

      const midY = (sy + ey) / 2;
      const vertDist = Math.min(midY - y, y + h - midY);
      const vertFade = Math.min(1, vertDist / (h * 0.15));
      const midX = (sx + ex) / 2;
      const horizDist = (x + w) - midX;
      const horizFade = Math.min(1, horizDist / (w * 0.2));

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

// Same Ben-Day dots as game
function drawBenDayDots(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  maxRadius: number, spacing: number, color: string
) {
  const cx = x + w * 0.7;
  const cy = y + h * 0.3;
  const maxDist = Math.sqrt(w * w + h * h) * 0.6;

  for (let dy = 0; dy < h; dy += spacing) {
    for (let dx = 0; dx < w; dx += spacing) {
      const px = x + dx;
      const py = y + dy;
      const dist = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
      const distFade = 1 - (dist / maxDist);
      const edgeL = dx / (w * 0.2);
      const edgeR = (w - dx) / (w * 0.2);
      const edgeT = dy / (h * 0.15);
      const edgeB = (h - dy) / (h * 0.15);
      const edgeFade = Math.min(1, edgeL, edgeR, edgeT, edgeB);

      const radius = maxRadius * Math.max(0, distFade) * Math.max(0, edgeFade);
      if (radius < 0.2) continue;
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

type PosePreset = "idle" | "swing_bottom" | "swing_forward" | "swing_back" | "freefall" | "custom";

const POSE_PRESETS: Record<Exclude<PosePreset, "custom">, {
  rArm: V2; lArm: V2; rLeg: V2; lLeg: V2; bodyAngle: number; label: string;
}> = {
  idle: { rArm: { x: 11, y: 7 }, lArm: { x: -11, y: 7 }, rLeg: { x: 7, y: 31 }, lLeg: { x: -7, y: 31 }, bodyAngle: 0, label: "Idle" },
  swing_bottom: { rArm: { x: 14, y: -14 }, lArm: { x: -6, y: -4 }, rLeg: { x: -6, y: 34 }, lLeg: { x: -16, y: 31 }, bodyAngle: 0, label: "Swing Bottom" },
  swing_forward: { rArm: { x: 14, y: -14 }, lArm: { x: -6, y: -4 }, rLeg: { x: 31, y: 6 }, lLeg: { x: 20, y: 12 }, bodyAngle: 0.3, label: "Swing Fwd" },
  swing_back: { rArm: { x: 14, y: -18 }, lArm: { x: -13, y: -1 }, rLeg: { x: -8, y: 16 }, lLeg: { x: -20, y: 25 }, bodyAngle: -0.2, label: "Swing Back" },
  freefall: { rArm: { x: 10, y: -14 }, lArm: { x: -10, y: -14 }, rLeg: { x: 2, y: 21 }, lLeg: { x: -2, y: 21 }, bodyAngle: 0.5, label: "Freefall" },
};

export default function Rig() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pose, setPose] = useState<PosePreset>("idle");
  const [bodyAngle, setBodyAngle] = useState(0);
  const [scale, setScale] = useState(4.0);
  const [charScale, setCharScale] = useState(0.95);
  const [upperArm, setUpperArm] = useState(9);
  const [forearm, setForearm] = useState(8);
  const [thigh, setThigh] = useState(11);
  const [shin, setShin] = useState(10);
  const [rArmTarget, setRArmTarget] = useState<V2>({ x: 11, y: 7 });
  const [lArmTarget, setLArmTarget] = useState<V2>({ x: -11, y: 7 });
  const [rLegTarget, setRLegTarget] = useState<V2>({ x: 7, y: 31 });
  const [lLegTarget, setLLegTarget] = useState<V2>({ x: -7, y: 31 });
  const [showBones, setShowBones] = useState(true);
  const [showJoints, setShowJoints] = useState(true);
  const [showTargets, setShowTargets] = useState(true);
  const [showSkin, setShowSkin] = useState(true);
  const draggingRef = useRef<string | null>(null);

  // Apply pose presets
  useEffect(() => {
    if (pose === "custom") return;
    const p = POSE_PRESETS[pose];
    setRArmTarget(p.rArm);
    setLArmTarget(p.lArm);
    setRLegTarget(p.rLeg);
    setLLegTarget(p.lLeg);
    setBodyAngle(p.bodyAngle);
  }, [pose]);

  // Convert pointer position to character-local coordinates
  const pointerToLocal = useCallback((clientX: number, clientY: number): V2 => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    // Account for CSS scaling vs canvas pixel size
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const canvasX = (clientX - rect.left) * scaleX;
    const canvasY = (clientY - rect.top) * scaleY;
    // Reverse the canvas transforms: translate(w/2, h/2) -> scale(scale) -> rotate(bodyAngle) -> scale(charScale)
    const cx = (canvasX - canvas.width / 2) / scale;
    const cy = (canvasY - canvas.height / 2) / scale;
    // Reverse rotation
    const cos = Math.cos(-bodyAngle);
    const sin = Math.sin(-bodyAngle);
    const rx = cx * cos - cy * sin;
    const ry = cx * sin + cy * cos;
    // Reverse charScale
    return { x: rx / charScale, y: ry / charScale };
  }, [scale, bodyAngle, charScale]);

  // Pointer event handlers (work for mouse AND touch)
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const local = pointerToLocal(e.clientX, e.clientY);

    const targets = [
      { id: "rArm", pos: rArmTarget },
      { id: "lArm", pos: lArmTarget },
      { id: "rLeg", pos: rLegTarget },
      { id: "lLeg", pos: lLegTarget },
    ];

    // Hit test: find closest target within 6 units (generous grab radius)
    let closest: { id: string; dist: number } | null = null;
    for (const t of targets) {
      const dx = local.x - t.pos.x;
      const dy = local.y - t.pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 8 && (!closest || dist < closest.dist)) {
        closest = { id: t.id, dist };
      }
    }

    if (closest) {
      draggingRef.current = closest.id;
      if (pose !== "custom") setPose("custom");
    }
  }, [pointerToLocal, rArmTarget, lArmTarget, rLegTarget, lLegTarget, pose]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const local = pointerToLocal(e.clientX, e.clientY);
    const pos = { x: Math.round(local.x * 2) / 2, y: Math.round(local.y * 2) / 2 };

    switch (draggingRef.current) {
      case "rArm": setRArmTarget(pos); break;
      case "lArm": setLArmTarget(pos); break;
      case "rLeg": setRLegTarget(pos); break;
      case "lLeg": setLLegTarget(pos); break;
    }
  }, [pointerToLocal]);

  const handlePointerUp = useCallback(() => {
    draggingRef.current = null;
  }, []);

  // Draw the character using the EXACT same rendering as the game
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Clear
    ctx.fillStyle = "#0a0a1a";
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    const gridSize = 20 * scale;
    for (let gx = w / 2 % gridSize; gx < w; gx += gridSize) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let gy = h / 2 % gridSize; gy < h; gy += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    // Center crosshair
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    ctx.setLineDash([]);

    // Transform to character space (same as game)
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.rotate(bodyAngle);
    ctx.scale(charScale, charScale);

    // Same joint origins as game
    const rShoulder: V2 = { x: 5, y: -7 };
    const lShoulder: V2 = { x: -5, y: -7 };
    const rHip: V2 = { x: 2.5, y: 8 };
    const lHip: V2 = { x: -2.5, y: 8 };

    // Solve IK with same bend directions as game
    const rArm = solveIK2Bone(rShoulder, rArmTarget, upperArm, forearm, 1);
    const lArm = solveIK2Bone(lShoulder, lArmTarget, upperArm, forearm, 1);
    const rLeg = solveIK2Bone(rHip, rLegTarget, thigh, shin, -1);
    const lLeg = solveIK2Bone(lHip, lLegTarget, thigh, shin, -1);

    // ─── SKIN: Exact copy of game's drawSpidey rendering ───
    if (showSkin) {
      // Limb drawing helper (same as game)
      const drawLimb = (start: V2, joint: V2, end: V2, upperColor: string, lowerColor: string, upperW: number, lowerW: number) => {
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        // Shadow
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.lineWidth = upperW + 2;
        ctx.beginPath(); ctx.moveTo(start.x + 1, start.y + 1); ctx.lineTo(joint.x + 1, joint.y + 1); ctx.stroke();
        ctx.lineWidth = lowerW + 2;
        ctx.beginPath(); ctx.moveTo(joint.x + 1, joint.y + 1); ctx.lineTo(end.x + 1, end.y + 1); ctx.stroke();
        // Upper segment
        ctx.strokeStyle = upperColor;
        ctx.lineWidth = upperW;
        ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(joint.x, joint.y); ctx.stroke();
        // Lower segment
        ctx.strokeStyle = lowerColor;
        ctx.lineWidth = lowerW;
        ctx.beginPath(); ctx.moveTo(joint.x, joint.y); ctx.lineTo(end.x, end.y); ctx.stroke();
        // Joint circle
        ctx.fillStyle = upperColor;
        ctx.beginPath(); ctx.arc(joint.x, joint.y, upperW * 0.4, 0, Math.PI * 2); ctx.fill();
        // Ink outline
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(joint.x, joint.y); ctx.lineTo(end.x, end.y); ctx.stroke();
      };

      // Back legs (blue)
      drawLimb(lHip, lLeg.joint, lLeg.end, "#1a3a8a", "#142d6a", 4.5, 3.5);
      drawLimb(rHip, rLeg.joint, rLeg.end, "#1a3a8a", "#142d6a", 4.5, 3.5);

      // Boot tops (red band at ankle)
      ctx.strokeStyle = "#cc0000"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rLeg.end.x, rLeg.end.y, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(lLeg.end.x, lLeg.end.y, 3, 0, Math.PI * 2); ctx.stroke();

      // Feet (red boots) - oriented toward direction from knee to foot
      const rFootAngle = Math.atan2(rLeg.end.y - rLeg.joint.y, rLeg.end.x - rLeg.joint.x);
      const lFootAngle = Math.atan2(lLeg.end.y - lLeg.joint.y, lLeg.end.x - lLeg.joint.x);
      ctx.fillStyle = "#cc0000";
      ctx.beginPath(); ctx.ellipse(rLeg.end.x + Math.cos(rFootAngle), rLeg.end.y + Math.sin(rFootAngle), 4, 2.5, rFootAngle, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(lLeg.end.x + Math.cos(lFootAngle), lLeg.end.y + Math.sin(lFootAngle), 4, 2.5, lFootAngle, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(rLeg.end.x + Math.cos(rFootAngle), rLeg.end.y + Math.sin(rFootAngle), 4, 2.5, rFootAngle, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(lLeg.end.x + Math.cos(lFootAngle), lLeg.end.y + Math.sin(lFootAngle), 4, 2.5, lFootAngle, 0, Math.PI * 2); ctx.stroke();

      // Torso
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.beginPath(); ctx.ellipse(1.5, 1.5, 6.5, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#cc0000";
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 11, 0, 0, Math.PI * 2); ctx.fill();
      // Blue side panels
      ctx.fillStyle = "#1a3a8a";
      ctx.beginPath(); ctx.ellipse(-5.5, 0, 2, 8, 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(5.5, 0, 2, 8, -0.1, 0, Math.PI * 2); ctx.fill();
      // Hatching + dots
      drawDiagonalHatch(ctx, -6.5, -11, 6, 22, 0.3, 2.5);
      drawBenDayDots(ctx, 0, -11, 6.5, 22, 0.8, 3, "rgba(255,100,100,0.1)");
      // Web pattern
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 0.35;
      for (let i = -10; i <= 10; i += 3) {
        ctx.beginPath(); ctx.moveTo(-6, i); ctx.lineTo(6, i); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-5, -10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(5, -10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-5.5, 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(5.5, 6); ctx.stroke();
      // Spider emblem
      ctx.fillStyle = "#000";
      ctx.beginPath(); ctx.ellipse(0, -1, 1.2, 2.5, 0, 0, Math.PI * 2); ctx.fill();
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
      // Torso outline
      ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 11, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      // Arms with gloves
      const drawArmWithGlove = (shoulder: V2, arm: { joint: V2; end: V2 }) => {
        drawLimb(shoulder, arm.joint, arm.end, "#cc0000", "#cc0000", 3.5, 3);
        ctx.fillStyle = "#cc0000";
        ctx.beginPath(); ctx.arc(arm.end.x, arm.end.y, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(arm.end.x, arm.end.y, 2.5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#333"; ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(arm.end.x - 2, arm.end.y); ctx.lineTo(arm.end.x + 2, arm.end.y);
        ctx.stroke();
      };
      drawArmWithGlove(lShoulder, lArm);
      drawArmWithGlove(rShoulder, rArm);

      // Head
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.beginPath(); ctx.ellipse(1.5, -13.5, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#cc0000";
      ctx.beginPath(); ctx.ellipse(0, -14, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      drawDiagonalHatch(ctx, -5.5, -20.5, 5, 13, 0.25, 2);
      // Web pattern on head
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 0.35;
      const eyeCenter = -14;
      for (let a = 0; a < Math.PI * 2; a += 0.35) {
        ctx.beginPath();
        ctx.moveTo(0, eyeCenter);
        ctx.lineTo(Math.cos(a) * 5.5, eyeCenter + Math.sin(a) * 6.5);
        ctx.stroke();
      }
      for (let r = 1.8; r <= 5; r += 1.5) {
        ctx.beginPath(); ctx.ellipse(0, eyeCenter, r, r * 1.18, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = "#000"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(0, -14, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
      // Eyes (Ditko angular lenses)
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(-4.5, -16); ctx.lineTo(-1.5, -18.5); ctx.lineTo(0.5, -14.5); ctx.lineTo(-2.5, -12.5);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(1.5, -16); ctx.lineTo(4.5, -18.5); ctx.lineTo(6, -14.5); ctx.lineTo(3, -12.5);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }

    // ─── BONES overlay ───
    if (showBones) {
      ctx.strokeStyle = "#00ffaa";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      // Spine
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, -7); ctx.lineTo(0, 8); ctx.stroke();
      // Right arm
      ctx.beginPath(); ctx.moveTo(rShoulder.x, rShoulder.y); ctx.lineTo(rArm.joint.x, rArm.joint.y); ctx.lineTo(rArm.end.x, rArm.end.y); ctx.stroke();
      // Left arm
      ctx.beginPath(); ctx.moveTo(lShoulder.x, lShoulder.y); ctx.lineTo(lArm.joint.x, lArm.joint.y); ctx.lineTo(lArm.end.x, lArm.end.y); ctx.stroke();
      // Right leg
      ctx.beginPath(); ctx.moveTo(rHip.x, rHip.y); ctx.lineTo(rLeg.joint.x, rLeg.joint.y); ctx.lineTo(rLeg.end.x, rLeg.end.y); ctx.stroke();
      // Left leg
      ctx.beginPath(); ctx.moveTo(lHip.x, lHip.y); ctx.lineTo(lLeg.joint.x, lLeg.joint.y); ctx.lineTo(lLeg.end.x, lLeg.end.y); ctx.stroke();
      ctx.setLineDash([]);
    }

    // ─── JOINTS ───
    if (showJoints) {
      const drawJoint = (p: V2, label: string, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.font = "2.5px monospace";
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillText(label, p.x + 3, p.y - 1);
      };
      drawJoint(rShoulder, "R.Shldr", "#ff8800");
      drawJoint(lShoulder, "L.Shldr", "#ff8800");
      drawJoint(rArm.joint, "R.Elbow", "#ffcc00");
      drawJoint(lArm.joint, "L.Elbow", "#ffcc00");
      drawJoint(rArm.end, "R.Hand", "#ff4444");
      drawJoint(lArm.end, "L.Hand", "#ff4444");
      drawJoint(rHip, "R.Hip", "#ff8800");
      drawJoint(lHip, "L.Hip", "#ff8800");
      drawJoint(rLeg.joint, "R.Knee", "#ffcc00");
      drawJoint(lLeg.joint, "L.Knee", "#ffcc00");
      drawJoint(rLeg.end, "R.Foot", "#ff4444");
      drawJoint(lLeg.end, "L.Foot", "#ff4444");
      drawJoint({ x: 0, y: -14 }, "Head", "#ff00ff");
    }

    // ─── IK TARGETS (draggable handles) ───
    if (showTargets) {
      const drawTarget = (p: V2, label: string, color: string, active: boolean) => {
        // Outer ring (larger hit area indicator)
        ctx.strokeStyle = active ? "#ffffff" : color;
        ctx.lineWidth = active ? 1.2 : 0.8;
        ctx.beginPath(); ctx.arc(p.x, p.y, active ? 4 : 3.5, 0, Math.PI * 2); ctx.stroke();
        // Crosshair
        ctx.beginPath();
        ctx.moveTo(p.x - 3, p.y); ctx.lineTo(p.x + 3, p.y);
        ctx.moveTo(p.x, p.y - 3); ctx.lineTo(p.x, p.y + 3);
        ctx.stroke();
        // Fill center dot
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2); ctx.fill();
        // Label
        ctx.font = "2.5px monospace";
        ctx.fillStyle = color;
        ctx.fillText(`${label}(${p.x.toFixed(0)},${p.y.toFixed(0)})`, p.x + 5, p.y + 1);
      };

      drawTarget(rArmTarget, "RA", "#00ff88", draggingRef.current === "rArm");
      drawTarget(lArmTarget, "LA", "#00ff88", draggingRef.current === "lArm");
      drawTarget(rLegTarget, "RL", "#88ff00", draggingRef.current === "rLeg");
      drawTarget(lLegTarget, "LL", "#88ff00", draggingRef.current === "lLeg");
    }

    ctx.restore();
  }, [bodyAngle, scale, charScale, upperArm, forearm, thigh, shin, rArmTarget, lArmTarget, rLegTarget, lLegTarget, showBones, showJoints, showTargets, showSkin]);

  // Redraw on any state change
  useEffect(() => { draw(); }, [draw]);

  // Also redraw during drag (requestAnimationFrame for smooth updates)
  useEffect(() => {
    let raf: number;
    const loop = () => {
      if (draggingRef.current) {
        draw();
        raf = requestAnimationFrame(loop);
      }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  return (
    <div style={{ display: "flex", height: "100vh", background: "#0a0a1a", color: "#eee", fontFamily: "monospace", overflow: "hidden" }}>
      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={700}
        height={700}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        style={{ flex: "0 0 700px", cursor: draggingRef.current ? "grabbing" : "crosshair", touchAction: "none" }}
      />

      {/* Controls Panel */}
      <div style={{ flex: 1, padding: "20px 24px", overflowY: "auto", borderLeft: "1px solid #222", maxWidth: 340 }}>
        <h1 style={{ fontSize: 14, margin: "0 0 16px", letterSpacing: 2, color: "#cc0000" }}>RIG INSPECTOR</h1>
        <p style={{ fontSize: 9, color: "#666", margin: "0 0 16px" }}>Drag the green/yellow crosshair targets on the canvas to pose the character. Same rig as in-game.</p>

        {/* Pose Presets */}
        <section style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 10, color: "#888", margin: "0 0 6px", textTransform: "uppercase" }}>Pose</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {(Object.keys(POSE_PRESETS) as Exclude<PosePreset, "custom">[]).map(k => (
              <button
                key={k}
                onClick={() => setPose(k)}
                style={{
                  background: pose === k ? "#222" : "#111",
                  border: `1px solid ${pose === k ? "#00ff66" : "#333"}`,
                  borderRadius: 3, padding: "3px 7px", color: "#eee",
                  fontSize: 9, cursor: "pointer", fontFamily: "monospace",
                }}
              >
                {POSE_PRESETS[k].label}
              </button>
            ))}
            <button
              onClick={() => setPose("custom")}
              style={{
                background: pose === "custom" ? "#222" : "#111",
                border: `1px solid ${pose === "custom" ? "#ff8800" : "#333"}`,
                borderRadius: 3, padding: "3px 7px", color: "#eee",
                fontSize: 9, cursor: "pointer", fontFamily: "monospace",
              }}
            >
              Custom
            </button>
          </div>
        </section>

        {/* Display toggles */}
        <section style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 10, color: "#888", margin: "0 0 6px", textTransform: "uppercase" }}>Display</h3>
          <div style={{ display: "flex", gap: 12 }}>
            {[
              { label: "Skin", val: showSkin, set: setShowSkin },
              { label: "Bones", val: showBones, set: setShowBones },
              { label: "Joints", val: showJoints, set: setShowJoints },
              { label: "Targets", val: showTargets, set: setShowTargets },
            ].map(({ label, val, set }) => (
              <label key={label} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 9, cursor: "pointer" }}>
                <input type="checkbox" checked={val} onChange={e => set(e.target.checked)} style={{ accentColor: "#00ff66", width: 12, height: 12 }} />
                {label}
              </label>
            ))}
          </div>
        </section>

        {/* Body Angle */}
        <section style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 10, color: "#888", margin: "0 0 4px", textTransform: "uppercase" }}>
            Body Angle: {(bodyAngle * 180 / Math.PI).toFixed(1)}deg
          </h3>
          <input
            type="range" min={-3.14} max={3.14} step={0.01} value={bodyAngle}
            onChange={e => { setBodyAngle(parseFloat(e.target.value)); if (pose !== "custom") setPose("custom"); }}
            style={{ width: "100%", accentColor: "#cc0000" }}
          />
        </section>

        {/* Scale */}
        <section style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 10, color: "#888", margin: "0 0 4px", textTransform: "uppercase" }}>
            View: {scale.toFixed(1)}x | Char: {charScale.toFixed(2)}
          </h3>
          <div style={{ display: "flex", gap: 8 }}>
            <input type="range" min={1} max={8} step={0.1} value={scale} onChange={e => setScale(parseFloat(e.target.value))} style={{ flex: 1, accentColor: "#666" }} />
            <input type="range" min={0.5} max={2} step={0.05} value={charScale} onChange={e => { setCharScale(parseFloat(e.target.value)); if (pose !== "custom") setPose("custom"); }} style={{ flex: 1, accentColor: "#666" }} />
          </div>
        </section>

        {/* Bone Lengths */}
        <section style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 10, color: "#888", margin: "0 0 4px", textTransform: "uppercase" }}>Bone Lengths</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label style={{ fontSize: 9 }}>UpperArm: {upperArm}
              <input type="range" min={4} max={16} step={1} value={upperArm} onChange={e => setUpperArm(parseInt(e.target.value))} style={{ width: "100%", accentColor: "#00ff66" }} />
            </label>
            <label style={{ fontSize: 9 }}>Forearm: {forearm}
              <input type="range" min={4} max={16} step={1} value={forearm} onChange={e => setForearm(parseInt(e.target.value))} style={{ width: "100%", accentColor: "#00ff66" }} />
            </label>
            <label style={{ fontSize: 9 }}>Thigh: {thigh}
              <input type="range" min={4} max={18} step={1} value={thigh} onChange={e => setThigh(parseInt(e.target.value))} style={{ width: "100%", accentColor: "#88ff00" }} />
            </label>
            <label style={{ fontSize: 9 }}>Shin: {shin}
              <input type="range" min={4} max={18} step={1} value={shin} onChange={e => setShin(parseInt(e.target.value))} style={{ width: "100%", accentColor: "#88ff00" }} />
            </label>
          </div>
        </section>

        {/* IK Target readout */}
        <section style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 10, color: "#888", margin: "0 0 4px", textTransform: "uppercase" }}>IK Targets</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: 9, color: "#aaa" }}>
            <div style={{ color: "#00ff88" }}>R.Arm: ({rArmTarget.x}, {rArmTarget.y})</div>
            <div style={{ color: "#00ff88" }}>L.Arm: ({lArmTarget.x}, {lArmTarget.y})</div>
            <div style={{ color: "#88ff00" }}>R.Leg: ({rLegTarget.x}, {rLegTarget.y})</div>
            <div style={{ color: "#88ff00" }}>L.Leg: ({lLegTarget.x}, {lLegTarget.y})</div>
          </div>
        </section>

        {/* Back link */}
        <a href="/" style={{ color: "#555", fontSize: 9, textDecoration: "none" }}>← Back to Game</a>
      </div>
    </div>
  );
}
