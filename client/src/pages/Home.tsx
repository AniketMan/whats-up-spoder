/**
 * Home — Composition Root
 *
 * Wires game state, input handling, and responsive scaling to presentation components.
 * Contains zero game logic, zero styling decisions, zero business rules.
 * All it does: compose hooks → pass primitives to components.
 */

import { useEffect } from "react";
import {
  useGameState,
  useKeyboardInput,
  useTouchInput,
  useResponsiveScale,
  tokens,
  Board,
  GameHeader,
  Overlay,
} from "@/game";

export default function Home() {
  const {
    tiles,
    score,
    bestScore,
    isOver,
    isWon,
    keepPlaying,
    scoreAnimation,
    startNewGame,
    move,
    continueAfterWin,
  } = useGameState();

  const scale = useResponsiveScale();
  const inputEnabled = !isOver && !(isWon && !keepPlaying);

  useKeyboardInput({ onMove: move, enabled: inputEnabled });
  const { handleTouchStart, handleTouchEnd } = useTouchInput({ onMove: move, enabled: inputEnabled });

  useEffect(() => {
    startNewGame();
  }, [startNewGame]);

  return (
    <div
      style={{
        margin: 0,
        padding: 0,
        background: tokens.color.page.background,
        color: tokens.color.page.foreground,
        fontFamily: tokens.typography.family,
        fontSize: tokens.typography.body,
        height: "100vh",
        width: "100vw",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        position: "fixed",
        top: 0,
        left: 0,
      }}
    >
      {/* Scaling wrapper — greedy child that transforms to fit viewport */}
      <div
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "center center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <GameHeader
          score={score}
          bestScore={bestScore}
          scoreAnimation={scoreAnimation}
          onNewGame={startNewGame}
        />

        {/* Board container — ZStack (board + overlay layered) */}
        <div style={{ position: "relative" }}>
          <Board
            tiles={tiles}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          />

          {isOver && (
            <Overlay variant="gameOver" onRestart={startNewGame} />
          )}

          {isWon && !keepPlaying && (
            <Overlay variant="win" onRestart={startNewGame} onContinue={continueAfterWin} />
          )}
        </div>

        {/* Instructions — conservative child */}
        <p
          style={{
            marginTop: "20px",
            color: tokens.color.page.foreground,
            textAlign: "center",
            maxWidth: tokens.size.boardWidth,
          }}
        >
          <strong>HOW TO PLAY:</strong> Use your <strong>arrow keys</strong> or{" "}
          <strong>swipe</strong> to move the tiles. When two tiles with the same number
          touch, they <strong>merge into one!</strong>
        </p>
      </div>

      {/* Score animation keyframes */}
      <style>{`
        @keyframes score-move-up {
          0% { transform: translateY(0); opacity: 1; }
          100% { transform: translateY(-30px); opacity: 0; }
        }
        .score-addition-anim {
          animation: score-move-up 600ms ease-in forwards;
        }
      `}</style>
    </div>
  );
}
