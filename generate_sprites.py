"""
Generate fresh pixel art sprites for Flappy Bird clone.
Matches the original's style, proportions, and color palette
but is newly created pixel-by-pixel — no ripped assets.

Outputs individual PNGs at exact game resolution.
"""
from PIL import Image, ImageDraw
import os

OUT = "/home/ubuntu/webdev-static-assets/flappy-sprites"
os.makedirs(OUT, exist_ok=True)

# === COLOR PALETTE (matched to original) ===
# Bird
BIRD_YELLOW = (250, 218, 94)
BIRD_YELLOW_DARK = (224, 178, 56)
BIRD_ORANGE = (228, 129, 40)
BIRD_WHITE = (255, 255, 255)
BIRD_BLACK = (0, 0, 0)
BIRD_RED = (216, 70, 52)
BIRD_BELLY = (248, 240, 164)

# Pipe
PIPE_GREEN = (115, 191, 46)
PIPE_GREEN_LIGHT = (153, 229, 80)
PIPE_GREEN_DARK = (82, 140, 20)
PIPE_GREEN_DARKEST = (56, 102, 12)
PIPE_OUTLINE = (40, 80, 8)

# Ground
GROUND_GREEN = (100, 224, 60)
GROUND_GREEN_DARK = (80, 180, 40)
GROUND_TAN = (222, 216, 149)
GROUND_TAN_DARK = (192, 178, 120)
GROUND_BROWN = (148, 120, 72)

# Sky
SKY_CYAN = (112, 197, 206)
SKY_LIGHT = (200, 240, 240)

# City
CITY_TEAL = (160, 220, 200)
CITY_TEAL_DARK = (120, 190, 170)

# Cloud
CLOUD_WHITE = (255, 255, 255)

TRANSPARENT = (0, 0, 0, 0)


