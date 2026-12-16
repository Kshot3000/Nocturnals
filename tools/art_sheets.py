"""Shared layout for the illustrated sheets of the 444 later-wave cards.

Every wave is cut into sheets of twelve cards in card-ID order. A sheet is a
3-column by 4-row atlas of square paintings, 1086 x 1448 pixels (362 px
tiles), the same format as Sol's Moonless and Awakening sheets. Sheet N of a
wave is stored as art-source/masters/<wave>-NN.png and design/<wave>-NN.webp.
Each row of three is a single domain, so the brief gives one palette per row.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WAVES = {  # card-ID prefix -> (wave slug, data file, set label)
    'WH': ('witching-hour', 'The Witching Hour'),
    'LP': ('long-procession', 'The Long Procession'),
    'LF': ('lantern-fair', 'The Lantern Fair'),
    'BD': ('before-dawn', 'Before Dawn'),
}
COLUMNS, ROWS, TILE = 3, 4, 362
PER_SHEET = COLUMNS * ROWS
SIZE = (COLUMNS * TILE, ROWS * TILE)

PALETTE = {
    'Umbral': 'amethyst violet shadows, veiled arches, creeping fog',
    'Bloodmoon': 'scarlet blood moon, black iron and crimson light',
    'Gravebloom': 'emerald moss, pale bone, luminous fungi and pale flowers',
    'Abyssal': 'deep teal ocean and midnight blue, brass and bioluminescence',
    'Stormhowl': 'charged storm skies, electric blue lightning and ember orange',
    'Ironcrypt': 'gunmetal and verdigris brass, amber furnace light, cold crypt haze',
    'Moonless': 'luminous silver-blue moonlight and amber candlelight, deep indigo',
}


def cards(slug):
    return json.loads((ROOT / 'data' / f'{slug}.json').read_text())['cards']


def sheets(slug):
    """Yield (sheet name, [cards]) in order."""
    deck = sorted(cards(slug), key=lambda c: c['id'])
    for start in range(0, len(deck), PER_SHEET):
        yield f'{slug}-{start // PER_SHEET + 1:02d}', deck[start:start + PER_SHEET]


def subjects(slug):
    return json.loads((ROOT / 'art-source' / 'briefs' / f'{slug}.json').read_text())
