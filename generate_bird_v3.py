"""
Generate bird sprites v3 — fix the beak.
The beak needs to be a rounded triangular shape with a visible mouth line,
not a flat square. Keep the good body/eye from v1 but improve the beak.
"""
from PIL import Image, ImageDraw
import os

OUT = "/home/ubuntu/webdev-static-assets/flappy-sprites"
os.makedirs(OUT, exist_ok=True)

TRANSPARENT = (0, 0, 0, 0)

# Colors
BIRD_YELLOW = (250, 218, 94)
BIRD_YELLOW_DARK = (224, 178, 56)
BIRD_ORANGE = (228, 129, 40)
BIRD_ORANGE_DARK = (200, 100, 30)
BIRD_RED = (216, 70, 52)
BIRD_WHITE = (255, 255, 255)
BIRD_BLACK = (0, 0, 0)
BIRD_BELLY = (248, 240, 164)


def draw_bird_frame(wing_pos):
    """
    Draw a 34x24 pixel art bird with proper rounded beak and mouth.
    wing_pos: 0=up, 1=mid, 2=down
    """
    img = Image.new("RGBA", (34, 24), TRANSPARENT)
    d = ImageDraw.Draw(img)

    # --- BODY ---
    # Main body ellipse (slightly shifted left to make room for beak)
    # Center at (13, 12), radii (11, 9)
    body_set = set()
    for y in range(24):
        for x in range(34):
            ex = ((x - 13) / 11.0) ** 2 + ((y - 12) / 9.0) ** 2
            if ex <= 1.0:
                body_set.add((x, y))

    # Fill body
    for px, py in body_set:
        if py < 7:
            img.putpixel((px, py), BIRD_YELLOW_DARK + (255,))
        elif py > 16:
            img.putpixel((px, py), BIRD_BELLY + (255,))
        else:
            img.putpixel((px, py), BIRD_YELLOW + (255,))

    # Body outline
    for px, py in body_set:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = px + dx, py + dy
            if (nx, ny) not in body_set:
                img.putpixel((px, py), BIRD_BLACK + (255,))
                break

    # --- EYE ---
    # White of eye (circle at x=18, y=8, radius ~3.5)
    eye_set = set()
    for y in range(3, 14):
        for x in range(14, 24):
            if ((x - 18.5) / 3.5) ** 2 + ((y - 8.5) / 4.0) ** 2 <= 1.0:
                eye_set.add((x, y))
                img.putpixel((x, y), BIRD_WHITE + (255,))

    # Eye outline
    for px, py in eye_set:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = px + dx, py + dy
            if (nx, ny) not in eye_set and (nx, ny) not in body_set:
                pass  # outside body, skip
            elif (nx, ny) not in eye_set:
                img.putpixel((px, py), BIRD_BLACK + (255,))
                break

    # Pupil (2x3 black dot, right side of eye)
    for y in range(7, 11):
        for x in range(19, 22):
            if ((x - 20) / 1.5) ** 2 + ((y - 8.5) / 2.0) ** 2 <= 1.0:
                img.putpixel((x, y), BIRD_BLACK + (255,))

    # --- BEAK (rounded, with mouth line) ---
    # Upper beak: rounded triangle pointing right
    # Starts at x=22, y=9 to x=32, y=12 (tapers to point)
    beak_upper = set()
    for y in range(8, 13):
        # Width narrows as we go right
        row = y - 8
        # Upper beak is rows 0-4, widest at row 2-3
        if row == 0:
            for x in range(22, 28):
                beak_upper.add((x, y))
        elif row == 1:
            for x in range(22, 30):
                beak_upper.add((x, y))
        elif row == 2:
            for x in range(22, 32):
                beak_upper.add((x, y))
        elif row == 3:
            for x in range(22, 31):
                beak_upper.add((x, y))
        elif row == 4:
            for x in range(22, 28):
                beak_upper.add((x, y))

    for px, py in beak_upper:
        img.putpixel((px, py), BIRD_ORANGE + (255,))

    # Darker orange on top edge of upper beak
    for x in range(22, 28):
        if (x, 8) in beak_upper:
            img.putpixel((x, 8), BIRD_ORANGE_DARK + (255,))

    # Lower beak: smaller, below mouth line
    beak_lower = set()
    for y in range(13, 16):
        row = y - 13
        if row == 0:
            for x in range(23, 30):
                beak_lower.add((x, y))
        elif row == 1:
            for x in range(24, 28):
                beak_lower.add((x, y))
        elif row == 2:
            for x in range(25, 27):
                beak_lower.add((x, y))

    for px, py in beak_lower:
        img.putpixel((px, py), BIRD_RED + (255,))

    # Mouth line (dark line between upper and lower beak)
    for x in range(22, 31):
        # Only draw where there's beak above
        if (x, 11) in beak_upper or (x, 12) in beak_upper:
            img.putpixel((x, 12), BIRD_BLACK + (255,))

    # Beak outline
    all_beak = beak_upper | beak_lower
    for px, py in all_beak:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = px + dx, py + dy
            if (nx, ny) not in all_beak and (nx, ny) not in body_set and (nx, ny) not in eye_set:
                if 0 <= nx < 34 and 0 <= ny < 24:
                    img.putpixel((px, py), BIRD_BLACK + (255,))
                    break

    # --- WING ---
    wing_y_offset = {0: -3, 1: 0, 2: 3}[wing_pos]
    wing_center_y = 13 + wing_y_offset

    wing_set = set()
    for y in range(wing_center_y - 3, wing_center_y + 4):
        for x in range(3, 15):
            if 0 <= y < 24:
                # Ellipse shape for wing
                if ((x - 9) / 6.0) ** 2 + ((y - wing_center_y) / 3.5) ** 2 <= 1.0:
                    wing_set.add((x, y))

    for px, py in wing_set:
        img.putpixel((px, py), BIRD_YELLOW_DARK + (255,))

    # Wing outline
    for px, py in wing_set:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = px + dx, py + dy
            if 0 <= nx < 34 and 0 <= ny < 24:
                if (nx, ny) not in wing_set:
                    img.putpixel((px, py), BIRD_BLACK + (255,))
                    break

    # --- TAIL ---
    # Small tail feathers on the left
    tail_y = 10
    for y in range(tail_y, tail_y + 4):
        for x in range(0, 3):
            row = y - tail_y
            if row == 0 and x >= 1:
                img.putpixel((x, y), BIRD_YELLOW_DARK + (255,))
            elif row == 1:
                img.putpixel((x, y), BIRD_YELLOW_DARK + (255,))
            elif row == 2:
                img.putpixel((x, y), BIRD_YELLOW_DARK + (255,))
            elif row == 3 and x >= 1:
                img.putpixel((x, y), BIRD_YELLOW_DARK + (255,))
    # Tail outline
    for y in range(tail_y - 1, tail_y + 5):
        for x in range(0, 4):
            if 0 <= y < 24:
                px_color = img.getpixel((x, y))
                if px_color[3] > 0 and px_color[:3] != BIRD_BLACK:
                    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < 34 and 0 <= ny < 24:
                            if img.getpixel((nx, ny))[3] == 0:
                                img.putpixel((x, y), BIRD_BLACK + (255,))
                                break

    return img


print("Generating bird v3 sprites (fixed beak)...")
for i, name in enumerate(["up", "mid", "down"]):
    bird = draw_bird_frame(i)
    bird.save(f"{OUT}/bird_{name}.png")
    print(f"  bird_{name}.png saved")

print("Done.")
