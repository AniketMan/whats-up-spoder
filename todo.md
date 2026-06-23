# Spider-Man Swing Game - TODO

## Current Pass (Latest Feedback)

### Character Physics
- [x] Character floating above ground when no webs active (feetOffset=30, spawn at groundY-30)
- [x] Knees bending backward (fixed: bendDir=-1 for legs)
- [x] Web hand should always be in front (drawn on top via conditional render order)
- [x] Flipping not happening in freefall (angularVel multiplier 1.5→3.0, drag 0.3→0.15)
- [x] Body orientation wrong during swing (instant bodyAngle = ropeAngle, no blend)
- [x] Web line must come from hand position only (IK-solved endpoint)

### Web Anchor
- [x] Anchor stays FIXED at its point - rope only shortens from player side
- [x] Web reel-in pulls player UP toward anchor

### Background Buildings
- [x] Far/mid layer buildings FULLY OPAQUE (not translucent)
- [x] Keep chromatic aberration effect

### Building Variety
- [x] Add SHORT buildings (1-2 stories): diners, laundromats, corner stores
- [x] More height variation overall
- [x] Denser building placement (tighter gaps)

### Universal Comic Treatment
- [x] Headlights on cars: radial dot halo (like lamp lights)
- [x] Neon signs: hatching/glow treatment
- [x] ALL objects get dots and/or hatching
- [x] Window panes: some windows have mullion grids
- [x] Brick texture on some buildings

### Character / Camera
- [x] Character smaller (scale 0.95)
- [x] Punch in camera more (ZOOM 1.65)

### Dots/Lines Size & Form
- [x] Reduce Ben-Day dot radius and spacing globally
- [x] Reduce hatching line spacing globally
- [x] Dots/lines define 3D FORM on ALL objects

## Previously Completed
- [x] Webs originate from hands
- [x] Arms extend toward web anchors
- [x] Flipping only in freefall
- [x] Body hangs from rope when attached
- [x] Legs pump during swing
- [x] Freefall pose (arms up, legs straight)
- [x] Grapple points ON buildings
- [x] Window radial glow
- [x] Building surface texture
- [x] Sanctum Sanctorum accurate
- [x] Ditko treatment on buildings
- [x] Rope physics (slack/tension)
- [x] Parallax building silhouettes
- [x] Moving traffic with headlights/taillights
- [x] Chromatic aberration (speed-reactive)

## Current Issues
- [ ] Flip on release: body straightens instead of flipping. Need to SEED angularVel from swing's angular momentum at moment of release
- [ ] Web line still not matching rendered hand position exactly (math mismatch between web render and drawSpidey)
- [ ] Legs always bent in same way -- need real pendulum pumping: extend forward (L-shape) on downswing, tuck (knees to chest) on upswing, phase-locked to swing position

## Remaining / Future
- [ ] Game title screen with PS3 Spider-Man font
- [ ] Score/distance counter
- [ ] Flip-detection trick bonus system
