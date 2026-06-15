# Flappy Bird Clone - Design Brainstorm

## Three Stylistic Approaches

### 1. Pixel-Perfect Retro Faithful
- **Theme**: Exact recreation of the original Flappy Bird aesthetic — pixel art bird, green pipes, scrolling ground, sky-blue gradient background, retro bitmap font for score.
- **Intro**: Authentic to Dong Nguyen's original down to the physics feel and sprite proportions.
- **Probability**: 0.02

### 2. Neon Synthwave
- **Theme**: Dark background with neon glow pipes, wireframe bird, CRT scanline overlay, synthwave color palette.
- **Intro**: A stylized reimagining that keeps the mechanics but wraps them in 80s retro-futurism.
- **Probability**: 0.06

### 3. Minimal Geometric
- **Theme**: Flat design, solid colors, geometric shapes for bird and obstacles, sans-serif score display, subtle parallax.
- **Intro**: Clean modern interpretation focusing on pure gameplay without nostalgic decoration.
- **Probability**: 0.04

---

## Selected Approach: Pixel-Perfect Retro Faithful

The user explicitly asked for "as close to the original as possible." This is the only correct choice.

### Design Movement
8-bit pixel art / retro mobile game aesthetic (2013 iOS era)

### Core Principles
1. **Authenticity** — Match the original's proportions, colors, physics, and feel
2. **Simplicity** — Single-input gameplay, no UI chrome beyond score
3. **Responsive cruelty** — Tight hitboxes, unforgiving gravity, satisfying flap
4. **Immediate feedback** — Instant restart, no loading, no menus beyond start/gameover

### Color Philosophy
- Sky: Linear gradient from `#4EC0CA` (top) to `#E8F5E0` (horizon)
- Pipes: `#73BF2E` body with `#558B2F` darker cap edges
- Ground: `#DED895` sand with `#533847` detail stripe
- Bird: `#F7DC6F` body, `#E74C3C` beak, `#FFFFFF` eye, `#000000` pupil
- Night mode (after score thresholds): darker sky `#1A237E` to `#4A148C`

### Layout Paradigm
- Fixed 288x512 canvas (original iPhone aspect ratio) centered on screen
- No responsive scaling of game internals — pixel-perfect at native resolution, CSS-scaled to fit viewport
- Score rendered as centered bitmap digits at top

### Signature Elements
1. **Wing flap animation** — 3-frame sprite cycle (up/mid/down)
2. **Pipe gap** — exactly 100px (scaled), random vertical position
3. **Ground scroll** — continuous horizontal tile scroll at pipe speed

### Interaction Philosophy
- Tap/click/spacebar = flap (single input, zero learning curve)
- No pause, no settings, no distractions
- Death → score flash → tap to restart

### Animation
- Bird rotation: tilts up on flap (-30deg), rotates down toward 90deg during fall
- Pipe movement: constant leftward velocity (3px/frame at 60fps)
- Ground: scrolls at same speed as pipes for parallax coherence
- Score: brief scale pulse on increment
- Death: bird falls with rotation, brief white flash

### Typography System
- Score: Bitmap-style digits (drawn via canvas, no web fonts) — white with black outline, centered top
- Game Over: "GAME OVER" in pixel font, medal display, score/best

### Brand Essence
A faithful recreation of the most addictive mobile game ever made — for anyone who wants that specific pain again.
Personality: Cruel, addictive, satisfying.

### Brand Voice
- No copy needed. The game speaks through gameplay.
- Only text: score digits, "GAME OVER", "TAP TO START"

### Wordmark & Logo
- The bird itself IS the logo. Yellow pixel bird with orange beak.

### Signature Brand Color
- `#73BF2E` — Flappy Bird pipe green. Unmistakable.
