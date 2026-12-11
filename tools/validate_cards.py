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
assert len(awakening) == 24
assert len({c["id"] for c in cards + awakening}) == len(cards) + len(awakening)
assert len({c["name"] for c in cards + awakening}) == len(cards) + len(awakening)
for d in DOMAINS[:6]:
    subset = [c for c in awakening if c["domain"] == d]
    assert len(subset) == 4 and sum(c["type"] == "Rite" for c in subset) == 1
for c in awakening:
    assert c["set"] == "Awakening of the Gods" and 1 <= c["cost"] <= 9
    assert c["maxCopies"] == 2 and set(c["elements"]) <= ELEMENTS
    if c["type"] == "Monster":
        assert 0 <= c["attack"] <= 9 and 1 <= c["health"] <= 12
        assert c["attack"] + c["health"] <= 2 * c["cost"] + 4
    else:
        assert "attack" not in c and "health" not in c
print("Awakening: 24 unique cards; 4 per god; structural checks passed")
