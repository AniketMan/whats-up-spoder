import { useEffect, useRef, useCallback } from "react";

/**
 * Flappy Bird Clone - Pixel-Perfect Retro Faithful
 * 
 * Canvas-based game matching the original's physics, proportions, and feel.
 * Single input: tap/click/spacebar to flap.
 * 
 * Game constants calibrated to original:
 * - Canvas: 288x512 (original iPhone aspect)
 * - Pipe gap: 100px
 * - Gravity: 0.5px/frame
 * - Flap velocity: -8px/frame
 * - Pipe speed: 2px/frame
 */

// Game constants
const CANVAS_WIDTH = 288;
const CANVAS_HEIGHT = 512;
const GRAVITY = 0.5;
const FLAP_VELOCITY = -8;
const PIPE_SPEED = 2;
const PIPE_WIDTH = 52;
const PIPE_GAP = 100;
const PIPE_SPAWN_INTERVAL = 90; // frames between pipe spawns
const GROUND_HEIGHT = 112;
const BIRD_WIDTH = 34;
const BIRD_HEIGHT = 24;
const BIRD_X = 60;

// Game states
const STATE_READY = 0;
const STATE_PLAYING = 1;
const STATE_GAMEOVER = 2;

interface Pipe {
  x: number;
  gapY: number; // center of gap
  scored: boolean;
}

interface Bird {
  y: number;
  velocity: number;
  rotation: number;
  frame: number;
  frameCount: number;
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameStateRef = useRef(STATE_READY);
  const birdRef = useRef<Bird>({ y: 200, velocity: 0, rotation: 0, frame: 0, frameCount: 0 });
  const pipesRef = useRef<Pipe[]>([]);
  const scoreRef = useRef(0);
  const bestScoreRef = useRef(Number(localStorage.getItem("flappy_best") || "0"));
  const frameCountRef = useRef(0);
  const groundXRef = useRef(0);
  const animFrameRef = useRef<number>(0);
  const flashRef = useRef(0);

