from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)
BLUE = "#2563EB"
WHITE = "#FFFFFF"
BLACK = "#000000"

# 与界面 DaytraceLogo 共用同一组路径，只调整画布、颜色和线宽。
PATHS = [
    [(6, 23), (6, 9)],
    [(6, 16), (16, 16)],
    [(16, 6), (16, 26)],
    [(21, 10), (27, 10)],
    [(24, 6), (24, 26)],
    [(18, 23), (29, 23)],
]


def draw_mark(size: int, color: str, background: str | None = None) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if background:
        margin = round(size * 0.046875)
        draw.rounded_rectangle(
            (margin, margin, size - margin - 1, size - margin - 1),
            radius=round(size * 0.21875),
            fill=background,
        )

    # 按标志实际包围盒居中，四周留出充分空间，保证小尺寸辨识度。
    scale = size * (0.585 if background else 0.80) / 23
    center_x = center_y = size / 2
    offset_x = center_x - 17.5 * scale
    offset_y = center_y - 16 * scale
    width = max(1, round(1.8 * scale))
    for points in PATHS:
        draw.line(
            [(round(offset_x + x * scale), round(offset_y + y * scale)) for x, y in points],
            fill=color,
            width=width,
        )
    return image


def downsample(image: Image.Image, size: int) -> Image.Image:
    return image.resize((size, size), Image.Resampling.LANCZOS)


icon = draw_mark(1024, WHITE, BLUE)
icon.save(ASSETS / "icon.png", optimize=True)
draw_mark(1024, BLUE, WHITE).save(
    ASSETS / "icon.ico",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)

# Windows 托盘使用透明底的蓝色标志；提供 1x / 2x 位图避免缩放模糊。
tray_source = draw_mark(256, BLUE)
downsample(tray_source, 16).save(ASSETS / "tray.png", optimize=True)
downsample(tray_source, 32).save(ASSETS / "tray@2x.png", optimize=True)

# macOS 菜单栏模板图只保留黑色和 Alpha，由系统自动适配深浅外观。
template_source = draw_mark(256, BLACK)
downsample(template_source, 16).save(ASSETS / "trayTemplate.png", optimize=True)
downsample(template_source, 32).save(ASSETS / "trayTemplate@2x.png", optimize=True)

for name in ["icon.png", "icon.ico", "tray.png", "tray@2x.png", "trayTemplate.png", "trayTemplate@2x.png"]:
    path = ASSETS / name
    print(f"Created {path} ({path.stat().st_size} bytes)")
