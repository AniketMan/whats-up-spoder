# Swing Game — Design Brainstorm

## Three Approaches

### 1. "Noir Velocity"
A dark, high-contrast silhouette aesthetic inspired by Into the Spider-Verse's noir sequences. Black character silhouette against deep city gradients. Neon accent lines trace the swing arc. Probability: 0.04

### 2. "Dusk Runner"
Warm sunset cityscape with long shadows. Character is a stylized geometric figure — angular, minimal, almost like a paper cutout. Buildings are layered parallax with golden hour lighting. Retro-modern feel. Probability: 0.07

### 3. "Midnight Momentum"
Deep blue-to-purple nightscape. Character glows with kinetic energy — the faster you swing, the brighter the trail. Minimal UI, maximum immersion. Buildings are abstract geometric blocks with lit windows. Inspired by Monument Valley meets Mirror's Edge. Probability: 0.03

---

## Chosen Approach: "Midnight Momentum"

### Design Movement
Geometric minimalism meets kinetic art. Clean shapes, bold color contrasts, motion as the primary visual language.

### Core Principles
1. **Motion IS the aesthetic** — speed creates visual beauty (trails, glow, blur)
2. **Contrast hierarchy** — dark backgrounds make the player pop without clutter
3. **Geometric precision** — all shapes are intentional, no organic noise
4. **Negative space as design** — emptiness between buildings creates tension and opportunity

### Color Philosophy
- **Background**: Deep navy (#0a0e27) to midnight purple (#1a0533) gradient
- **Buildings**: Dark slate (#151a2e) with subtle blue edges (#2a3a5c)
- **Windows**: Warm amber dots (#f5a623) scattered randomly — life in the city
- **Player**: White core (#ffffff) with cyan energy trail (#00e5ff)
- **Rope/Web**: Thin cyan line (#00e5ff) at 60% opacity
- **UI**: White text, minimal, top-left score
- **Signature Brand Color**: Electric cyan (#00e5ff) — unmistakably this game

### Layout Paradigm
Full-viewport canvas. Zero chrome. The game IS the layout. Score floats top-left with no background. Everything else is the physics playground.

### Signature Elements
1. **Kinetic trail** — player leaves a fading cyan trail that shows the arc of their swing
2. **Speed glow** — player's silhouette gains a bloom effect proportional to velocity
3. **Parallax depth** — 3-4 layers of buildings at different scroll speeds creating depth

### Interaction Philosophy
- **One input**: Click/tap to attach web. Release to let go. That's it.
- **Mastery through physics** — timing and angle create skill expression
- **No tutorials** — the game teaches through failure and momentum

### Animation
- Player rotates to face velocity direction (like a real swinging body)
- Rope attaches with a quick elastic snap (10ms)
- Release creates a burst of particles at the detach point
- Buildings scroll with eased parallax (back layers slower)
- Death: player fades to red and dissolves into particles

### Typography System
- **Score**: Monospace, bold, large — JetBrains Mono or Space Mono
- **Game Over**: Display weight, wide tracking — Outfit or Syne
- **No body text needed** — this is a game, not a page

### Brand Essence
A physics-based swing game that rewards momentum mastery with visual spectacle. For players who want 30-second sessions that feel cinematic. Different because the aesthetics ARE the feedback — beauty = skill.

Personality: **Kinetic. Precise. Hypnotic.**

### Brand Voice
- Headlines: "Swing. Release. Fly." / "Momentum is everything."
- CTAs: "Again" (not "Play Again" or "Restart")
- Microcopy: None. The game speaks through physics.

### Wordmark & Logo
Abstract arc/swoosh mark — a single curved line suggesting a swing trajectory, with a dot at the apex. Not text-based.

### Signature Brand Color
Electric cyan (#00e5ff) — used for the player trail, rope, UI accents, and the logo mark.
