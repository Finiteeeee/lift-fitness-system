"""Verify real visible outlines, including equipment, are centred without clipping.
Run: python tests/action-image-layout.py (Pillow development dependency).
"""
from pathlib import Path
from PIL import Image, ImageChops

images = list(Path('src/static/action-images/movements').glob('*.png'))
assert len(images) == 48
for path in images:
    image = Image.open(path).convert('RGB')
    difference = ImageChops.difference(image, Image.new('RGB', image.size, '#202329'))
    bounds = difference.convert('L').point(lambda value: 255 if value > 36 else 0).getbbox()
    assert bounds, f'{path.name}: empty illustration'
    left, top, right, bottom = bounds
    assert abs((left + right) / 2 - 128) <= 3, f'{path.name}: off-centre horizontally'
    assert abs((top + bottom) / 2 - 128) <= 3, f'{path.name}: off-centre vertically'
    assert min(left, top, 256-right, 256-bottom) >= 18, f'{path.name}: insufficient breathing room'
    assert 210 <= max(right-left, bottom-top) <= 218, f'{path.name}: inconsistent scale'
print('48 exercise silhouettes: centred, consistent scale, no clipped equipment.')
