/**
 * ScoreBox — Pure Presentation Component
 *
 * Displays a score label and value with optional +N animation.
 * Receives only primitive values.
 */

import { tokens } from "../tokens";

interface ScoreBoxProps {
  label: string;
  value: number;
  animationValue: number | null;
  animationKey: number | null;
}

export function ScoreBox({ label, value, animationValue, animationKey }: ScoreBoxProps) {
  return (
    <div
      style={{
        position: "relative",
        background: tokens.color.score.background,
        borderRadius: tokens.size.borderRadius.score,
        padding: "10px 20px",
        minWidth: "65px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: tokens.typography.score.label,
          fontWeight: "bold",
          letterSpacing: "0.5px",
          color: tokens.color.score.label,
          textTransform: "uppercase",
          lineHeight: "1",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: tokens.typography.score.value,
          fontWeight: "bold",
          color: tokens.color.score.value,
          lineHeight: "1.2",
          marginTop: "4px",
        }}
      >
        {value}
      </div>
      {animationValue !== null && animationKey !== null && (
        <div
          key={animationKey}
          className="score-addition-anim"
          style={{
            position: "absolute",
            top: "50%",
            right: "10px",
            fontSize: "18px",
            fontWeight: "bold",
            color: "rgba(119,110,101,0.9)",
          }}
        >
          +{animationValue}
        </div>
      )}
    </div>
  );
}
