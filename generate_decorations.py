import math
from PIL import Image, ImageDraw

WIDTH = 2666
HEIGHT = 1500

COLOR_SLATE_TOP = (99, 114, 130, 255)      # Top-left arc slate #637282
COLOR_BLUE_VIBRANT = (0, 102, 255, 255)    # Royal / electric blue #0066FF
COLOR_SLATE_PETAL = (58, 73, 91, 255)      # Dark slate petal #3A495B
COLOR_BAND_LIGHT = (235, 242, 250, 255)    # Light blue-gray band for divider

def draw_petal(draw, center_x, center_y, length, width, angle_deg, color):
    rad = math.radians(angle_deg)
    cos_a = math.cos(rad)
    sin_a = math.sin(rad)
    
    points = []
    steps = 100
    for i in range(steps + 1):
        t = i / float(steps)
        x_local = (t - 0.5) * length
        y_local = math.sin(math.pi * t) * (width / 2.0)
        px = center_x + x_local * cos_a - y_local * sin_a
        py = center_y + x_local * sin_a + y_local * cos_a
        points.append((px, py))
    
    for i in range(steps, -1, -1):
        t = i / float(steps)
        x_local = (t - 0.5) * length
        y_local = -math.sin(math.pi * t) * (width / 2.0)
        px = center_x + x_local * cos_a - y_local * sin_a
        py = center_y + x_local * sin_a + y_local * cos_a
        points.append((px, py))
        
    draw.polygon(points, fill=color)

def make_standard_decor():
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # 1. Top-left slate quarter circle
    r_tl = 380
    draw.pieslice([-r_tl, -r_tl, r_tl, r_tl], start=0, end=90, fill=COLOR_SLATE_TOP)
    
    # 2. Bottom-left smooth blue sweeping arc
    draw.arc([-280, HEIGHT - 380, 280, HEIGHT + 180], start=270, end=360, fill=COLOR_BLUE_VIBRANT, width=32)
    
    # 3. Bottom-right swooping blue wave
    # A large smooth circle in the bottom right corner
    draw.pieslice([WIDTH - 900, HEIGHT - 550, WIDTH + 400, HEIGHT + 750], start=180, end=270, fill=COLOR_BLUE_VIBRANT)
    
    # 4. Dual leaf / petals sitting gracefully above/at the bottom right
    # Left petal (Dark Slate) tilted up-left
    draw_petal(draw, center_x=WIDTH - 730, center_y=HEIGHT - 130, length=440, width=190, angle_deg=285, color=COLOR_SLATE_PETAL)
    # Right petal (Bright Blue) tilted up-right
    draw_petal(draw, center_x=WIDTH - 640, center_y=HEIGHT - 170, length=440, width=190, angle_deg=255, color=COLOR_BLUE_VIBRANT)
    
    img.save(r"c:\Users\manasi s\Downloads\cyber_threat_id_code_main\presentation_assets\decor_standard.png", "PNG")
    print("Updated decor_standard.png")

def make_divider_decor():
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # 1. Top-left slate quarter circle
    r_tl = 400
    draw.pieslice([-r_tl, -r_tl, r_tl, r_tl], start=0, end=90, fill=COLOR_SLATE_TOP)
    
    # 2. Light blue-gray horizontal band across bottom half
    band_top = HEIGHT - 500
    band_bottom = HEIGHT - 50
    draw.rectangle([0, band_top, WIDTH, band_bottom], fill=COLOR_BAND_LIGHT)
    
    # Bottom left circular ring motif
    draw.ellipse([80, band_top - 40, 460, band_top + 340], fill=COLOR_SLATE_TOP)
    draw.pieslice([-80, band_top - 20, 280, band_top + 340], start=270, end=40, fill=COLOR_BLUE_VIBRANT)
    
    # Dual petals on top-right of the slide
    draw_petal(draw, center_x=WIDTH - 440, center_y=280, length=480, width=210, angle_deg=285, color=COLOR_SLATE_PETAL)
    draw_petal(draw, center_x=WIDTH - 350, center_y=250, length=480, width=210, angle_deg=255, color=COLOR_BLUE_VIBRANT)
    
    # Bottom right blue corner accent in the band
    draw.pieslice([WIDTH - 360, band_top, WIDTH + 100, band_bottom + 220], start=180, end=270, fill=COLOR_BLUE_VIBRANT)

    img.save(r"c:\Users\manasi s\Downloads\cyber_threat_id_code_main\presentation_assets\decor_divider.png", "PNG")
    print("Updated decor_divider.png")

def make_conclusion_decor():
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Massive royal blue shape filling the center-left and sweeping to the right
    # In reference page 10:
    # A huge royal blue circle/disc covers the left-center, where "Conclusion" is written in white
    # Center around x=700, y=750, radius=1100
    cx = 650
    cy = int(HEIGHT * 0.5)
    r = 1250
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=COLOR_BLUE_VIBRANT)
    
    # In reference page 10, the right side has the white background with the two petals
    # Cut out the right area with a huge white curved arc to match reference exactly
    cut_cx = WIDTH + 100
    cut_cy = int(HEIGHT * 0.5)
    cut_r = 1100
    draw.ellipse([cut_cx - cut_r, cut_cy - cut_r, cut_cx + cut_r, cut_cy + cut_r], fill=(255, 255, 255, 255))
    
    # Add the dual petals on the right side against the white background
    # Upper petal (Bright Blue)
    draw_petal(draw, center_x=WIDTH - 540, center_y=HEIGHT * 0.38, length=460, width=200, angle_deg=255, color=COLOR_BLUE_VIBRANT)
    # Lower petal (Dark Slate)
    draw_petal(draw, center_x=WIDTH - 540, center_y=HEIGHT * 0.62, length=460, width=200, angle_deg=105, color=COLOR_SLATE_PETAL)

    img.save(r"c:\Users\manasi s\Downloads\cyber_threat_id_code_main\presentation_assets\decor_conclusion.png", "PNG")
    print("Updated decor_conclusion.png")

if __name__ == "__main__":
    make_standard_decor()
    make_divider_decor()
    make_conclusion_decor()