  const flap = useCallback(() => {
    const state = gameStateRef.current;
    if (state === STATE_READY) {
      gameStateRef.current = STATE_PLAYING;
      birdRef.current.velocity = FLAP_VELOCITY;
    } else if (state === STATE_PLAYING) {
      birdRef.current.velocity = FLAP_VELOCITY;
    } else if (state === STATE_GAMEOVER) {
      // Reset
      gameStateRef.current = STATE_READY;
      birdRef.current = { y: 200, velocity: 0, rotation: 0, frame: 0, frameCount: 0 };
      pipesRef.current = [];
      scoreRef.current = 0;
      frameCountRef.current = 0;
      flashRef.current = 0;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Input handlers
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        flap();
      }
    };
    const handleClick = () => flap();
    const handleTouch = (e: TouchEvent) => { e.preventDefault(); flap(); };

    window.addEventListener("keydown", handleKey);
    canvas.addEventListener("click", handleClick);
    canvas.addEventListener("touchstart", handleTouch, { passive: false });

    // Drawing functions
    function drawBackground(ctx: CanvasRenderingContext2D) {
      // Sky gradient
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT - GROUND_HEIGHT);
      grad.addColorStop(0, "#4EC0CA");
      grad.addColorStop(1, "#E1F5C4");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT - GROUND_HEIGHT);
    }

    function drawGround(ctx: CanvasRenderingContext2D) {
      const groundY = CANVAS_HEIGHT - GROUND_HEIGHT;
      // Sand base
      ctx.fillStyle = "#DED895";
      ctx.fillRect(0, groundY, CANVAS_WIDTH, GROUND_HEIGHT);
      // Top stripe
      ctx.fillStyle = "#533847";
      ctx.fillRect(0, groundY, CANVAS_WIDTH, 2);
      // Green strip
      ctx.fillStyle = "#73BF2E";
      ctx.fillRect(0, groundY + 2, CANVAS_WIDTH, 12);
      // Ground texture lines
      ctx.fillStyle = "#C8B86A";
      const gx = groundXRef.current % 24;
      for (let x = -gx; x < CANVAS_WIDTH; x += 24) {
        ctx.fillRect(x, groundY + 20, 12, 2);
        ctx.fillRect(x + 12, groundY + 32, 12, 2);
      }
    }

    function drawPipe(ctx: CanvasRenderingContext2D, pipe: Pipe) {
      const gapTop = pipe.gapY - PIPE_GAP / 2;
      const gapBottom = pipe.gapY + PIPE_GAP / 2;

      // Top pipe body
      ctx.fillStyle = "#73BF2E";
      ctx.fillRect(pipe.x, 0, PIPE_WIDTH, gapTop);
      // Top pipe cap
      ctx.fillStyle = "#558B2F";
      ctx.fillRect(pipe.x - 3, gapTop - 26, PIPE_WIDTH + 6, 26);
      // Top pipe highlight
      ctx.fillStyle = "#8BC34A";
      ctx.fillRect(pipe.x + 4, 0, 6, gapTop - 26);
      // Top pipe shadow
      ctx.fillStyle = "#33691E";
      ctx.fillRect(pipe.x + PIPE_WIDTH - 6, 0, 4, gapTop - 26);

      // Bottom pipe body
      ctx.fillStyle = "#73BF2E";
      ctx.fillRect(pipe.x, gapBottom, PIPE_WIDTH, CANVAS_HEIGHT - GROUND_HEIGHT - gapBottom);
      // Bottom pipe cap
      ctx.fillStyle = "#558B2F";
      ctx.fillRect(pipe.x - 3, gapBottom, PIPE_WIDTH + 6, 26);
      // Bottom pipe highlight
      ctx.fillStyle = "#8BC34A";
      ctx.fillRect(pipe.x + 4, gapBottom + 26, 6, CANVAS_HEIGHT - GROUND_HEIGHT - gapBottom - 26);
      // Bottom pipe shadow
      ctx.fillStyle = "#33691E";
      ctx.fillRect(pipe.x + PIPE_WIDTH - 6, gapBottom + 26, 4, CANVAS_HEIGHT - GROUND_HEIGHT - gapBottom - 26);
    }

    function drawBird(ctx: CanvasRenderingContext2D, bird: Bird) {
      ctx.save();
      ctx.translate(BIRD_X + BIRD_WIDTH / 2, bird.y + BIRD_HEIGHT / 2);
      ctx.rotate((bird.rotation * Math.PI) / 180);

      // Body
      ctx.fillStyle = "#F7DC6F";
      ctx.beginPath();
      ctx.ellipse(0, 0, BIRD_WIDTH / 2, BIRD_HEIGHT / 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wing (animated)
      ctx.fillStyle = "#E8C43A";
      const wingOffset = bird.frame === 0 ? -2 : bird.frame === 1 ? 0 : 2;
      ctx.beginPath();
      ctx.ellipse(-4, wingOffset + 2, 10, 6, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Eye white
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(8, -4, 6, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(10, -4, 3, 0, Math.PI * 2);
      ctx.fill();

      // Beak
      ctx.fillStyle = "#E74C3C";
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(20, 2);
      ctx.lineTo(12, 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function drawScore(ctx: CanvasRenderingContext2D, score: number) {
      const text = score.toString();
      ctx.font = "bold 40px Arial";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 4;
      ctx.strokeText(text, CANVAS_WIDTH / 2, 60);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(text, CANVAS_WIDTH / 2, 60);
    }

    function drawReadyScreen(ctx: CanvasRenderingContext2D) {
      ctx.font = "bold 28px Arial";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeText("TAP TO START", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("TAP TO START", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);

      // Instruction
      ctx.font = "16px Arial";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeText("Space / Click / Tap", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Space / Click / Tap", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
    }

    function drawGameOver(ctx: CanvasRenderingContext2D) {
      // Overlay
      ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Game Over text
      ctx.font = "bold 32px Arial";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeText("GAME OVER", CANVAS_WIDTH / 2, 160);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("GAME OVER", CANVAS_WIDTH / 2, 160);

      // Score panel
      ctx.fillStyle = "#DEB887";
      ctx.fillRect(44, 190, 200, 100);
      ctx.strokeStyle = "#8B4513";
      ctx.lineWidth = 3;
      ctx.strokeRect(44, 190, 200, 100);

      // Score
      ctx.font = "bold 16px Arial";
      ctx.fillStyle = "#000000";
      ctx.textAlign = "left";
      ctx.fillText("SCORE", 64, 220);
      ctx.textAlign = "right";
      ctx.fillText(scoreRef.current.toString(), 224, 220);

      // Best
      ctx.textAlign = "left";
      ctx.fillText("BEST", 64, 260);
      ctx.textAlign = "right";
      ctx.fillText(bestScoreRef.current.toString(), 224, 260);

      // Medal
      if (scoreRef.current >= 10) {
        ctx.fillStyle = scoreRef.current >= 40 ? "#FFD700" : scoreRef.current >= 20 ? "#C0C0C0" : "#CD7F32";
        ctx.beginPath();
        ctx.arc(80, 245, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Restart prompt
      ctx.font = "bold 18px Arial";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeText("TAP TO RESTART", CANVAS_WIDTH / 2, 330);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("TAP TO RESTART", CANVAS_WIDTH / 2, 330);
    }

    function checkCollision(bird: Bird, pipes: Pipe[]): boolean {
      const birdTop = bird.y;
      const birdBottom = bird.y + BIRD_HEIGHT;
      const birdLeft = BIRD_X;
      const birdRight = BIRD_X + BIRD_WIDTH;

      // Ground collision
      if (birdBottom >= CANVAS_HEIGHT - GROUND_HEIGHT) return true;
      // Ceiling collision
      if (birdTop <= 0) return true;

      // Pipe collision (with slight forgiveness: 3px inset)
      const inset = 3;
      for (const pipe of pipes) {
        const pipeLeft = pipe.x + inset;
        const pipeRight = pipe.x + PIPE_WIDTH - inset;
        const gapTop = pipe.gapY - PIPE_GAP / 2;
        const gapBottom = pipe.gapY + PIPE_GAP / 2;

        if (birdRight > pipeLeft && birdLeft < pipeRight) {
          if (birdTop < gapTop || birdBottom > gapBottom) {
            return true;
          }
        }
      }
      return false;
    }

    // Game loop
    function gameLoop() {
      if (!ctx) return;
      const state = gameStateRef.current;
      const bird = birdRef.current;
      const pipes = pipesRef.current;

      // Update
      if (state === STATE_PLAYING) {
        // Bird physics
        bird.velocity += GRAVITY;
        bird.y += bird.velocity;

        // Bird rotation
        if (bird.velocity < 0) {
          bird.rotation = Math.max(-30, bird.velocity * 3);
        } else {
          bird.rotation = Math.min(90, bird.rotation + 2.5);
        }

        // Wing animation
        bird.frameCount++;
        if (bird.frameCount % 6 === 0) {
          bird.frame = (bird.frame + 1) % 3;
        }

        // Pipe spawning
        frameCountRef.current++;
        if (frameCountRef.current % PIPE_SPAWN_INTERVAL === 0) {
          const minGapY = 80 + PIPE_GAP / 2;
          const maxGapY = CANVAS_HEIGHT - GROUND_HEIGHT - 80 - PIPE_GAP / 2;
          const gapY = minGapY + Math.random() * (maxGapY - minGapY);
          pipes.push({ x: CANVAS_WIDTH, gapY, scored: false });
        }

        // Pipe movement and scoring
        for (let i = pipes.length - 1; i >= 0; i--) {
          pipes[i].x -= PIPE_SPEED;

          // Score
          if (!pipes[i].scored && pipes[i].x + PIPE_WIDTH < BIRD_X) {
            pipes[i].scored = true;
            scoreRef.current++;
          }

          // Remove off-screen pipes
          if (pipes[i].x + PIPE_WIDTH < -10) {
            pipes.splice(i, 1);
          }
        }

        // Ground scroll
        groundXRef.current = (groundXRef.current + PIPE_SPEED) % 24;

        // Collision
        if (checkCollision(bird, pipes)) {
          gameStateRef.current = STATE_GAMEOVER;
          flashRef.current = 8;
          if (scoreRef.current > bestScoreRef.current) {
            bestScoreRef.current = scoreRef.current;
            localStorage.setItem("flappy_best", bestScoreRef.current.toString());
          }
        }
      } else if (state === STATE_READY) {
        // Idle bird bob
        bird.frameCount++;
        bird.y = 200 + Math.sin(bird.frameCount * 0.08) * 8;
        if (bird.frameCount % 10 === 0) {
          bird.frame = (bird.frame + 1) % 3;
        }
        // Ground scroll in ready state too
        groundXRef.current = (groundXRef.current + PIPE_SPEED) % 24;
      }

      // Draw
      drawBackground(ctx);

      // Pipes behind ground
      for (const pipe of pipes) {
        drawPipe(ctx, pipe);
      }

      drawGround(ctx);
      drawBird(ctx, bird);

      if (state === STATE_PLAYING || state === STATE_GAMEOVER) {
        drawScore(ctx, scoreRef.current);
      }

      if (state === STATE_READY) {
        drawReadyScreen(ctx);
      }

      if (state === STATE_GAMEOVER) {
        drawGameOver(ctx);
      }

      // Death flash
      if (flashRef.current > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flashRef.current / 8})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        flashRef.current--;
      }

      animFrameRef.current = requestAnimationFrame(gameLoop);
    }

    animFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("keydown", handleKey);
      canvas.removeEventListener("click", handleClick);
      canvas.removeEventListener("touchstart", handleTouch);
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
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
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
