/**
 * useInputHandler — Input Abstraction Layer
 *
 * Translates raw browser events (keyboard, touch) into game directions.
 * Calls the provided onMove callback. No game logic, no state management.
 */

import { useEffect, useRef } from "react";
import type { Direction } from "./engine";

const KEY_MAP: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const SWIPE_THRESHOLD = 30;

interface InputHandlerConfig {
  onMove: (direction: Direction) => void;
  enabled: boolean;
}

export function useKeyboardInput({ onMove, enabled }: InputHandlerConfig): void {
  useEffect(() => {
    if (!enabled) return;

    function handleKeyDown(e: KeyboardEvent): void {
      const direction = KEY_MAP[e.key];
      if (direction) {
        e.preventDefault();
        onMove(direction);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onMove, enabled]);
}

export function useTouchInput({ onMove, enabled }: InputHandlerConfig) {
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function handleTouchStart(e: React.TouchEvent): void {
    if (!enabled) return;
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }

  function handleTouchEnd(e: React.TouchEvent): void {
    if (!enabled || !touchStart.current) return;

    const dx = e.changedTouches[0].clientX - touchStart.current.x;
    const dy = e.changedTouches[0].clientY - touchStart.current.y;
    touchStart.current = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      onMove(dx > 0 ? "right" : "left");
    } else {
      onMove(dy > 0 ? "down" : "up");
    }
  }

  return { handleTouchStart, handleTouchEnd };
}
