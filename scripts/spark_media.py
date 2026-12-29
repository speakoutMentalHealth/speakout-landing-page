"""Run from repository root with Pillow. Use --export /new/path for Pages."""
import argparse
import hashlib
from pathlib import Path
from PIL import Image

NAMES = 'hero-africa school-club teen-learning community student-resources radio-interview'.split()
parser = argparse.ArgumentParser()
parser.add_argument('--export', type=Path)
dest = parser.parse_args().export
if dest:
    dest.mkdir(exist_ok=False)
    (dest / '404.html').write_text('Missing image')
    (dest / '_headers').write_text('/images/mobile/*\n  Cache-Control: public, max-age=604800\n  X-Content-Type-Options: nosniff\n')
root = (dest or Path('.')) / 'images/mobile'
root.mkdir(parents=True, exist_ok=True)
for name in NAMES:
    source = Path('images') / (name + '.webp')
    target = root / source.name
    if dest:
        # Only export reviewed derivatives, never copy the site or private documents.
        data = (Path('images/mobile') / source.name).read_bytes()
        target.write_bytes(data)
    else:
        with Image.open(source) as im:
            im.thumbnail((768, 512), Image.Resampling.LANCZOS)
            im.convert('RGB').save(target, 'WEBP', quality=78, method=6)
    with Image.open(target) as im:
        im.load()
        if im.format != 'WEBP' or im.size != (768, 512) or im.n_frames != 1:
            raise ValueError(target)
    if target.stat().st_size >= source.stat().st_size:
        raise ValueError('No saving for ' + name)
    print(hashlib.sha256(target.read_bytes()).hexdigest(), target)
