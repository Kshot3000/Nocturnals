"""Turn a painted later-wave sheet into in-game art.

    python3 tools/ingest_art.py witching-hour-01 [more sheets...]

Expects art-source/masters/<sheet>.png (any 3:4 image; it is resized to
1086 x 1448 if needed). Writes design/<sheet>.webp at quality 88, adds the
sheet to the ILLUSTRATED_SHEETS list in card-art.js and to the offline cache
in sw.js (bumping its version). Rerunning for a sheet already listed just
refreshes the WebP.
"""
import re
import sys
from PIL import Image
from art_sheets import ROOT, WAVES, SIZE, sheets

SHEET = re.compile(r'^(%s)-(\d{2})$' % '|'.join(slug for slug, _ in WAVES.values()))


def ingest(sheet):
    if not SHEET.match(sheet):
        raise SystemExit(f'Unknown sheet name {sheet!r}; expected e.g. witching-hour-01')
    slug = SHEET.match(sheet).group(1)
    if sheet not in {name for name, _ in sheets(slug)}:
        raise SystemExit(f'{sheet} is past the last sheet of {slug}')
    master = ROOT / 'art-source' / 'masters' / f'{sheet}.png'
    if not master.exists():
        raise SystemExit(f'Missing master {master.relative_to(ROOT)}')
    image = Image.open(master).convert('RGB')
    w, h = image.size
    if abs(w * 4 - h * 3) > max(w, h) * 0.02:
        raise SystemExit(f'{master.name} is {w}x{h}; a sheet must be 3:4 (3 columns x 4 rows of squares)')
    if image.size != SIZE:
        image = image.resize(SIZE, Image.LANCZOS)
    image.save(ROOT / 'design' / f'{sheet}.webp', 'WEBP', quality=88, method=6)

    art = ROOT / 'card-art.js'
    source = art.read_text()
    listed = re.search(r'const ILLUSTRATED_SHEETS=new Set\(\[(.*?)\]\);', source)
    names = re.findall(r"'([^']+)'", listed.group(1))
    if sheet not in names:
        names = sorted(names + [sheet])
        source = source.replace(listed.group(0), 'const ILLUSTRATED_SHEETS=new Set([' + ','.join(f"'{n}'" for n in names) + ']);')
        art.write_text(source)

    sw = ROOT / 'sw.js'
    cache = sw.read_text()
    entry = f"'./design/{sheet}.webp'"
    if entry not in cache:
        cache = cache.replace("  './design/twelve-beasts.webp',\n", f"  './design/twelve-beasts.webp',\n  {entry},\n", 1)
        cache = re.sub(r"(const CACHE='nocturnals-first-night-v)(\d+)'", lambda m: f"{m.group(1)}{int(m.group(2)) + 1}'", cache, count=1)
        sw.write_text(cache)
    print(sheet, 'ingested')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    for name in sys.argv[1:]:
        ingest(name)
