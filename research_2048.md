# 2048 Original Reference

## Source
- Creator: Gabriele Cirulli (2014)
- GitHub: https://github.com/gabrielecirulli/2048
- Original CSS extracted from raw source

## Layout
- Container: 500px wide, centered
- Game board: 500x500px with 15px padding, border-radius 6px
- Grid: 4x4, cells 106.25px each, 15px gap
- Tile: 107x107px, border-radius 3px
- Position offset: 121px per cell (107 + 14 gap)

## Colors
- Page background: #faf8ef
- Text color: #776e65
- Board/score background: #bbada0
- Empty cell: rgba(238, 228, 218, 0.35)
- Tile 2: bg #eee4da, text #776e65
- Tile 4: bg #ede0c8, text #776e65
- Tile 8: bg #f2b179, text #f9f6f2
- Tile 16: bg #f59563, text #f9f6f2
- Tile 32: bg #f67c5f, text #f9f6f2
- Tile 64: bg #f65e3b, text #f9f6f2
- Tile 128: bg #edcf72, text #f9f6f2, glow
- Tile 256: bg #edcc61, text #f9f6f2, glow
- Tile 512: bg #edc850, text #f9f6f2, glow
- Tile 1024: bg #edc53f, text #f9f6f2, glow
- Tile 2048: bg #edc22e, text #f9f6f2, glow
- Tile super (>2048): bg #3c3a32, text #f9f6f2

## Typography
- Font: "Clear Sans", "Helvetica Neue", Arial, sans-serif
- Title: 80px bold
- Tile numbers: 55px bold (default), 45px (128-512), 35px (1024-2048), 30px (super)
- Score: 25px bold, white on #bbada0

## Animations
- Tile slide: 100ms ease-in-out (transform transition)
- New tile appear: 200ms ease with 100ms delay (scale 0 to 1 + opacity 0 to 1)
- Merge pop: 200ms ease with 100ms delay (scale 0 -> 1.2 -> 1)
- Score addition: 600ms ease-in move-up (top 25px to -50px, opacity 1 to 0)
- Game over overlay: fade-in 800ms ease with 1200ms delay

## Mechanics
- 4x4 grid
- New tiles: 90% chance of 2, 10% chance of 4
- Slide all tiles in direction, merge equal adjacent tiles (each tile merges only once per move)
- Score increases by merged tile value
- Win condition: create a 2048 tile
- Lose condition: no valid moves remaining
- Controls: arrow keys + swipe on mobile

## Game Over Overlay
- Background: rgba(238, 228, 218, 0.5) for loss, rgba(237, 194, 46, 0.5) for win
- Button: bg #8f7a66, text #f9f6f2, border-radius 3px
