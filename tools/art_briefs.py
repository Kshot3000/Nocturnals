"""Write the paste-ready illustration brief for every later-wave sheet.

    python3 tools/art_briefs.py

Reads data/<wave>.json and the per-card subjects in art-source/briefs/<wave>.json
and writes art-source/briefs/<wave>.md, one prompt per 3x4 sheet, in the same
form as Sol's Moonless and Awakening briefs.
"""
from art_sheets import ROOT, WAVES, PALETTE, COLUMNS, SIZE, TILE, sheets, subjects

HEADER = ('Original Nocturnals gothic trading card art atlas. Portrait aspect 3:4. '
          'Exactly 3 columns and 4 rows of twelve distinct SQUARE paintings touching edge to edge without margins. '
          'Perfect aligned grid, sharp straight boundaries. No text or typography, no card frame, no gutters, no symbols, no UI. '
          'Spectacular detailed dark fantasy oil paintings with visible brushwork, eerie chiaroscuro, bold cinematic rim lighting, '
          'strong silhouettes and dramatic centered focal subjects readable at thumbnail scale. No element crosses a tile edge. '
          'Twelve different paintings in this order:')
ROW_NAMES = ['Top row', 'Second row', 'Third row', 'Bottom row']
POS = ['left', 'center', 'right']


def brief(group, subject):
    rows = []
    for r in range(0, len(group), COLUMNS):
        row = group[r:r + COLUMNS]
        palette = PALETTE[row[0]['domain']]
        tiles = '; '.join(f'{POS[i]} {subject[c["id"]]}' for i, c in enumerate(row))
        rows.append(f'{ROW_NAMES[r // COLUMNS]}, {palette}: {tiles}.')
    return ' '.join([HEADER, *rows, 'No lettering or legible writing. Exact three columns four rows edge-to-edge.'])


def main():
    for prefix, (slug, label) in WAVES.items():
        subject = subjects(slug)
        out = [f'# {label} illustration briefs', '',
               f'Paste each prompt into the image tool to paint one sheet. Save the result as '
               f'`art-source/masters/<sheet>.png` and run `python3 tools/ingest_art.py <sheet>`; '
               f'the cards light up in game automatically. Each sheet is {SIZE[0]} x {SIZE[1]} '
               f'({TILE}-pixel squares), read left to right from the top. Per-card subjects live in '
               f'[{slug}.json]({slug}.json); edit them there and rerun `python3 tools/art_briefs.py`.', '']
        for name, group in sheets(slug):
            out += [f'## {name} ({group[0]["id"]}–{group[-1]["id"]})', '',
                    '| | Left | Center | Right |', '| --- | --- | --- | --- |']
            for r in range(0, len(group), COLUMNS):
                row = group[r:r + COLUMNS]
                out.append(f'| {row[0]["domain"]} | ' + ' | '.join(f'{c["id"]} {c["name"]}' for c in row) + ' |')
            out += ['', '```text', brief(group, subject), '```', '']
        (ROOT / 'art-source' / 'briefs' / f'{slug}.md').write_text('\n'.join(out))
        print(slug, 'briefs written')


if __name__ == '__main__':
    main()
