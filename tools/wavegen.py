"""Shared builder for card waves that use generic keywords and data-driven
effects (effects.js). Each tools/generate_<wave>.py holds the design table and
calls write(); rules text is generated here so it always matches the engine."""
import json, pathlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent

def E(kind, n=None, **rest):
    f = {"do": kind}
    if n is not None: f["amount"] = n
    f.update(rest)
    return f

def effect_texts(cards):
    """Ask effects.js for the printed text so the generator and engine agree."""
    script = ("import {effectText} from './effects.js';"
              "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>"
              "console.log(JSON.stringify(JSON.parse(d).map(c=>c.effect?effectText(c):''))));")
    out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True,
                         input=json.dumps(cards), capture_output=True, text=True).stdout
    return json.loads(out)

# Named monster abilities (effects.js triggers). A(name, when, kind, n, ...)
# builds the effect; T(...) describes a token for `spawn`.
def A(name, when, kind, n=None, **rest):
    return E(kind, n, when=when, name=name, **rest)

def T(name, attack, health, *keywords):
    return {"name": name, "attack": attack, "health": health, **({"keywords": list(keywords)} if keywords else {})}

def price(cost, effect):
    """Stat points an ability costs. Cheap monsters get small abilities free;
    repeating start-of-turn pressure, card draw and big tokens cost extra."""
    points = 1 if cost >= 3 else 0
    if effect.get("when") == "dawn" and effect["do"] in ("ping", "shock", "spawn", "drain", "draw"): points += 1
    if effect["do"] == "draw": points += 1
    if effect["do"] == "spawn" and effect["token"]["attack"] + effect["token"]["health"] >= 4: points += 1
    return points

def pay(card, points):
    for _ in range(points):
        if card["attack"] > card["health"] and card["attack"] > 1: card["attack"] -= 1
        elif card["health"] > 1: card["health"] -= 1
        elif card["attack"] > 0: card["attack"] -= 1

def build(CARDS, SET, PREFIX, ABILITIES=None):
    abilities = dict(ABILITIES or {})
    cards, n = [], 0
    for domain, rows in CARDS.items():
        for row in rows:
            n += 1
            if row[0] == "M":
                _, name, elements, cost, atk, hp, rarity, kw, flavour, *rest = row
                effect = rest[0] if rest else None
                keywords = [k.strip() for k in kw.split(",") if k.strip()]
                card = {"id": f"{PREFIX}-{n:03d}", "name": name, "set": SET, "type": "Monster",
                        "domain": domain, "elements": elements.split("/"), "cost": cost,
                        "rarity": rarity, "keywords": keywords, "text": "", "flavour": flavour,
                        "maxCopies": 1 if rarity == "Mythic" else 2, "attack": atk, "health": hp}
                if effect: card["effect"] = effect
                if len(rest) == 3: card["line"], card["form"] = rest[1], rest[2]
            else:
                kind, name, elements, cost, rarity, effect, flavour = row
                card = {"id": f"{PREFIX}-{n:03d}", "name": name, "set": SET, "type": kind,
                        "domain": domain, "elements": elements.split("/"), "cost": cost,
                        "rarity": rarity, "keywords": [], "text": "", "flavour": flavour,
                        "maxCopies": 1 if rarity == "Mythic" else 2, "effect": effect}
            if card["type"] == "Monster" and card["name"] in abilities:
                assert "effect" not in card, card["name"] + " already has an effect"
                card["effect"] = abilities.pop(card["name"])
                pay(card, price(card["cost"], card["effect"]))
            cards.append(card)
    assert not abilities, f"abilities for unknown cards: {list(abilities)}"
    for card, text in zip(cards, effect_texts(cards)):
        card["text"] = " ".join([k + "." for k in card["keywords"]] + ([text] if text else []))
    return cards


def write(CARDS, SET, PREFIX, filename, ABILITIES=None):
    cards = build(CARDS, SET, PREFIX, ABILITIES)
    out = ROOT / "data" / filename
    out.write_text(json.dumps({"set": SET, "version": "0.1", "cards": cards}, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {len(cards)} cards to {out.relative_to(ROOT)}")
