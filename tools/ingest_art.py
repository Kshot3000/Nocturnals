"""Turn a painted later-wave sheet into in-game art.

    python3 tools/ingest_art.py witching-hour-01 [more sheets...]

Needs Pillow (pip install Pillow); it is a local art tool, not part of CI.
Expects art-source/masters/<sheet>.png (any 3:4 image; it is resized to
1086 x 1448 if needed). Writes design/<sheet>.webp at quality 88, adds the
sheet to the ILLUSTRATED_SHEETS list in card-art.js and to the offline cache
in sw.js. The cache version is bumped whenever the sheet is new or the WebP
bytes actually change, so a repaint reaches the offline cache instead of
leaving the service worker serving the old painting; rerunning with an
unchanged master changes nothing.
"""
import io
import re
import sys
from PIL import Image
from art_sheets import ROOT, WAVES, SIZE, sheets

SHEET = re.compile(r'^(%s)-(\d{2})$' % '|'.join(slug for slug, _ in WAVES.values()))
ANCHOR = "  './design/twelve-beasts.webp',\n"
VERSION = re.compile(r"(const CACHE='nocturnals-first-night-v)(\d+)'")


def ingest(sheet):
    if not SHEET.match(sheet):
        raise SystemExit(f'Unknown sheet name {sheet!r}; expected e.g. witching-hour-01')
    slug = SHEET.match(sheet).group(1)
    if sheet not in {name for name, _ in sheets(slug)}:
        raise SystemExit(f'{sheet} is not a sheet of {slug}')
    master = ROOT / 'art-source' / 'masters' / f'{sheet}.png'
    if not master.exists():
        raise SystemExit(f'Missing master {master.relative_to(ROOT)}')
    # Check every file this tool edits before writing any of them, so a
    # moved anchor or renamed list fails loudly instead of half-ingesting.
    art = ROOT / 'card-art.js'
    source = art.read_text()
    listed = re.search(r'const ILLUSTRATED_SHEETS=new Set\(\[(.*?)\]\);', source)
    if not listed:
        raise SystemExit('card-art.js has no ILLUSTRATED_SHEETS list to add to')
    sw = ROOT / 'sw.js'
    cache = sw.read_text()
    entry = f"'./design/{sheet}.webp'"
    if not VERSION.search(cache):
        raise SystemExit('sw.js has no nocturnals-first-night cache version to bump')
    if entry not in cache and ANCHOR not in cache:
        raise SystemExit(f'sw.js no longer has the {ANCHOR.strip()} line to add {entry} after')

    image = Image.open(master).convert('RGB')
    w, h = image.size
    if abs(w * 4 - h * 3) > max(w, h) * 0.02:
        raise SystemExit(f'{master.name} is {w}x{h}; a sheet must be 3:4 (3 columns x 4 rows of squares)')
    if image.size != SIZE:
        image = image.resize(SIZE, Image.LANCZOS)
    encoded = io.BytesIO()
    image.save(encoded, 'WEBP', quality=88, method=6)
    webp = ROOT / 'design' / f'{sheet}.webp'
    changed = not webp.exists() or webp.read_bytes() != encoded.getvalue()
    if changed:
        webp.write_bytes(encoded.getvalue())

    names = re.findall(r"'([^']+)'", listed.group(1))
    if sheet not in names:
        names = sorted(names + [sheet])
        source = source.replace(listed.group(0), 'const ILLUSTRATED_SHEETS=new Set([' + ','.join(f"'{n}'" for n in names) + ']);')
        art.write_text(source)

    if entry not in cache:
        cache = cache.replace(ANCHOR, f"{ANCHOR}  {entry},\n", 1)
        changed = True
    if changed:
        cache = VERSION.sub(lambda m: f"{m.group(1)}{int(m.group(2)) + 1}'", cache, count=1)
        sw.write_text(cache)
    print(sheet, 'ingested' if changed else 'unchanged')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    for name in sys.argv[1:]:
        ingest(name)
