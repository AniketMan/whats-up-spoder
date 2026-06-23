# Spider-Man Swing Game - TODO

## Latest Pass (Session 6/23)

### Web Physics
- [x] Web rope reel-in: rope shortens toward 40% of initial length at 300px/s, pulling player UP toward anchor for swing momentum
- [x] Web hand assignment: checks usedHands array to prevent two webs from same hand
- [x] Character floating above ground: disabled camY (buildings don't offset by camY)

### Flip Mechanics
- [x] Flip seeded from angular momentum on release: multiplier increased to 5.0x (double-tap) and 3.0x (web replace)
- [x] Freefall angular velocity: removed direction-tracking code that was fighting the initial seed, now just gentle drag (0.3*dt)
- [x] Stronger release boost: vy -= 120, vx *= 1.15

### Leg Animation
- [x] Rewritten position-based leg phases using normalized swing angle (not tanh):
  - Bottom of arc (|angle| < 0.3): legs STRAIGHT DOWN (y=22, fully extended)
  - Top forward (angle > 0.3): tight tuck (knees UP and FORWARD, y=4-6)
  - Top backward (angle < -0.3): legs extend BEHIND and DOWN (ski jumper, y=16-24)
- [x] Smooth interpolation between all three phases

### Building Variety
- [x] New building types: laundromat, shop, pharmacy (all short, 60-95px height)
- [x] Storefront awnings: 85% of short buildings get striped trapezoid awnings
- [x] Plate glass storefront windows with warm interior glow below awnings
- [x] Storefront signs (small neon) on short buildings
- [x] Max building height increased: skyscrapers now up to 700px (was 630)
- [x] Better type distribution: ~40% tall, ~30% medium, ~30% short
- [x] Brownstone/walkup heights reduced to 180-320 range (medium, not skyscraper)

### Ben-Day Dots / Hatching Bounds
- [x] Dots no longer render above building roofline: iteration clamped to 0..h (was -spacing..h+spacing)
- [x] Diagonal hatching segments clamped to y..y+h bounds (skip if outside)

## Previously Completed
- [x] Webs originate from IK-solved hand positions (stored in state.handWorldPositions)
- [x] Arms extend toward web anchors when holding
- [x] Body hangs from rope when attached (hangAngle + velocity lean)
- [x] Grapple points ON buildings (roof, ledges, cornices)
- [x] Window radial glow, building surface texture, brick patterns
- [x] Sanctum Sanctorum, Oscorp, Daily Bugle, Stark Tower, Fisk Tower, Ravencroft
- [x] Ditko treatment on ALL objects (cars, trees, hydrants, mailboxes, benches)
- [x] Rope physics (slack/tension pendulum)
- [x] Parallax building silhouettes (far/mid layers, fully opaque)
- [x] Moving traffic with headlight radial glow + dot halos + taillights
- [x] Chromatic aberration (speed-reactive, edge-only fringe)
- [x] ESC pause menu with debug mode
- [x] /rig page for character pose tweaking
- [x] Character scale 0.95, ZOOM 1.65
- [x] Dense street props (lamps, trees, hydrants, benches, mailboxes, parked cars)

## Known Issues / Needs Testing
- [ ] Leg phases need user testing: do they visually read as "straight down / tucked forward / extended behind"?
- [ ] Reel-in speed (300px/s) may need tuning: too fast = instant pull, too slow = no momentum
- [ ] Flip multiplier (5.0x) may be too aggressive or too weak depending on swing arc size

## Remaining / Future
- [ ] Game title screen with PS3 Spider-Man font
- [ ] Score/distance counter
- [ ] Flip-detection trick bonus system
- [ ] Body lean so web-holding arm always visually leads into direction of travel
- [ ] More NYC signs variety (currently 20 signs)
- [ ] Sound effects tuning
