"""Precompose a static colour grade and edge falloff for the RC3 route photographs.

Pass the directory of source masters documented in app/assets/stevie/scenes/SOURCES.md.
This is an offline authoring step. Pillow is only needed to regenerate the assets.
"""
from pathlib import Path
import sys
from PIL import Image, ImageEnhance, ImageOps

DESTINATION = Path(__file__).resolve().parents[1] / 'app/assets/stevie/scenes'


def grade(source, name, exposure, tint, saturation):
    with Image.open(source) as raw:
        image = ImageOps.exif_transpose(raw).convert('RGB')
    width = min(2560, image.width, int(image.height * 16 / 9))
    size = (width, round(width * 9 / 16))
    image = ImageOps.fit(image, size, Image.Resampling.LANCZOS, centering=(.5, .45))
    image = ImageEnhance.Color(image).enhance(saturation)
    image = ImageEnhance.Brightness(image).enhance(exposure)
    if tint:
        colour, amount = tint
        image = Image.blend(image, Image.new('RGB', size, colour), amount)

    # A small opacity field is resampled offline. The TV only paints one opaque JPEG.
    mask = Image.new('L', (128, 72))
    mask.putdata([
        round(255 * min(.92, .09 + .48 * (1 - x / 127) ** 1.8 +
                        .5 * (y / 71) ** 2.2 + .22 * (1 - y / 71) ** 4))
        for y in range(72) for x in range(128)
    ])
    matte = Image.new('RGB', size, (12, 12, 15))
    scene = Image.composite(matte, image, mask.resize(size, Image.Resampling.BILINEAR))
    scene.save(DESTINATION / (name + '.jpg'), quality=87, optimize=True, subsampling=2)


def main(source_dir):
    DESTINATION.mkdir(parents=True, exist_ok=True)
    grade(source_dir / 'home.jpg', 'home', 1.03, None, .96)
    for name, exposure in [('cinema', 1.15), ('gallery', .85), ('living', .91),
                           ('lake', 1.11), ('coast', .98), ('curves', 1.13)]:
        grade(source_dir / (name + '.png'), name, exposure, None, .95)
    for name, source, saturation in [('clear', 'clear', .97), ('weather', 'weather', .8),
                                      ('mist', 'weather', .25), ('storm', 'storm', .74)]:
        master = source_dir / (source + '.png')
        grade(master, name, .97, ((81, 92, 105), .22) if name == 'mist' else None, saturation)
        grade(master, name + '-night', .54, ((21, 33, 65), .27), saturation * .7)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
