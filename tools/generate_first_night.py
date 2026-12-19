#!/usr/bin/env python3
"""DATA-1 generator: emits data/first-night.json from the designed card list below.
Design source of truth is this file's CARDS table (hand-designed names, text,
flavour); the JSON is a build artifact. Run tools/validate_cards.py after."""
import json, re, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "first-night.json"

# tuple: (name, type, element, cost, atk, hp, rarity, keywords, text, flavour, line, form)
# atk/hp = None for non-monsters. line/form only for evolution-line monsters.
CARDS = {
"Umbral": [
 ("Murkling","Monster","Shadow",1,2,2,"Common","Stalk","Stalk.","It is mostly eyes.","Vesper Line","Spawn"),
 ("Stalkshade","Monster","Shadow",3,4,3,"Rare","Stalk","Stalk. When this attacks a Nightcaller, they discard a card.","It learned your name from your shadow.","Vesper Line","Stalker"),
 ("Vesperfang, the Unseen","Monster","Shadow",7,7,6,"Mythic","Stalk, Frenzy","Stalk. Frenzy. Your other Umbral monsters have +1 Attack.","Nobody has seen it twice.","Vesper Line","Dreadform"),
 ("Dustmoth","Monster","Spirit",1,1,3,"Common","","When played, look at the top card of your deck.","It eats old curtains and older secrets.","Eclipse Line","Spawn"),
 ("Gloomwing","Monster","Spirit",3,3,4,"Rare","","Enemy Rites cost 1 more while this lives.","Its wings sound like a page turning.","Eclipse Line","Stalker"),
 ("Mother Eclipse","Monster","Moon",6,5,7,"Epic","Guard","Guard. At the start of your turn, give a friendly monster Stalk.","She blots out more than the moon.","Eclipse Line","Dreadform"),
 ("Alley Wraith","Monster","Shadow",2,3,3,"Common","","","It died as it lived: behind you."),
 ("Mirror Imp","Monster","Spirit",2,2,4,"Common","","When played, copy the flavour of an enemy monster. (It matters to the imp.)","It only ever repeats the last thing you said."),
 ("Curtain Creeper","Monster","Shadow",4,5,3,"Rare","Stalk","Stalk.","Every stage has one. So does every home."),
 ("Lantern Thief","Monster","Ember",4,4,4,"Rare","","Enemy monsters lose Stalk.","It collects lights the way others collect teeth."),
 ("Behind You","Rite","Shadow",1,None,None,"Common","","Give a friendly monster Stalk until your next turn.","Do not turn around to read this card."),
 ("Lights Out","Rite","Shadow",3,None,None,"Rare","","Destroy a monster with Attack 2 or less.","The dark does the rest."),
 ("Borrowed Shadow","Rite","Shadow",2,None,None,"Common","","Draw a card. Your Nightcaller takes 1 damage.","It always comes back slightly wrong."),
 ("Candle of the Last Room","Relic","Spirit",2,None,None,"Rare","","Your Stalk monsters cost 1 less.","It burns in a room that no longer exists."),
 ("One-Way Mirror","Relic","Shadow",3,None,None,"Epic","","Once per turn, when an enemy plays a Rite, look at their hand.","Wave. It waves first."),
 ("The Dark Looks Back","Nightmare","Shadow",5,None,None,"Mythic","","Each player discards their hand, then draws 2.","Blink and it is closer."),
],
"Bloodmoon": [
 ("Rustpup","Monster","Blood",1,2,1,"Common","Frenzy","Frenzy.","Its teeth came in before its eyes.","Red Line","Spawn"),
 ("Gorehound","Monster","Blood",3,3,3,"Rare","Frenzy, Drain","Frenzy. Drain.","It hunts by heartbeat.","Red Line","Stalker"),
 ("The Red Confessor","Monster","Blood",7,7,5,"Mythic","Frenzy, Drain","Frenzy. Drain. When an enemy monster dies, heal 2.","Confess quickly. It is not patient.","Red Line","Dreadform"),
 ("Needlebat","Monster","Blood",1,1,1,"Common","","","It apologises with every bite. It bites constantly.","Vein Line","Spawn"),
 ("Veinwing","Monster","Blood",3,2,4,"Rare","Drain","Drain.","It nests in the rafters of slaughterhouses and churches. It does not distinguish.","Vein Line","Stalker"),
 ("Crimson Matriarch","Monster","Blood",6,5,6,"Epic","Drain","Drain. Your other Blood monsters have Drain.","Every vein in the county runs to her.","Vein Line","Dreadform"),
 ("Moonmad Hare","Monster","Moon",2,3,1,"Common","Frenzy","Frenzy.","It is not running from anything. It is running to everything, at once."),
 ("Tuskfrenzy","Monster","Blood",4,5,3,"Rare","","When this takes damage, it gains +1 Attack.","Retirement is not an option it understands."),
 ("Huntcaller Doe","Monster","Spirit",3,2,4,"Rare","","When played, a wounded enemy monster must attack next turn if able.","Her call sounds like a fawn. Her antlers say otherwise."),
 ("Leech Monk","Monster","Blood",5,3,6,"Epic","Drain","Drain. Guard.","He took a vow of silence and a diet of strangers."),
 ("Smell of Blood","Rite","Blood",1,None,None,"Common","","A wounded monster gains +2 Attack this turn.","The nose knows."),
 ("Open Vein","Rite","Blood",2,None,None,"Rare","","Deal 2 damage to a monster. If it dies, draw a card.","A small door, opened in someone."),
 ("The Hunt Begins","Rite","Blood",3,None,None,"Common","","Your monsters gain Frenzy this turn.","Run now. Ask why later."),
 ("Butcher's Bell","Relic","Iron",2,None,None,"Rare","","When a monster dies, deal 1 damage to its controller's Nightcaller.","Dinner is announced. Attendance is mandatory."),
 ("Chalice of First Blood","Relic","Blood",4,None,None,"Epic","","Your Drain heals twice as much.","The first cut is the deepest account."),
 ("Everyone Bleeds","Nightmare","Blood",5,None,None,"Mythic","","Deal 3 damage to every monster.","Even the moon, if you wait."),
],
"Gravebloom": [
 ("Gravepup","Monster","Grave",1,1,2,"Common","Last Scream","Last Scream: put a Common from your Mulch on top of your deck.","It buried itself. It was practising.","Undertaker Line","Spawn"),
 ("Hollow Hound","Monster","Grave",3,3,4,"Rare","Last Scream","Last Scream: summon a 1/1 Rotling.","It dug up something that whistles.","Undertaker Line","Stalker"),
 ("The Undertaker Wolf","Monster","Grave",7,6,8,"Mythic","Guard, Last Scream","Guard. Last Scream: summon every Gravebloom Spawn from your Mulch.","Everything you bury, you bury with him.","Undertaker Line","Dreadform"),
 ("Rotling","Monster","Grave",1,1,1,"Common","Last Scream","Last Scream: gain 1 Health.","Small, damp, and absolutely thrilled to be here.","Mulch Line","Spawn"),
 ("Corpsebloom","Monster","Venom",3,2,4,"Rare","","Enemy monsters that attack this lose 1 Attack.","It smells wonderful. That is the trap.","Mulch Line","Stalker"),
 ("Grandmother Mulch","Monster","Grave",6,4,8,"Epic","Guard","Guard. Your Last Scream effects trigger twice.","She has buried four husbands and planted all of them.","Mulch Line","Dreadform"),
 ("Mulch Golem","Monster","Grave",4,4,6,"Common","","","Compost, patience, and one bad temper."),
 ("Widow's Gardener","Monster","Spirit",3,2,3,"Rare","","When a friendly monster dies, draw a card.","He prunes. He plants. He does not explain the harvest."),
 ("Petal Wraith","Monster","Spirit",2,2,2,"Common","Stalk","Stalk.","It haunts bouquets, mostly."),
 ("Compost Knight","Monster","Iron",5,4,6,"Rare","Guard","Guard.","His armour is last year's garden. His oath is older."),
 ("Fertile Ground","Rite","Grave",2,None,None,"Common","","Put the top 3 cards of your deck into the Mulch. Gain 1 Health for each monster put there.","Feed the dark. It feeds you back."),
 ("What Grows in Dark","Rite","Grave",3,None,None,"Rare","","Return a monster from your Mulch to your hand.","Nothing down there stays down there."),
 ("Second Spring","Rite","Grave",4,None,None,"Epic","","Summon a Spawn from your Mulch.","Death is just winter with better PR."),
 ("Spade of the Patient","Relic","Iron",1,None,None,"Common","","At the end of your turn, if your Mulch has 5 or more cards, heal 1.","Dig slowly. The ground is listening."),
 ("Seed Vault","Relic","Grave",3,None,None,"Rare","","At the start of your turn, put the top card of your deck into the Mulch.","Savings, for a worse year."),
 ("The Garden Takes All","Nightmare","Grave",6,None,None,"Mythic","","Destroy all monsters with cost 2 or less. Summon that many 1/1 Rotlings split between players, yours first.","It was never your garden."),
],
"Abyssal": [
 ("Drownling","Monster","Abyss",1,1,2,"Common","","","It waved once. It was not waving.","Saint Line","Spawn"),
 ("Deepcaller","Monster","Abyss",3,2,4,"Rare","","When played, return a monster with cost 2 or less to its owner's hand.","It sings through a throat full of seawater.","Saint Line","Stalker"),
 ("The Drowned Saint","Monster","Abyss",7,5,9,"Mythic","Guard","Guard. Enemy monsters cost 1 more.","Canonised by the tide, against her will.","Saint Line","Dreadform"),
 ("Silt Eel","Monster","Abyss",1,2,1,"Common","","","A ribbon of bad news.","Pressure Line","Spawn"),
 ("Lamprey Knight","Monster","Abyss",4,4,4,"Rare","Drain","Drain.","His lance is also his mouth. Heraldry is silent on this.","Pressure Line","Stalker"),
 ("The Pressure King","Monster","Abyss",6,6,7,"Epic","","Your opponent draws one fewer card on their next turn when this enters.","At his depth, even light gives up.","Pressure Line","Dreadform"),
 ("Anchor Ghost","Monster","Spirit",3,3,4,"Common","","","He is still holding it. He will always be holding it."),
 ("Bell Diver","Monster","Iron",2,1,4,"Common","Guard","Guard.","The bell rings for whoever is still down there."),
 ("Tidemourner","Monster","Moon",4,3,5,"Rare","","At the end of your turn, both players put the top card of their deck into the Mulch.","She grieves on schedule, twice a day."),
 ("Old Pressure","Monster","Abyss",5,5,5,"Rare","","","A catfish older than the river's name."),
 ("Drag Under","Rite","Abyss",2,None,None,"Common","","Return a monster to its owner's hand.","The water decides quickly."),
 ("Decompression","Rite","Abyss",3,None,None,"Rare","","Destroy a monster that entered this turn.","Too fast. Far too fast."),
 ("Still Water","Rite","Abyss",1,None,None,"Common","","Prevent the next 3 damage to your Nightcaller.","Nothing moves. That is worse."),
 ("Diving Bell of St. Sorrow","Relic","Iron",3,None,None,"Rare","","Your Abyssal monsters have +1 Health.","Air, borrowed at a terrible rate."),
 ("Anchor Chain","Relic","Abyss",2,None,None,"Common","","An enemy monster cannot attack the turn it is played. (It already couldn't. Now it knows why.)","Every link is a year somebody waited."),
 ("The Ocean Notices You","Nightmare","Abyss",6,None,None,"Mythic","","Return all Stalker monsters to their owners' hands.","Look away first. It helps. It does not save you."),
],
"Stormhowl": [
 ("Staticub","Monster","Storm",1,2,1,"Common","","","Pet it and your hair stands up for a week.","Shepherd Line","Spawn"),
 ("Howlrunner","Monster","Storm",3,3,3,"Rare","Frenzy","Frenzy.","It arrives before its own howl.","Shepherd Line","Stalker"),
 ("The Storm Shepherd","Monster","Storm",7,6,6,"Mythic","","When you play a Storm card, deal 1 damage to a random enemy.","Every flock he keeps is weather.","Shepherd Line","Dreadform"),
 ("Illfeather","Monster","Storm",1,1,1,"Common","","When played, deal 1 damage to a random enemy monster.","A small bird. A short future, for someone.","Omen Line","Spawn"),
 ("Carrion Prophet","Monster","Spirit",3,2,4,"Rare","","When an enemy monster dies, draw a card.","It does not predict death. It RSVPs.","Omen Line","Stalker"),
 ("The Ninth Thunder","Monster","Storm",6,5,6,"Epic","","When played, deal 2 damage to all enemy monsters with cost 3 or less.","Count the seconds. There are never enough.","Omen Line","Dreadform"),
 ("Gale Hag","Monster","Storm",4,3,5,"Rare","","Enemy monsters have -1 Attack on your turn.","She argues with the sky, and wins on points."),
 ("Rain Drummer","Monster","Abyss",2,1,3,"Common","","At the end of your turn, deal 1 damage to a random enemy monster.","He keeps time for funerals and floods alike."),
 ("Copper Kite","Monster","Iron",3,3,3,"Common","Frenzy","Frenzy.","A bird made of weathervanes, homesick for roofs."),
 ("Omen Shepherdess","Monster","Moon",5,4,5,"Epic","","Your Storm damage is increased by 1.","She counts clouds the way others count exits."),
 ("First Thunder","Rite","Storm",1,None,None,"Common","","Deal 2 damage to a monster.","The storm clears its throat."),
 ("Conductive","Rite","Storm",2,None,None,"Rare","","Deal 1 damage to a monster and 1 damage to its controller.","Hold hands. It is funnier that way."),
 ("Skysplit","Rite","Storm",5,None,None,"Epic","","Deal 4 damage split between any targets.","The sky, opening like an eye."),
 ("Lightning Rod Halo","Relic","Storm",2,None,None,"Rare","","The first damage your Nightcaller takes each turn is dealt to this Relic's bearer instead. (Choose a friendly monster as bearer when played.)","Saints, repurposed."),
 ("Weathervane Crown","Relic","Iron",3,None,None,"Common","","Your random damage effects may be re-rolled once per turn.","It always points at trouble."),
 ("The Sky Opens Its Mouth","Nightmare","Storm",6,None,None,"Mythic","","Deal 3 damage to every enemy.","And it is hungry, and it is all teeth."),
],
"Ironcrypt": [
 ("Rivetling","Monster","Iron",1,1,2,"Common","Armoured 1","Armoured 1.","It holds one rivet and enormous opinions.","Saint of Iron Line","Spawn"),
 ("Tomb Automaton","Monster","Iron",4,3,6,"Rare","Armoured 1, Guard","Armoured 1. Guard.","It patrols a tomb whose king it ate.","Saint of Iron Line","Stalker"),
 ("The Iron Saint","Monster","Iron",8,6,10,"Mythic","Armoured 2, Guard","Armoured 2. Guard. Your other monsters have Armoured 1.","Canonised in rivets. Buried standing.","Saint of Iron Line","Dreadform"),
 ("Lockroach","Monster","Iron",1,1,1,"Common","","","It can open anything except conversation.","Key Line","Spawn"),
 ("Vaultbeetle","Monster","Iron",3,2,5,"Rare","Armoured 1","Armoured 1.","Its shell is a door that learned to walk.","Key Line","Stalker"),
 ("The Keykeeper Colossus","Monster","Bone",7,5,9,"Epic","Guard","Guard. When played, lock an enemy Relic (it does nothing) for 2 turns.","Every door in the crypt reports to it.","Key Line","Dreadform"),
 ("Relic Squire","Monster","Iron",2,2,2,"Common","","","He carries a sword older than his family, and apologises to it daily."),
 ("Chain Warden","Monster","Iron",4,4,5,"Rare","Guard","Guard.","His keys outnumber his words, nine hundred to none."),
 ("Bronze Mourner","Monster","Bone",3,2,5,"Common","","When a friendly Relic is destroyed, draw a card.","She weeps verdigris, on schedule."),
 ("Gear Ghost","Monster","Spirit",5,3,5,"Rare","Stalk","Stalk.","It haunts the machine it died maintaining."),
 ("Seal the Tomb","Rite","Iron",2,None,None,"Common","","Give a monster Armoured 2 until your next turn.","From the inside, ideally."),
 ("Maintenance Prayer","Rite","Iron",1,None,None,"Common","","Restore 3 Health to a monster or Relic.","Oil, incense, and please-work-please-work."),
 ("Rust to Rust","Rite","Iron",3,None,None,"Rare","","Destroy an enemy Relic, or deal 3 damage to an Iron monster.","Ashes had a union. This is theirs."),
 ("Master Key","Relic","Iron",4,None,None,"Epic","","Your monsters ignore Guard once per turn.","It opens one lock perfectly: any of them."),
 ("Heart of the Vault","Relic","Iron",5,None,None,"Mythic","","At the start of your turn, gain 1 Moonlight this turn only.","Something down there is still beating, and it is load-bearing."),
 ("Everything Locks From Inside","Nightmare","Iron",6,None,None,"Mythic","","No monster can attack next turn.","Including yours. Especially yours."),
],
}

