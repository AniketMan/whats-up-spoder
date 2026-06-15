import { useEffect, useRef, useCallback } from "react";

/**
 * Flappy Bird Clone - Sprite-based rendering + Web Audio sound effects
 * 
 * Sprites: freshly generated pixel art, rendered via drawImage.
 * Sound: Web Audio API synthesized (no external audio files).
 * Physics: calibrated to original via research.
 */

// Canvas dimensions (original)
const W = 288;
const H = 512;

// Physics (calibrated to original at 60fps)
const GRAVITY = 0.45;
const FLAP_VELOCITY = -7.5;
const MAX_VELOCITY = 10;
const TERMINAL_ROTATION = 90;
const FLAP_ROTATION = -25;
const ROTATION_SPEED = 2.5;

// Pipe
const PIPE_WIDTH = 52;
const PIPE_CAP_HEIGHT = 26;
const PIPE_CAP_WIDTH = 58;
const PIPE_CAP_EXTEND = 3;
const PIPE_GAP = 100;
const PIPE_SPEED = 2;
const PIPE_SPAWN_INTERVAL = 90;

// Bird
const BIRD_W = 34;
const BIRD_H = 24;
const BIRD_X = 60;

// Ground
const GROUND_H = 112;
const PLAY_H = H - GROUND_H;

// States
const READY = 0;
const PLAYING = 1;
const DYING = 2;
const DEAD = 3;

// Sprite paths (refined v2 bird + original pipe/ground/bg)
const SPRITES = {
  birdUp: "/manus-storage/bird_up_debe3773.png",
  birdMid: "/manus-storage/bird_mid_b63ece13.png",
  birdDown: "/manus-storage/bird_down_5d045430.png",
  pipeBody: "/manus-storage/pipe_body_b83d555b.png",
  pipeCap: "/manus-storage/pipe_cap_8e7f1464.png",
  ground: "/manus-storage/ground_6ae8b9ef.png",
  background: "/manus-storage/background_5c768009.png",
  num0: "/manus-storage/num_0_19350553.png",
  num1: "/manus-storage/num_1_e05bbe19.png",
  num2: "/manus-storage/num_2_20669d1f.png",
  num3: "/manus-storage/num_3_a8f60c92.png",
  num4: "/manus-storage/num_4_694fa814.png",
  num5: "/manus-storage/num_5_d45607fd.png",
  num6: "/manus-storage/num_6_9cb83716.png",
  num7: "/manus-storage/num_7_9131cb14.png",
  num8: "/manus-storage/num_8_315e6f15.png",
  num9: "/manus-storage/num_9_e19a18ec.png",
};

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

