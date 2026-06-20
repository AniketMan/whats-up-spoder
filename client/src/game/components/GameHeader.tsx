/**
 * GameHeader — Layout Container (VStack)
 *
 * Responsibilities:
 * 1. Arranges title row and subtitle row vertically (VStack)
 * 2. Title row is an HStack: title (greedy) + scores (conservative)
 * 3. Subtitle row is an HStack: description (greedy) + button (conservative)
 *
 * Children declare their own behavior:
 * - Title: greedy (fills available horizontal space)
 * - Score boxes: conservative (size to content)
 * - Description: greedy (fills remaining space)
 * - Button: conservative (sizes to content)
 */

import { tokens } from "../tokens";
import { ScoreBox } from "./ScoreBox";
import type { ScoreAnimation } from "../useGameState";

interface GameHeaderProps {
  score: number;
  bestScore: number;
  scoreAnimation: ScoreAnimation | null;
  onNewGame: () => void;
}

export function GameHeader({ score, bestScore, scoreAnimation, onNewGame }: GameHeaderProps) {
  return (
    <div
      style={{
        width: tokens.size.boardWidth,
        display: "flex",
        flexDirection: "column",
        gap: `${tokens.spacing.sectionGap}px`,
        marginBottom: `${tokens.spacing.sectionGap}px`,
      }}
    >
      {/* Row 1: Title + Scores (HStack) */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        {/* Title — greedy child */}
        <h1
          style={{
            fontSize: tokens.typography.title.size,
            fontWeight: tokens.typography.title.weight,
            margin: 0,
            lineHeight: tokens.typography.title.lineHeight,
            color: tokens.color.page.foreground,
            flex: "1 1 auto",
          }}
        >
          2048
        </h1>
        {/* Scores — conservative children */}
        <div style={{ display: "flex", gap: `${tokens.spacing.headerGap}px`, flex: "0 0 auto" }}>
          <ScoreBox
            label="SCORE"
            value={score}
            animationValue={scoreAnimation?.value ?? null}
            animationKey={scoreAnimation?.key ?? null}
          />
          <ScoreBox
            label="BEST"
            value={bestScore}
            animationValue={null}
            animationKey={null}
          />
        </div>
      </div>

      {/* Row 2: Description + New Game button (HStack) */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {/* Description — greedy child */}
        <p style={{ margin: 0, lineHeight: "1.65", flex: "1 1 auto" }}>
          Join the numbers and get to the <strong>2048 tile!</strong>
        </p>
        {/* Button — conservative child */}
        <button onClick={onNewGame} style={buttonStyle}>
          New Game
        </button>
      </div>
    </div>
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
  flex: "0 0 auto",
};
