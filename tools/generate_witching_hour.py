#!/usr/bin/env python3
"""Set 3 generator: emits data/witching-hour.json from the designed card list below.

"The Witching Hour" is the third wave toward the 600-card target. Every card in
this wave uses only the engine's generic rules (stats, evolution lines and the
keywords Guard, Stalk, Frenzy, Drain and Armoured X), so each one is fully
playable without per-card engine code. Card text is generated from keywords so
the printed rules can never drift from what the engine does.

Art is a separate pipeline step: these cards render the shared domain sigil
fallback until their illustrations are committed (see docs/WITCHING-HOUR.md).
Run tools/validate_cards.py after regenerating."""
import json, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "witching-hour.json"
SET = "The Witching Hour"
PREFIX = "WH"

# tuple: (name, elements, cost, attack, health, rarity, keywords, flavour[, line, form])
# elements and keywords are "/"- and ","-separated strings; "" means none.
CARDS = {
"Umbral": [
 ("Hushling","Shadow",1,1,1,"Common","Stalk","It holds its breath so you will not hear yours.","Hush Line","Spawn"),
 ("Whisperjack","Shadow",3,3,3,"Rare","Stalk","It repeats your secrets to the next room.","Hush Line","Stalker"),
 ("The Quiet Choir","Shadow/Spirit",6,6,5,"Epic","Stalk","A hundred mouths, and not one of them has ever made a sound.","Hush Line","Dreadform"),
 ("Wickwisp","Spirit",2,2,2,"Common","","It burns without heat, and it burns for you.","Lamplight Line","Spawn"),
 ("Smokeglass Widow","Shadow",4,4,3,"Rare","Stalk","Her veil is the soot on every chimney glass.","Lamplight Line","Stalker"),
 ("Lady of Unlit Lamps","Shadow/Moon",7,7,5,"Mythic","Stalk, Frenzy","Every lamp she passes forgets how to be lit.","Lamplight Line","Dreadform"),
 ("Keyhole Watcher","Spirit",1,1,2,"Common","","It has seen every room in the house. From the outside."),
 ("Coat-Rack Stranger","Shadow",2,2,1,"Common","Stalk","Count the coats in the hall. Now count them again."),
 ("Drapery Moth","Spirit",2,1,3,"Common","Guard","It hides in the folds you never shake out."),
 ("Vespertine Scribe","Moon",3,3,4,"Common","","It writes down what the dark says, word for word."),
 ("Shuttered Hound","Shadow",3,4,2,"Common","Stalk","It waits behind the shutters you swore you closed."),
 ("Gaslight Shade","Spirit",3,3,2,"Rare","Frenzy","It was never here. You must be imagining things."),
 ("Penumbra Fox","Shadow",4,5,4,"Common","","Half of it is always somewhere else."),
 ("Unlit Hallway Thing","Shadow",4,4,2,"Rare","Stalk, Frenzy","The hallway is longer at night. Something lives in the extra."),
 ("Velvet Strangler","Shadow",5,6,3,"Rare","Stalk","Soft hands. Patient hands."),
 ("Eyeless Choirboy","Spirit",5,3,6,"Rare","Guard","He sings the harmony to a hymn nobody else can hear."),
 ("Moonsick Archivist","Moon",6,4,7,"Epic","Guard, Drain","She files every nightmare under the dreamer's name."),
 ("The Understairs","Shadow",8,8,7,"Mythic","Stalk","Every house has one. Every house is hiding it."),
],
"Bloodmoon": [
 ("Thistlefang","Venom",1,2,1,"Common","Frenzy","Even its fur is hungry.","Thorn Line","Spawn"),
 ("Briartooth Stalker","Venom",3,4,2,"Rare","Frenzy","It leaves a trail of red thorns and redder footprints.","Thorn Line","Stalker"),
 ("The Bramble Countess","Venom/Blood",6,6,5,"Epic","Frenzy, Drain","Her hedge maze has only one exit, and she is standing in it.","Thorn Line","Dreadform"),
 ("Ticklet","Blood",2,1,3,"Common","Drain","Small enough to miss. Thirsty enough to matter.","Harvest Line","Spawn"),
 ("Gorged Tick-Knight","Blood",4,3,5,"Rare","Drain, Guard","Its armour is swollen from the last siege.","Harvest Line","Stalker"),
 ("Mother of the Red Harvest","Blood",7,6,7,"Mythic","Drain, Guard","Every autumn she counts the village. Every spring there are fewer.","Harvest Line","Dreadform"),
 ("Bloodmoth","Blood",1,1,1,"Common","Drain","It is drawn to the warmest light in the room: you."),
 ("Fang Pilgrim","Blood",2,3,2,"Common","","It walks to the red moon every night and never arrives."),
 ("Scarlet Jackal","Blood",2,2,2,"Common","Frenzy","It laughs before the hunt and after it."),
 ("Tithe Collector","Venom",3,3,3,"Common","Drain","One tenth of everything. Including you."),
 ("Vein-Lantern Ghoul","Blood",3,3,2,"Rare","Frenzy, Drain","It lights its way with what it has already taken."),
 ("Hemlock Butcher","Venom",4,5,3,"Common","","He seasons the meat himself."),
 ("Crimson Lancer","Blood",4,5,2,"Rare","Frenzy","It charges at the first scent of a wound."),
 ("Feastday Ogre","Blood",5,6,4,"Common","","Every day is a feast day if you are not picky."),
 ("Saint of Small Cuts","Blood",5,4,5,"Rare","Drain","Her blessing stings. Her blessing lasts."),
 ("Moonglut Boar","Moon",6,8,3,"Rare","Frenzy","It eats the moonlight off the fields and is still hungry."),
 ("Redwater Wyrm","Blood",6,6,4,"Epic","Frenzy, Drain","The river ran red for a week. Then the river moved."),
 ("The Hungering Bishop","Blood",8,8,7,"Mythic","Frenzy, Drain","He says grace before every meal. The meal says it too."),
],
"Gravebloom": [
 ("Funeral Lily","Grave",1,0,3,"Common","Guard","It blooms only on fresh soil.","Lily Line","Spawn"),
 ("Lilyhusk Matron","Grave",3,1,6,"Rare","Guard","She tends the newest graves like a nursery.","Lily Line","Stalker"),
 ("The Mourning Bloom","Grave",6,4,8,"Epic","Guard, Drain","Its petals weep, and the weeping waters the field.","Lily Line","Dreadform"),
 ("Knucklebone Pup","Bone",2,2,3,"Common","","It buries the bones it loves. It loves all of them.","Ossuary Line","Spawn"),
 ("Marrowhound","Bone",4,4,4,"Rare","Armoured 1","It has learned to wear its meals.","Ossuary Line","Stalker"),
 ("The Bone Orchard","Bone/Grave",7,6,8,"Mythic","Guard, Armoured 1","The trees grow in rows of ribs, and the fruit is never ripe.","Ossuary Line","Dreadform"),
 ("Wormcandle","Grave",1,1,2,"Common","","It burns down into the earth, and lights the way for things below."),
 ("Barrow Wren","Spirit",2,1,3,"Common","Guard","It sings the names on the headstones so they are not lost."),
 ("Root-Bound Mourner","Grave",2,2,3,"Common","","She stood at the grave so long that she took root."),
 ("Headstone Tortoise","Bone",3,1,6,"Common","Guard","Its shell is engraved with someone else's dates."),
 ("Gravemoss Elk","Grave",3,3,4,"Common","","Moss grows on the north side of it, and on the inside."),
 ("Sexton Crow","Spirit",3,3,2,"Rare","Frenzy","It rings the bell for funerals that have not happened yet."),
 ("Mildew Giant","Grave",4,1,8,"Common","Guard","It is mostly damp, and entirely patient."),
 ("Rotwood Stag","Grave",5,5,5,"Common","","Its antlers are branches. Its branches bear mushrooms."),
 ("Bonepicker Abbess","Bone",5,3,6,"Rare","Drain","She takes only what the dead no longer need."),
 ("Hollow Orchard Bear","Grave",6,6,5,"Rare","Guard","It hibernates in the hollow of a dead oak, and so does everything it catches."),
 ("Cemetery Willow","Grave",7,4,10,"Epic","Guard","Do not nap beneath it."),
 ("The Gardener Below","Grave/Bone",9,7,11,"Mythic","Guard, Drain","Everything planted eventually returns to her."),
],
"Abyssal": [
 ("Brinelet","Abyss",1,1,2,"Common","","It tastes like tears and pennies.","Brine Line","Spawn"),
 ("Saltjaw Lurker","Abyss",3,3,4,"Rare","Guard","It grinds shipwrecks into sand.","Brine Line","Stalker"),
 ("The Brine Bishop","Abyss",7,5,9,"Mythic","Guard, Drain","He baptises by full immersion, and he does not let go.","Brine Line","Dreadform"),
 ("Frostfry","Frost",2,1,3,"Common","Armoured 1","Hatched under the ice and never once warm.","Rime Line","Spawn"),
 ("Glacier Eel","Frost",4,3,5,"Rare","Armoured 1","It swims through ice the way others swim through water.","Rime Line","Stalker"),
 ("Hoarfrost Leviathan","Frost/Abyss",6,5,7,"Epic","Guard, Armoured 1","When it surfaces, the harbour freezes around it.","Rime Line","Dreadform"),
 ("Bilge Wisp","Abyss",1,1,1,"Common","Stalk","Every ship carries one. Most crews never meet it."),
 ("Lighthouse Crab","Abyss",2,1,4,"Common","Guard","It keeps the light lit so the ships come closer."),
 ("Kelp Widow","Abyss",2,2,3,"Common","","She still waits on the rocks. The rocks are underwater now."),
 ("Shiver Seal","Frost",3,2,5,"Common","","It barks like a drowning sailor, just to watch you dive in."),
 ("Pressure Ray","Abyss",3,3,3,"Rare","Stalk","It is flat because the deep pressed it that way."),
 ("Wreck Hermit","Abyss",4,2,7,"Common","Guard","It lives in a sunken carriage and will not move out."),
 ("Icebound Pilgrim","Frost",4,3,4,"Rare","Armoured 2","She walked into the sea in winter, and the sea kept her well."),
 ("Undertow Serpent","Abyss",5,5,5,"Common","","It does not bite. It only pulls."),
 ("Drowned Organist","Abyss",5,3,7,"Rare","Guard","He still plays for the flooded cathedral. The fish attend."),
 ("Choir of the Sunk Bell","Abyss",6,5,6,"Rare","Drain","They sing the tide in, and the tide brings them more voices."),
 ("Blackwater Kraken","Abyss",8,7,9,"Epic","Guard","Nobody has seen all of it at once."),
 ("The Tide That Forgets","Abyss/Frost",9,7,10,"Mythic","Guard, Armoured 2","It takes the shoreline and leaves no memory of the town."),
],
"Stormhowl": [
 ("Squallkit","Storm",1,1,1,"Common","Frenzy","Born in a downpour and already running.","Gale Line","Spawn"),
 ("Thunderlope","Storm",3,3,3,"Rare","Frenzy","Its hooves strike before you hear them.","Gale Line","Stalker"),
 ("The Howling Front","Storm",7,8,5,"Mythic","Frenzy","It is not a storm with a wolf in it. It is a wolf made of storm.","Gale Line","Dreadform"),
 ("Emberwick","Ember",2,2,3,"Common","","A spark that learned to walk on its own.","Cinder Line","Spawn"),
 ("Ashmane Lion","Ember",4,4,3,"Rare","Frenzy","Its mane leaves scorch marks on the doorframe.","Cinder Line","Stalker"),
 ("The Kiln Sovereign","Ember/Storm",6,6,4,"Epic","Frenzy, Armoured 1","Its crown was fired in lightning and cooled in rain.","Cinder Line","Dreadform"),
 ("Sparkwren","Storm",1,2,1,"Common","","It nests on the weathervane and sings in static."),
 ("Static Ferret","Storm",2,2,2,"Common","Frenzy","Pet it once. Your hair will remember."),
 ("Hailstone Imp","Storm",2,3,2,"Common","","It throws the ice it was born from."),
 ("Cinder Hare","Ember",3,4,2,"Common","Frenzy","It leaves burning footprints across the stubble fields."),
 ("Gustwing Harrier","Storm",3,2,2,"Rare","Frenzy, Stalk","It rides the wind you cannot feel yet."),
 ("Thunderbelly Toad","Storm",4,4,5,"Common","","When it croaks, the windows rattle."),
 ("Smoulder Bear","Ember",4,5,4,"Common","Guard","It sleeps on banked coals and wakes up cranky."),
 ("Boltjaw Wolf","Storm",5,6,3,"Common","Frenzy","It bites the lightning first."),
 ("Pyre Monk","Ember",5,5,4,"Rare","Drain","He feeds the flame and the flame feeds him."),
 ("Stormglass Wyvern","Storm",6,7,4,"Rare","Frenzy","Its wings are panes of fused sand, still crackling."),
 ("Cloudcrusher Ox","Storm",7,6,6,"Epic","Guard, Frenzy","It drags the thunderheads across the sky like a plough."),
 ("The Eye of the Gale","Storm",9,9,7,"Mythic","Frenzy","At the centre, it is perfectly calm, and it is looking at you."),
],
"Ironcrypt": [
 ("Bolt Grub","Iron",1,1,1,"Common","Armoured 1","It chews through rivets and grows its shell from them.","Rivet Line","Spawn"),
 ("Plated Gravewarden","Iron",3,1,5,"Rare","Guard, Armoured 1","It guards the crypt door from both sides.","Rivet Line","Stalker"),
 ("The Bulwark Abbot","Iron",6,4,6,"Epic","Guard, Armoured 2","His vows are bolted on.","Rivet Line","Dreadform"),
 ("Coffin Nail Imp","Iron",2,2,3,"Common","","It pulls the nails out one at a time, very slowly.","Coffin Line","Spawn"),
 ("Casket Knight","Iron/Bone",4,4,3,"Rare","Armoured 1","It was buried in full armour, and it intends to use it.","Coffin Line","Stalker"),
 ("The Sarcophagus King","Iron/Bone",7,7,6,"Mythic","Guard, Armoured 2","His tomb was built to keep thieves out. It was not built to keep him in.","Coffin Line","Dreadform"),
 ("Tin Moth","Iron",1,1,2,"Common","","Its wings clink like spoons in a drawer."),
 ("Lockjaw Beetle","Iron",2,1,3,"Common","Armoured 1","Once it closes its jaws, you will need a locksmith."),
 ("Cast-Iron Cherub","Iron",2,2,2,"Common","Guard","It was a fountain once. It still weeps rust."),
 ("Gate Gargoyle","Bone",3,2,5,"Common","Guard","It sits so still that the pigeons trust it. Briefly."),
 ("Mausoleum Mule","Iron",3,3,4,"Common","","It hauls the coffins up the hill and the ghosts back down."),
 ("Chainmail Wraith","Iron",3,2,3,"Rare","Armoured 1, Stalk","You hear its links rattle a moment too late."),
 ("Crypt Ram","Iron",4,5,3,"Common","","Every vault door has a dent shaped like its head."),
 ("Portcullis Troll","Iron",5,4,7,"Common","Guard","It lifts the gate for nobody, and it lowers it on everybody."),
 ("Reliquary Golem","Iron",5,3,6,"Rare","Armoured 2","Saints' bones rattle inside its chest."),
 ("Anvil Chaplain","Iron",6,4,6,"Rare","Armoured 1, Drain","He blesses every blade by striking it."),
 ("Ossified Juggernaut","Bone/Iron",8,7,8,"Epic","Armoured 2","It stopped growing flesh centuries ago. It never stopped growing."),
 ("The Last Lock","Iron",9,6,11,"Mythic","Guard, Armoured 2","Behind it is the end of every key."),
],
"Moonless": [
 ("Lamplighter's Ghost","Spirit",1,1,2,"Common","","He still makes his rounds, though the lamps are electric now."),
 ("Crossroads Crow","Spirit",1,1,1,"Common","Stalk","It waits where the roads meet and remembers who chose which way."),
 ("Night Porter","Bone",2,1,3,"Common","Guard","He will take your bags. He will not say where."),
 ("Wandering Bellringer","Spirit",2,2,3,"Common","","He rings the hour in towns that no longer exist."),
 ("Hitchhiker Shade","Spirit",3,3,3,"Common","Frenzy","It is always ahead of you on the road, thumb out."),
 ("Pale Courier","Moon",3,4,3,"Common","","It delivers letters that were never sent."),
 ("Witchlight Wisp","Moon",3,2,2,"Rare","Stalk, Drain","Follow it, and you will find exactly what it wants you to find."),
 ("Midnight Toll-Keeper","Bone",4,3,7,"Common","Guard","The bridge is free. Crossing back is not."),
 ("Clockless Hound","Moon",4,4,3,"Rare","Frenzy","It arrives at the hour that is not on any clock."),
 ("The Thirteenth Guest","Spirit",5,5,3,"Rare","Stalk","Count the chairs. Count the guests. Count again."),
 ("Moonwell Stag","Moon",6,5,6,"Epic","Guard, Drain","It drinks from the reflection, never the water."),
 ("The Hour Itself","Moon",8,7,7,"Mythic","Stalk, Drain","When it strikes, every clock in the world stops to listen."),
],
}

def build():
    cards, n = [], 0
    for domain, rows in CARDS.items():
        for row in rows:
            name, elements, cost, atk, hp, rarity, kw, flavour, *rest = row
            n += 1
            keywords = [k.strip() for k in kw.split(",") if k.strip()]
            card = {
                "id": f"{PREFIX}-{n:03d}", "name": name, "set": SET, "type": "Monster",
                "domain": domain, "elements": elements.split("/"), "cost": cost,
                "rarity": rarity, "keywords": keywords,
                "text": " ".join(k + "." for k in keywords), "flavour": flavour,
                "maxCopies": 1 if rarity == "Mythic" else 2, "attack": atk, "health": hp,
            }
            if rest:
                card["line"], card["form"] = rest
            cards.append(card)
    return cards

if __name__ == "__main__":
    cards = build()
    OUT.write_text(json.dumps({"set": SET, "version": "0.1", "cards": cards}, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {len(cards)} cards to {OUT.relative_to(OUT.parent.parent)}")
