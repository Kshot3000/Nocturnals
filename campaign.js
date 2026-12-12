import {domains, game, starter} from './engine.js';

export const chapters = Object.freeze([
  {
    id: 'silent-bell', title: 'The Silent Bell', domain: 'Stormhowl',
    champion: 'AW-015', rite: 'AW-023',
    opening: 'Ilsa catches a stroke of lightning in her bare hand. The tower beneath her flashes white, but its bell makes no sound. “Somebody took the hour it was meant to strike. Come hear what is left.”',
    tactic: 'Voltback Charger has Frenzy. A Guard on your frontline can intercept its first attack.',
    ending: 'The bell gives back one small sound. An iron tooth drops into your palm, still warm from the wheel it broke out of.'
  },
  {
    id: 'iron-minute', title: 'A Minute Made of Iron', domain: 'Ironcrypt',
    champion: 'AW-017', rite: 'AW-024',
    opening: 'Beneath Ironcrypt, Brother Ferric sets the tooth beside a gap in his great clock. It fits. Someone on the other side is holding the wheel still. Ferric bars the stair and asks to see what your hands can do.',
    tactic: 'Cryptgate Sentinel has Guard and Armour. Concentrate attacks in one turn before its armour refreshes.',
    ending: 'Ferric turns the repaired wheel. A chain uncoils through the floor and hauls up a diving bell with a wet handprint inside.'
  },
  {
    id: 'soundings', title: 'Soundings', domain: 'Abyssal',
    champion: 'AW-012', rite: 'AW-022',
    opening: 'Follow the chain below the black tide. The Drowned Abbott is keeping vigil over a bell full of air. Something inside keeps knocking. He will lift the lid only for a Nightcaller who can stand against the current.',
    tactic: 'Receding Tide can return a monster to hand. Keep a second threat ready before investing in an ascension.',
    ending: 'The thing knocking is a seed. In the air it sprouts a white root that points inland, straight through the wall of the bell.'
  },
  {
    id: 'borrowed-garden', title: 'The Borrowed Garden', domain: 'Gravebloom',
    champion: 'AW-009', rite: 'AW-021',
    opening: 'Mother Mulch plants your seed among six empty cradles. Each holds the print of a sleeping child. “They were awake when the hour went missing,” she says. The roots around your boots begin to close.',
    tactic: 'Roots of Remembrance retrieves a fallen monster. Save removal for a threat that can contest your frontline twice.',
    ending: 'The roots open. Six ribbons hang from a single thorn. Each is signed in the same red ink, in six different hands.'
  },
  {
    id: 'six-signatures', title: 'Six Signatures', domain: 'Bloodmoon',
    champion: 'AW-006', rite: 'AW-020',
    opening: 'Sanguina spreads the ribbons across her altar. Six gods lent one hour to six children who were afraid to sleep. Someone has kept it longer than promised. “Oaths draw blood,” she says, drawing up a chair for you.',
    tactic: 'Red Warden heals its Nightcaller through Drain. A single strong attacker gives it fewer chances to fight.',
    ending: 'A seventh ribbon slips from Sanguina’s sleeve. It bears no signature. When you hold it to your ear, a small voice asks for one more story.'
  },
  {
    id: 'hour-to-keep', title: 'An Hour to Keep', domain: 'Umbral',
    champion: 'AW-003', rite: 'AW-019',
    opening: 'Six children sit in the ruined observatory. Vesper has been telling the same story for a hundred nights. He has forgotten the ending. He leaves a seat open beside him and deals the last hand.',
    tactic: 'Stalk hides Veilfang Marauder until it attacks. Use the opening to pressure Vesper or build a Guard.',
    ending: 'You finish the story. One by one the children fall asleep. Far away a bell strikes, late by a hundred nights. Vesper lets the last note ring all the way out.'
  }
].map(Object.freeze));

const savePrefix = 'nocturnals.story.missing-hour.v1.';

export function createCampaign(cards, storage) {
  const wins = new Set();
  let savedOnDevice = Boolean(storage);

  function refresh() {
    if (!savedOnDevice) return;
    try {
      for (const chapter of chapters) {
        if (storage.getItem(savePrefix + chapter.id) === 'won') wins.add(chapter.id);
      }
    } catch {
      savedOnDevice = false;
    }
  }
  refresh();

  function completed() {
    const firstOpen = chapters.findIndex(chapter => !wins.has(chapter.id));
    return firstOpen === -1 ? chapters.length : firstOpen;
  }

  function start(index, domain, random = Math.random) {
    refresh();
    const chapter = chapters[index];
    if (!Number.isInteger(index) || !chapter || index > completed()) throw Error('Chapter is locked or unknown');
    if (!domains.includes(domain)) throw Error('Choose a free starter deck');
    const enemyDeck = starter(cards, chapter.domain).map(card => {
      if (card.id === 'FN-097') return chapter.champion;
      if (card.id === 'FN-098') return chapter.rite;
      return card.id;
    });
    const duel = game(cards, domain, random, null, chapter.domain, enemyDeck);

    function recordVictory() {
      if (duel.s.phase !== 'finished' || duel.s.winner !== 0 || wins.has(chapter.id)) return false;
      wins.add(chapter.id);
      if (savedOnDevice) {
        try {
          // A separate key per victory lets two tabs finish chapters without erasing either win.
          storage.setItem(savePrefix + chapter.id, 'won');
        } catch {
          savedOnDevice = false;
        }
      }
      return true;
    }
    return {index, chapter, domain, duel, recordVictory};
  }
  return {start, completed, refresh, get savedOnDevice() { return savedOnDevice; }};
}
