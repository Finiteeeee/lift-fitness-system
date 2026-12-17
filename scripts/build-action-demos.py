"""Build the selected, attributed static exercise PNGs (Python + Pillow).

Only the frontend visual manifest is generated; catalogue IDs/SQL are untouched.
Run from the repository root. Downloads are cached in ignored .backups/.
"""
import concurrent.futures
import io
import json
import urllib.request
from pathlib import Path
from PIL import Image, ImageOps

PIN = 'aac599224bb9780305239607ef98540b7e0ce389'
BASE = f'https://raw.githubusercontent.com/bryllim/workout-guide/{PIN}/packages/workout-guide/'
SLUGS = '''bench-press incline-dumbbell-press dumbbell-fly squat deadlift pull-up lat-pulldown seated-row lateral-raise ez-bar-curl rope-tricep-pushdown plank push-up incline-bench-press machine-chest-press pec-deck cable-fly barbell-row one-arm-dumbbell-row straight-arm-pulldown UNDERHAND chest-supported-row goblet-squat walking-lunge bulgarian-split-squat romanian-deadlift leg-press leg-extension seated-leg-curl standing-dumbbell-press seated-dumbbell-press overhead-press bent-over-rear-delt-raise face-pull front-raise bicep-curl hammer-curl incline-dumbbell-curl preacher-curl dumbbell-overhead-tricep-extension overhead-tricep-extension crunch lying-leg-raise hanging-leg-raise dead-bug bird-dog side-plank mountain-climber'''.split()
# Specific anatomical names, in the same frozen catalogue order (primary first).
MUSCLES = '''胸大肌、肱三头肌、三角肌前束|胸大肌锁骨部、肱三头肌、三角肌前束|胸大肌、三角肌前束|股四头肌、臀大肌、内收大肌|臀大肌、腘绳肌、竖脊肌|背阔肌、肱二头肌、斜方肌下束|背阔肌、大圆肌、肱二头肌|背阔肌、菱形肌、斜方肌中束|三角肌中束、冈上肌|肱二头肌、肱肌|肱三头肌|腹直肌、腹横肌|胸大肌、肱三头肌、三角肌前束|胸大肌锁骨部、肱三头肌、三角肌前束|胸大肌、肱三头肌|胸大肌、三角肌前束|胸大肌、三角肌前束|背阔肌、菱形肌、斜方肌中束|背阔肌、大圆肌、菱形肌|背阔肌、大圆肌|背阔肌、肱二头肌、大圆肌|菱形肌、斜方肌中束、背阔肌|股四头肌、臀大肌|股四头肌、臀大肌、腘绳肌|股四头肌、臀大肌|腘绳肌、臀大肌、竖脊肌|股四头肌、臀大肌|股四头肌|腘绳肌|三角肌前束、三角肌中束、肱三头肌|三角肌前束、三角肌中束、肱三头肌|三角肌前束、三角肌中束、肱三头肌|三角肌后束、菱形肌|三角肌后束、斜方肌中束、冈下肌|三角肌前束|肱二头肌、肱肌|肱肌、肱桡肌、肱二头肌|肱二头肌、肱肌|肱二头肌、肱肌|肱三头肌长头|肱三头肌长头|腹直肌|髂腰肌、腹直肌|髂腰肌、腹直肌|腹横肌、腹直肌|竖脊肌、多裂肌、臀大肌|腹外斜肌、腹内斜肌、臀中肌|腹直肌、腹横肌、髂腰肌'''.split('|')
CACHE = Path('.backups/demo-research/downloads')
OUT = Path('src/static/action-images/movements')
CACHE.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

def download(url):
    path = CACHE / url.replace('https://raw.githubusercontent.com/', '').replace('/', '_')
    if not path.exists():
        with urllib.request.urlopen(url, timeout=45) as response:
            path.write_bytes(response.read())
    return path.read_bytes()

catalog = json.loads(Path('src/main/resources/catalog/actions.json').read_text(encoding='utf-8'))
source = json.loads(download(BASE + 'manifest.json'))
by_slug = {a['slug']: a for a in source}
assert len(catalog) == len(SLUGS) == len(MUSCLES) == 48

def build(item):
    a, slug, muscles = item
    frames, credits = [], []
    for n, pose in enumerate((3 if a['key'] in ('barbell-squat', 'deadlift', 'barbell-row') else 1,)):
        if slug == 'UNDERHAND':
            # Exact supinated-grip pulldown, not a close-grip/V-handle substitute.
            state = ('relaxation', 'tension')[n]
            url = f'https://raw.githubusercontent.com/everkinetic/data/main/dist/png/0095-{state}.png'
            author = 'Everkinetic'
        else:
            url = BASE + f'assets/{slug}/frame-{pose}.png'
            author = 'Bryl Lim / Everkinetic' if by_slug[slug]['frames'][0]['attribution'].get('source') else 'Bryl Lim'
        image = Image.open(io.BytesIO(download(url))).convert('RGBA')
        if slug == 'UNDERHAND':
            # Black-on-white original -> pale linework, preserving the silhouette.
            alpha = ImageOps.invert(image.convert('RGB').convert('L'))
            image = Image.new('RGBA', image.size, '#e5e9e4')
            image.putalpha(alpha)
        # Centre the actual body/equipment outline, not the source canvas margins.
        bounds = image.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
        if bounds:
            image = image.crop(bounds)
        image.thumbnail((216, 216), Image.Resampling.LANCZOS)
        canvas = Image.new('RGB', (256, 256), '#202329')
        canvas.paste(image, ((256-image.width)//2, (256-image.height)//2), image)
        path = OUT / f'{a["key"]}.png'
        canvas.quantize(colors=32).save(path, optimize=True)
        frames.append('/' + str(path.relative_to('src')).replace('\\', '/'))
        credits.append({'file': frames[-1], 'source': url, 'author': author,
                        'license': 'CC BY-SA 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by-sa/4.0/',
                        'changes': 'Transparent margins cropped, silhouette centred with balanced padding, scaled, composited on charcoal, palette reduced; Everkinetic originals recolored.'})
    return a['key'], {'frames': frames, 'muscles': muscles, 'legacyId': a['legacyId']}, credits

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    results = list(pool.map(build, zip(catalog, SLUGS, MUSCLES)))
Path('src/data').mkdir(exist_ok=True)
Path('src/data/action-visuals.json').write_text(json.dumps({k:v for k,v,_ in results}, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
Path('assets/action-sources/movements.json').write_text(json.dumps([c for _,_,cs in results for c in cs], ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print('Built 48 static exercise demonstrations:', sum(p.stat().st_size for p in OUT.glob('*.png')), 'bytes')
