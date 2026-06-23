import { useEffect, useRef, useState, useCallback } from "react";

/**
 * Character Rig Inspector
 * 
 * Standalone page showing Spider-Man with visible IK skeleton.
 * Controls for pose, limb lengths, bend directions, and scale.
 * Useful for tweaking the character without playing the game.
 */

interface V2 { x: number; y: number; }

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

  const joint = {
    x: origin.x + Math.cos(jointAngle) * bone1Len,
    y: origin.y + Math.sin(jointAngle) * bone1Len,
  };
  const end = { x: tx, y: ty };
  return { joint, end };
}

type PosePreset = "idle" | "swing_bottom" | "swing_forward" | "swing_back" | "freefall" | "custom";

const POSE_PRESETS: Record<Exclude<PosePreset, "custom">, {
  rArm: V2; lArm: V2; rLeg: V2; lLeg: V2; bodyAngle: number; label: string;
}> = {
  idle: { rArm: { x: 6, y: 8 }, lArm: { x: -6, y: 8 }, rLeg: { x: 3, y: 21 }, lLeg: { x: -3, y: 21 }, bodyAngle: 0, label: "Idle (Standing)" },
  swing_bottom: { rArm: { x: 8, y: -14 }, lArm: { x: -5, y: -3 }, rLeg: { x: 2, y: 21 }, lLeg: { x: -2, y: 21 }, bodyAngle: 0, label: "Swing (Bottom)" },
  swing_forward: { rArm: { x: 10, y: -16 }, lArm: { x: -4, y: -2 }, rLeg: { x: 12, y: 12 }, lLeg: { x: 8, y: 12 }, bodyAngle: 0.3, label: "Swing (Top Forward)" },
  swing_back: { rArm: { x: 6, y: -18 }, lArm: { x: -6, y: -4 }, rLeg: { x: -6, y: 18 }, lLeg: { x: -8, y: 18 }, bodyAngle: -0.2, label: "Swing (Top Back)" },
  freefall: { rArm: { x: 6, y: -14 }, lArm: { x: -6, y: -14 }, rLeg: { x: 2, y: 20 }, lLeg: { x: -2, y: 20 }, bodyAngle: 0.5, label: "Freefall" },
};

