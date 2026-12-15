#!/usr/bin/env python3
"""Set 4 generator: emits data/long-procession.json from the card list below.

"The Long Procession" is the fourth wave toward the 600-card target and the
first to use data-driven effects (effects.js). Monsters may carry a summon
effect, Relics an upkeep effect, and Rites and Nightmares a cast effect. Rules
text is generated from keywords and effect (via node and effects.js's
effectText), so printed rules can never drift from what the engine does.

Art is a separate pipeline step; see docs/LONG-PROCESSION.md.
Run tools/validate_cards.py after regenerating."""
import json, pathlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "long-procession.json"
SET = "The Long Procession"
PREFIX = "LP"

def E(kind, n=None, **rest):
    f = {"do": kind}
    if n is not None: f["amount"] = n
    f.update(rest)
    return f

# Monster: ("M", name, elements, cost, atk, hp, rarity, keywords, flavour, effect|None[, line, form])
# Spell:   (type, name, elements, cost, rarity, effect, flavour)  type is Rite, Relic or Nightmare
CARDS = {
"Umbral": [
 ("M","Lanternless Page","Shadow",1,1,1,"Common","Stalk","He carries the procession's train and never once looks up.",None,"Train Line","Spawn"),
 ("M","Veilbearer","Shadow",3,3,2,"Rare","Stalk","The veil she carries has a face pressed against it from the inside.",None,"Train Line","Stalker"),
 ("M","The Mourner Without a Face","Shadow/Spirit",6,5,6,"Epic","Stalk","Everyone at the funeral remembers her. Nobody invited her.",None,"Train Line","Dreadform"),
 ("M","Tallow Mouse","Spirit",1,1,2,"Common","","It eats the candle stubs left at the roadside shrines.",None),
 ("M","Procession Shade","Shadow",2,2,2,"Common","Stalk","It walks at the back, where nobody counts.",None),
 ("M","Black-Veil Heron","Shadow",3,4,3,"Common","","It stands in the ditch and watches the coffins pass.",None),
 ("M","Ash-Rosary Wraith","Spirit",4,3,4,"Rare","Guard","Each bead is a name. It has run out of string.",None),
 ("M","Dusk Cantor","Moon",5,5,5,"Common","","He leads the hymn in a key the living cannot reach.",None),
 ("M","Rumour Moth","Spirit",2,1,2,"Common","","It flutters from ear to ear along the line of mourners.",E("draw",1)),
 ("M","Graveside Whisperer","Shadow",3,2,2,"Rare","Stalk","She tells you what the dead were too polite to say.",E("ping",1)),
 ("M","Keeper of Closed Eyes","Spirit",4,3,3,"Rare","","It closes the eyes of the dead. Then it opens yours.",E("draw",1)),
 ("M","The Last Witness","Shadow/Moon",7,5,6,"Mythic","Stalk","It saw everything. It is saving it for the right moment.",E("draw",2)),
 ("Rite","Hood Up","Shadow",1,"Common",E("stalk"),"Lower your eyes. Keep walking."),
 ("Rite","Read the Eulogy","Spirit",2,"Common",E("draw",2,selfDamage=2),"Every kind word costs a little."),
 ("Rite","Lost in the Crowd","Shadow",2,"Rare",E("bounce",maxCost=3),"One moment it was there. Then the procession moved on."),
 ("Rite","Snuff the Candle","Shadow",3,"Rare",E("destroy",maxCost=2),"Pinch the wick. Do not look at what was standing in the light."),
 ("Relic","The Unread Will","Spirit",4,"Epic",E("draw",1),"Every night another page is legible."),
 ("Nightmare","Everyone Knows","Shadow",5,"Mythic",E("draw",3),"The secret spreads down the line faster than the coffin."),
],
"Bloodmoon": [
 ("M","Wake Leech","Blood",1,1,2,"Common","Drain","It attends every wake. It is never offered a drink.",None,"Wake Line","Spawn"),
 ("M","Graveside Gorger","Blood",3,2,4,"Rare","Drain","It weeps at funerals, between courses.",None,"Wake Line","Stalker"),
 ("M","The Feast After","Blood",7,6,7,"Mythic","Drain, Frenzy","When the mourners go home, it sets the table.",None,"Wake Line","Dreadform"),
 ("M","Pallbearer Hound","Blood",2,3,2,"Common","","It carries the coffin by one handle, in its teeth.",None),
 ("M","Red Veil Bride","Blood",3,3,3,"Common","Frenzy","She is walking down the wrong aisle very quickly.",None),
 ("M","Thornwreath Boar","Venom",4,5,3,"Common","","Someone hung a funeral wreath on its tusks. It kept it.",None),
 ("M","Bloodbell Ringer","Blood",5,5,4,"Rare","Frenzy","He rings the bell with his forehead.",None),
 ("M","Crimson Abbess","Blood",6,5,6,"Rare","Drain","Her convent takes a tithe in the old currency.",None),
 ("M","Lancet Bat","Blood",2,2,1,"Common","Frenzy","It opens a vein on the way past and does not stop.",E("shock",1)),
 ("M","Hungry Mourner","Blood",3,3,2,"Common","","She brought a casserole. She is eating it herself.",E("heal",2)),
 ("M","Vein-Reader","Venom",4,3,3,"Rare","","It reads your future in the shape of your bruises.",E("ping",2)),
 ("M","Sister of the Open Wound","Blood",5,4,4,"Epic","Drain","Her blessing is a cut that never quite closes.",E("shock",2)),
 ("Rite","Bite the Lip","Blood",1,"Common",E("buff",attack=3),"Taste it. Remember why you are here."),
 ("Rite","Toast to the Dead","Blood",2,"Common",E("drain",2),"Drink deep. They would have wanted you to."),
 ("Rite","Bleed the Procession","Venom",3,"Rare",E("damage",3),"Every mourner leaves a little behind on the road."),
 ("Rite","Red Hymn","Blood",2,"Rare",E("rally",attack=1),"Everyone knows the words. Everyone sings them louder."),
 ("Relic","Leaking Chalice","Blood",2,"Rare",E("shock",1),"It is never empty, and it is never yours."),
 ("Nightmare","The Long Red Night","Blood/Moon",6,"Mythic",E("drain",5),"The moon bleeds onto the road, and the road drinks."),
],
"Gravebloom": [
 ("M","Wreathling","Grave",1,0,3,"Common","Guard","It was a funeral wreath until somebody watered it.",None,"Wreath Line","Spawn"),
 ("M","Garland Golem","Grave",4,2,6,"Rare","Guard","It is woven from every flower ever laid on a grave.",None,"Wreath Line","Stalker"),
 ("M","The Evergreen Widow","Grave/Spirit",7,5,9,"Mythic","Guard, Drain","She never stops mourning. She never stops growing.",None,"Wreath Line","Dreadform"),
 ("M","Shovel Toad","Grave",2,2,3,"Common","","It digs graves for fun and fills them for company.",None),
 ("M","Coffin Moss","Grave",3,1,6,"Common","Guard","It grows thickest on the coffins that are opened most.",None),
 ("M","Mulberry Ghoul","Grave",4,4,5,"Common","","It eats only fruit that falls on graves.",None),
 ("M","Barrowback Ox","Bone",5,4,7,"Common","","It pulls the hearse without a driver.",None),
 ("M","Lychgate Ent","Grave",6,4,8,"Rare","Guard","It is the gate. It decides who comes in.",None),
 ("M","Seedpod Sprite","Grave",1,1,1,"Common","","It plants itself on the fresh mound and waits for spring.",E("heal",2)),
 ("M","Gravedigger's Daughter","Bone",3,2,3,"Rare","","She learned the trade young. She has never been afraid.",E("mend",1)),
 ("M","Compost Prior","Grave",4,3,4,"Rare","","He blesses the soil, and the soil blesses him back.",E("heal",3)),
 ("M","Sister Bloom","Grave/Spirit",5,3,6,"Epic","Guard","Where she kneels, the grass grows back greener.",E("mend",2)),
 ("Rite","Tend the Plot","Grave",1,"Common",E("mend",4),"A little water, a little patience, a little blood."),
 ("Rite","Flowers for the Living","Spirit",1,"Common",E("heal",3),"Someone should have brought them sooner."),
 ("Rite","What the Earth Returns","Grave",2,"Rare",E("raise"),"Nothing buried here stays buried for long."),
 ("Rite","Reclaimed by Roots","Grave",4,"Rare",E("destroy",maxCost=3),"The roots take it gently, and they do not let go."),
 ("Relic","Watering Can of the Wake","Grave",2,"Rare",E("mend",1),"Its water is always warm, and it is never clean."),
 ("Nightmare","The Field Turns Over","Grave",5,"Mythic",E("sweep",2,side="all"),"Every grave opens at once, just to breathe."),
],
"Abyssal": [
 ("M","Bilgelamp Fry","Abyss",1,1,2,"Common","","It glows the colour of a drowning lantern.",None,"Lantern-Fish Line","Spawn"),
 ("M","Wakelight Angler","Abyss",3,3,3,"Rare","Stalk","It dangles a funeral candle in the deep and waits.",None,"Lantern-Fish Line","Stalker"),
 ("M","The Drowned Procession","Abyss/Spirit",6,5,7,"Epic","Guard","They walked into the sea singing. They are still walking.",None,"Lantern-Fish Line","Dreadform"),
 ("M","Shroud Jelly","Abyss",2,1,4,"Common","Guard","It drifts like a burial sheet and stings like a regret.",None),
 ("M","Tidewalker Monk","Abyss",3,2,5,"Common","","He is walking to the island at low tide. The tide is coming in.",None),
 ("M","Barnacle Pallbearer","Abyss",4,3,6,"Common","Guard","The coffin he carries has been at sea for a century.",None),
 ("M","Fogbound Ferryman","Frost",5,4,6,"Common","","He takes payment in coins left on the eyes.",None),
 ("M","Sunken Steeple Eel","Abyss",6,6,5,"Rare","Stalk","It lives in the bell tower of the drowned church.",None),
 ("M","Undertow Imp","Abyss",2,2,2,"Common","","It tugs at your ankles to show you something.",E("ping",1)),
 ("M","Saltwater Nun","Abyss",3,2,4,"Common","","She prays for the drowned, and the drowned pray back.",E("heal",2)),
 ("M","Pearl-Eyed Augur","Frost",4,3,4,"Rare","","Its eyes were pearls. Its visions are wet.",E("draw",1)),
 ("M","Abbess of the Black Tide","Abyss",7,5,8,"Mythic","Guard","She keeps the tide charts, and she changes them.",E("draw",2)),
 ("Rite","Low Tide","Abyss",1,"Common",E("bounce",maxCost=2),"The water goes out and takes what was standing in it."),
 ("Rite","Undertow","Abyss",3,"Rare",E("bounce",maxCost=4),"It does not drag. It invites."),
 ("Rite","Brine Burial","Frost",2,"Common",E("damage",2),"Sewn into sailcloth, weighted with stones."),
 ("Rite","Read the Wreck","Abyss",3,"Common",E("draw",2),"Every drowned ship keeps a logbook."),
 ("Relic","Lighthouse Bell","Abyss",2,"Rare",E("heal",2),"It rings to warn the living away and the dead home."),
 ("Nightmare","High Water","Abyss/Frost",6,"Mythic",E("sweep",2),"The procession reaches the shore and keeps going."),
],
"Stormhowl": [
 ("M","Thunder Lamb","Storm",1,2,1,"Common","Frenzy","Its first bleat was a thunderclap.",None,"Herald Line","Spawn"),
 ("M","Stormcrier","Storm",3,4,2,"Rare","Frenzy","It announces the storm by becoming it.",None,"Herald Line","Stalker"),
 ("M","The Thunder Herald","Storm",6,7,4,"Epic","Frenzy","Every procession has one. This one carries lightning in its trumpet.",None,"Herald Line","Dreadform"),
 ("M","Ember Acolyte","Ember",2,2,3,"Common","","He swings the censer too hard and sets the hymnals alight.",None),
 ("M","Gale Jackdaw","Storm",3,3,3,"Common","Frenzy","It steals the funeral coins in a gust of wind.",None),
 ("M","Charred Saint","Ember",4,5,4,"Common","","They tried to burn her. She tried to burn back.",None),
 ("M","Squall Rider","Storm",5,6,3,"Common","Frenzy","He rides the leading edge of every cloudburst.",None),
 ("M","Pyre Sentinel","Ember",6,6,5,"Rare","Guard","It guards the bonfire until the last ember dies.",None),
 ("M","Sparkcatcher","Storm",2,1,2,"Common","","It catches lightning in a jar and lets it go at you.",E("ping",1)),
 ("M","Bonfire Imp","Ember",3,3,2,"Common","","It brings its own kindling.",E("shock",1)),
 ("M","Lightning Psalmist","Storm",4,3,3,"Rare","","His hymn has one long note, and it strikes.",E("ping",2)),
 ("M","The Storm Cortège","Storm/Ember",8,7,6,"Mythic","Frenzy","The carriages roll on thunder and the horses are made of rain.",E("shock",3)),
 ("Rite","Spark the Pyre","Ember",1,"Common",E("damage",1,hero=True),"A small flame. A large crowd."),
 ("Rite","Call the Bolt","Storm",2,"Common",E("damage",2,hero=True),"Point. Wait. Duck."),
 ("Rite","Funeral Pyre","Ember",4,"Rare",E("damage",4),"Send them off brightly."),
 ("Rite","Squall Line","Storm",3,"Rare",E("sweep",1),"The wind arrives first. The rain is only an afterthought."),
 ("Relic","Lightning Censer","Storm",3,"Epic",E("ping",2),"It swings on its own when the sky darkens."),
 ("Nightmare","The Heavens Weep Fire","Storm/Ember",6,"Mythic",E("sweep",3),"The storm comes to every funeral eventually."),
],
"Ironcrypt": [
 ("M","Nailbiter","Iron",1,1,1,"Common","Armoured 1","It eats coffin nails and grows a shell of them.",None,"Hearse Line","Spawn"),
 ("M","Iron Hearse-Hound","Iron",3,2,4,"Rare","Armoured 1","It pulls the iron hearse when the horses refuse.",None,"Hearse Line","Stalker"),
 ("M","The Iron Hearse","Iron/Bone",7,4,9,"Mythic","Guard, Armoured 2","It has carried every king. It is waiting for you.",None,"Hearse Line","Dreadform"),
 ("M","Ossuary Clerk","Bone",2,2,3,"Common","","He catalogues the bones and loses none of them.",None),
 ("M","Riveted Pallbearer","Iron",3,2,5,"Common","Guard","His shoulders are bolted to the coffin.",None),
 ("M","Tomb Bulldog","Iron",4,4,5,"Common","","It guards the crypt gate and never learned to stop.",None),
 ("M","Brass Psalter","Iron",5,4,6,"Common","Guard","It sings the hymn on a brass reed and never misses a note.",None),
 ("M","Coffinwright","Iron",6,6,5,"Rare","Armoured 1","Every coffin it builds fits someone in the room.",None),
 ("M","Tinker Ghoul","Iron",2,2,2,"Common","","It fixes your armour and keeps the spare parts.",E("mend",1)),
 ("M","Chapel Smith","Iron",3,2,3,"Common","","He hammers the funeral bell back into shape between rings.",E("heal",2)),
 ("M","Vault Confessor","Iron/Bone",4,3,4,"Rare","Armoured 1","Tell it everything. It is made to keep secrets.",E("heal",2)),
 ("M","Reliquary Warden","Iron",5,3,6,"Epic","Guard","It keeps the saint's finger bones polished.",E("mend",2)),
 ("Rite","Bolted Shut","Iron",2,"Common",E("armour",2),"Some doors are not meant to open from either side."),
 ("Rite","Plate the Dead","Iron",3,"Rare",E("armour",3),"Iron for the journey."),
 ("Rite","Forge Prayer","Iron",2,"Common",E("mend",5),"Strike the anvil three times and name what you need."),
 ("Rite","March in Step","Iron",3,"Rare",E("rally",attack=2),"Left. Right. Left. Grave."),
 ("Relic","Iron Lantern","Iron",3,"Rare",E("heal",3),"Its light is cold, and it never goes out."),
 ("Nightmare","The Iron Procession","Iron/Bone",5,"Mythic",E("rally",attack=3),"The dead march in armour, and the road rings under them."),
],
"Moonless": [
 ("M","Roadside Saint","Spirit",2,1,4,"Common","Guard","Someone built a shrine to her. She has started to answer."),
 ("M","Lost Mourner","Spirit",3,3,4,"Common","","He followed the wrong procession and was too polite to leave."),
 ("M","Milestone Golem","Bone",4,4,5,"Common","","It counts the miles to the graveyard and is never wrong."),
 ("M","Hollow Coachman","Moon",5,5,5,"Common","Stalk","His coach arrives for you whether you called or not."),
 ("M","Candle Urchin","Spirit",1,1,1,"Common","","It sells candles to the mourners and steals them back.",E("heal",1)),
 ("M","Wayside Oracle","Moon",3,2,3,"Rare","","She tells you where the road ends. It is always nearby.",E("draw",1)),
 ("M","Night Bell-Ringer","Bone",4,3,4,"Common","","He rings it once for each soul that passes.",E("ping",1)),
 ("Rite","Light a Candle","Spirit",1,"Common",E("heal",3),"One for them. One for you."),
 ("Rite","Throw a Stone","Bone",1,"Common",E("damage",1),"Old custom. Older aim."),
 ("Rite","Walk With Me","Moon",3,"Common",E("draw",2),"The road is shorter with company."),
 ("Relic","Lantern on a Pole","Moon",2,"Rare",E("ping",1),"It sways ahead of the procession, looking for trouble."),
 ("Relic","Shrine of Small Mercies","Spirit",1,"Common",E("heal",1),"Leave a coin. Take a breath."),
],
}

def effect_texts(cards):
    """Ask effects.js for the printed text so the generator and engine agree."""
    script = ("import {effectText} from './effects.js';"
              "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>"
              "console.log(JSON.stringify(JSON.parse(d).map(c=>c.effect?effectText(c):''))));")
    out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True,
                         input=json.dumps(cards), capture_output=True, text=True).stdout
    return json.loads(out)

def build():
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
            cards.append(card)
    for card, text in zip(cards, effect_texts(cards)):
        card["text"] = " ".join([k + "." for k in card["keywords"]] + ([text] if text else []))
    return cards

if __name__ == "__main__":
    cards = build()
    OUT.write_text(json.dumps({"set": SET, "version": "0.1", "cards": cards}, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {len(cards)} cards to {OUT.relative_to(ROOT)}")
