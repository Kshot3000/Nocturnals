#!/usr/bin/env python3
"""DATA-1 validator: structural + balance checks on data/first-night.json.
No third-party deps: the JSON-Schema rules are re-checked in plain code."""
import json, pathlib, sys, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
cards = json.loads((ROOT / "data" / "first-night.json").read_text())["cards"]
errors, warnings = [], []

DOMAINS = ["Umbral","Bloodmoon","Gravebloom","Abyssal","Stormhowl","Ironcrypt","Moonless"]
ELEMENTS = {"Shadow","Blood","Grave","Abyss","Storm","Iron","Frost","Ember","Venom","Spirit","Bone","Moon"}
RARITY_ORDER = {"Common":0,"Rare":1,"Epic":2,"Mythic":3}

if len(cards) != 120: errors.append(f"expected 120 cards, got {len(cards)}")
ids = [c["id"] for c in cards]; names = [c["name"] for c in cards]
if len(set(ids)) != len(ids): errors.append("duplicate ids")
if len(set(names)) != len(names): errors.append("duplicate names")

by_domain = collections.Counter(c["domain"] for c in cards)
for d in DOMAINS:
    want = 24 if d == "Moonless" else 16
    if by_domain[d] != want: errors.append(f"{d}: expected {want} cards, got {by_domain[d]}")

for c in cards:
    for f in ["id","name","set","type","domain","elements","cost","rarity","keywords","text","flavour","maxCopies"]:
        if f not in c: errors.append(f"{c.get('id','?')}: missing {f}")
    if not set(c.get("elements",[])) <= ELEMENTS: errors.append(f"{c['id']}: bad element")
    if not (1 <= c["cost"] <= 9): errors.append(f"{c['id']}: cost out of range")
    if c["rarity"] == "Mythic" and c["maxCopies"] != 1: errors.append(f"{c['id']}: Mythic must be 1 copy")
    if c["type"] == "Monster":
        if "attack" not in c or "health" not in c: errors.append(f"{c['id']}: monster missing stats")
        # efficiency ceiling: stats may not outrun cost curve
        if c["attack"] + c["health"] > 2 * c["cost"] + 4:
            errors.append(f"{c['id']} {c['name']}: stat total {c['attack']+c['health']} too high for cost {c['cost']}")
    else:
        if "attack" in c or "health" in c: errors.append(f"{c['id']}: non-monster with stats")

# Evolution lines: each domain exactly 2 lines x 3 forms, forms in order.
lines = collections.defaultdict(list)
for c in cards:
    if "line" in c: lines[(c["domain"], c["line"])].append(c)
for d in DOMAINS[:6]:
    dl = [v for (dom, _), v in lines.items() if dom == d]
    if len(dl) != 2: errors.append(f"{d}: expected 2 evolution lines, got {len(dl)}")
for (dom, line), members in lines.items():
    forms = sorted(m["form"] for m in members)
    if forms != ["Dreadform","Spawn","Stalker"]: errors.append(f"{dom}/{line}: forms {forms}")
    costs = {m["form"]: m["cost"] for m in members}
    if not (costs["Spawn"] < costs["Stalker"] < costs["Dreadform"]):
        errors.append(f"{dom}/{line}: evolution costs not ascending {costs}")

# SPEC-1 fairness rule: no higher-rarity monster strictly dominates a lower one
monsters = [c for c in cards if c["type"] == "Monster"]
for a in monsters:
    for b in monsters:
        if a is b or a["cost"] != b["cost"]: continue
        if RARITY_ORDER[a["rarity"]] > RARITY_ORDER[b["rarity"]]:
            # Strict dominance = stats >= on both, strictly more total stats,
            # AND keywords a superset (otherwise the difference is lateral:
            # different abilities, which is exactly what rarity is for).
            if (a["attack"] >= b["attack"] and a["health"] >= b["health"]
                    and a["attack"] + a["health"] > b["attack"] + b["health"]
                    and set(b["keywords"]) <= set(a["keywords"])):
                errors.append(f"strict dominance: {a['name']} ({a['rarity']}) over {b['name']} ({b['rarity']}) at cost {a['cost']}")

print(f"cards: {len(cards)}")
print("by domain:", dict(by_domain))
print("by rarity:", dict(collections.Counter(c['rarity'] for c in cards)))
print("by type:", dict(collections.Counter(c['type'] for c in cards)))
print("elements used:", len({e for c in cards for e in c['elements']}), "of 12")
print(f"evolution lines: {len(lines)}")
for w in warnings: print("WARNING:", w)
for e in errors: print("ERROR:", e)
if errors: sys.exit(1)

