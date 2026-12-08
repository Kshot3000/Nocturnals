// Nocturnals — live battle table demo (v1)
// A small, honest slice of SPEC-1: Moonlight curve, Guard, ready/Ascend timing.
const $ = (id) => document.getElementById(id);

const state = {
  turn: 1, moon: 3, maxMoon: 3,
  playerHp: 30, enemyHp: 30,
  selected: null, // index into playerLine of a ready monster
  playerLine: [
    { name: "Gravepup", el: "🌿 Grave · Spawn", atk: 1, hp: 2, maxHp: 2, ready: false, guard: false },
  ],
  enemyLine: [
    { name: "Crypt Imp", el: "⚙️ Iron · Spawn", atk: 1, hp: 2, maxHp: 2, guard: true },
    { name: "Drownling", el: "🌊 Abyss · Spawn", atk: 2, hp: 3, maxHp: 3, guard: false },
  ],
  hand: [
    { name: "Hollow Hound", el: "🌿 Grave · Stalker", cost: 3, atk: 3, hp: 4, guard: false },
    { name: "Ember Whelp", el: "🔥 Ember · Spawn", cost: 2, atk: 2, hp: 2, guard: false },
    { name: "Pale Moth", el: "👁️ Spirit · Spawn", cost: 1, atk: 1, hp: 1, guard: false },
    { name: "Tomb Warden", el: "🦴 Bone · Stalker", cost: 4, atk: 2, hp: 6, guard: true },
  ],
};

function log(msg) { $("logLine").textContent = msg; }

function render() {
  $("moonLabel").textContent = state.moon;
  $("turnLabel").textContent = state.turn;
  $("playerHpLabel").textContent = state.playerHp;
  $("enemyHpLabel").textContent = state.enemyHp;

  const renderLine = (line, el, isEnemy) => {
    el.innerHTML = "";
    line.forEach((m, i) => {
      const d = document.createElement("div");
      d.className = "slot filled" + (!isEnemy && m.ready ? " ready" : "");
      d.innerHTML = `<span class="m-name">${m.name}${m.guard ? " 🛡️" : ""}</span>
        <span class="m-el">${m.el}</span>
        <span class="m-stats">${m.atk} ⚔ · ${m.hp} ♥</span>`;
      if (isEnemy) d.onclick = () => attack(i, d);
      else d.onclick = () => {
        if (!m.ready) { log(`${m.name} is still in summoning dusk — it can strike next turn.`); return; }
        state.selected = i; log(`${m.name} is ready. Click an enemy monster — or the enemy Nightcaller — to strike.`);
        render();
      };
      if (!isEnemy && state.selected === i) d.style.boxShadow = "0 0 0 3px #e33d5a";
      el.appendChild(d);
    });
    for (let i = line.length; i < 5; i++) {
      const d = document.createElement("div");
      d.className = "slot"; d.textContent = "·";
      el.appendChild(d);
    }
  };
  renderLine(state.playerLine, $("playerLine"), false);
  renderLine(state.enemyLine, $("enemyLine"), true);

  const hand = $("hand"); hand.innerHTML = "";
  state.hand.forEach((c, i) => {
    const b = document.createElement("button");
    b.className = "hand-card";
    b.disabled = c.cost > state.moon || state.playerLine.length >= 5;
    b.innerHTML = `<span class="m-name">${c.name} · ${c.cost}☾</span>
      <span class="m-el">${c.el}</span><span class="m-stats">${c.atk} ⚔ · ${c.hp} ♥${c.guard ? " · 🛡️ Guard" : ""}</span>`;
    b.onclick = () => playCard(i);
    hand.appendChild(b);
  });
}

function playCard(i) {
  const c = state.hand[i];
  if (c.cost > state.moon) return;
  state.moon -= c.cost;
  state.playerLine.push({ name: c.name, el: c.el, atk: c.atk, hp: c.hp, maxHp: c.hp, ready: false, guard: c.guard });
  state.hand.splice(i, 1);
  log(`${c.name} enters the dark. It strikes from next turn — unless it learns to Ascend first.`);
  render();
}

function attack(enemyIdx, elNode) {
  if (state.selected === null) { log("Choose one of your ready monsters first (glowing gold)."); return; }
  const mine = state.playerLine[state.selected];
  const guardUp = state.enemyLine.some((m) => m.guard);
  const target = state.enemyLine[enemyIdx];
  if (guardUp && !target.guard) { log("A Guard blocks the way — break the 🛡️ first."); return; }
  target.hp -= mine.atk; mine.hp -= target.atk;
  elNode.classList.add("hit");
  log(`${mine.name} strikes ${target.name} for ${mine.atk}. ${target.name} answers for ${target.atk}.`);
  mine.ready = false; state.selected = null;
  cleanup(); render();
}

function cleanup() {
  state.enemyLine = state.enemyLine.filter((m) => { if (m.hp <= 0) log(`${m.name} falls. Its Last Scream echoes…`); return m.hp > 0; });
  state.playerLine = state.playerLine.filter((m) => m.hp > 0);
}

$("enemyLine").addEventListener("dblclick", () => {});

document.querySelector(".caller.enemy").addEventListener("click", () => {
  if (state.selected === null) return;
  if (state.enemyLine.some((m) => m.guard)) { log("A Guard blocks the way — break the 🛡️ first."); return; }
  const mine = state.playerLine[state.selected];
  state.enemyHp -= mine.atk; mine.ready = false;
  log(`${mine.name} strikes the enemy Nightcaller for ${mine.atk}!`);
  state.selected = null;
  if (state.enemyHp <= 0) log("☾ The enemy Nightcaller falls. The Long Night is yours. Refresh to duel again.");
  render();
});

$("endTurnBtn").onclick = () => {
  // Enemy strikes back with its first living monster.
  const foe = state.enemyLine[0];
  if (foe && state.playerLine.length) {
    const mine = state.playerLine[0];
    mine.hp -= foe.atk; foe.hp -= mine.atk;
    log(`${foe.name} claws back for ${foe.atk}.`);
    cleanup();
  } else if (foe) {
    state.playerHp -= foe.atk;
    log(`${foe.name} strikes you directly for ${foe.atk}.`);
  }
  state.turn += 1;
  state.maxMoon = Math.min(9, state.maxMoon + 1);
  state.moon = state.maxMoon;
  state.playerLine.forEach((m) => { m.ready = true; });
  state.selected = null;
  if (state.playerHp <= 0) log("The dark closes in. Refresh to try again, Nightcaller.");
  render();
};

render();
