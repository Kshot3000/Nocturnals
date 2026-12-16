#!/usr/bin/env python3
"""Set 6 generator: emits data/before-dawn.json.

"Before Dawn" is the sixth wave and completes the 600-card target: the last hour
of the night, when every monster hurries home. Same rules as The Long
Procession: generic keywords plus at most one data-driven effect (effects.js).
Art is a separate pipeline step; see docs/BEFORE-DAWN.md."""
from wavegen import E, A, T, write

SET = "Before Dawn"
PREFIX = "BD"

# Monster: ("M", name, elements, cost, atk, hp, rarity, keywords, flavour, effect|None[, line, form])
# Spell:   (type, name, elements, cost, rarity, effect, flavour)
CARDS = {
"Umbral": [
 ("M","Dewshade","Shadow",1,1,1,"Common","Stalk","It hides in the last long shadow of the morning.",None,"Twilight Line","Spawn"),
 ("M","Greying Stalker","Shadow",3,3,3,"Rare","Stalk","The sky is paling. It hunts faster.",None,"Twilight Line","Stalker"),
 ("M","The Final Shadow","Shadow/Moon",7,6,6,"Mythic","Stalk, Guard","When the sun rises, it is the one shadow that stays.",None,"Twilight Line","Dreadform"),
 ("M","Shutter Bat","Shadow",2,2,3,"Common","","It sleeps behind the shutters you open each morning.",None),
 ("M","Curfew Wraith","Spirit",4,4,5,"Common","Guard","Home before light. It enforces that.",None),
 ("M","Last Lamp Ghost","Spirit",6,5,6,"Rare","Stalk","It blows out the street lamps one by one, behind you.",None),
 ("M","Sleepwalker","Spirit",3,2,3,"Common","","It walks you back to bed and keeps what it found.",E("draw",1)),
 ("M","Pre-Dawn Prowler","Shadow",5,4,4,"Rare","Stalk","The last hunt of the night is always the worst.",E("ping",2)),
 ("Rite","Draw the Curtains","Shadow",2,"Common",E("stalk"),"Keep the light out a little longer."),
 ("Rite","Gone by Morning","Shadow",3,"Rare",E("bounce",maxCost=4),"Check the bed. Check under it."),
 ("Relic","Blackout Blind","Shadow",3,"Rare",E("draw",1),"Through it, the morning never comes."),
 ("Nightmare","Endless Night","Shadow/Moon",7,"Mythic",E("draw",5),"The dawn was cancelled. Nobody told the sun."),
],
"Bloodmoon": [
 ("M","Dawn Tick","Blood",1,1,2,"Common","Drain","It drinks one last drop before the light.",None,"Sunrise Line","Spawn"),
 ("M","Red Sky Hound","Blood",3,3,3,"Rare","Frenzy","Red sky at morning. Shepherds, run.",None,"Sunrise Line","Stalker"),
 ("M","The Bloodred Dawn","Blood/Ember",6,6,5,"Epic","Frenzy, Drain","The sunrise is red because it ate first.",None,"Sunrise Line","Dreadform"),
 ("M","Gorged Bat","Blood",2,2,3,"Common","","Too full to fly home. Not too full to bite.",None),
 ("M","Last Supper Ghoul","Blood",4,5,3,"Common","Frenzy","It eats fast. Dawn is coming.",None),
 ("M","Crimson Rooster","Blood",5,5,4,"Rare","Drain","It crows at dawn, and the dawn bleeds.",None),
 ("M","Hurried Feeder","Blood",2,2,1,"Common","Frenzy","It has one bite left before sunrise.",E("heal",2)),
 ("M","Dawnflayer","Venom",5,4,4,"Epic","Frenzy","It strips the night away with its claws.",E("shock",2)),
 ("Rite","One Last Bite","Blood",1,"Common",E("drain",1),"Just one. Then home."),
 ("Rite","Bloodlust Before Dawn","Blood",3,"Rare",E("rally",attack=2),"No time left. Everything at once."),
 ("Relic","Red Sun Charm","Blood",3,"Rare",E("shock",1),"It glows hotter as the night runs out."),
 ("Nightmare","The Sun Rises Red","Blood/Ember",7,"Mythic",E("drain",6),"Every drop spilled tonight rises with the sun."),
],
"Gravebloom": [
 ("M","Dew Sprout","Grave",1,0,3,"Common","Guard","It drinks the morning dew from the gravestones.",None,"Morning Glory Line","Spawn"),
 ("M","Morning Glory Wight","Grave",3,3,3,"Rare","Guard","Its flowers open at dawn. So do the graves.",None,"Morning Glory Line","Stalker"),
 ("M","The Garden at First Light","Grave/Spirit",7,5,9,"Mythic","Guard, Drain","Everything that died tonight blooms by morning.",None,"Morning Glory Line","Dreadform"),
 ("M","Rooting Hog","Grave",2,3,2,"Common","","It digs up whatever was buried last night.",None),
 ("M","Fog-Bank Ghoul","Grave",4,4,5,"Common","","It rolls in from the cemetery with the morning mist.",None),
 ("M","Mossy Colossus","Grave",6,4,8,"Rare","Guard","It has slept through a thousand dawns.",None),
 ("M","Early Gardener","Bone",3,2,3,"Common","","She is up before the sun, digging.",E("mend",1)),
 ("M","Dawn Mourner","Spirit",5,3,6,"Rare","Guard","She returns to the grave at first light, every day.",E("heal",3)),
 ("Rite","Morning Dew","Grave",1,"Common",E("mend",3),"Fresh as the first day. Cold as the last."),
 ("Rite","Unearth","Grave",3,"Rare",E("raise"),"Whatever was buried at midnight comes up at dawn."),
 ("Relic","Sundial of Stones","Grave",3,"Rare",E("heal",2),"Its shadow points at a grave each hour."),
 ("Nightmare","Bloom of Dawn","Grave/Spirit",5,"Mythic",E("sweep",2,side="all"),"The flowers open, and the smell fells everything nearby."),
],
"Abyssal": [
 ("M","Ebb Crab","Abyss",1,1,2,"Common","","It scuttles back to the water as the sky lightens.",None,"Ebb Line","Spawn"),
 ("M","Tidepool Horror","Abyss",3,2,4,"Rare","Guard","The tide went out and left it behind. It is not happy.",None,"Ebb Line","Stalker"),
 ("M","The Morning Tide","Abyss/Frost",6,5,7,"Epic","Guard","It comes in with the dawn and takes the beach with it.",None,"Ebb Line","Dreadform"),
 ("M","Sea-Mist Wraith","Frost",2,1,4,"Common","Guard","It is the fog off the harbour before the sun burns it.",None),
 ("M","Beached Leviathan","Abyss",5,5,5,"Common","","Stranded at dawn. Still very much alive.",None),
 ("M","Lighthouse Keeper's Ghost","Spirit",4,3,5,"Rare","Guard","He turns the lamp off at dawn, every dawn, forever.",None),
 ("M","Ebbtide Augur","Abyss",4,3,4,"Common","","She reads the morning in what the tide left.",E("draw",1)),
 ("M","Frostbitten Fisher","Frost",2,2,2,"Common","","He pulls up the night's catch. It pulls back.",E("ping",1)),
 ("Rite","Outgoing Tide","Abyss",2,"Common",E("bounce",maxCost=3),"Everything goes back to sea by morning."),
 ("Rite","Morning Frost","Frost",2,"Common",E("damage",2),"The first cold of the day bites hardest."),
 ("Relic","Tide Table","Abyss",2,"Rare",E("heal",2),"It predicts every tide, and every drowning."),
 ("Nightmare","Ebb of Everything","Abyss",7,"Mythic",E("sweep",4),"The sea draws back before the dawn, and takes everything."),
],
"Stormhowl": [
 ("M","Morning Zephyr","Storm",1,2,1,"Common","Frenzy","It blows the night away, and anything still in it.",None,"Daybreak Line","Spawn"),
 ("M","Daybreak Gale","Storm",4,5,3,"Rare","Frenzy","The first wind of the morning is the angriest.",None,"Daybreak Line","Stalker"),
 ("M","The First Thunder of Morning","Storm",7,7,5,"Mythic","Frenzy","It wakes the whole valley, and the valley runs.",None,"Daybreak Line","Dreadform"),
 ("M","Ember Lark","Ember",2,3,2,"Common","","It sings the sun up and sets the hedgerows burning.",None),
 ("M","Sunrise Stag","Ember",4,4,4,"Common","Frenzy","Its antlers catch the first light and keep it.",None),
 ("M","Thunderhead Sentinel","Storm",5,3,7,"Rare","Guard","It is the last cloud of the night storm.",None),
 ("M","Dawnstrike Imp","Storm",3,2,3,"Common","","It throws the first sunbeam like a spear.",E("ping",1)),
 ("M","Rolling Thunder","Storm",6,5,5,"Rare","Frenzy","The storm is leaving, and it is leaving loudly.",E("shock",2)),
 ("Rite","Flash of Dawn","Ember",2,"Common",E("damage",3),"The sun comes up all at once."),
 ("Rite","Last Lightning","Storm",3,"Rare",E("damage",3,hero=True),"The storm's goodbye."),
 ("Relic","Weather Rooster","Storm",3,"Rare",E("ping",1),"It crows at dawn, and the lightning answers."),
 ("Nightmare","Sunstorm","Storm/Ember",7,"Mythic",E("sweep",3,side="all"),"Dawn and the storm arrive together. Nothing survives the meeting."),
],
"Ironcrypt": [
 ("M","Bolt-Shut Larva","Iron",1,1,2,"Common","Armoured 1","It seals itself in before daylight.",None,"Vault-Door Line","Spawn"),
 ("M","Shuttered Sentinel","Iron",4,2,6,"Rare","Guard, Armoured 1","At dawn it locks the crypt. At dusk it unlocks you.",None,"Vault-Door Line","Stalker"),
 ("M","The Door That Closes at Dawn","Iron/Bone",7,6,6,"Mythic","Guard, Armoured 2","Inside, the night goes on forever.",None,"Vault-Door Line","Dreadform"),
 ("M","Rust Hound","Iron",2,2,3,"Common","","The morning damp has got into its joints. It is not pleased.",None),
 ("M","Crypt Warden","Iron",4,3,6,"Common","Guard","Everyone inside before the sun. No exceptions.",None),
 ("M","Bronze Bell-Golem","Iron",6,5,7,"Rare","Armoured 1","It tolls the end of the night.",None),
 ("M","Sexton of the Iron Bell","Iron",3,2,3,"Common","","He rings the dawn bell to warn the dead.",E("heal",2)),
 ("M","Dawn Smith","Iron",5,3,5,"Rare","Armoured 1","He mends the night's damage before the day finds it.",E("mend",2)),
 ("Rite","Bar the Door","Iron",1,"Common",E("armour",1),"One bolt. One more night."),
 ("Rite","Iron Dawn","Iron",3,"Rare",E("rally",attack=2),"The armour catches the first light and goes to war."),
 ("Relic","Sealed Reliquary","Iron",2,"Rare",E("mend",1),"What sleeps inside heals the ones who guard it."),
 ("Nightmare","Lock Down the Morning","Iron",5,"Mythic",E("rally",attack=3),"Every gate shuts. Every guard draws."),
],
"Moonless": [
 ("M","Rooster of Omens","Spirit",2,2,3,"Common","","It crows only when something terrible is about to stop."),
 ("M","Milk-Cart Ghost","Spirit",3,3,4,"Common","","Rattling down the empty street at five in the morning."),
 ("M","Night Shift Golem","Bone",5,4,6,"Common","Guard","Clocking off soon. Not soon enough for you."),
 ("M","Paperboy Wisp","Spirit",1,1,1,"Common","","It delivers tomorrow's news tonight.",E("draw",1)),
 ("M","Dawn Chorus","Moon",3,2,3,"Common","","A hundred birds, and every one is singing your name.",E("heal",3)),
 ("M","The Last Moonbeam","Moon",6,5,6,"Epic","Stalk","The moon leaves one beam behind each morning, to watch.",E("draw",2)),
 ("Rite","First Light","Moon",2,"Common",E("damage",2),"It burns the night-dwellers first."),
 ("Rite","Coffee and Ashes","Spirit",1,"Common",E("heal",2),"Breakfast for the survivors."),
 ("Rite","Morning Paper","Spirit",3,"Common",E("draw",2),"Read all about it."),
 ("Rite","Sun in Your Eyes","Moon",1,"Common",E("buff",attack=2),"Strike while they are blinking."),
 ("Relic","Alarm Clock","Bone",2,"Rare",E("shock",1),"It rings at dawn, and keeps ringing."),
 ("Relic","Morning Star Lantern","Moon",4,"Epic",E("draw",1),"The last star of the night, caught and kept."),
],
}