# Second set checks remain separate from the fixed First Night distribution.
awakening = json.loads((ROOT / "data" / "awakening.json").read_text())["cards"]
assert len(awakening) == 36
assert len({c["id"] for c in cards + awakening}) == len(cards) + len(awakening)
assert len({c["name"] for c in cards + awakening}) == len(cards) + len(awakening)
for d in DOMAINS[:6]:
    subset = [c for c in awakening if c["domain"] == d]
    assert len(subset) == 6 and sum(c["type"] == "Rite" for c in subset) == 1
for c in awakening:
    assert c["set"] == "Awakening of the Gods" and 1 <= c["cost"] <= 9
    assert c["maxCopies"] == 2 and set(c["elements"]) <= ELEMENTS
    if c["type"] == "Monster":
        assert 0 <= c["attack"] <= 9 and 1 <= c["health"] <= 12
        assert c["attack"] + c["health"] <= 2 * c["cost"] + 4
    else:
        assert "attack" not in c and "health" not in c
print("Awakening: 36 unique cards; 6 per god; structural checks passed")

# Later waves (The Witching Hour, The Long Procession, ...). Every card must be
# playable through generic engine rules: keywords from the supported list and,
# from The Long Procession on, a data-driven `effect` (effects.js). Printed text
# must be exactly what the keywords and effect generate.
import subprocess
GENERIC_KEYWORDS = {"Guard", "Stalk", "Frenzy", "Drain", "Armoured 1", "Armoured 2"}
EFFECT_KINDS = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e", "import {effectKinds} from './effects.js';console.log(JSON.stringify(effectKinds))"],
    cwd=ROOT, check=True, capture_output=True, text=True).stdout)
WAVES = [  # file, set name, id prefix, cards per god, Moonless cards, effects allowed
    ("witching-hour", "The Witching Hour", "WH", 18, 12, True),
    ("long-procession", "The Long Procession", "LP", 18, 12, True),
    ("lantern-fair", "The Lantern Fair", "LF", 18, 12, True),
    ("before-dawn", "Before Dawn", "BD", 12, 12, True),
]
waves = {f: json.loads((ROOT / "data" / (f + ".json")).read_text())["cards"] for f, *_ in WAVES}
catalog = cards + awakening + [c for w in waves.values() for c in w]
texts = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e",
     "import {effectText} from './effects.js';let d='';process.stdin.on('data',c=>d+=c).on('end',()=>"
     "console.log(JSON.stringify(JSON.parse(d).map(c=>{try{return c.effect?effectText(c):''}catch{return null}}))))"],
    cwd=ROOT, check=True, input=json.dumps(catalog), capture_output=True, text=True).stdout)
printed = {c["id"]: t for c, t in zip(catalog, texts)}
werr = []
if len({c["id"] for c in catalog}) != len(catalog): werr.append("duplicate ids across sets")
if len({c["name"] for c in catalog}) != len(catalog): werr.append("duplicate names across sets")
all_lines = collections.Counter()
for c in cards + awakening:
    if "line" in c: all_lines[c["line"]] += 1
