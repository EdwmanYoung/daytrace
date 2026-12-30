from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
assets = root / "assets"
assets.mkdir(exist_ok=True)
size = 256
image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((8, 8, 248, 248), radius=55, fill="#ede6d3")
draw.rounded_rectangle((14, 14, 242, 242), radius=49, outline="#ded7c6", width=2)
color = "#363834"
width = 15
for points in [
    [(60, 178), (60, 78)],
    [(60, 128), (119, 128)],
    [(119, 55), (119, 201)],
    [(155, 88), (196, 88)],
    [(177, 55), (177, 201)],
    [(145, 178), (207, 178)],
]:
    draw.line(points, fill=color, width=width, joint="curve")
    for x, y in (points[0], points[-1]):
        draw.ellipse((x-width//2, y-width//2, x+width//2, y+width//2), fill=color)
draw.ellipse((188, 188, 212, 212), fill="#ff6b00")
image.save(assets / "icon.png")
image.save(assets / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(f"Created {assets / 'icon.png'} ({(assets / 'icon.png').stat().st_size} bytes)")
print(f"Created {assets / 'icon.ico'} ({(assets / 'icon.ico').stat().st_size} bytes)")
