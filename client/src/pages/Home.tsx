import { useEffect, useRef, useCallback } from "react";

/**
 * Flappy Bird Clone - Faithful to Original
 * 
 * Research-based recreation matching Dong Nguyen's original:
 * - Canvas: 288x512 (original iPhone resolution)
 * - Physics: realistic gravity (9.8m/s/s scaled), fixed post-tap velocity
 * - Pipe gap: ~100px, pipe width: 52px, cap: 26px tall extending 3px each side
 * - Bird: 34x24px, 3 wing frames, rotation -25 to +90 deg
 * - Ground: 112px tall, scrolls with pipes
 * - Medals: bronze>=10, silver>=20, gold>=30, platinum>=40
 * - No collision forgiveness (hitbox = visual bounds)
 * - Flap SETS velocity (not adds) - original behavior
 * - Random offset to first pipe distance
 * - Score 0 death = instant restart available
 */

// Canvas dimensions (original)
const W = 288;
const H = 512;

// Physics (calibrated to original at 60fps)
const GRAVITY = 0.45;
const FLAP_VELOCITY = -7.5; // Sets velocity, not adds
const MAX_VELOCITY = 10;
const TERMINAL_ROTATION = 90;
const FLAP_ROTATION = -25;
const ROTATION_SPEED = 2.5;

// Pipe
const PIPE_WIDTH = 52;
const PIPE_CAP_HEIGHT = 26;
const PIPE_CAP_EXTEND = 3;
const PIPE_GAP = 100;
const PIPE_SPEED = 2;
const PIPE_SPAWN_INTERVAL = 90; // frames

// Bird
const BIRD_W = 34;
const BIRD_H = 24;
const BIRD_X = 60;

// Ground
const GROUND_H = 112;
const PLAY_H = H - GROUND_H; // playable area height

// States
const READY = 0;
const PLAYING = 1;
const DYING = 2;
const DEAD = 3;

interface Pipe {
  x: number;
  gapY: number;
  scored: boolean;
}

interface GameState {
  state: number;
  bird: { y: number; vel: number; rot: number; frame: number; tick: number };
  pipes: Pipe[];
  score: number;
  best: number;
  frameTick: number;
  groundX: number;
  flash: number;
  deathTick: number;
  firstPipeOffset: number;
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gsRef = useRef<GameState>({
    state: READY,
    bird: { y: 200, vel: 0, rot: 0, frame: 0, tick: 0 },
    pipes: [],
    score: 0,
    best: Number(localStorage.getItem("flappy_best") || "0"),
    frameTick: 0,
    groundX: 0,
    flash: 0,
    deathTick: 0,
    firstPipeOffset: 0,
  });
  const rafRef = useRef<number>(0);

  const flap = useCallback(() => {
    const gs = gsRef.current;
    if (gs.state === READY) {
      gs.state = PLAYING;
      gs.bird.vel = FLAP_VELOCITY;
      // Random first pipe offset (original has slight variation)
      gs.firstPipeOffset = Math.floor(Math.random() * 40) + 60;
      gs.frameTick = -gs.firstPipeOffset;
    } else if (gs.state === PLAYING) {
      // Original behavior: SET velocity, not add
      gs.bird.vel = FLAP_VELOCITY;
    } else if (gs.state === DEAD) {
      // Reset
      gs.state = READY;
      gs.bird = { y: 200, vel: 0, rot: 0, frame: 0, tick: 0 };
      gs.pipes = [];
      gs.score = 0;
      gs.frameTick = 0;
      gs.flash = 0;
      gs.deathTick = 0;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;

    // Input
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); flap(); }
    };
    const onClick = () => flap();
    const onTouch = (e: TouchEvent) => { e.preventDefault(); flap(); };
    window.addEventListener("keydown", onKey);
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("touchstart", onTouch, { passive: false });

    // --- DRAWING ---

