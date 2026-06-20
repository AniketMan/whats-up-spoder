/**
 * Overlay — Pure Presentation Component
 *
 * Renders game-over or win overlay on top of the board.
 * ZStack child (layered on top of the board via absolute positioning).
 */

import { motion } from "framer-motion";
import { tokens } from "../tokens";

interface OverlayProps {
  variant: "gameOver" | "win";
  onRestart: () => void;
  onContinue?: () => void;
}

export function Overlay({ variant, onRestart, onContinue }: OverlayProps) {
  const isWin = variant === "win";
  const background = isWin ? tokens.color.overlay.win : tokens.color.overlay.gameOver;
  const textColor = isWin ? tokens.color.button.foreground : tokens.color.page.foreground;
  const message = isWin ? "You win!" : "Game over!";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={tokens.animation.overlay}
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        background,
        zIndex: 100,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: tokens.size.borderRadius.board,
      }}
    >
      <p style={{ fontSize: "60px", fontWeight: "bold", margin: 0, color: textColor }}>
        {message}
      </p>
      <div style={{ marginTop: "30px", display: "flex", gap: "9px" }}>
        {isWin && onContinue && (
          <button onClick={onContinue} style={buttonStyle}>
            Keep going
          </button>
        )}
        <button onClick={onRestart} style={buttonStyle}>
          Try again
        </button>
      </div>
    </motion.div>
  );
}

const buttonStyle: React.CSSProperties = {
  background: tokens.color.button.background,
  borderRadius: tokens.size.borderRadius.button,
  padding: "0 20px",
  color: tokens.color.button.foreground,
  border: "none",
  height: tokens.size.buttonHeight,
  lineHeight: `${tokens.size.buttonHeight + 2}px`,
  fontWeight: "bold",
  fontSize: tokens.typography.body,
  cursor: "pointer",
  fontFamily: "inherit",
};
