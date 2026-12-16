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
from wavegen import E, effect_texts

OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "witching-hour.json"
SET = "The Witching Hour"
PREFIX = "WH"

# tuple: (name, elements, cost, attack, health, rarity, keywords, flavour[, line, form])
# elements and keywords are "/"- and ","-separated strings; "" means none.
CARDS = {
"Umbral": [
 ("Hushling","Shadow",1,1,1,"Common","Stalk","It holds its breath so you will not hear yours.","Hush Line","Spawn"),
 ("Whisperjack","Shadow",3,3,2,"Rare","Stalk","It repeats your secrets to the next room.","Hush Line","Stalker"),
 ("The Quiet Choir","Shadow/Spirit",6,5,5,"Epic","Stalk","A hundred mouths, and not one of them has ever made a sound.","Hush Line","Dreadform"),
 ("Wickwisp","Spirit",2,2,2,"Common","","It burns without heat, and it burns for you.","Lamplight Line","Spawn"),
 ("Smokeglass Widow","Shadow",4,3,3,"Rare","Stalk","Her veil is the soot on every chimney glass.","Lamplight Line","Stalker"),
 ("Lady of Unlit Lamps","Shadow/Moon",7,6,5,"Mythic","Stalk, Frenzy","Every lamp she passes forgets how to be lit.","Lamplight Line","Dreadform"),
 ("Keyhole Watcher","Spirit",1,1,2,"Common","","It has seen every room in the house. From the outside."),
 ("Coat-Rack Stranger","Shadow",2,2,1,"Common","Stalk","Count the coats in the hall. Now count them again."),
 ("Drapery Moth","Spirit",2,1,3,"Common","Guard","It hides in the folds you never shake out."),
 ("Vespertine Scribe","Moon",3,3,4,"Common","","It writes down what the dark says, word for word."),
 ("Shuttered Hound","Shadow",3,5,2,"Common","Stalk","It waits behind the shutters you swore you closed."),
 ("Gaslight Shade","Spirit",3,2,2,"Rare","Frenzy","It was never here. You must be imagining things."),
 ("Penumbra Fox","Shadow",4,5,4,"Common","","Half of it is always somewhere else."),
 ("Unlit Hallway Thing","Shadow",4,3,2,"Rare","Stalk, Frenzy","The hallway is longer at night. Something lives in the extra."),
 ("Velvet Strangler","Shadow",5,5,3,"Rare","Stalk","Soft hands. Patient hands."),
 ("Eyeless Choirboy","Spirit",5,3,6,"Rare","Guard","He sings the harmony to a hymn nobody else can hear."),
 ("Moonsick Archivist","Moon",6,4,6,"Epic","Guard, Drain","She files every nightmare under the dreamer's name."),
 ("The Understairs","Shadow",8,7,7,"Mythic","Stalk","Every house has one. Every house is hiding it."),
],
"Bloodmoon": [
 ("Thistlefang","Venom",1,2,1,"Common","Frenzy","Even its fur is hungry.","Thorn Line","Spawn"),
 ("Briartooth Stalker","Venom",3,3,2,"Rare","Frenzy","It leaves a trail of red thorns and redder footprints.","Thorn Line","Stalker"),
 ("The Bramble Countess","Venom/Blood",6,5,5,"Epic","Frenzy, Drain","Her hedge maze has only one exit, and she is standing in it.","Thorn Line","Dreadform"),
 ("Ticklet","Blood",2,1,3,"Common","Drain","Small enough to miss. Thirsty enough to matter.","Harvest Line","Spawn"),
 ("Gorged Tick-Knight","Blood",4,3,4,"Rare","Drain, Guard","Its armour is swollen from the last siege.","Harvest Line","Stalker"),
 ("Mother of the Red Harvest","Blood",7,6,6,"Mythic","Drain, Guard","Every autumn she counts the village. Every spring there are fewer.","Harvest Line","Dreadform"),
 ("Bloodmoth","Blood",1,1,1,"Common","Drain","It is drawn to the warmest light in the room: you."),
 ("Fang Pilgrim","Blood",2,3,2,"Common","","It walks to the red moon every night and never arrives."),
 ("Scarlet Jackal","Blood",2,2,2,"Common","Frenzy","It laughs before the hunt and after it."),
 ("Tithe Collector","Venom",3,3,3,"Common","Drain","One tenth of everything. Including you."),
 ("Vein-Lantern Ghoul","Blood",3,2,2,"Rare","Frenzy, Drain","It lights its way with what it has already taken."),
 ("Hemlock Butcher","Venom",4,5,3,"Common","","He seasons the meat himself."),
 ("Crimson Lancer","Blood",4,4,2,"Rare","Frenzy","It charges at the first scent of a wound."),
 ("Feastday Ogre","Blood",5,6,4,"Common","","Every day is a feast day if you are not picky."),
 ("Saint of Small Cuts","Blood",5,4,4,"Rare","Drain","Her blessing stings. Her blessing lasts."),
 ("Moonglut Boar","Moon",6,8,3,"Rare","Frenzy","It eats the moonlight off the fields and is still hungry."),
 ("Redwater Wyrm","Blood",6,5,4,"Epic","Frenzy, Drain","The river ran red for a week. Then the river moved."),
 ("The Hungering Bishop","Blood",8,7,7,"Mythic","Frenzy, Drain","He says grace before every meal. The meal says it too."),
],
"Gravebloom": [
 ("Funeral Lily","Grave",1,0,3,"Common","Guard","It blooms only on fresh soil.","Lily Line","Spawn"),
 ("Lilyhusk Matron","Grave",3,1,5,"Rare","Guard","She tends the newest graves like a nursery.","Lily Line","Stalker"),
 ("The Mourning Bloom","Grave",6,4,7,"Epic","Guard, Drain","Its petals weep, and the weeping waters the field.","Lily Line","Dreadform"),
 ("Knucklebone Pup","Bone",2,2,3,"Common","","It buries the bones it loves. It loves all of them.","Ossuary Line","Spawn"),
 ("Marrowhound","Bone",4,4,3,"Rare","Armoured 1","It has learned to wear its meals.","Ossuary Line","Stalker"),
 ("The Bone Orchard","Bone/Grave",7,6,7,"Mythic","Guard, Armoured 1","The trees grow in rows of ribs, and the fruit is never ripe.","Ossuary Line","Dreadform"),
 ("Wormcandle","Grave",1,1,2,"Common","","It burns down into the earth, and lights the way for things below."),
 ("Barrow Wren","Spirit",2,1,3,"Common","Guard","It sings the names on the headstones so they are not lost."),
 ("Root-Bound Mourner","Grave",2,2,3,"Common","","She stood at the grave so long that she took root."),
 ("Headstone Tortoise","Bone",3,1,5,"Common","Guard","Its shell is engraved with someone else's dates."),
 ("Gravemoss Elk","Grave",3,3,4,"Common","","Moss grows on the north side of it, and on the inside."),
 ("Sexton Crow","Spirit",3,2,2,"Rare","Frenzy","It rings the bell for funerals that have not happened yet."),
 ("Mildew Giant","Grave",4,1,7,"Common","Guard","It is mostly damp, and entirely patient."),
 ("Rotwood Stag","Grave",5,5,5,"Common","","Its antlers are branches. Its branches bear mushrooms."),
 ("Bonepicker Abbess","Bone",5,3,6,"Rare","Drain","She takes only what the dead no longer need."),
 ("Hollow Orchard Bear","Grave",6,6,5,"Rare","Guard","It hibernates in the hollow of a dead oak, and so does everything it catches."),
 ("Cemetery Willow","Grave",7,4,10,"Epic","Guard","Do not nap beneath it."),
 ("The Gardener Below","Grave/Bone",9,7,10,"Mythic","Guard, Drain","Everything planted eventually returns to her."),
],
"Abyssal": [
 ("Brinelet","Abyss",1,1,2,"Common","","It tastes like tears and pennies.","Brine Line","Spawn"),
 ("Saltjaw Lurker","Abyss",3,3,3,"Rare","Guard","It grinds shipwrecks into sand.","Brine Line","Stalker"),
 ("The Brine Bishop","Abyss",7,5,8,"Mythic","Guard, Drain","He baptises by full immersion, and he does not let go.","Brine Line","Dreadform"),
 ("Frostfry","Frost",2,1,3,"Common","Armoured 1","Hatched under the ice and never once warm.","Rime Line","Spawn"),
 ("Glacier Eel","Frost",4,3,4,"Rare","Armoured 1","It swims through ice the way others swim through water.","Rime Line","Stalker"),
 ("Hoarfrost Leviathan","Frost/Abyss",6,5,6,"Epic","Guard, Armoured 1","When it surfaces, the harbour freezes around it.","Rime Line","Dreadform"),
 ("Bilge Wisp","Abyss",1,1,1,"Common","Stalk","Every ship carries one. Most crews never meet it."),
 ("Lighthouse Crab","Abyss",2,1,4,"Common","Guard","It keeps the light lit so the ships come closer."),
 ("Kelp Widow","Abyss",2,2,3,"Common","","She still waits on the rocks. The rocks are underwater now."),
 ("Shiver Seal","Frost",3,2,5,"Common","","It barks like a drowning sailor, just to watch you dive in."),
 ("Pressure Ray","Abyss",3,3,2,"Rare","Stalk","It is flat because the deep pressed it that way."),
 ("Wreck Hermit","Abyss",4,2,7,"Common","Guard","It lives in a sunken carriage and will not move out."),
 ("Icebound Pilgrim","Frost",4,3,3,"Rare","Armoured 2","She walked into the sea in winter, and the sea kept her well."),
 ("Undertow Serpent","Abyss",5,5,5,"Common","","It does not bite. It only pulls."),
 ("Drowned Organist","Abyss",5,3,6,"Rare","Guard","He still plays for the flooded cathedral. The fish attend."),
 ("Choir of the Sunk Bell","Abyss",6,5,6,"Rare","Drain","They sing the tide in, and the tide brings them more voices."),
 ("Blackwater Kraken","Abyss",8,7,8,"Epic","Guard","Nobody has seen all of it at once."),
 ("The Tide That Forgets","Abyss/Frost",9,7,9,"Mythic","Guard, Armoured 2","It takes the shoreline and leaves no memory of the town."),
],
"Stormhowl": [
 ("Squallkit","Storm",1,1,1,"Common","Frenzy","Born in a downpour and already running.","Gale Line","Spawn"),
 ("Thunderlope","Storm",3,3,2,"Rare","Frenzy","Its hooves strike before you hear them.","Gale Line","Stalker"),
 ("The Howling Front","Storm",7,7,5,"Mythic","Frenzy","It is not a storm with a wolf in it. It is a wolf made of storm.","Gale Line","Dreadform"),
 ("Emberwick","Ember",2,2,3,"Common","","A spark that learned to walk on its own.","Cinder Line","Spawn"),
 ("Ashmane Lion","Ember",4,3,3,"Rare","Frenzy","Its mane leaves scorch marks on the doorframe.","Cinder Line","Stalker"),
 ("The Kiln Sovereign","Ember/Storm",6,5,4,"Epic","Frenzy, Armoured 1","Its crown was fired in lightning and cooled in rain.","Cinder Line","Dreadform"),
 ("Sparkwren","Storm",1,2,1,"Common","","It nests on the weathervane and sings in static."),
 ("Static Ferret","Storm",2,2,2,"Common","Frenzy","Pet it once. Your hair will remember."),
 ("Hailstone Imp","Storm",2,3,2,"Common","","It throws the ice it was born from."),
 ("Cinder Hare","Ember",3,4,2,"Common","Frenzy","It leaves burning footprints across the stubble fields."),
 ("Gustwing Harrier","Storm",3,2,1,"Rare","Frenzy, Stalk","It rides the wind you cannot feel yet."),
 ("Thunderbelly Toad","Storm",4,4,5,"Common","","When it croaks, the windows rattle."),
 ("Smoulder Bear","Ember",4,5,4,"Common","Guard","It sleeps on banked coals and wakes up cranky."),
 ("Boltjaw Wolf","Storm",5,6,3,"Common","Frenzy","It bites the lightning first."),
 ("Pyre Monk","Ember",5,4,4,"Rare","Drain","He feeds the flame and the flame feeds him."),
 ("Stormglass Wyvern","Storm",6,7,4,"Rare","Frenzy","Its wings are panes of fused sand, still crackling."),
 ("Cloudcrusher Ox","Storm",7,6,5,"Epic","Guard, Frenzy","It drags the thunderheads across the sky like a plough."),
 ("The Eye of the Gale","Storm",9,8,7,"Mythic","Frenzy","At the centre, it is perfectly calm, and it is looking at you."),
],
"Ironcrypt": [
 ("Bolt Grub","Iron",1,1,1,"Common","Armoured 1","It chews through rivets and grows its shell from them.","Rivet Line","Spawn"),
 ("Plated Gravewarden","Iron",3,1,4,"Rare","Guard, Armoured 1","It guards the crypt door from both sides.","Rivet Line","Stalker"),
 ("The Bulwark Abbot","Iron",6,4,5,"Epic","Guard, Armoured 2","His vows are bolted on.","Rivet Line","Dreadform"),
 ("Coffin Nail Imp","Iron",2,2,3,"Common","","It pulls the nails out one at a time, very slowly.","Coffin Line","Spawn"),
 ("Casket Knight","Iron/Bone",4,3,3,"Rare","Armoured 1","It was buried in full armour, and it intends to use it.","Coffin Line","Stalker"),
 ("The Sarcophagus King","Iron/Bone",7,6,6,"Mythic","Guard, Armoured 2","His tomb was built to keep thieves out. It was not built to keep him in.","Coffin Line","Dreadform"),
 ("Tin Moth","Iron",1,1,2,"Common","","Its wings clink like spoons in a drawer."),
 ("Lockjaw Beetle","Iron",2,1,3,"Common","Armoured 1","Once it closes its jaws, you will need a locksmith."),
 ("Cast-Iron Cherub","Iron",2,2,2,"Common","Guard","It was a fountain once. It still weeps rust."),
 ("Gate Gargoyle","Bone",3,2,4,"Common","Guard","It sits so still that the pigeons trust it. Briefly."),
 ("Mausoleum Mule","Iron",3,3,4,"Common","","It hauls the coffins up the hill and the ghosts back down."),
 ("Chainmail Wraith","Iron",3,2,2,"Rare","Armoured 1, Stalk","You hear its links rattle a moment too late."),
 ("Crypt Ram","Iron",4,5,3,"Common","","Every vault door has a dent shaped like its head."),
 ("Portcullis Troll","Iron",5,4,6,"Common","Guard","It lifts the gate for nobody, and it lowers it on everybody."),
 ("Reliquary Golem","Iron",5,3,5,"Rare","Armoured 2","Saints' bones rattle inside its chest."),
 ("Anvil Chaplain","Iron",6,4,5,"Rare","Armoured 1, Drain","He blesses every blade by striking it."),
 ("Ossified Juggernaut","Bone/Iron",8,7,7,"Epic","Armoured 2","It stopped growing flesh centuries ago. It never stopped growing."),
 ("The Last Lock","Iron",9,6,10,"Mythic","Guard, Armoured 2","Behind it is the end of every key."),
],
"Moonless": [
 ("Lamplighter's Ghost","Spirit",1,1,2,"Common","","He still makes his rounds, though the lamps are electric now."),
 ("Crossroads Crow","Spirit",1,1,1,"Common","Stalk","It waits where the roads meet and remembers who chose which way."),
 ("Night Porter","Bone",2,1,3,"Common","Guard","He will take your bags. He will not say where."),
 ("Wandering Bellringer","Spirit",2,2,3,"Common","","He rings the hour in towns that no longer exist."),
 ("Hitchhiker Shade","Spirit",3,3,3,"Common","Frenzy","It is always ahead of you on the road, thumb out."),
 ("Pale Courier","Moon",3,4,3,"Common","","It delivers letters that were never sent."),
 ("Witchlight Wisp","Moon",3,2,1,"Rare","Stalk, Drain","Follow it, and you will find exactly what it wants you to find."),
 ("Midnight Toll-Keeper","Bone",4,3,6,"Common","Guard","The bridge is free. Crossing back is not."),
 ("Clockless Hound","Moon",4,3,3,"Rare","Frenzy","It arrives at the hour that is not on any clock."),
 ("The Thirteenth Guest","Spirit",5,4,3,"Rare","Stalk","Count the chairs. Count the guests. Count again."),
 ("Moonwell Stag","Moon",6,5,5,"Epic","Guard, Drain","It drinks from the reflection, never the water."),
 ("The Hour Itself","Moon",8,7,6,"Mythic","Stalk, Drain","When it strikes, every clock in the world stops to listen."),
],
}

