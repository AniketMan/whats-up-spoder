/**
 * useResponsiveScale — Viewport Fitting
 *
 * Computes a scale factor so the game fits within the viewport
 * without scrolling. Pure layout concern, no game logic.
 */

import { useEffect, useState } from "react";
import { tokens } from "./tokens";

const CONTENT_WIDTH = tokens.size.boardWidth + 40;
const CONTENT_HEIGHT = 740;

export function useResponsiveScale(): number {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    function computeScale(): void {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scaleX = vw < CONTENT_WIDTH ? (vw - 16) / tokens.size.boardWidth : 1;
      const scaleY = vh < CONTENT_HEIGHT ? vh / CONTENT_HEIGHT : 1;
      setScale(Math.min(scaleX, scaleY, 1));
    }

    computeScale();
    window.addEventListener("resize", computeScale);
    return () => window.removeEventListener("resize", computeScale);
  }, []);

  return scale;
}
