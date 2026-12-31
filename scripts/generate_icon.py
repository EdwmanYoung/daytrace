from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)
BLUE = "#2563EB"
BLACK = "#000000"
BACKGROUND = "#F5F6F9"
BORDER = "#E7E9F0"

# 与界面 DaytraceLogo、设计稿共用同一组路径，只调整画布、颜色和线宽。
PATHS = [
    [(6, 23), (6, 9)],
    [(6, 16), (16, 16)],
    [(16, 6), (16, 26)],
    [(20, 10), (28, 10)],
    [(24, 6), (24, 26)],
    [(19, 23), (29, 23)],
]


def draw_mark(size: int, color: str, background: str | None = None) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if background:
        # 正式图标沿用设计稿的浅灰圆角底板，透明外缘适配 Windows 与 macOS。
        margin = round(size * 16 / 1024)
        draw.rounded_rectangle(
            (margin, margin, size - margin - 1, size - margin - 1),
            radius=round((size - 2 * margin) * 0.22),
            fill=background,
            outline=BORDER,
            width=max(1, round(size / 512)),
        )

    # 正式图标按设计稿的比例留白；透明托盘图适当放大以保证小尺寸辨识度。
    scale = (size - 2 * margin) * 22 / 992 if background else size * 0.80 / 23
    center_x = center_y = size / 2
    offset_x = center_x - 17.5 * scale
    offset_y = center_y - 16 * scale
    width = max(1, round(1.8 * scale))
    radius = width / 2
    for points in PATHS:
        coordinates = [(offset_x + x * scale, offset_y + y * scale) for x, y in points]
        draw.line(coordinates, fill=color, width=width)
        # Pillow 的线段默认是方头，补齐圆头以匹配设计稿与界面 SVG。
        for x, y in coordinates:
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)
    return image


def downsample(image: Image.Image, size: int) -> Image.Image:
    return image.resize((size, size), Image.Resampling.LANCZOS)


icon = draw_mark(1024, BLUE, BACKGROUND)
icon.save(ASSETS / "icon.png", optimize=True)
draw_mark(1024, BLUE, BACKGROUND).save(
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