// === SOUND ENGINE ===
// All sounds synthesized via Web Audio API — no external files needed.
class SoundEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  // Short upward chirp — the flap sound
  flap() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = "sine";
    osc.frequency.setValueAtTime(400, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.1);
  }

  // Quick bright ding — score point
  score() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = "sine";
    osc.frequency.setValueAtTime(987, ctx.currentTime);
    osc.frequency.setValueAtTime(1318, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);
  }

  // Thud + noise burst — hit pipe/ground
  hit() {
    const ctx = this.getCtx();

    // Low thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);

    // Noise burst
    const bufferSize = ctx.sampleRate * 0.08;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    const noiseGain = ctx.createGain();
    noise.buffer = buffer;
    noise.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseGain.gain.setValueAtTime(0.15, ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 0.08);
  }

  // Descending swoosh — bird falling after death
  swoosh() {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(500, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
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
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  const soundRef = useRef<SoundEngine>(new SoundEngine());

  const flap = useCallback(() => {
    const gs = gsRef.current;
    const sound = soundRef.current;
    if (gs.state === READY) {
      gs.state = PLAYING;
      gs.bird.vel = FLAP_VELOCITY;
      gs.firstPipeOffset = Math.floor(Math.random() * 40) + 60;
      gs.frameTick = -gs.firstPipeOffset;
      sound.flap();
    } else if (gs.state === PLAYING) {
      gs.bird.vel = FLAP_VELOCITY;
      sound.flap();
    } else if (gs.state === DEAD) {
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
    ctx.imageSmoothingEnabled = false;

    const sound = soundRef.current;

    // Input handlers
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); flap(); }
    };
    const onClick = () => flap();
    const onTouch = (e: TouchEvent) => { e.preventDefault(); flap(); };
    window.addEventListener("keydown", onKey);
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("touchstart", onTouch, { passive: false });

    // Load all sprites then start game loop
    async function init() {
      const entries = Object.entries(SPRITES);
      const loaded = await Promise.all(entries.map(([, src]) => loadImage(src)));
      const images: Record<string, HTMLImageElement> = {};
      entries.forEach(([key], i) => { images[key] = loaded[i]; });
      imagesRef.current = images;
      rafRef.current = requestAnimationFrame(loop);
    }

    function loop() {
      const gs = gsRef.current;
      const img = imagesRef.current;

      // --- UPDATE ---
      if (gs.state === READY) {
        gs.bird.tick++;
        gs.bird.y = 200 + Math.sin(gs.bird.tick * 0.07) * 8;
        gs.bird.rot = 0;
        if (gs.bird.tick % 12 === 0) gs.bird.frame = (gs.bird.frame + 1) % 3;
        gs.groundX = (gs.groundX + PIPE_SPEED) % 288;
      } else if (gs.state === PLAYING) {
        gs.bird.vel = Math.min(gs.bird.vel + GRAVITY, MAX_VELOCITY);
        gs.bird.y += gs.bird.vel;

        if (gs.bird.vel < 0) {
          gs.bird.rot = FLAP_ROTATION;
        } else {
          gs.bird.rot = Math.min(gs.bird.rot + ROTATION_SPEED, TERMINAL_ROTATION);
        }

        gs.bird.tick++;
        if (gs.bird.tick % 6 === 0) gs.bird.frame = (gs.bird.frame + 1) % 3;

        gs.frameTick++;
        if (gs.frameTick > 0 && gs.frameTick % PIPE_SPAWN_INTERVAL === 0) {
          const minY = 60 + PIPE_GAP / 2;
          const maxY = PLAY_H - 60 - PIPE_GAP / 2;
          const gapY = minY + Math.random() * (maxY - minY);
          gs.pipes.push({ x: W, gapY, scored: false });
        }

        for (let i = gs.pipes.length - 1; i >= 0; i--) {
          gs.pipes[i].x -= PIPE_SPEED;
          if (!gs.pipes[i].scored && gs.pipes[i].x + PIPE_WIDTH < BIRD_X) {
            gs.pipes[i].scored = true;
            gs.score++;
            sound.score();
          }
          if (gs.pipes[i].x < -PIPE_WIDTH - 10) {
            gs.pipes.splice(i, 1);
          }
        }

        gs.groundX = (gs.groundX + PIPE_SPEED) % 288;

        if (checkCollision(gs.bird, gs.pipes)) {
          gs.state = DYING;
          gs.flash = 6;
          gs.deathTick = 0;
          sound.hit();
          if (gs.score > gs.best) {
            gs.best = gs.score;
            localStorage.setItem("flappy_best", gs.best.toString());
          }
        }
      } else if (gs.state === DYING) {
        gs.bird.vel = Math.min(gs.bird.vel + GRAVITY, MAX_VELOCITY);
        gs.bird.y += gs.bird.vel;
        gs.bird.rot = Math.min(gs.bird.rot + 4, TERMINAL_ROTATION);
        gs.deathTick++;

        // Play swoosh once at start of death fall
        if (gs.deathTick === 5) {
          sound.swoosh();
        }

        if (gs.bird.y + BIRD_H >= PLAY_H || gs.deathTick > 60) {
          gs.bird.y = Math.min(gs.bird.y, PLAY_H - BIRD_H);
          gs.state = DEAD;
        }
      }

      if (gs.flash > 0) gs.flash--;

      // --- DRAW ---

      // Background sprite
      if (img.background) {
        ctx.drawImage(img.background, 0, 0, W, PLAY_H);
      }

      // Pipes
      for (const pipe of gs.pipes) {
        drawPipe(ctx, img, pipe);
      }

      // Ground sprite (scrolling, tiled)
      if (img.ground) {
        const gx = gs.groundX;
        ctx.drawImage(img.ground, -gx, PLAY_H, 288, GROUND_H);
        ctx.drawImage(img.ground, 288 - gx, PLAY_H, 288, GROUND_H);
      }

      // Bird sprite
      drawBird(ctx, img, gs.bird);

      // Score
      if (gs.state === PLAYING || gs.state === DYING) {
        drawScore(ctx, img, gs.score);
      }

      // Get Ready screen
      if (gs.state === READY) {
        drawGetReady(ctx);
      }

      // Game Over screen
      if (gs.state === DEAD) {
        drawGameOver(ctx, gs);
      }

      // Death flash
      if (gs.flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${gs.flash / 6})`;
        ctx.fillRect(0, 0, W, H);
      }

      rafRef.current = requestAnimationFrame(loop);
    }

    function drawPipe(ctx: CanvasRenderingContext2D, img: Record<string, HTMLImageElement>, pipe: Pipe) {
      const gapTop = pipe.gapY - PIPE_GAP / 2;
      const gapBot = pipe.gapY + PIPE_GAP / 2;

      // Top pipe body
      if (img.pipeBody) {
        const topBodyH = gapTop - PIPE_CAP_HEIGHT;
        if (topBodyH > 0) {
          ctx.save();
          ctx.translate(pipe.x, gapTop - PIPE_CAP_HEIGHT);
          ctx.scale(1, -1);
          ctx.drawImage(img.pipeBody, 0, 0, PIPE_WIDTH, topBodyH);
          ctx.restore();
        }
      }

      // Top pipe cap
      if (img.pipeCap) {
        const capX = pipe.x - PIPE_CAP_EXTEND;
        ctx.drawImage(img.pipeCap, capX, gapTop - PIPE_CAP_HEIGHT, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);
      }

      // Bottom pipe body
      if (img.pipeBody) {
        const botBodyH = PLAY_H - gapBot - PIPE_CAP_HEIGHT;
        if (botBodyH > 0) {
          ctx.drawImage(img.pipeBody, pipe.x, gapBot + PIPE_CAP_HEIGHT, PIPE_WIDTH, botBodyH);
        }
      }

      // Bottom pipe cap
      if (img.pipeCap) {
        const capX = pipe.x - PIPE_CAP_EXTEND;
        ctx.drawImage(img.pipeCap, capX, gapBot, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);
      }
    }

    function drawBird(ctx: CanvasRenderingContext2D, img: Record<string, HTMLImageElement>, bird: GameState["bird"]) {
      const frames = [img.birdUp, img.birdMid, img.birdDown];
      const sprite = frames[bird.frame];
      if (!sprite) return;

      ctx.save();
      ctx.translate(BIRD_X + BIRD_W / 2, bird.y + BIRD_H / 2);
      ctx.rotate((bird.rot * Math.PI) / 180);
      ctx.drawImage(sprite, -BIRD_W / 2, -BIRD_H / 2, BIRD_W, BIRD_H);
      ctx.restore();
    }

    function drawScore(ctx: CanvasRenderingContext2D, img: Record<string, HTMLImageElement>, score: number) {
      const digits = score.toString().split("");
      const digitW = 18;
      const digitH = 36;
      const totalW = digits.length * digitW;
      const startX = (W - totalW) / 2;

      for (let i = 0; i < digits.length; i++) {
        const key = `num${digits[i]}` as keyof typeof SPRITES;
        const numImg = img[key];
        if (numImg) {
          ctx.drawImage(numImg, startX + i * digitW, 20, digitW, digitH);
        }
      }
    }

    function drawGetReady(ctx: CanvasRenderingContext2D) {
      ctx.font = "bold 26px 'Arial Black', Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("Get Ready!", W / 2, 140);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Get Ready!", W / 2, 140);

      ctx.font = "18px Arial";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.strokeText("Tap / Click / Space", W / 2, 280);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Tap / Click / Space", W / 2, 280);

      // Tap icon
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2, 240);
      ctx.lineTo(W / 2 - 8, 258);
      ctx.lineTo(W / 2 + 8, 258);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, 264, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    function drawGameOver(ctx: CanvasRenderingContext2D, gs: GameState) {
      ctx.font = "bold 28px 'Arial Black', Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("Game Over", W / 2, 100);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Game Over", W / 2, 100);

      // Score panel
      const panelX = 34;
      const panelY = 135;
      const panelW = 220;
      const panelH = 110;

      ctx.fillStyle = "#DEB887";
      ctx.fillRect(panelX, panelY, panelW, panelH);
      ctx.strokeStyle = "#8B4513";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(panelX, panelY, panelW, panelH);
      ctx.strokeStyle = "#A0522D";
      ctx.lineWidth = 1;
      ctx.strokeRect(panelX + 5, panelY + 5, panelW - 10, panelH - 10);

      // Medal
      const medalX = panelX + 30;
      const medalY = panelY + panelH / 2;
      if (gs.score >= 10) {
        let medalColor = "#CD7F32";
        let medalHighlight = "#E8A850";
        if (gs.score >= 40) { medalColor = "#E5E4E2"; medalHighlight = "#FFFFFF"; }
        else if (gs.score >= 30) { medalColor = "#FFD700"; medalHighlight = "#FFF44F"; }
        else if (gs.score >= 20) { medalColor = "#C0C0C0"; medalHighlight = "#E8E8E8"; }

        ctx.fillStyle = medalColor;
        ctx.beginPath();
        ctx.arc(medalX, medalY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#5C4033";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = medalHighlight;
        ctx.beginPath();
        ctx.arc(medalX - 4, medalY - 4, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Score text
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "left";
      ctx.fillStyle = "#5C4033";
      ctx.fillText("SCORE", panelX + 70, panelY + 30);
      ctx.textAlign = "right";
      ctx.font = "bold 18px Arial";
      ctx.fillStyle = "#000";
      ctx.fillText(gs.score.toString(), panelX + panelW - 15, panelY + 32);

      ctx.font = "bold 14px Arial";
      ctx.textAlign = "left";
      ctx.fillStyle = "#5C4033";
      ctx.fillText("BEST", panelX + 70, panelY + 70);
      ctx.textAlign = "right";
      ctx.font = "bold 18px Arial";
      ctx.fillStyle = "#000";
      ctx.fillText(gs.best.toString(), panelX + panelW - 15, panelY + 72);

      if (gs.score === gs.best && gs.score > 0) {
        ctx.fillStyle = "#FF6B6B";
        ctx.fillRect(panelX + panelW - 55, panelY + 78, 35, 14);
        ctx.font = "bold 10px Arial";
        ctx.textAlign = "center";
        ctx.fillStyle = "#FFF";
        ctx.fillText("NEW!", panelX + panelW - 37, panelY + 88);
      }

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

      if (bBot >= PLAY_H) return true;
      if (bTop <= 0) return true;

      for (const pipe of pipes) {
        const pLeft = pipe.x;
        const pRight = pipe.x + PIPE_WIDTH;
        const gapTop = pipe.gapY - PIPE_GAP / 2;
        const gapBot = pipe.gapY + PIPE_GAP / 2;

        // Body collision
        if (bRight > pLeft && bLeft < pRight) {
          if (bTop < gapTop || bBot > gapBot) {
            return true;
          }
        }

        // Cap collision (wider than body)
        const capLeft = pipe.x - PIPE_CAP_EXTEND;
        const capRight = pipe.x + PIPE_WIDTH + PIPE_CAP_EXTEND;
        if (bRight > capLeft && bLeft < capRight) {
          if (bBot > gapTop - PIPE_CAP_HEIGHT && bTop < gapTop) {
            return true;
          }
          if (bTop < gapBot + PIPE_CAP_HEIGHT && bBot > gapBot) {
            return true;
          }
        }
      }
      return false;
    }

    init();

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
