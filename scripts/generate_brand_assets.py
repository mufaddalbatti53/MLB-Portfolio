#!/usr/bin/env python3
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ASSETS = Path(__file__).resolve().parents[1] / "frontend" / "assets"
INK = "#152B3C"
IVORY = "#F4F3EC"
TEAL = "#73B5A9"
EDGE = "#496171"
M = [(0, 36), (0, 0), (7, 0), (18, 15), (29, 0), (36, 0),
     (36, 36), (28, 36), (28, 14), (18, 27), (8, 14), (8, 36)]
FACET = [(18, 15), (29, 0), (36, 0), (18, 25)]


def svg_points(points):
    return " ".join(f"{x},{y}" for x, y in points)


def monogram_svg():
    return (f'<polygon points="{svg_points(M)}" fill="{IVORY}"/>\n'
            f'    <polygon points="{svg_points(FACET)}" fill="{TEAL}"/>')


def draw_monogram(draw, origin, scale):
    for points, color in [(M, IVORY), (FACET, TEAL)]:
        draw.polygon([(round(origin[0] + x * scale), round(origin[1] + y * scale))
                      for x, y in points], fill=color)


def make_icons():
    logo = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 54" role="img" aria-labelledby="logo-title">
  <title id="logo-title">MLB monogram</title>
  <path d="M1 1H109L119 11V53H1Z" fill="{INK}" stroke="{EDGE}" stroke-width="1.5"/>
  <g transform="translate(9 9)">
    {monogram_svg()}
    <path d="M43 0H51V28H69L65 36H43Z" fill="{IVORY}"/>
    <path fill="{IVORY}" fill-rule="evenodd" d="M73 0H90C97 0 101 4 101 10C101 14 99 17 96 18C100 19 103 22 103 27C103 33 98 36 91 36H73ZM81 7V14H90C92 14 94 13 94 10.5C94 8 92 7 90 7ZM81 21V29H90.5C94 29 95 28 95 25C95 22.5 93.5 21 90.5 21Z"/>
  </g>
</svg>
'''
    icon = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" role="img" aria-labelledby="icon-title">
  <title id="icon-title">Mufaddal Battiwala monogram</title>
  <rect width="48" height="48" rx="8" fill="{INK}"/>
  <g transform="translate(7.5 7.5) scale(.9166667)">
    {monogram_svg()}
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
    draw.text((72, 64), "PORTFOLIO", font=font(26, bold=True), fill="#37665F")
    draw.text((68, 159), "Mufaddal", font=font(92, bold=True), fill=INK)
    draw.text((68, 262), "Battiwala", font=font(92, bold=True), fill=INK)
    draw.text((73, 398), "Full-stack developer", font=font(42), fill=INK)
    draw.line((73, 506, 731, 506), fill="#C2CECA", width=2)
    draw.text((73, 532), "Java  /  Spring Boot  /  MongoDB", font=font(27), fill="#43596A")
    image.save(ASSETS / "og-preview.png")


if __name__ == "__main__":
    make_icons()
    make_share_preview()