MOONLESS = [
 ("Doorstep Cat","Monster","Moon",1,1,2,"Common","","","It is not your cat. It is not a cat."),
 ("Nameless Guest","Monster","Spirit",3,3,3,"Rare","","When played, both players draw a card.","It signed the guest book in your handwriting."),
 ("Polite Skeleton","Monster","Bone",2,2,3,"Common","","","He knocks. He waits. He has always waited."),
 ("The Tenant","Monster","Shadow",4,4,4,"Rare","","At the start of your turn, your opponent loses 1 Health if you control a Relic.","Rent is due on the new moon."),
 ("Road Ghost","Monster","Spirit",3,3,3,"Common","Frenzy","Frenzy.","Thumb out. Eyes down. Never again."),
 ("Seventh Child","Monster","Moon",5,4,5,"Epic","","Your Moonrites cost 1 less.","Of a seventh child. The family stops there, one way or another."),
 ("Blank Page Imp","Monster","Spirit",1,1,1,"Common","","When played, discard a card, then draw a card.","It eats first drafts and final warnings."),
 ("Cold Spot","Monster","Frost",2,0,4,"Common","Guard","Guard.","Stand in it and remember a room you have never been in."),
 ("The Understudy","Monster","Bone",4,3,4,"Rare","","When a friendly monster dies, this becomes a copy of it until end of turn.","She knows all the lines. She has waited so long."),
 ("Mirror Twin","Monster","Shadow",5,4,5,"Rare","","When played, become a copy of an enemy monster until end of turn.","Wave. It waves first. (Again.)"),
 ("Lost Umbrella Beast","Monster","Abyss",2,2,2,"Common","","","It shelters things that should stay wet."),
 ("Janitor of the Dark","Monster","Iron",6,5,7,"Epic","Guard","Guard. At the end of your turn, restore 1 Health to all friendly monsters.","He has the keys, the mop, and no questions."),
 ("Salt Line","Rite","Bone",1,None,None,"Common","","Prevent all damage to your Nightcaller this turn.","An old recipe. A thin wall."),
 ("Knock Twice","Rite","Spirit",2,None,None,"Common","","Draw 2 cards, then discard 1.","If it knocks three times, do not draw at all."),
 ("Leave a Light On","Rite","Ember",1,None,None,"Common","","Deal 1 damage to a monster, or restore 2 Health to your Nightcaller.","Not for you. For it. So it can find you."),
 ("Don't Answer","Rite","Shadow",2,None,None,"Rare","","Counter an enemy Rite with cost 3 or less.","It will ask again. It always asks again."),
 ("Borrowed Time","Rite","Moon",3,None,None,"Rare","","Gain 2 Moonlight this turn only. At the end of the turn, take 2 damage.","The lender keeps excellent records."),
 ("Small Hours","Rite","Moon",2,None,None,"Common","","Both players draw a card.","3 a.m. belongs to no one. That is the problem."),
 ("Rule of Three","Rite","Spirit",3,None,None,"Epic","","If you have played exactly 3 cards this turn, draw 3 cards.","Once is chance. Twice is a warning."),
 ("House Key to Nowhere","Relic","Iron",2,None,None,"Rare","","Once per turn, return a friendly Spawn to your hand.","It fits every lock you have never found."),
 ("Guest Book","Relic","Spirit",3,None,None,"Common","","When an enemy monster enters, its controller discards a card at random once per game per player.","Sign in, please. In your own hand this time."),
 ("Last Candle","Relic","Ember",1,None,None,"Common","","When your Nightcaller would take fatal damage, prevent it once and destroy this.","Blow it out and see what blows back."),
 ("It Knows Your Name","Nightmare","Spirit",5,None,None,"Mythic","","Look at the enemy hand. Choose a card; they discard it.","Your full name. The one you never use."),
 ("The Rent Is Due","Nightmare","Moon",4,None,None,"Mythic","","Each Nightcaller pays 4 Health or sacrifices a monster.","Payable in either currency. It is not picky."),
]

def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")

def build():
    cards, n = [], 0
    def add(domain, row):
        nonlocal n
        n += 1
        name, typ, el, cost, atk, hp, rarity, kw, text, flavour, *rest = row
        line, form = (rest + [None, None])[:2]
        c = {"id": f"FN-{n:03d}", "name": name, "set": "First Night", "type": typ,
             "domain": domain, "elements": [el], "cost": cost, "rarity": rarity,
             "keywords": [k.strip() for k in kw.split(",") if k.strip()],
             "text": text, "flavour": flavour,
             "maxCopies": 1 if rarity == "Mythic" else 2}
        if typ == "Monster":
            c.update({"attack": atk, "health": hp})
        if line: c.update({"line": line, "form": form})
        cards.append(c)
    for domain, rows in CARDS.items():
        for r in rows: add(domain, r)
    for r in MOONLESS: add("Moonless", r)
    return cards

if __name__ == "__main__":
    cards = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"set": "First Night", "version": "0.1", "cards": cards}, indent=1) + "\n")
    print(f"wrote {len(cards)} cards to {OUT}")
