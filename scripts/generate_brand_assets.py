#!/usr/bin/env python3
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ASSETS = Path(__file__).resolve().parents[1] / "frontend" / "assets"
INK = "#152B3C"
IVORY = "#F4F3EC"
M = [(0, 36), (0, 0), (7, 0), (18, 18), (29, 0), (36, 0),
     (36, 36), (29, 36), (29, 12), (18, 30), (7, 12), (7, 36)]


def svg_points(points):
    return " ".join(f"{x},{y}" for x, y in points)


def draw_monogram(draw, origin, scale):
    points = [(round(origin[0] + x * scale), round(origin[1] + y * scale)) for x, y in M]
    draw.polygon(points, fill=IVORY)


def make_icons():
    logo = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 111 44" role="img" aria-labelledby="logo-title">
  <title id="logo-title">MLB monogram</title>
  <g transform="translate(4 4)" fill="{INK}">
    <polygon points="{svg_points(M)}"/>
    <path d="M44 0H51V29H69V36H44Z"/>
    <path fill-rule="evenodd" d="M75 0H90C97 0 101 3.5 101 9.5C101 13.5 99 16 96 17.5C100.5 19 103 22 103 26.5C103 32.5 98.5 36 91 36H75ZM82 6.5V14.5H90C93 14.5 94.5 13 94.5 10.5S93 6.5 90 6.5ZM82 21V29.5H91C94.5 29.5 96 28 96 25.5S94.5 21 91 21Z"/>
  </g>
</svg>
'''
    icon = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" role="img" aria-labelledby="icon-title">
  <title id="icon-title">Mufaddal Battiwala monogram</title>
  <rect width="48" height="48" rx="8" fill="{INK}"/>
  <g transform="translate(7.5 7.5) scale(.9166667)">
    <polygon points="{svg_points(M)}" fill="{IVORY}"/>
  </g>
</svg>
'''
    (ASSETS / "logo.svg").write_text(logo, encoding="utf-8", newline="\n")
    (ASSETS / "favicon.svg").write_text(icon, encoding="utf-8", newline="\n")

    size = 1536
    master = Image.new("RGBA", (size, size))
    draw = ImageDraw.Draw(master)
    unit = size / 48
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=round(8 * unit), fill=INK)
    draw_monogram(draw, (7.5 * unit, 7.5 * unit), unit * 33 / 36)
    for pixels, name in [(32, "favicon-32x32.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
        master.resize((pixels, pixels), Image.Resampling.LANCZOS).save(ASSETS / name)
    apple = Image.new("RGB", master.size, INK)
    apple.paste(master, mask=master.getchannel("A"))
    apple.resize((180, 180), Image.Resampling.LANCZOS).save(ASSETS / "apple-touch-icon.png")
    sizes = [(n, n) for n in (16, 32, 48, 64)]
    master.save(ASSETS / "favicon.ico", sizes=sizes)


def font(size, bold=False):
    candidates = ("DejaVuSans-Bold.ttf", "seguisb.ttf") if bold else ("DejaVuSans.ttf", "segoeui.ttf")
    for name in candidates:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def make_share_preview():
    image = Image.new("RGB", (1200, 630), IVORY)
    draw = ImageDraw.Draw(image)
    draw.rectangle((806, 0, 1199, 629), fill=INK)
    draw_monogram(draw, (875, 187), 7.14)
    draw.text((72, 64), "PORTFOLIO", font=font(26, bold=True), fill=INK)
    draw.text((68, 159), "Mufaddal", font=font(92, bold=True), fill=INK)
    draw.text((68, 262), "Battiwala", font=font(92, bold=True), fill=INK)
    draw.text((73, 398), "Full-stack developer", font=font(42), fill=INK)
    draw.line((73, 506, 731, 506), fill="#C2CECA", width=2)
    draw.text((73, 532), "Java  /  Spring Boot  /  MongoDB", font=font(27), fill="#43596A")
    image.save(ASSETS / "og-preview.png")


if __name__ == "__main__":
    make_icons()
    make_share_preview()