# Named abilities, added after the first review ("make every card feel
# unique"). Each entry: effect (see effects.js), then the Attack and Health
# change that pays for it. Cards not listed keep only their keywords: they are
# the stat-efficient baseline, as in First Night.
def A(name, when, kind, n=None, **rest):
    return E(kind, n, when=when, name=name, **rest)
def T(name, attack, health, *keywords):
    return {"name": name, "attack": attack, "health": health, **({"keywords": list(keywords)} if keywords else {})}

ABILITIES = {
 # Umbral
 "Hushling": (A("Whispered Name","strike","shock",1), 0, 0),
 "Whisperjack": (A("Overheard","strike","draw",1), -1, 0),
 "The Quiet Choir": (A("Hush Falls","strike","weaken",2), 0, -1),
 "Wickwisp": (A("Last Flicker","death","draw",1), -1, 0),
 "Smokeglass Widow": (A("Soot Veil","strike","weaken",1), 0, -1),
 "Lady of Unlit Lamps": (A("Snuff the Lamps","dawn","ping",2), -1, -1),
 "Keyhole Watcher": (A("Peep","summon","reveal"), 0, 0),
 "Coat-Rack Stranger": (A("Empty Coat","death","spawn",token=T("Empty Coat",1,1,"Stalk")), -1, 0),
 "Vespertine Scribe": (A("Transcribe","summon","draw",1), -1, -1),
 "Gaslight Shade": (A("Doubt","summon","weaken",2), 0, -1),
 "Penumbra Fox": (A("Half Here","strike","grow",1), -1, 0),
 "Unlit Hallway Thing": (A("The Hallway Lengthens","death","ping",2), -1, 0),
 "Velvet Strangler": (A("Patient Hands","strike","weaken",2), -1, 0),
 "Eyeless Choirboy": (A("Unheard Hymn","dawn","heal",1), 0, -1),
 "Moonsick Archivist": (A("Filed Nightmare","summon","draw",1), 0, -1),
 "The Understairs": (A("Something Below","dawn","spawn",token=T("Understairs Thing",2,1,"Stalk")), -1, -1),
 # Bloodmoon
 "Briartooth Stalker": (A("Taste of Blood","strike","grow",1), -1, 0),
 "The Bramble Countess": (A("Thorn Court","summon","spawn",token=T("Thorn Courtier",1,1,"Frenzy")), 0, -1),
 "Ticklet": (A("Swollen Pop","death","heal",2), 0, -1),
 "Gorged Tick-Knight": (A("Burst Gorge","death","heal",3), 0, -1),
 "Mother of the Red Harvest": (A("Harvest Tithe","dawn","drain",1), -1, -1),
 "Fang Pilgrim": (A("Pilgrim's Sip","strike","heal",1), 0, 0),
 "Scarlet Jackal": (A("Last Laugh","death","shock",1), 0, 0),
 "Tithe Collector": (A("Collect the Tithe","summon","drain",1), 0, -1),
 "Hemlock Butcher": (A("Tenderise","summon","ping",1), -1, 0),
 "Crimson Lancer": (A("Impale","strike","shock",1), -1, 0),
 "Feastday Ogre": (A("Leftovers","death","spawn",token=T("Leftover Ghoul",2,2)), -1, -1),
 "Saint of Small Cuts": (A("Small Cuts","dawn","ping",1), -1, -1),
 "Redwater Wyrm": (A("Red Tide","death","sweep",1), -1, 0),
 "The Hungering Bishop": (A("Second Helping","strike","grow",1), 0, -1),
 # Gravebloom
 "Funeral Lily": (A("Last Petal","death","heal",2), 0, 0),
 "Lilyhusk Matron": (A("Tend the Newborn","dawn","mend",1), 0, -1),
 "The Mourning Bloom": (A("Weeping Seed","death","spawn",token=T("Weeping Sprout",2,2,"Guard")), 0, -1),
 "Knucklebone Pup": (A("Buried Treat","death","spawn",token=T("Buried Bone",1,1)), 0, -1),
 "Marrowhound": (A("Gnaw","strike","heal",2), -1, 0),
 "The Bone Orchard": (A("Rib Sapling","dawn","spawn",token=T("Rib Sapling",1,2,"Guard")), 0, -2),
 "Wormcandle": (A("Burn Down","death","heal",2), 0, 0),
 "Barrow Wren": (A("Sing the Names","summon","heal",2), 0, 0),
 "Gravemoss Elk": (A("Moss Grows","dawn","mend",1), 0, -1),
 "Sexton Crow": (A("Tolls for Thee","death","draw",1), 0, -1),
 "Mildew Giant": (A("Spore Burst","death","ping",2), 0, -1),
 "Rotwood Stag": (A("Mushroom Ring","death","spawn",token=T("Mushroom Fawn",2,2)), -1, 0),
 "Bonepicker Abbess": (A("Pick Clean","summon","mend",2), 0, -1),
 "Hollow Orchard Bear": (A("Hibernate","dawn","heal",2), 0, -1),
 "Cemetery Willow": (A("Weeping Branches","dawn","ping",1), 0, -2),
 "The Gardener Below": (A("Everything Returns","death","spawn",token=T("Seedling of the Below",3,3,"Guard")), 0, -1),
 # Abyssal
 "Saltjaw Lurker": (A("Salt Spray","death","ping",1), 0, -1),
 "The Brine Bishop": (A("Full Immersion","summon","fortify",1), 0, -1),
 "Glacier Eel": (A("Numbing Bite","strike","weaken",1), 0, -1),
 "Hoarfrost Leviathan": (A("The Harbour Freezes","dawn","fortify",1), 0, -1),
 "Bilge Wisp": (A("Message in a Bottle","death","draw",1), 0, 0),
 "Lighthouse Crab": (A("Sweep the Light","summon","reveal"), 0, 0),
 "Kelp Widow": (A("Tangle","summon","weaken",1), 0, -1),
 "Pressure Ray": (A("Crush Depth","strike","weaken",1), -1, 0),
 "Icebound Pilgrim": (A("Cold Comfort","dawn","heal",1), 0, -1),
 "Undertow Serpent": (A("Pull Under","strike","weaken",2), -1, 0),
 "Drowned Organist": (A("Organ Swell","dawn","mend",1), 0, -1),
 "Choir of the Sunk Bell": (A("Tidal Hymn","summon","heal",3), 0, -1),
 "Blackwater Kraken": (A("Tentacles","dawn","ping",2), -1, -2),
 "The Tide That Forgets": (A("Forgotten Shore","death","sweep",2), 0, -1),
 # Stormhowl
 "Thunderlope": (A("Thunderclap","strike","shock",1), -1, 0),
 "The Howling Front": (A("Gale Force","strike","ping",2), 0, -1),
 "Emberwick": (A("Spark Out","death","ping",1), 0, -1),
 "Ashmane Lion": (A("Mane Flares","strike","grow",1), 0, -1),
 "The Kiln Sovereign": (A("Kiln Heat","dawn","shock",1), -1, -1),
 "Sparkwren": (A("Last Spark","death","shock",1), 0, 0),
 "Hailstone Imp": (A("Hailstone","summon","ping",1), -1, 0),
 "Gustwing Harrier": (A("Tailwind","strike","shock",1), -1, 0),
 "Thunderbelly Toad": (A("Croak","dawn","shock",1), 0, -2),
 "Smoulder Bear": (A("Banked Coals","death","ping",2), -1, 0),
 "Pyre Monk": (A("Feed the Flame","dawn","heal",2), 0, -1),
 "Stormglass Wyvern": (A("Shatterwing","summon","ping",1), -1, 0),
 "Cloudcrusher Ox": (A("Thunderhead Collapse","death","sweep",1), -1, 0),
 "The Eye of the Gale": (A("Calm Centre","dawn","ping",2), -1, -1),
 # Ironcrypt
 "Plated Gravewarden": (A("Close Ranks","summon","fortify",1), 0, -1),
 "The Bulwark Abbot": (A("Bolted Vows","dawn","fortify",1), 0, -1),
 "Coffin Nail Imp": (A("Last Nail","death","shock",1), 0, -1),
 "Casket Knight": (A("Empty Armour","death","spawn",token=T("Empty Armour",2,1,"Armoured 1")), 0, -1),
 "The Sarcophagus King": (A("Royal Guard","dawn","spawn",token=T("Tomb Guard",1,2,"Guard")), -1, -1),
 "Cast-Iron Cherub": (A("Rusty Tears","death","heal",2), 0, 0),
 "Gate Gargoyle": (A("Stone Watch","summon","reveal"), 0, -1),
 "Mausoleum Mule": (A("Hauls Back","death","draw",1), 0, -1),
 "Chainmail Wraith": (A("Rattle","strike","weaken",1), 0, -1),
 "Crypt Ram": (A("Battering","strike","shock",1), -1, 0),
 "Reliquary Golem": (A("Saint's Bones","death","heal",3), 0, -1),
 "Anvil Chaplain": (A("Strike the Anvil","dawn","mend",1), 0, -1),
 "Ossified Juggernaut": (A("Ossify","strike","grow",1), 0, -1),
 "The Last Lock": (A("Final Seal","dawn","fortify",2), 0, -1),
 # Moonless
 "Lamplighter's Ghost": (A("Light the Lamps","summon","reveal"), 0, 0),
 "Crossroads Crow": (A("Wrong Turn","death","shock",1), 0, 0),
 "Wandering Bellringer": (A("Ring the Hour","dawn","heal",1), 0, -1),
 "Pale Courier": (A("Unsent Letter","summon","draw",1), -1, -1),
 "Midnight Toll-Keeper": (A("Toll Paid","death","drain",2), 0, -1),
 "Clockless Hound": (A("Off the Clock","strike","grow",1), 0, -1),
 "The Thirteenth Guest": (A("Unwelcome","summon","weaken",2), -1, 0),
 "Moonwell Stag": (A("Reflection","dawn","heal",2), 0, -1),
 "The Hour Itself": (A("Midnight Strikes","dawn","shock",2), -1, -1),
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
                "rarity": rarity, "keywords": keywords, "text": "", "flavour": flavour,
                "maxCopies": 1 if rarity == "Mythic" else 2, "attack": atk, "health": hp,
            }
            if name in ABILITIES:
                effect, da, dh = ABILITIES.pop(name)
                card["effect"], card["attack"], card["health"] = effect, atk + da, hp + dh
            if rest:
                card["line"], card["form"] = rest
            cards.append(card)
    assert not ABILITIES, f"abilities for unknown cards: {list(ABILITIES)}"
    for card, text in zip(cards, effect_texts(cards)):
        card["text"] = " ".join([k + "." for k in card["keywords"]] + ([text] if text else []))
    return cards

if __name__ == "__main__":
    cards = build()
    OUT.write_text(json.dumps({"set": SET, "version": "0.1", "cards": cards}, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {len(cards)} cards to {OUT.relative_to(OUT.parent.parent)}")
