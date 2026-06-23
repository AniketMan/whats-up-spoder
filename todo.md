# Spider-Man Swing Game - TODO

## Physics / Gameplay
- [x] Flip momentum: body should actually flip when launched upward then falls back down (full 360 rotation possible)
- [ ] Webs act like ropes not sticks (DONE in previous pass - verify it works)
- [ ] Character should RUN on ground, not float above it (DONE - feetOffset fix)
- [ ] Two webs = both arms spread toward anchors (DONE - verify)

## Grapple Points
- [x] Points should be ON buildings (rooftop edges, fire escapes, ledges) - NOT above them in the sky

## Building Visuals
- [x] Building surfaces need texture/jitter - like a messy brush went over them, color variation
- [x] Window lights should glow like the lamp lights do (radial glow, not flat colored rects)
- [x] Near-layer buildings need the same dot/line treatment as everything else

## Ditko / Spider-Verse Style
- [x] Diagonal hatching on MORE objects: cars, street props, character limbs, ground
- [x] Ben-Day dots on MORE objects: cars, lamps, character, highlights everywhere
- [x] All materials should have procedural texture/messiness
- [ ] Hatching fades smoothly (no hard edge) - DONE previous pass
- [ ] Dots shrink to nothing at boundary - DONE previous pass

## Specific Buildings
- [x] Sanctum Sanctorum: accurate brownstone, round Seal of Vishanti window, pointed Victorian roof, ornate details

## Character
- [ ] Arms IK: shoulder constraints prevent criss-cross (DONE)
- [ ] Legs IK: knees bend forward, tuck up during swing (DONE - verify)
- [ ] Character smaller (DONE - 1.15x scale)

## Pending (save for later)
- [ ] Game name + PS3 Spider-Man font
- [ ] Score/distance counter
- [ ] Trick system (flip detection → points)