def draw_bird_frame(wing_pos):
    """
    Draw a 34x24 pixel art bird.
    wing_pos: 0=up, 1=mid, 2=down
    """
    img = Image.new("RGBA", (34, 24), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # Body outline and fill
    # Main body ellipse area (pixel art style - blocky)
    # Body: rows 4-19, cols 2-27
    body_pixels = []
    for y in range(24):
        for x in range(34):
            # Ellipse equation: ((x-14)/13)^2 + ((y-12)/9)^2 <= 1
            ex = ((x - 14) / 13.0) ** 2 + ((y - 12) / 9.0) ** 2
            if ex <= 1.0:
                body_pixels.append((x, y))

    # Fill body yellow
    for px, py in body_pixels:
        img.putpixel((px, py), BIRD_YELLOW)

    # Belly (lighter area, bottom half)
    for px, py in body_pixels:
        if py >= 12 and ((px - 14) / 13.0) ** 2 + ((py - 12) / 9.0) ** 2 > 0.5:
            if py > 14:
                img.putpixel((px, py), BIRD_BELLY)

    # Darker top
    for px, py in body_pixels:
        if py < 8:
            img.putpixel((px, py), BIRD_YELLOW_DARK)

    # Outline (1px black border around body)
    for px, py in body_pixels:
        # Check if any neighbor is NOT in body
        is_edge = False
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = px + dx, py + dy
            if nx < 0 or nx >= 34 or ny < 0 or ny >= 24:
                is_edge = True
                break
            if (nx, ny) not in body_pixels:
                is_edge = True
                break
        if is_edge:
            img.putpixel((px, py), BIRD_BLACK)

    # Convert body_pixels to set for faster lookup
    body_set = set(body_pixels)

    # Eye (white circle at x=20-27, y=5-13)
    for y in range(5, 14):
        for x in range(20, 28):
            if ((x - 23.5) / 3.5) ** 2 + ((y - 9) / 4.0) ** 2 <= 1.0:
                img.putpixel((x, y), BIRD_WHITE)
    # Eye outline
    for y in range(4, 15):
        for x in range(19, 29):
            if 0.85 <= ((x - 23.5) / 4.0) ** 2 + ((y - 9) / 4.5) ** 2 <= 1.15:
                img.putpixel((x, y), BIRD_BLACK)
    # Pupil
    for y in range(7, 12):
        for x in range(23, 27):
            if ((x - 24.5) / 2.0) ** 2 + ((y - 9) / 2.5) ** 2 <= 1.0:
                img.putpixel((x, y), BIRD_BLACK)

    # Beak (orange rectangle area, right side)
    for y in range(11, 17):
        for x in range(25, 34):
            if x < 34 and y < 24:
                img.putpixel((x, y), BIRD_ORANGE)
    # Beak top part (red/darker)
    for y in range(11, 13):
        for x in range(25, 33):
            img.putpixel((x, y), BIRD_RED)
    # Beak outline
    for x in range(25, 34):
        if x < 34:
            img.putpixel((x, 10), BIRD_BLACK)
            img.putpixel((x, 17), BIRD_BLACK)
    for y in range(11, 17):
        img.putpixel((33, y), BIRD_BLACK)

    # Wing
    wing_y_offset = {0: -2, 1: 0, 2: 3}[wing_pos]
    wing_top = 10 + wing_y_offset
    wing_color = BIRD_YELLOW_DARK
    for y in range(wing_top, wing_top + 6):
        for x in range(4, 16):
            if 0 <= y < 24 and 0 <= x < 34:
                # Wing shape: wider in middle
                row = y - wing_top
                if row == 0 and 6 <= x <= 13:
                    img.putpixel((x, y), wing_color)
                elif row == 1 and 5 <= x <= 14:
                    img.putpixel((x, y), wing_color)
                elif row == 2 and 4 <= x <= 15:
                    img.putpixel((x, y), wing_color)
                elif row == 3 and 4 <= x <= 15:
                    img.putpixel((x, y), wing_color)
                elif row == 4 and 5 <= x <= 14:
                    img.putpixel((x, y), wing_color)
                elif row == 5 and 6 <= x <= 13:
                    img.putpixel((x, y), wing_color)
    # Wing outline
    wing_outline_pixels = []
    for y in range(wing_top, wing_top + 6):
        for x in range(4, 16):
            if 0 <= y < 24 and 0 <= x < 34:
                px = img.getpixel((x, y))
                if px[:3] == wing_color:
                    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < 34 and 0 <= ny < 24:
                            npx = img.getpixel((nx, ny))
                            if npx[:3] != wing_color and npx[:3] != BIRD_BLACK:
                                wing_outline_pixels.append((x, y))
                                break
    for px, py in wing_outline_pixels:
        img.putpixel((px, py), BIRD_BLACK)

    return img


def draw_pipe_body(width=52, height=320):
    """Draw a pipe body segment (repeatable tile)."""
    img = Image.new("RGBA", (width, height), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # Main body fill
    d.rectangle([0, 0, width - 1, height - 1], fill=PIPE_GREEN)

    # Left highlight (lighter green, 4px wide)
    d.rectangle([2, 0, 5, height - 1], fill=PIPE_GREEN_LIGHT)

    # Right shadow (darker green, 4px wide)
    d.rectangle([width - 6, 0, width - 3, height - 1], fill=PIPE_GREEN_DARK)

    # Left edge outline
    d.rectangle([0, 0, 1, height - 1], fill=PIPE_OUTLINE)

    # Right edge outline
    d.rectangle([width - 2, 0, width - 1, height - 1], fill=PIPE_OUTLINE)

    return img


def draw_pipe_cap(width=58, height=26):
    """Draw a pipe cap (wider than body)."""
    img = Image.new("RGBA", (width, height), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # Main fill
    d.rectangle([0, 0, width - 1, height - 1], fill=PIPE_GREEN)

    # Left highlight
    d.rectangle([2, 2, 6, height - 3], fill=PIPE_GREEN_LIGHT)

    # Right shadow
    d.rectangle([width - 7, 2, width - 3, height - 3], fill=PIPE_GREEN_DARK)

    # Full border (2px black outline)
    d.rectangle([0, 0, width - 1, height - 1], outline=PIPE_OUTLINE, width=2)

    # Inner border highlight
    d.rectangle([2, 2, width - 3, height - 3], outline=PIPE_GREEN_DARK, width=1)

    return img


def draw_ground_tile(width=288, height=112):
    """Draw the ground tile."""
    img = Image.new("RGBA", (width, height), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # Green grass strip at top (14px)
    d.rectangle([0, 0, width - 1, 1], fill=GROUND_GREEN_DARK)
    d.rectangle([0, 2, width - 1, 13], fill=GROUND_GREEN)

    # Scalloped edge (pixel bumps)
    for x in range(0, width, 12):
        d.rectangle([x, 12, x + 5, 15], fill=GROUND_GREEN_DARK)

    # Main tan/dirt area
    d.rectangle([0, 14, width - 1, height - 1], fill=GROUND_TAN)

    # Texture pattern (repeating dashes like original)
    for y in range(20, height - 5, 14):
        for x in range(0, width, 24):
            d.rectangle([x, y, x + 10, y + 2], fill=GROUND_TAN_DARK)
            d.rectangle([x + 12, y + 7, x + 22, y + 9], fill=GROUND_TAN_DARK)

    # Dark line at very top
    d.rectangle([0, 0, width - 1, 1], fill=GROUND_BROWN)

    return img


def draw_background(width=288, height=400):
    """Draw the background (sky + clouds + city)."""
    img = Image.new("RGBA", (width, height), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # Sky gradient (top cyan to lighter near bottom)
    for y in range(height):
        ratio = y / height
        r = int(SKY_CYAN[0] + (SKY_LIGHT[0] - SKY_CYAN[0]) * ratio * 0.3)
        g = int(SKY_CYAN[1] + (SKY_LIGHT[1] - SKY_CYAN[1]) * ratio * 0.3)
        b = int(SKY_CYAN[2] + (SKY_LIGHT[2] - SKY_CYAN[2]) * ratio * 0.3)
        d.line([(0, y), (width - 1, y)], fill=(r, g, b))

    # Clouds (large white pixel blobs)
    def draw_pixel_cloud(cx, cy, w, h):
        for y in range(cy - h, cy + h):
            for x in range(cx - w, cx + w):
                if 0 <= x < width and 0 <= y < height:
                    # Blocky cloud shape
                    dist = ((x - cx) / w) ** 2 + ((y - cy) / h) ** 2
                    if dist < 0.8:
                        img.putpixel((x, y), CLOUD_WHITE + (255,))
                    elif dist < 1.0 and (x + y) % 3 != 0:
                        img.putpixel((x, y), CLOUD_WHITE + (200,))

    draw_pixel_cloud(50, height - 100, 40, 16)
    draw_pixel_cloud(180, height - 120, 35, 14)
    draw_pixel_cloud(260, height - 90, 30, 12)

    # City silhouette (light teal buildings)
    buildings = [
        (5, 35, 18), (25, 50, 14), (42, 30, 20), (65, 60, 12),
        (80, 40, 16), (100, 55, 10), (115, 35, 22), (140, 45, 14),
        (158, 65, 12), (175, 38, 18), (198, 52, 14), (215, 42, 16),
        (235, 58, 12), (250, 35, 20), (275, 48, 13),
    ]
    base_y = height - 20
    for bx, bh, bw in buildings:
        # Building body
        d.rectangle([bx, base_y - bh, bx + bw, base_y], fill=CITY_TEAL)
        # Windows (tiny darker dots)
        for wy in range(base_y - bh + 4, base_y - 4, 8):
            for wx in range(bx + 3, bx + bw - 3, 5):
                d.rectangle([wx, wy, wx + 2, wy + 3], fill=CITY_TEAL_DARK)

    # Bush/tree line at bottom
    for x in range(0, width, 8):
        bush_h = 6 + (x * 7 % 5)
        d.ellipse([x - 2, base_y - bush_h, x + 10, base_y + 4],
                  fill=(80, 200, 80, 255))

    return img


def draw_number(digit, size=24):
    """Draw a single score digit in pixel font style."""
    img = Image.new("RGBA", (size, size * 2), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # Simple pixel font patterns for 0-9
    patterns = {
        0: ["0111110", "1100011", "1100011", "1100011", "1100011", "1100011", "0111110"],
        1: ["0001100", "0011100", "0001100", "0001100", "0001100", "0001100", "0111111"],
        2: ["0111110", "1100011", "0000011", "0001110", "0110000", "1100000", "1111111"],
        3: ["0111110", "1100011", "0000011", "0011110", "0000011", "1100011", "0111110"],
        4: ["0000110", "0001110", "0011010", "0110010", "1111111", "0000010", "0000010"],
        5: ["1111111", "1100000", "1111110", "0000011", "0000011", "1100011", "0111110"],
        6: ["0111110", "1100000", "1111110", "1100011", "1100011", "1100011", "0111110"],
        7: ["1111111", "0000011", "0000110", "0001100", "0011000", "0011000", "0011000"],
        8: ["0111110", "1100011", "1100011", "0111110", "1100011", "1100011", "0111110"],
        9: ["0111110", "1100011", "1100011", "0111111", "0000011", "0000011", "0111110"],
    }

    pattern = patterns[digit]
    px_size = size // 7
    offset_x = (size - 7 * px_size) // 2
    offset_y = (size * 2 - 7 * px_size) // 2

    # Draw with outline
    for row_idx, row in enumerate(pattern):
        for col_idx, ch in enumerate(row):
            if ch == '1':
                x = offset_x + col_idx * px_size
                y = offset_y + row_idx * px_size
                # Black outline
                d.rectangle([x - 1, y - 1, x + px_size, y + px_size], fill=BIRD_BLACK)

    for row_idx, row in enumerate(pattern):
        for col_idx, ch in enumerate(row):
            if ch == '1':
                x = offset_x + col_idx * px_size
                y = offset_y + row_idx * px_size
                # White fill
                d.rectangle([x, y, x + px_size - 1, y + px_size - 1], fill=BIRD_WHITE)

    return img


# === GENERATE ALL SPRITES ===

print("Generating bird frames...")
for i, wing in enumerate(["up", "mid", "down"]):
    bird = draw_bird_frame(i)
    # Scale up 1x (keep at native 34x24 for the game to scale via canvas)
    bird.save(f"{OUT}/bird_{wing}.png")
    print(f"  bird_{wing}.png (34x24)")

print("Generating pipe sprites...")
pipe_body = draw_pipe_body(52, 320)
pipe_body.save(f"{OUT}/pipe_body.png")
print(f"  pipe_body.png (52x320)")

pipe_cap = draw_pipe_cap(58, 26)
pipe_cap.save(f"{OUT}/pipe_cap.png")
print(f"  pipe_cap.png (58x26)")

print("Generating ground tile...")
ground = draw_ground_tile(288, 112)
ground.save(f"{OUT}/ground.png")
print(f"  ground.png (288x112)")

print("Generating background...")
bg = draw_background(288, 400)
bg.save(f"{OUT}/background.png")
print(f"  background.png (288x400)")

print("Generating score digits...")
for digit in range(10):
    num_img = draw_number(digit, 24)
    num_img.save(f"{OUT}/num_{digit}.png")
print(f"  num_0-9.png (24x48 each)")

print("\nAll sprites generated in:", OUT)
print("Files:", os.listdir(OUT))