export default function Rig() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pose, setPose] = useState<PosePreset>("idle");
  const [bodyAngle, setBodyAngle] = useState(0);
  const [scale, setScale] = useState(3.0); // Display scale for visibility
  const [charScale, setCharScale] = useState(0.95); // Actual character scale factor
  const [upperArm, setUpperArm] = useState(9);
  const [forearm, setForearm] = useState(8);
  const [thigh, setThigh] = useState(11);
  const [shin, setShin] = useState(10);
  const [rArmTarget, setRArmTarget] = useState<V2>({ x: 6, y: 8 });
  const [lArmTarget, setLArmTarget] = useState<V2>({ x: -6, y: 8 });
  const [rLegTarget, setRLegTarget] = useState<V2>({ x: 3, y: 21 });
  const [lLegTarget, setLLegTarget] = useState<V2>({ x: -3, y: 21 });
  const [showBones, setShowBones] = useState(true);
  const [showJoints, setShowJoints] = useState(true);
  const [showTargets, setShowTargets] = useState(true);
  const [showSkin, setShowSkin] = useState(true);
  const [dragging, setDragging] = useState<string | null>(null);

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
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    const gridSize = 20 * scale;
    for (let x = w / 2 % gridSize; x < w; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = h / 2 % gridSize; y < h; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Center crosshair
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

    // Transform to character space
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.rotate(bodyAngle);
    ctx.scale(charScale, charScale);

    // Spine/body reference
    const hipY = 5;
    const shoulderY = -8;
    const rShoulder: V2 = { x: 5, y: shoulderY };
    const lShoulder: V2 = { x: -5, y: shoulderY };
    const rHip: V2 = { x: 3, y: hipY };
    const lHip: V2 = { x: -3, y: hipY };

    // Solve IK
    const rArm = solveIK2Bone(rShoulder, rArmTarget, upperArm, forearm, 1);
    const lArm = solveIK2Bone(lShoulder, lArmTarget, upperArm, forearm, -1);
    const rLeg = solveIK2Bone(rHip, rLegTarget, thigh, shin, -1);
    const lLeg = solveIK2Bone(lHip, lLegTarget, thigh, shin, -1);

    // Draw skin (simplified character)
    if (showSkin) {
      // Torso
      ctx.fillStyle = "#cc2222";
      ctx.beginPath();
      ctx.moveTo(-5, shoulderY);
      ctx.lineTo(5, shoulderY);
      ctx.lineTo(4, hipY);
      ctx.lineTo(-4, hipY);
      ctx.closePath();
      ctx.fill();

      // Blue side panels
      ctx.fillStyle = "#2244aa";
      ctx.beginPath();
      ctx.moveTo(-5, shoulderY); ctx.lineTo(-4, shoulderY + 2);
      ctx.lineTo(-3, hipY); ctx.lineTo(-4, hipY);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(5, shoulderY); ctx.lineTo(4, shoulderY + 2);
      ctx.lineTo(3, hipY); ctx.lineTo(4, hipY);
      ctx.closePath(); ctx.fill();

      // Limbs (tapered)
      const drawLimb = (from: V2, mid: V2, to: V2, color1: string, color2: string, w1: number, w2: number) => {
        ctx.strokeStyle = color1;
        ctx.lineWidth = w1;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(mid.x, mid.y); ctx.stroke();
        ctx.strokeStyle = color2;
        ctx.lineWidth = w2;
        ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      };

      // Arms
      drawLimb(rShoulder, rArm.joint, rArm.end, "#cc2222", "#cc2222", 3.5, 2.8);
      drawLimb(lShoulder, lArm.joint, lArm.end, "#cc2222", "#cc2222", 3.5, 2.8);
      // Legs
      drawLimb(rHip, rLeg.joint, rLeg.end, "#2244aa", "#cc2222", 4, 3);
      drawLimb(lHip, lLeg.joint, lLeg.end, "#2244aa", "#cc2222", 4, 3);

      // Head
      ctx.fillStyle = "#cc2222";
      ctx.beginPath(); ctx.ellipse(0, -14, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
      // Eyes
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.ellipse(-2.5, -15, 2.5, 2, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(2.5, -15, 2.5, 2, 0.2, 0, Math.PI * 2); ctx.fill();
    }

    // Draw bones
    if (showBones) {
      ctx.strokeStyle = "#00ffaa";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);

      // Spine
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, shoulderY); ctx.lineTo(0, hipY); ctx.stroke();

      // Right arm bones
      ctx.beginPath();
      ctx.moveTo(rShoulder.x, rShoulder.y);
      ctx.lineTo(rArm.joint.x, rArm.joint.y);
      ctx.lineTo(rArm.end.x, rArm.end.y);
      ctx.stroke();

      // Left arm bones
      ctx.beginPath();
      ctx.moveTo(lShoulder.x, lShoulder.y);
      ctx.lineTo(lArm.joint.x, lArm.joint.y);
      ctx.lineTo(lArm.end.x, lArm.end.y);
      ctx.stroke();

      // Right leg bones
      ctx.beginPath();
      ctx.moveTo(rHip.x, rHip.y);
      ctx.lineTo(rLeg.joint.x, rLeg.joint.y);
      ctx.lineTo(rLeg.end.x, rLeg.end.y);
      ctx.stroke();

      // Left leg bones
      ctx.beginPath();
      ctx.moveTo(lHip.x, lHip.y);
      ctx.lineTo(lLeg.joint.x, lLeg.joint.y);
      ctx.lineTo(lLeg.end.x, lLeg.end.y);
      ctx.stroke();

      ctx.setLineDash([]);
    }

    // Draw joints
    if (showJoints) {
      const drawJoint = (p: V2, label: string, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI * 2); ctx.fill();
        ctx.font = "3px monospace";
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.fillText(label, p.x + 3, p.y - 2);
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

    // Draw targets (draggable)
    if (showTargets) {
      const drawTarget = (p: V2, label: string, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x - 3, p.y); ctx.lineTo(p.x + 3, p.y);
        ctx.moveTo(p.x, p.y - 3); ctx.lineTo(p.x, p.y + 3);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.stroke();
        ctx.font = "3px monospace";
        ctx.fillStyle = color;
        ctx.fillText(label, p.x + 4, p.y + 1);
      };

      drawTarget(rArmTarget, `RA(${rArmTarget.x.toFixed(0)},${rArmTarget.y.toFixed(0)})`, "#00ff88");
      drawTarget(lArmTarget, `LA(${lArmTarget.x.toFixed(0)},${lArmTarget.y.toFixed(0)})`, "#00ff88");
      drawTarget(rLegTarget, `RL(${rLegTarget.x.toFixed(0)},${rLegTarget.y.toFixed(0)})`, "#88ff00");
      drawTarget(lLegTarget, `LL(${lLegTarget.x.toFixed(0)},${lLegTarget.y.toFixed(0)})`, "#88ff00");
    }

    ctx.restore();
  }, [bodyAngle, scale, charScale, upperArm, forearm, thigh, shin, rArmTarget, lArmTarget, rLegTarget, lLegTarget, showBones, showJoints, showTargets, showSkin]);

  useEffect(() => { draw(); }, [draw]);

  // Mouse drag for targets
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left - canvas.width / 2) / scale / charScale;
    const my = (e.clientY - rect.top - canvas.height / 2) / scale / charScale;

    // Rotate mouse position by -bodyAngle to get into character space
    const cos = Math.cos(-bodyAngle);
    const sin = Math.sin(-bodyAngle);
    const lx = mx * cos - my * sin;
    const ly = mx * sin + my * cos;

    const targets = [
      { id: "rArm", pos: rArmTarget },
      { id: "lArm", pos: lArmTarget },
      { id: "rLeg", pos: rLegTarget },
      { id: "lLeg", pos: lLegTarget },
    ];

    for (const t of targets) {
      const dx = lx - t.pos.x;
      const dy = ly - t.pos.y;
      if (Math.sqrt(dx * dx + dy * dy) < 5) {
        setDragging(t.id);
        setPose("custom");
        return;
      }
    }
  }, [scale, charScale, bodyAngle, rArmTarget, lArmTarget, rLegTarget, lLegTarget]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left - canvas.width / 2) / scale / charScale;
    const my = (e.clientY - rect.top - canvas.height / 2) / scale / charScale;

    const cos = Math.cos(-bodyAngle);
    const sin = Math.sin(-bodyAngle);
    const lx = mx * cos - my * sin;
    const ly = mx * sin + my * cos;

    const pos = { x: Math.round(lx), y: Math.round(ly) };
    if (dragging === "rArm") setRArmTarget(pos);
    else if (dragging === "lArm") setLArmTarget(pos);
    else if (dragging === "rLeg") setRLegTarget(pos);
    else if (dragging === "lLeg") setLLegTarget(pos);
  }, [dragging, scale, charScale, bodyAngle]);

  const handleMouseUp = useCallback(() => { setDragging(null); }, []);

  return (
    <div style={{ display: "flex", height: "100vh", background: "#0a0a1a", color: "#eee", fontFamily: "monospace" }}>
      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={700}
        height={700}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ flex: "0 0 700px", cursor: dragging ? "grabbing" : "crosshair" }}
      />

      {/* Controls Panel */}
      <div style={{ flex: 1, padding: "20px 24px", overflowY: "auto", borderLeft: "1px solid #333", maxWidth: 360 }}>
        <h1 style={{ fontSize: 16, margin: "0 0 20px", letterSpacing: 2 }}>RIG INSPECTOR</h1>

        {/* Pose Presets */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 11, color: "#888", margin: "0 0 8px", textTransform: "uppercase" }}>Pose Preset</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {(Object.keys(POSE_PRESETS) as Exclude<PosePreset, "custom">[]).map(k => (
              <button
                key={k}
                onClick={() => setPose(k)}
                style={{
                  background: pose === k ? "#333" : "#1a1a2e",
                  border: `1px solid ${pose === k ? "#00ff66" : "#333"}`,
                  borderRadius: 3, padding: "4px 8px", color: "#eee",
                  fontSize: 10, cursor: "pointer", fontFamily: "monospace",
                }}
              >
                {POSE_PRESETS[k].label}
              </button>
            ))}
            <button
              onClick={() => setPose("custom")}
              style={{
                background: pose === "custom" ? "#333" : "#1a1a2e",
                border: `1px solid ${pose === "custom" ? "#ff8800" : "#333"}`,
                borderRadius: 3, padding: "4px 8px", color: "#eee",
                fontSize: 10, cursor: "pointer", fontFamily: "monospace",
              }}
            >
              Custom (drag targets)
            </button>
          </div>
        </section>

        {/* Display */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 11, color: "#888", margin: "0 0 8px", textTransform: "uppercase" }}>Display</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {[
              { label: "Bones", val: showBones, set: setShowBones },
              { label: "Joints", val: showJoints, set: setShowJoints },
              { label: "Targets", val: showTargets, set: setShowTargets },
              { label: "Skin", val: showSkin, set: setShowSkin },
            ].map(({ label, val, set }) => (
              <label key={label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, cursor: "pointer" }}>
                <input type="checkbox" checked={val} onChange={e => set(e.target.checked)} style={{ accentColor: "#00ff66" }} />
                {label}
              </label>
            ))}
          </div>
        </section>

        {/* Body Angle */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 11, color: "#888", margin: "0 0 8px", textTransform: "uppercase" }}>
            Body Angle: {(bodyAngle * 180 / Math.PI).toFixed(1)}°
          </h3>
          <input
            type="range" min={-3.14} max={3.14} step={0.01} value={bodyAngle}
            onChange={e => { setBodyAngle(parseFloat(e.target.value)); setPose("custom"); }}
            style={{ width: "100%" }}
          />
        </section>

        {/* Scale */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 11, color: "#888", margin: "0 0 8px", textTransform: "uppercase" }}>
            View Scale: {scale.toFixed(1)}x | Char Scale: {charScale.toFixed(2)}
          </h3>
          <div style={{ display: "flex", gap: 8 }}>
            <input type="range" min={1} max={8} step={0.1} value={scale} onChange={e => setScale(parseFloat(e.target.value))} style={{ flex: 1 }} />
            <input type="range" min={0.5} max={2} step={0.05} value={charScale} onChange={e => { setCharScale(parseFloat(e.target.value)); setPose("custom"); }} style={{ flex: 1 }} />
          </div>
        </section>

        {/* Bone Lengths */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 11, color: "#888", margin: "0 0 8px", textTransform: "uppercase" }}>Bone Lengths</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label style={{ fontSize: 10 }}>Upper Arm: {upperArm}
              <input type="range" min={4} max={16} step={1} value={upperArm} onChange={e => setUpperArm(parseInt(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 10 }}>Forearm: {forearm}
              <input type="range" min={4} max={16} step={1} value={forearm} onChange={e => setForearm(parseInt(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 10 }}>Thigh: {thigh}
              <input type="range" min={4} max={18} step={1} value={thigh} onChange={e => setThigh(parseInt(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 10 }}>Shin: {shin}
              <input type="range" min={4} max={18} step={1} value={shin} onChange={e => setShin(parseInt(e.target.value))} style={{ width: "100%" }} />
            </label>
          </div>
        </section>

        {/* Target Positions */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 11, color: "#888", margin: "0 0 8px", textTransform: "uppercase" }}>IK Targets (drag on canvas or edit)</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: 10 }}>
            <div>R.Arm: ({rArmTarget.x}, {rArmTarget.y})</div>
            <div>L.Arm: ({lArmTarget.x}, {lArmTarget.y})</div>
            <div>R.Leg: ({rLegTarget.x}, {rLegTarget.y})</div>
            <div>L.Leg: ({lLegTarget.x}, {lLegTarget.y})</div>
          </div>
        </section>

        {/* Back link */}
        <a href="/" style={{ color: "#666", fontSize: 10, textDecoration: "none" }}>← Back to Game</a>
      </div>
    </div>
  );
}
