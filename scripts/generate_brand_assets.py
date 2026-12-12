#!/usr/bin/env python3
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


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
    paper = "#FAF6EC"
    plum = "#95617E"
    image = Image.new("RGB", (1200, 630), paper)
    draw = ImageDraw.Draw(image)
    for x in range(10, image.width, 22):
        for y in range(10, image.height, 22):
            draw.point((x, y), fill="#D9CFBB")
    draw.line((70, 65, 1130, 65), fill="#D9CFBB", width=2)
    draw.line((70, 567, 1130, 567), fill="#D9CFBB", width=2)
    with Image.open(ASSETS / "mufaddal-battiwala-full-stack-developer.jpg") as source:
        portrait = ImageOps.fit(source.convert("RGB"), (190, 185), centering=(.5, .25))
    frame = ImageOps.expand(portrait, (8, 8, 8, 18), fill="#FFFDF7").rotate(-3, expand=True, fillcolor=paper)
    image.paste(frame, (600 - frame.width // 2, 86))
    draw.text((600, 337), "PORTFOLIO", font=font(23, True), fill=plum, anchor="mm")
    try:
        title = ImageFont.truetype("georgiab.ttf", 56)
    except OSError:
        title = font(54, True)
    draw.text((600, 406), "Mufaddal Battiwala", font=title, fill="#1F1B16", anchor="mm")
    draw.rounded_rectangle((410, 483, 790, 495), radius=5, fill="#F7E38A")
    draw.text((600, 470), "Full-stack developer", font=font(36), fill="#1F1B16", anchor="mm")
    draw.text((600, 530), "Java  /  Spring Boot  /  MongoDB", font=font(24), fill="#5E564B", anchor="mm")
    image.save(ASSETS / "portfolio-paper.jpg", quality=86, optimize=True, progressive=False)


if __name__ == "__main__":
    make_icons()
    make_share_preview()