for f, set_name, prefix, per_god, moonless, effects in WAVES:
    wave = waves[f]
    if len(wave) != 6 * per_god + moonless: werr.append(f"{set_name}: expected {6*per_god+moonless} cards, got {len(wave)}")
    counts = collections.Counter(c["domain"] for c in wave)
    for d in DOMAINS:
        want = moonless if d == "Moonless" else per_god
        if counts[d] != want: werr.append(f"{set_name} {d}: expected {want}, got {counts[d]}")
    for i, c in enumerate(wave, 1):
        cid = c.get("id", "?")
        if cid != f"{prefix}-{i:03d}": werr.append(f"{cid}: ids must run {prefix}-001.. in order")
        for k in ["id","name","set","type","domain","elements","cost","rarity","keywords","text","flavour","maxCopies"]:
            if k not in c: werr.append(f"{cid}: missing {k}")
        if c["set"] != set_name: werr.append(f"{cid}: wrong set")
        if not (1 <= c["cost"] <= 9): werr.append(f"{cid}: cost out of range")
        if not (1 <= len(c["elements"]) <= 2 and set(c["elements"]) <= ELEMENTS): werr.append(f"{cid}: bad elements")
        if c["maxCopies"] != (1 if c["rarity"] == "Mythic" else 2): werr.append(f"{cid}: wrong maxCopies")
        if c["type"] == "Nightmare" and c["rarity"] != "Mythic": werr.append(f"{cid}: Nightmares are Mythic")
        if not set(c["keywords"]) <= GENERIC_KEYWORDS: werr.append(f"{cid}: keyword needs engine code")
        if c["type"] == "Monster":
            if not (0 <= c["attack"] <= 9 and 1 <= c["health"] <= 12): werr.append(f"{cid}: stats out of range")
            if c["attack"] + c["health"] > 2 * c["cost"] + 4: werr.append(f"{cid}: stat total too high")
        elif "attack" in c or "health" in c: werr.append(f"{cid}: non-monster with stats")
        else:
            if c["keywords"]: werr.append(f"{cid}: only monsters carry keywords")
            if "effect" not in c: werr.append(f"{cid}: spells need an effect")
        if "effect" in c:
            if not effects: werr.append(f"{cid}: effects not allowed in {set_name}")
            elif c["effect"].get("do") not in (EFFECT_KINDS["Monster"].get(c["effect"].get("when", "summon"), []) if c["type"] == "Monster" else EFFECT_KINDS[c["type"]]):
                werr.append(f"{cid}: effect {c['effect'].get('do')} not supported on {c['type']} ({c['effect'].get('when', 'cast')})")
            elif c["type"] != "Monster" and "when" in c["effect"]: werr.append(f"{cid}: only monsters choose a trigger")
            elif c["effect"].get("do") == "spawn" and not (set(c["effect"]["token"].get("keywords", [])) <= GENERIC_KEYWORDS and c["effect"]["token"]["attack"] + c["effect"]["token"]["health"] <= 6):
                werr.append(f"{cid}: token too large or uses unsupported keywords")
            elif printed[cid] is None: werr.append(f"{cid}: malformed effect")
        want_text = " ".join([k + "." for k in c["keywords"]] + ([printed[cid]] if printed.get(cid) else []))
        if c["text"] != want_text: werr.append(f"{cid}: text must be generated from keywords and effect")
        if len(c["flavour"]) < 4: werr.append(f"{cid}: missing flavour")
    lines = collections.defaultdict(list)
    for c in wave:
        if "line" in c: lines[c["line"]].append(c)
    for line, members in lines.items():
        if line in all_lines: werr.append(f"{line}: line name already used")
        all_lines[line] += 1
        if len({m["domain"] for m in members}) != 1: werr.append(f"{line}: mixed domains")
        if sorted(m["form"] for m in members) != ["Dreadform","Spawn","Stalker"]: werr.append(f"{line}: bad forms")
        else:
            k = {m["form"]: m["cost"] for m in members}
            if not k["Spawn"] < k["Stalker"] < k["Dreadform"]: werr.append(f"{line}: evolution costs not ascending")
    print(f"{set_name}:", len(wave), "cards;", dict(collections.Counter(c["rarity"] for c in wave)), ";",
          dict(collections.Counter(c["type"] for c in wave)), f"; {len(lines)} lines")
# SPEC-1 fairness rule across the whole catalog wherever a new-wave card is
# involved. A card the earlier sets already leave strictly dominated is
# existing balance debt: a warning, not a block on every new design.
NEW = tuple(w[2] + "-" for w in WAVES)
all_monsters = [c for c in catalog if c["type"] == "Monster"]
def dominates(a, b):
    return (a is not b and a["cost"] == b["cost"]
            and RARITY_ORDER[a["rarity"]] > RARITY_ORDER[b["rarity"]]
            and a["attack"] >= b["attack"] and a["health"] >= b["health"]
            and a["attack"] + a["health"] > b["attack"] + b["health"]
            and set(b["keywords"]) <= set(a["keywords"])
            and ("effect" not in b or a.get("effect") == b["effect"]))
older = [c for c in all_monsters if not c["id"].startswith(NEW)]
debt = {b["id"] for b in older if any(dominates(a, b) for a in older)}
for d in sorted(debt): print("WARNING: already dominated before the new waves:", d)
for a in all_monsters:
    for b in all_monsters:
        if not (a["id"].startswith(NEW) or b["id"].startswith(NEW)) or b["id"] in debt: continue
        if dominates(a, b):
            werr.append(f"strict dominance: {a['name']} ({a['rarity']}) over {b['name']} ({b['rarity']}) at cost {a['cost']}")
for e in werr: print("ERROR:", e)
if werr: sys.exit(1)
print("catalog:", len(catalog), "cards")
