"""
Generate refined pixel art bird sprites for Flappy Bird clone.
More defined wing shapes, tail feathers, proper eye with highlight,
chunky pixel beak matching original proportions.
34x24 native resolution, 3 frames (wing up, mid, down).
"""
from PIL import Image
import os

OUT = "/home/ubuntu/webdev-static-assets/flappy-sprites"
os.makedirs(OUT, exist_ok=True)

# Transparent
T = (0, 0, 0, 0)

# Color palette
BLACK = (0, 0, 0, 255)
YELLOW = (250, 218, 94, 255)
YELLOW_DARK = (214, 170, 42, 255)
ORANGE = (228, 129, 40, 255)
RED_ORANGE = (200, 90, 30, 255)
WHITE = (255, 255, 255, 255)
BELLY = (252, 242, 178, 255)
TAIL_DARK = (180, 140, 30, 255)

# Each frame is a 34x24 pixel grid defined manually for precision
# Using a string map: . = transparent, K = black, Y = yellow, D = dark yellow,
# O = orange, R = red-orange, W = white, B = belly, T = tail dark

def parse_frame(lines):
    """Parse a pixel map into an RGBA image."""
    img = Image.new("RGBA", (34, 24), T)
    color_map = {
        '.': T,
        'K': BLACK,
        'Y': YELLOW,
        'D': YELLOW_DARK,
        'O': ORANGE,
        'R': RED_ORANGE,
        'W': WHITE,
        'B': BELLY,
        'T': TAIL_DARK,
    }
    for y, line in enumerate(lines):
        for x, ch in enumerate(line):
            if x < 34 and y < 24:
                color = color_map.get(ch, T)
                if color != T:
                    img.putpixel((x, y), color)
    return img


# Bird frame: wing UP
bird_up = [
    #0123456789012345678901234567890123
    "..................................",  # 0
    "..................................",  # 1
    "..........KKKKKK..................",  # 2
    ".........KYYYYYYY KKK.............",  # 3
    "........KYYYYYYYYYKKWWKK..........",  # 4
    ".......KDDYYYYYYYYKWWWWK.........",  # 5
    "......KDDYYYYYYYYYKKWWKWK........",  # 6
    "..KKK.KDYYYYYYYYYYYKKKKKK........",  # 7
    ".KDDDKKDYYYYYYYYYYYYYKKK.........",  # 8
    ".KDDDDKYYYYYYYYYYYYYYYYK.........",  # 9
    "KDDDDDDKYYYYYYYYYYYYYYYKKKKK.....",  # 10
    "KDDDDDDKYYYYYYYYYYYYYYYYKOOOK....",  # 11
    ".KDDDDKKYYYYYYYBBBBYYYYYKOOOOK...",  # 12
    "..KKKKKYYYYYYYBBBBBBYYYYKOOOOOK..",  # 13
    "......KYYYYYYYBBBBBBYYYY KRRRRK..",  # 14
    "......KBYYYYYBBBBBBBBYYYKKKKKKK..",  # 15
    ".......KBBYYBBBBBBBBBYYKK........",  # 16
    "........KBBBBBBBBBBBBKK..........",  # 17
    ".........KKBBBBBBBBKKK...........",  # 18
    "...........KKKKKKKK..............",  # 19
    "..................................",  # 20
    "..................................",  # 21
    "..................................",  # 22
    "..................................",  # 23
]

# Bird frame: wing MID
bird_mid = [
    #0123456789012345678901234567890123
    "..................................",  # 0
    "..................................",  # 1
    "..........KKKKKK..................",  # 2
    ".........KYYYYYYY KKK.............",  # 3
    "........KYYYYYYYYYKKWWKK..........",  # 4
    ".......KDDYYYYYYYYKWWWWK.........",  # 5
    "......KDDYYYYYYYYYKKWWKWK........",  # 6
    "......KDYYYYYYYYYYYKKKKKK........",  # 7
    "......KDYYYYYYYYYYYYYKKK..........",  # 8
    "..KKKKKYYYYYYYYYYYYYYYY K.........",  # 9
    ".KDDDDKYYYYYYYYYYYYYYYKKKKK......",  # 10
    ".KDDDDKYYYYYYYYYYYYYYYYKOOOK.....",  # 11
    ".KDDDDKKYYYYYYYBBBBYYYYYKOOOOK...",  # 12
    "..KKKKKYYYYYYYBBBBBBYYYY KOOOOOK..",  # 13
    "......KYYYYYYYBBBBBBYYYY KRRRRK..",  # 14
    "......KBYYYYYBBBBBBBBYYYKKKKKKK..",  # 15
    ".......KBBYYBBBBBBBBBYYKK........",  # 16
    "........KBBBBBBBBBBBBKK..........",  # 17
    ".........KKBBBBBBBBKKK...........",  # 18
    "...........KKKKKKKK..............",  # 19
    "..................................",  # 20
    "..................................",  # 21
    "..................................",  # 22
    "..................................",  # 23
]

# Bird frame: wing DOWN
bird_down = [
    #0123456789012345678901234567890123
    "..................................",  # 0
    "..................................",  # 1
    "..........KKKKKK..................",  # 2
    ".........KYYYYYYY KKK.............",  # 3
    "........KYYYYYYYYYKKWWKK..........",  # 4
    ".......KDDYYYYYYYYKWWWWK.........",  # 5
    "......KDDYYYYYYYYYKKWWKWK........",  # 6
    "......KDYYYYYYYYYYYKKKKKK........",  # 7
    "......KDYYYYYYYYYYYYYKKK..........",  # 8
    "......KYYYYYYYYYYYYYYY K..........",  # 9
    "......KYYYYYYYYYYYYYYYKKKKK......",  # 10
    "......KYYYYYYYYYYYYYYYYKOOOK.....",  # 11
    "......KKYYYYYYYBBBBYYYYYKOOOOK...",  # 12
    "..KKKKKYYYYYYYBBBBBBYYYY KOOOOOK..",  # 13
    ".KDDDDKYYYYYYYBBBBBBYYYY KRRRRK..",  # 14
    ".KDDDDKBYYYYYBBBBBBBBYYYKKKKKKK..",  # 15
    ".KDDDDKKBBYYBBBBBBBBBYYKK........",  # 16
    "..KKKKK.KBBBBBBBBBBBBKK..........",  # 17
    "..........KKBBBBBBBBKKK..........",  # 18
    "............KKKKKKKK.............",  # 19
    "..................................",  # 20
    "..................................",  # 21
    "..................................",  # 22
    "..................................",  # 23
]

print("Generating refined bird sprites...")

frames = [("up", bird_up), ("mid", bird_mid), ("down", bird_down)]
for name, data in frames:
    img = parse_frame(data)
    img.save(f"{OUT}/bird_{name}.png")
    print(f"  bird_{name}.png saved")

print("Done. Verifying...")
for name, _ in frames:
    img = Image.open(f"{OUT}/bird_{name}.png")
    # Count non-transparent pixels
    pixels = list(img.getdata())
    filled = sum(1 for p in pixels if p[3] > 0)
    print(f"  bird_{name}: {filled} filled pixels out of {34*24}")