# Named abilities for monsters that had only keywords (review: "make every
# card feel unique"). wavegen.price() lowers stats to pay for each one.
ABILITIES = {
 "Greying Stalker": A("First Light Hunt","strike","draw",1),
 "The Final Shadow": A("The Shadow That Stays","dawn","ping",2),
 "Shutter Bat": A("Shutters Open","death","shock",1),
 "Curfew Wraith": A("Home Before Light","summon","reveal"),
 "Last Lamp Ghost": A("Blow Out the Lamp","strike","weaken",2),
 "Red Sky Hound": A("Red Sky Warning","strike","shock",1),
 "The Bloodred Dawn": A("Sunrise Feast","summon","drain",2),
 "Gorged Bat": A("Too Full","death","heal",2),
 "Last Supper Ghoul": A("Eat Fast","strike","grow",1),
 "Crimson Rooster": A("Crow at Dawn","dawn","shock",1),
 "Morning Glory Wight": A("Opens at Dawn","dawn","mend",1),
 "The Garden at First Light": A("Everything Blooms","death","spawn",token=T("Dawn Bloom",3,3,"Guard")),
 "Rooting Hog": A("Dig Up","death","draw",1),
 "Fog-Bank Ghoul": A("Morning Mist","summon","weaken",1),
 "Mossy Colossus": A("A Thousand Dawns","dawn","heal",2),
 "Tidepool Horror": A("Left Behind","death","ping",1),
 "The Morning Tide": A("The Tide Comes In","summon","fortify",1),
 "Sea-Mist Wraith": A("Burns Away","death","weaken",1),
 "Beached Leviathan": A("Stranded Brood","death","spawn",token=T("Stranded Spawn",2,2)),
 "Lighthouse Keeper's Ghost": A("Lamp Off","summon","reveal"),
 "Daybreak Gale": A("Angry Wind","strike","ping",1),
 "The First Thunder of Morning": A("Wake the Valley","summon","ping",3),
 "Ember Lark": A("Hedgerow Fire","death","ping",1),
 "Sunrise Stag": A("First Light","strike","heal",2),
 "Thunderhead Sentinel": A("Last Cloud Breaks","death","sweep",1),
 "Shuttered Sentinel": A("Lock at Dawn","summon","fortify",1),
 "The Door That Closes at Dawn": A("Night Warden","dawn","spawn",token=T("Night Warden",1,2,"Guard")),
 "Rust Hound": A("Damp Joints","death","weaken",1),
 "Crypt Warden": A("No Exceptions","dawn","mend",1),
 "Bronze Bell-Golem": A("Toll the End","death","drain",2),
 "Rooster of Omens": A("Omen","death","draw",1),
 "Milk-Cart Ghost": A("Morning Delivery","summon","heal",3),
 "Night Shift Golem": A("Clocking Off","dawn","heal",1),
}

if __name__ == "__main__":
    write(CARDS, SET, PREFIX, "before-dawn.json", ABILITIES)