    function drawSky() {
      const grad = ctx.createLinearGradient(0, 0, 0, PLAY_H);
      grad.addColorStop(0, "#4EC0CA");
      grad.addColorStop(0.7, "#71D1D6");
      grad.addColorStop(1, "#E1F5C4");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, PLAY_H);
    }

    function drawClouds() {
      // Simple cloud shapes like original (white puffy shapes near horizon)
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      const cloudY = PLAY_H - 80;
      // Cloud 1
      drawCloud(30, cloudY, 60, 20);
      // Cloud 2
      drawCloud(150, cloudY - 15, 50, 16);
      // Cloud 3
      drawCloud(230, cloudY + 5, 45, 14);
    }

    function drawCloud(x: number, y: number, w: number, h: number) {
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, h, 0, 0, Math.PI * 2);
      ctx.ellipse(x - w * 0.25, y + 3, w * 0.3, h * 0.7, 0, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.25, y + 2, w * 0.35, h * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawCityline() {
      // Simple city silhouette like original (teal/dark buildings near ground)
      ctx.fillStyle = "#5DADE2";
      const baseY = PLAY_H - 10;
      // Simple building shapes
      const buildings = [
        { x: 10, w: 15, h: 30 }, { x: 30, w: 10, h: 45 },
        { x: 45, w: 20, h: 25 }, { x: 70, w: 12, h: 55 },
        { x: 90, w: 18, h: 35 }, { x: 115, w: 10, h: 50 },
        { x: 130, w: 22, h: 28 }, { x: 158, w: 14, h: 42 },
        { x: 178, w: 20, h: 32 }, { x: 205, w: 10, h: 48 },
        { x: 220, w: 18, h: 38 }, { x: 245, w: 12, h: 52 },
        { x: 262, w: 20, h: 30 },
      ];
      for (const b of buildings) {
        ctx.fillRect(b.x, baseY - b.h, b.w, b.h);
      }
      // Lighter layer
      ctx.fillStyle = "#85C1E9";
      for (const b of buildings) {
        ctx.fillRect(b.x + 2, baseY - b.h + 5, b.w - 4, b.h - 5);
      }
    }

    function drawBushes() {
      // Green bushes at ground line (original has wavy green strip)
      ctx.fillStyle = "#2ECC71";
      const baseY = PLAY_H;
      for (let x = 0; x < W; x += 20) {
        ctx.beginPath();
        ctx.arc(x + 10, baseY, 12, Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = "#27AE60";
      for (let x = 7; x < W; x += 20) {
        ctx.beginPath();
        ctx.arc(x + 10, baseY, 8, Math.PI, 0);
        ctx.fill();
      }
    }

    function drawGround(gs: GameState) {
      const y = PLAY_H;
      // Green top strip
      ctx.fillStyle = "#73BF2E";
      ctx.fillRect(0, y, W, 14);
      // Dark line
      ctx.fillStyle = "#558B2F";
      ctx.fillRect(0, y, W, 2);
      // Sand body
      ctx.fillStyle = "#DED895";
      ctx.fillRect(0, y + 14, W, GROUND_H - 14);
      // Scrolling texture dashes
      ctx.fillStyle = "#C8B86A";
      const gx = gs.groundX % 24;
      for (let x = -gx; x < W + 24; x += 24) {
        ctx.fillRect(x, y + 22, 14, 3);
        ctx.fillRect(x + 12, y + 34, 14, 3);
        ctx.fillRect(x + 4, y + 46, 14, 3);
      }
    }

    function drawPipe(pipe: Pipe) {
      const gapTop = pipe.gapY - PIPE_GAP / 2;
      const gapBot = pipe.gapY + PIPE_GAP / 2;

      // --- Top pipe ---
      // Body
      const topBodyGrad = ctx.createLinearGradient(pipe.x, 0, pipe.x + PIPE_WIDTH, 0);
      topBodyGrad.addColorStop(0, "#558B2F");
      topBodyGrad.addColorStop(0.15, "#8BC34A");
      topBodyGrad.addColorStop(0.4, "#73BF2E");
      topBodyGrad.addColorStop(0.85, "#558B2F");
      topBodyGrad.addColorStop(1, "#33691E");
      ctx.fillStyle = topBodyGrad;
      ctx.fillRect(pipe.x, 0, PIPE_WIDTH, gapTop - PIPE_CAP_HEIGHT);

      // Cap
      const capX = pipe.x - PIPE_CAP_EXTEND;
      const capW = PIPE_WIDTH + PIPE_CAP_EXTEND * 2;
      const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
      capGrad.addColorStop(0, "#558B2F");
      capGrad.addColorStop(0.15, "#8BC34A");
      capGrad.addColorStop(0.4, "#73BF2E");
      capGrad.addColorStop(0.85, "#558B2F");
      capGrad.addColorStop(1, "#33691E");
      ctx.fillStyle = capGrad;
      ctx.fillRect(capX, gapTop - PIPE_CAP_HEIGHT, capW, PIPE_CAP_HEIGHT);

      // Cap border
      ctx.strokeStyle = "#2E7D32";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(capX, gapTop - PIPE_CAP_HEIGHT, capW, PIPE_CAP_HEIGHT);

      // Body border
      ctx.strokeRect(pipe.x, 0, PIPE_WIDTH, gapTop - PIPE_CAP_HEIGHT);

      // --- Bottom pipe ---
      ctx.fillStyle = topBodyGrad;
      ctx.fillRect(pipe.x, gapBot + PIPE_CAP_HEIGHT, PIPE_WIDTH, PLAY_H - gapBot - PIPE_CAP_HEIGHT);

      // Cap
      ctx.fillStyle = capGrad;
      ctx.fillRect(capX, gapBot, capW, PIPE_CAP_HEIGHT);

      // Cap border
      ctx.strokeStyle = "#2E7D32";
      ctx.strokeRect(capX, gapBot, capW, PIPE_CAP_HEIGHT);

      // Body border
      ctx.strokeRect(pipe.x, gapBot + PIPE_CAP_HEIGHT, PIPE_WIDTH, PLAY_H - gapBot - PIPE_CAP_HEIGHT);
    }

    function drawBird(bird: GameState["bird"]) {
      ctx.save();
      ctx.translate(BIRD_X + BIRD_W / 2, bird.y + BIRD_H / 2);
      ctx.rotate((bird.rot * Math.PI) / 180);

      // Body (yellow oval)
      ctx.fillStyle = "#F7DC6F";
      ctx.beginPath();
      ctx.ellipse(0, 0, BIRD_W / 2, BIRD_H / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#B7950B";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Wing (3 frames: up=-4, mid=0, down=+4)
      const wingY = bird.frame === 0 ? -4 : bird.frame === 1 ? 0 : 4;
      ctx.fillStyle = "#E8C43A";
      ctx.beginPath();
      ctx.ellipse(-3, wingY + 2, 9, 6, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#B7950B";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Eye (white circle with black pupil)
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(7, -5, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 0.5;
      ctx.stroke();

      // Pupil
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(9, -5, 3, 0, Math.PI * 2);
      ctx.fill();

      // Beak (orange, triangular)
      ctx.fillStyle = "#E67E22";
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(20, 3);
      ctx.lineTo(12, 6);
      ctx.closePath();
      ctx.fill();

      // Lower beak
      ctx.fillStyle = "#D35400";
      ctx.beginPath();
      ctx.moveTo(12, 3);
      ctx.lineTo(18, 4);
      ctx.lineTo(12, 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function drawScore(score: number) {
      const text = score.toString();
      ctx.font = "bold 36px 'Arial Black', Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      // Shadow
      ctx.fillStyle = "#000000";
      ctx.fillText(text, W / 2 + 1, 21);
      // Outline
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeText(text, W / 2, 20);
      // Fill
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(text, W / 2, 20);
    }

    function drawGetReady() {
      // "Get Ready" text
      ctx.font = "bold 26px 'Arial Black', Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("Get Ready!", W / 2, 140);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Get Ready!", W / 2, 140);

      // Tap instruction
      ctx.font = "18px Arial";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.strokeText("Tap / Click / Space", W / 2, 280);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Tap / Click / Space", W / 2, 280);

      // Finger icon (simple triangle pointing up)
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2, 240);
      ctx.lineTo(W / 2 - 8, 260);
      ctx.lineTo(W / 2 + 8, 260);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Hand circle
      ctx.beginPath();
      ctx.arc(W / 2, 265, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    function drawGameOver(gs: GameState) {
      // "Game Over" text
      ctx.font = "bold 28px 'Arial Black', Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("Game Over", W / 2, 100);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Game Over", W / 2, 100);

      // Score panel (tan card)
      const panelX = 34;
      const panelY = 135;
      const panelW = 220;
      const panelH = 110;

      // Panel background
      ctx.fillStyle = "#DEB887";
      ctx.fillRect(panelX, panelY, panelW, panelH);
      // Panel border
      ctx.strokeStyle = "#8B4513";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(panelX, panelY, panelW, panelH);
      // Inner border
      ctx.strokeStyle = "#A0522D";
      ctx.lineWidth = 1;
      ctx.strokeRect(panelX + 5, panelY + 5, panelW - 10, panelH - 10);

      // Medal
      const medalX = panelX + 30;
      const medalY = panelY + panelH / 2;
      if (gs.score >= 10) {
        let medalColor = "#CD7F32"; // bronze
        let medalHighlight = "#E8A850";
        if (gs.score >= 40) { medalColor = "#E5E4E2"; medalHighlight = "#FFFFFF"; } // platinum
        else if (gs.score >= 30) { medalColor = "#FFD700"; medalHighlight = "#FFF44F"; } // gold
        else if (gs.score >= 20) { medalColor = "#C0C0C0"; medalHighlight = "#E8E8E8"; } // silver

        ctx.fillStyle = medalColor;
        ctx.beginPath();
        ctx.arc(medalX, medalY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#5C4033";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Highlight
        ctx.fillStyle = medalHighlight;
        ctx.beginPath();
        ctx.arc(medalX - 4, medalY - 4, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Score label + value
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "left";
      ctx.fillStyle = "#5C4033";
      ctx.fillText("SCORE", panelX + 70, panelY + 30);
      ctx.textAlign = "right";
      ctx.font = "bold 18px Arial";
      ctx.fillStyle = "#000";
      ctx.fillText(gs.score.toString(), panelX + panelW - 15, panelY + 32);

      // Best label + value
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "left";
      ctx.fillStyle = "#5C4033";
      ctx.fillText("BEST", panelX + 70, panelY + 70);
      ctx.textAlign = "right";
      ctx.font = "bold 18px Arial";
      ctx.fillStyle = "#000";
      ctx.fillText(gs.best.toString(), panelX + panelW - 15, panelY + 72);

      // NEW badge if new high score
      if (gs.score === gs.best && gs.score > 0) {
        ctx.fillStyle = "#FF6B6B";
        ctx.fillRect(panelX + panelW - 55, panelY + 78, 35, 14);
        ctx.font = "bold 10px Arial";
        ctx.textAlign = "center";
        ctx.fillStyle = "#FFF";
        ctx.fillText("NEW!", panelX + panelW - 37, panelY + 88);
      }

      // Restart prompt
      ctx.font = "bold 16px Arial";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.strokeText("Tap to Restart", W / 2, 280);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Tap to Restart", W / 2, 280);
    }

    function checkCollision(bird: GameState["bird"], pipes: Pipe[]): boolean {
      const bTop = bird.y;
      const bBot = bird.y + BIRD_H;
      const bLeft = BIRD_X;
      const bRight = BIRD_X + BIRD_W;

      // Ground
      if (bBot >= PLAY_H) return true;
      // Ceiling
      if (bTop <= 0) return true;

      // Pipes - NO forgiveness (original behavior)
      for (const pipe of pipes) {
        const pLeft = pipe.x;
        const pRight = pipe.x + PIPE_WIDTH;
        const gapTop = pipe.gapY - PIPE_GAP / 2;
        const gapBot = pipe.gapY + PIPE_GAP / 2;

        if (bRight > pLeft && bLeft < pRight) {
          if (bTop < gapTop || bBot > gapBot) {
            return true;
          }
        }
        // Also check cap (extends beyond pipe body)
        const capLeft = pipe.x - PIPE_CAP_EXTEND;
        const capRight = pipe.x + PIPE_WIDTH + PIPE_CAP_EXTEND;
        // Top cap region
        if (bRight > capLeft && bLeft < capRight) {
          if (bBot > gapTop - PIPE_CAP_HEIGHT && bTop < gapTop && bRight > capLeft && bLeft < capRight) {
            return true;
          }
          // Bottom cap region
          if (bTop < gapBot + PIPE_CAP_HEIGHT && bBot > gapBot && bRight > capLeft && bLeft < capRight) {
            return true;
          }
        }
      }
      return false;
    }

    // --- GAME LOOP ---
    function loop() {
      const gs = gsRef.current;

      // --- UPDATE ---
      if (gs.state === READY) {
        // Bird bobs
        gs.bird.tick++;
        gs.bird.y = 200 + Math.sin(gs.bird.tick * 0.07) * 8;
        gs.bird.rot = 0;
        // Wing animation (slower in idle)
        if (gs.bird.tick % 12 === 0) gs.bird.frame = (gs.bird.frame + 1) % 3;
        // Ground scrolls
        gs.groundX = (gs.groundX + PIPE_SPEED) % 24;
      } else if (gs.state === PLAYING) {
        // Bird physics - gravity applied, velocity capped
        gs.bird.vel = Math.min(gs.bird.vel + GRAVITY, MAX_VELOCITY);
        gs.bird.y += gs.bird.vel;

        // Rotation: snaps up on flap, drifts down during fall
        if (gs.bird.vel < 0) {
          gs.bird.rot = FLAP_ROTATION;
        } else {
          // Gradually rotate down as bird falls
          gs.bird.rot = Math.min(gs.bird.rot + ROTATION_SPEED, TERMINAL_ROTATION);
        }

        // Wing animation (faster during play)
        gs.bird.tick++;
        if (gs.bird.tick % 6 === 0) gs.bird.frame = (gs.bird.frame + 1) % 3;

        // Pipe spawning
        gs.frameTick++;
        if (gs.frameTick > 0 && gs.frameTick % PIPE_SPAWN_INTERVAL === 0) {
          const minY = 60 + PIPE_GAP / 2;
          const maxY = PLAY_H - 60 - PIPE_GAP / 2;
          const gapY = minY + Math.random() * (maxY - minY);
          gs.pipes.push({ x: W, gapY, scored: false });
        }

        // Pipe movement + scoring
        for (let i = gs.pipes.length - 1; i >= 0; i--) {
          gs.pipes[i].x -= PIPE_SPEED;
          if (!gs.pipes[i].scored && gs.pipes[i].x + PIPE_WIDTH < BIRD_X) {
            gs.pipes[i].scored = true;
            gs.score++;
          }
          if (gs.pipes[i].x < -PIPE_WIDTH - 10) {
            gs.pipes.splice(i, 1);
          }
        }

        // Ground scroll
        gs.groundX = (gs.groundX + PIPE_SPEED) % 24;

        // Collision
        if (checkCollision(gs.bird, gs.pipes)) {
          gs.state = DYING;
          gs.flash = 6;
          gs.deathTick = 0;
          if (gs.score > gs.best) {
            gs.best = gs.score;
            localStorage.setItem("flappy_best", gs.best.toString());
          }
        }
      } else if (gs.state === DYING) {
        // Bird falls to ground after death
        gs.bird.vel = Math.min(gs.bird.vel + GRAVITY, MAX_VELOCITY);
        gs.bird.y += gs.bird.vel;
        gs.bird.rot = Math.min(gs.bird.rot + 4, TERMINAL_ROTATION);
        gs.deathTick++;

        if (gs.bird.y + BIRD_H >= PLAY_H || gs.deathTick > 60) {
          gs.bird.y = Math.min(gs.bird.y, PLAY_H - BIRD_H);
          gs.state = DEAD;
        }
      }

      // Flash decay
      if (gs.flash > 0) gs.flash--;

      // --- DRAW ---
      drawSky();
      drawClouds();
      drawCityline();
      drawBushes();

      // Pipes
      for (const pipe of gs.pipes) {
        drawPipe(pipe);
      }

      // Ground (on top of pipes at bottom)
      drawGround(gs);

      // Bird
      drawBird(gs.bird);

      // Score (during play and death)
      if (gs.state === PLAYING || gs.state === DYING) {
        drawScore(gs.score);
      }

      // Get Ready screen
      if (gs.state === READY) {
        drawGetReady();
      }

      // Game Over screen
      if (gs.state === DEAD) {
        drawGameOver(gs);
      }

      // Death flash
      if (gs.flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${gs.flash / 6})`;
        ctx.fillRect(0, 0, W, H);
      }

      rafRef.current = requestAnimationFrame(loop);
    }

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("touchstart", onTouch);
    };
  }, [flap]);

  return (
    <div
      style={{
        width: "100vw",
        height: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#2C3E50",
        overflow: "hidden",
        touchAction: "none",
        userSelect: "none",
      }}
    >
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        style={{
          imageRendering: "pixelated",
          maxHeight: "100dvh",
          maxWidth: "100vw",
          width: "auto",
          height: "100dvh",
          objectFit: "contain",
        }}
      />
    </div>
  );
}
