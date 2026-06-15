# Flappy Bird Research - Original Game Specifications

## Key Findings from Research

### Physics (from physics analysis blog post)
- Gravity is REALISTIC: 9.8 m/s/s when bird is scaled to robin size (24cm)
- Flap is NOT realistic: sets velocity to a fixed value regardless of current velocity
- This means: vertSpeed = jumpSpeed (not vertSpeed += jumpSpeed)
- The "hover-then-rotate" after flap is integral to playability (from mrspeaker analysis)
- Bird rotates based on velocity - tilts up on flap, rotates down during fall

### Game Design (from mrspeaker.net analysis)
- NO collision forgiveness - hitbox matches visible boundaries (unlike most games)
- Immediate response to tap - no delay, instant upward force
- After flap: bird slows, hovers briefly, rotates, then falls head-first
- Random distance between start point and first pipe (varies by about a screen-width)
- Score 0 = no pause between Game Over and replay button
- Medals: bronze >= 10, silver >= 20, gold >= 30, platinum >= 40
- Single instruction: finger icon + "TAP" text + bird animation

### Sprite Dimensions (from Spriters Resource + reference clones)
- Game canvas: 288x512 (original iPhone non-retina aspect)
- Bird: 34x24 pixels (3 animation frames: wing up, mid, down)
- Pipe width: 52px body, cap extends 3px on each side (58px total cap)
- Pipe cap height: 26px
- Ground/base height: 112px
- Background: 288x512

### Colors (from sprite sheets)
- Sky day: gradient from #4EC0CA (top) to lighter near horizon
- Sky night: darker variant exists
- Pipe body: #73BF2E (bright green)
- Pipe cap: slightly darker green with highlight/shadow
- Ground: tan/sand #DED895 with green strip on top
- Bird body: #F7DC6F (yellow)
- Bird beak: orange/red
- Bird wing: slightly darker yellow with orange tint

### Physics Constants (from well-documented clone calibrated to original)
- Gravity: 0.45 per frame (at 60fps)
- Flap power: -7.5 (sets velocity, not adds)
- Max fall velocity: 10
- Max up rotation: -25 degrees
- Max down rotation: 70 degrees (not 90)
- Pipe gap: 150px (NOTE: this clone uses 400x600 canvas, so scaled)
- Pipe speed: 2.5 px/frame

### Scaling to 288x512 canvas (original)
- At 288x512, pipe gap should be approximately 100-110px
- Pipe speed: ~2 px/frame
- Gravity: ~0.4-0.5 per frame
- Flap: sets velocity to approximately -7 to -8

### Gameplay Behavior
- Bird position: approximately 1/4 from left edge (x=60 on 288 canvas)
- Pipes spawn at regular intervals
- Score: white digits with black outline, centered at top
- Game states: Ready (bird bobs, "Get Ready" + tap instruction), Playing, Game Over
- Ready screen shows: "Get Ready" text + tap finger icon + bird bobbing
- Game Over shows: "Game Over" text + score panel with medal + best score
- Ground scrolls continuously (even in ready state)
- Bird has 3 wing frames animated during flight
- On death: bird stops, white flash, falls to ground

### Original "Get Ready" Screen
- Shows "Get Ready" text (pixel font, white with outline)
- Shows tap instruction (finger icon)
- Bird bobs up and down
- Ground still scrolls
- No pipes visible yet

### Original "Game Over" Screen  
- "Game Over" banner
- Score panel (tan/beige card) showing:
  - Medal on left (bronze/silver/gold/platinum)
  - Score on right
  - Best score on right
- "NEW" badge if new high score
- Replay/share buttons below
