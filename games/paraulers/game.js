{
'use strict';
// ---------- Constants ----------
const W = 640, H = 960, T = 64;
const LANES = [160, 480];
const RIVER_Y = 448;                // river occupies one tile row
const MATCH_TIME = 180;             // seconds
const INK_MAX = 10, INK_START = 6, INK_RATE = 1 / 1.6; // ink per second
const CASTLE_HP = 100, TOWER_HP = 50;
const HIT_EVERY = 1.0;              // seconds between hits of an attacking unit
const SHOOT_TIME = .5, RELEASE = .28, ARROW_SPEED = 950;   // archer animation and arrow flight

// Unit classes. Special = word with accents, ç or l·l (harder to type → stronger)
const CLASSES = {
  escuder:  { name: 'Escuder',  sheet: 'pawn',    scale: .72, speed: 52, dmg: 2, cost: 2, desc: '2–4 lletres' },
  cavaller: { name: 'Cavaller', sheet: 'warrior', scale: .78, speed: 38, dmg: 4, cost: 4, desc: '5–7 lletres' },
  gegant:   { name: 'Gegant',   sheet: 'warrior', scale: 1.15, speed: 26, dmg: 6, cost: 6, desc: '8+ lletres', giant: true },
  bruixot:  { name: 'Bruixot',  sheet: 'torch',   scale: .78, speed: 44, dmg: 0, cost: 0, desc: 'accents, ç, l·l' },
};
const SHEETS = {
  pawn:    { cell: 192, run: [1, 6], atk: [2, 6], foot: .63 },
  warrior: { cell: 192, run: [1, 6], atk: [2, 6], foot: .63 },
  torch:   { cell: 192, run: [1, 6], atk: [2, 6], foot: .63 },
};
const SPECIAL = /[àèéíïòóúüç·]/;
// soldiers meeting on a lane fight: each class beats the next one in the cycle, equal classes knock each other out
const BEATS = { cavaller: 'escuder', escuder: 'bruixot', bruixot: 'gegant', gegant: 'cavaller' };
const FIGHT_TIME = 3, FIGHT_HIT = .6, MEET_DIST = 44;
const beaten = k => Object.keys(BEATS).find(c => BEATS[c] === k);   // the class that beats k

const DIFFS = {
  facil:   { name: 'Fàcil',   cpm: 110, react: .9,  defend: .45, gap: [3.8, 6.5], plain: .85, counter: .25 },
  normal:  { name: 'Normal',  cpm: 175, react: .6,  defend: .7,  gap: [2.4, 4.6], plain: .7,  counter: .5 },
  dificil: { name: 'Difícil', cpm: 260, react: .35, defend: .88, gap: [1.3, 3.0], plain: .55, counter: .8 },
};

// Words the bot picks from (filtered against the dictionary at load)
const BOT_WORDS = (`sol mar gat cel pa vi ull nas peu pi riu son ou bou cap foc nit dia mel sal sac llar camp gos rata ruc niu pou mur pal tren bosc roca porc vaca drac got faig pera poma fava nou vent neu gel fum bola joc llit casa mula ala ona cova fil dit coll pell pit dent llum flor rei mapa arc vela llop serp peix dofí oca gall ase barb cuc cera fada
cotxe ploma taula fruit tinta barca platja cadira llibre escola carrer cavall ovella conill granota formiga poble ciutat dinar sopar porta pedra arbre fulla branca llavor pluja planeta castell espasa escut corona torre bandera soldat guerra bruixa tigre aranya mussol guineu cargol balena gavina galeta maduixa taronja llimona cirera pinya mirall tardor hivern setmana elefant muralla tresor tortuga finestra
muntanya tempesta estrella esquirol papallona cistella xocolata formatge bicicleta ordinador biblioteca bombolla cavaller campanar carretera paraigua trompeta guitarra violoncel dinosaure cocodril castanyer primavera divendres dissabte diumenge tramuntana cavalleria fortalesa llanterna motocicleta arquitecte fuster pescador jardiner astronauta rellotge calendari ratapinyada mandarina gegantina marieta caragol pallasso
cafè música plàtan síndria meló lleó pingüí núvol pastís camió avió màgia història família ciència tomàquet préssec cançó plaça braç força llaç dolç feliç caçador terratrèmol helicòpter autobús submarí pergamí col·legi il·lusió pel·lícula cel·la màquina pàgina àvia pèsol fàbrica cérvol escàndol`).split(/\s+/).filter(Boolean);

// ---------- DOM ----------
const $ = s => document.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d'), stage = $('#stage');
const input = $('#in'), hint = $('#hint');
const cellsEl = $('#cells');
cellsEl.innerHTML = Array.from({ length: INK_MAX }, () => '<i></i>').join('');
const cellEls = [...cellsEl.children];

// ---------- Assets ----------
const IMG = {};
const ASSET_LIST = ['warrior_blue', 'warrior_red', 'pawn_blue', 'pawn_red', 'torch_blue', 'torch_red', 'castle_blue', 'castle_red',
  'castle_destroyed', 'archer_blue', 'archer_red', 'arrow', 'tower_blue', 'tower_red', 'tower_destroyed', 'dead', 'ground', 'water', 'foam', 'bridge', 'explosion', 'fire', 'tree',
  'deco01', 'deco02', 'deco03', 'deco04', 'deco05', 'deco06', 'deco07', 'deco08', 'deco09', 'deco10', 'deco11', 'deco12'];
// a missing image never blocks the game: it is replaced by an empty canvas
const loadImg = n => new Promise(ok => {
  const i = new Image();
  i.onload = () => { IMG[n] = i; ok(); };
  i.onerror = () => { IMG[n] = document.createElement('canvas'); console.warn('missing asset', n); ok(); };
  i.src = `assets/${n}.png`;
});

// ---------- Dictionary ----------
let DICT = null;
const ACCENTS = new Map();
const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f·]/g, '');
// The word list ships twice: paraules.txt (fetch) and paraules.js (script tag fallback)
async function getWordText() {
  try {
    const r = await fetch('paraules.txt');
    if (r.ok) { const t = await r.text(); if (t.length > 1e6) return t; }
  } catch (e) { }
  if (!window.PARAULES_FC) await new Promise((ok, ko) => {
    const sc = document.createElement('script'); sc.src = 'paraules.js'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc);
  });
  return window.PARAULES_FC;
}
async function loadDict() {
  const txt = await getWordText();
  const set = new Set(); let prev = '', start = 0;
  for (let i = 0; i <= txt.length; i++) {
    if (i === txt.length || txt.charCodeAt(i) === 10) {
      if (i > start) { const p = txt.charCodeAt(start) - 48; prev = prev.slice(0, p) + txt.slice(start + 1, i); set.add(prev); }
      start = i + 1;
    }
  }
  DICT = set;
  // accent-less spelling → real word, to tell players "you forgot the accent"
  for (const w of set) if (SPECIAL.test(w)) { const k = strip(w); if (!ACCENTS.has(k)) ACCENTS.set(k, w); }
}

// ---------- Sound ----------
let actx = null, muted = false;
function beep(f, d = .08, type = 'square', vol = .05, slide = 0) {
  if (muted || !actx) return;
  try {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + .02);
  } catch (e) { }
}
const SFX = {
  send: () => { beep(520, .07); setTimeout(() => beep(780, .09), 60); },
  kill: () => { beep(880, .06, 'triangle', .07); setTimeout(() => beep(1320, .1, 'triangle', .06), 50); },
  bad: () => beep(140, .15, 'sawtooth', .04),
  hit: () => beep(240, .08, 'square', .025, .5),
  crash: () => beep(160, .5, 'sawtooth', .07, .25),
  key: () => beep(1200 + Math.random() * 300, .015, 'square', .012),
};
$('#mute').onclick = () => { muted = !muted; $('#mute').classList.toggle('off', muted); };

// ---------- Helpers ----------
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mirror = p => p.map(([x, y]) => [x, H - y]);
function classify(word) {
  const n = [...word].length;
  const base = n <= 4 ? 'escuder' : n <= 7 ? 'cavaller' : 'gegant';
  const c = CLASSES[base];
  const dmg = base === 'gegant' ? Math.min(10, c.dmg + Math.floor((n - 8) / 2)) : c.dmg;
  if (SPECIAL.test(word)) return { key: 'bruixot', cost: c.cost + 1, dmg: dmg + 2, speed: 44, base };
  return { key: base, cost: c.cost, dmg, speed: c.speed, base };
}
// Mac keyboards may send accents decomposed (e + ◌̀) and the l·l dot as several different characters:
// compose to NFC, and accept . • ∙ ⋅ ‧ ・ (or a typed ·) between two l's
const norm = s => s.normalize('NFC').trim().toLowerCase().replace(/l[.•∙⋅‧・·ꞏ]l/g, 'l·l');

// ---------- Buildings ----------
// spot = where attackers stand (their feet); base = y of the sprite's bottom edge
function makeBuildings(owner) {
  const top = owner === 'foe';
  const B = (kind, x, lane) => {
    const tower = kind === 'tower';
    // sprites have empty space above the roof: the visible building spans top..bottom fractions of h
    const w = tower ? 120 : 300, h = 240, vTop = tower ? .2 : .18, vBot = tower ? .9 : .93;
    const spot = tower ? 330 : 232;                 // attacker feet on the top side; the bottom side mirrors it
    const base = top ? (tower ? 330 : 210) : (H - spot) + (1 - vTop) * h + 4;
    const b = { kind, owner, lane, x, w, h, base, vTop, vBot, spot: top ? spot : H - spot, hp: tower ? TOWER_HP : CASTLE_HP, max: tower ? TOWER_HP : CASTLE_HP, flash: 0 };
    // archers stand on the battlements: one on each tower, two on the castle
    // (positions measured on the sprite: tower floor at 37% of its height, castle turrets at 19%/81% width)
    const ay = base - h * (tower ? .61 : .62);
    b.archers = (tower ? [x] : [x - w * .31, x + w * .31]).map(ax => ({ x: ax, y: ay, b, owner, shootT: -1, row: 0, face: ax < 320 ? 1 : -1, anim: Math.random() }));
    return b;
  };
  return [B('tower', LANES[0], 0), B('castle', 320, -1), B('tower', LANES[1], 1)];
}

// ---------- Game state ----------
let G = null;           // current match
let mode = 'menu';      // menu | count | play | end
let diff = DIFFS.normal, diffKey = 'normal';

function newWorld(demo) {
  return {
    demo, t: 0, timeLeft: MATCH_TIME,
    kind: demo ? 'demo' : 'solo', uid: 0, fid: 0,
    units: [], fx: [], floaters: [], arrows: [], used: new Set(),
    side: {
      me:  { ink: INK_START, b: makeBuildings('me') },
      foe: { ink: INK_START, b: makeBuildings('foe') },
    },
    bot: { busyUntil: 0, task: null, nextSend: 1.5 },
    bot2: { busyUntil: 0, task: null, nextSend: 3 },   // only in demo (plays the blue side)
    stats: { chars: 0, sent: 0, kills: 0, tries: 0, fails: 0, dmg: 0 },
    stats2: { chars: 0, sent: 0, kills: 0, tries: 0, fails: 0, dmg: 0 },   // the top side (bot or rival)
    over: false,
  };
}
const enemyOf = o => o === 'me' ? 'foe' : 'me';
const castleOf = o => G.side[o].b[1];
const statsOf = o => o === 'me' ? G.stats : G.stats2;
function floater(f) { f.id = ++G.fid; f.t = 0; G.floaters.push(f); }
const crowns = o => G.side[enemyOf(o)].b.filter(b => b.hp <= 0).reduce((s, b) => s + (b.kind === 'castle' ? 3 : 1), 0);

function spawn(owner, word) {
  const c = classify(word), threat = leadEnemy(owner);
  const lane = threat ? threat.lane : Math.random() < .5 ? 0 : 1;
  const lx = LANES[lane] + rand(-16, 16), j = rand(-26, 26);
  const tower = G.side[enemyOf(owner)].b[lane === 0 ? 0 : 2];
  let path = [[320 + j, 712], [lx, 575], [lx, 330]];   // bottom side; the top side mirrors it
  if (owner === 'foe') path = mirror(path);
  G.units.push({
    id: ++G.uid, owner, word, cls: c.key, base: c.base, dmg: c.dmg, speed: c.speed, lane, j,
    x: path[0][0], y: path[0][1], path, seg: 0, target: tower,
    state: 'run', anim: rand(0, 1), hitT: 0, face: owner === 'me' ? 1 : -1, born: G.t, hp: 2,
  });
  G.used.add(word);
}
// the enemy soldier closest to `owner`'s castle (soldiers already shot don't count)
function leadEnemy(owner) {
  const foes = G.units.filter(u => !u.dead && !u.doomed && u.owner !== owner);
  return foes.sort((a, b) => owner === 'me' ? b.y - a.y : a.y - b.y)[0];
}
function startFight(a, b) {
  // face each other a little apart (bottom side below, top side above)
  const me = a.owner === 'me' ? a : b, foe = me === a ? b : a, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  me.x = mx + 10; me.y = my + 22; foe.x = mx - 10; foe.y = my - 22;
  for (const [u, o] of [[a, b], [b, a]]) { u.prevState = u.state; u.state = 'fight'; u.foe = o; u.fightT = 0; u.face = o.x >= u.x ? 1 : -1; }
}
function endFight(u) {
  u.state = 'run'; u.foe = null;          // run resumes the path; at its end it attacks again
}
function resolveFight(a, b) {
  const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 50 };
  let losers;
  if (a.cls === b.cls) losers = [a, b];
  else if (BEATS[a.cls] === b.cls) losers = [b];
  else if (BEATS[b.cls] === a.cls) losers = [a];
  else { const ca = classify(a.word).cost, cb = classify(b.word).cost; losers = ca === cb ? [a, b] : ca > cb ? [b] : [a]; }
  const winners = [a, b].filter(u => !losers.includes(u));
  for (const w of winners) { w.hp--; if (w.hp <= 0) losers.push(w); else endFight(w); }
  for (const l of losers) finishUnit(l);
  floater({ x: mid.x, y: mid.y, t: 0, color: '#f6c744',
    text: winners.length && !losers.includes(winners[0]) ? `${CLASSES[winners[0].cls].name} guanya!` : 'Empat!' });
}
function updateFights(dt) {
  const live = G.units.filter(u => !u.dead && !u.doomed);
  for (const a of live) {
    if (a.owner !== 'me' || a.state === 'fight') continue;
    const b = live.find(o => o.owner === 'foe' && o.state !== 'fight' && o.lane === a.lane && Math.abs(o.x - a.x) < MEET_DIST * 2 && Math.abs(o.y - a.y) < MEET_DIST);
    if (b) startFight(a, b);
  }
  for (const u of G.units) {
    if (u.dead || u.state !== 'fight') continue;
    const o = u.foe;
    if (!o || o.dead || o.doomed) { endFight(u); continue; }   // the enemy was shot: carry on
    u.fightT += dt;
    if (u.owner === 'me' && Math.floor(u.fightT / FIGHT_HIT) !== Math.floor((u.fightT - dt) / FIGHT_HIT))
      G.fx.push({ kind: 'spark', x: (u.x + o.x) / 2, y: (u.y + o.y) / 2 - 36, t: 0 });
    if (u.owner === 'me' && u.fightT >= FIGHT_TIME) resolveFight(u, o);
  }
}
// the lane tower is down: walk on to the enemy castle
function retarget(u) {
  const castle = castleOf(enemyOf(u.owner));
  u.target = castle;
  u.path = [[u.x, u.y], [320 + u.j * 1.6 + (u.lane ? 30 : -30), castle.spot]];
  u.seg = 0; u.state = 'run';
}

// a defended unit freezes; the nearest free archer of the defender shoots it
function killUnit(u, by) {
  u.doomed = true;
  G.side[by].ink = Math.min(INK_MAX, G.side[by].ink + 1);
  floater({ x: u.x, y: u.y - 70, text: '+1 tinta', color: '#c9b4ff', t: 0 });
  aimArcher(u, by);
}
function aimArcher(u, by) {
  const archers = G.side[by].b.filter(b => b.hp > 0).flatMap(b => b.archers)
    .sort((a, c) => (a.shootT >= 0) - (c.shootT >= 0) || Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(c.x - u.x, c.y - u.y));
  const a = archers[0];
  if (!a) return G.kind === 'guest' ? null : finishUnit(u);
  const dx = u.x - a.x, dy = (u.y - 30) - (a.y - 40), ang = Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI;
  a.face = dx >= 0 ? 1 : -1;
  a.row = ang > 62 ? 2 : ang > 22 ? 3 : ang > -22 ? 4 : ang > -62 ? 5 : 6;
  a.shootT = 0; a.target = u; a.fired = false;
}
function finishUnit(u) {
  u.dead = true;
  G.fx.push({ kind: 'dead', x: u.x, y: u.y, t: 0 });
}
function updateArchers(dt) {
  for (const s of Object.values(G.side)) for (const b of s.b) for (const a of b.archers) {
    a.anim += dt;
    if (a.shootT < 0) continue;
    a.shootT += dt;
    if (!a.fired && a.shootT >= RELEASE) {
      a.fired = true;
      const u = a.target, x0 = a.x + a.face * 18, y0 = a.y - 42, x1 = u.x, y1 = u.y - 34;
      G.arrows.push({ x0, y0, x1, y1, t: 0, dur: Math.max(.12, Math.hypot(x1 - x0, y1 - y0) / ARROW_SPEED), u });
    }
    if (a.shootT >= SHOOT_TIME) { a.shootT = -1; a.row = 0; a.face = a.x < 320 ? 1 : -1; }
  }
  for (const ar of G.arrows) if ((ar.t += dt) >= ar.dur && !ar.u.dead && G.kind !== 'guest') finishUnit(ar.u);
  G.arrows = G.arrows.filter(ar => ar.t < ar.dur);
}

function hitBuilding(u, b) {
  if (b.hp <= 0) return;
  b.hp = Math.max(0, b.hp - u.dmg); b.flash = .25;
  if (!G.demo) statsOf(u.owner).dmg += u.dmg;
  G.fx.push({ kind: 'spark', x: b.x + rand(-b.w * .25, b.w * .25), y: b.base - b.h * rand(.35, .65), t: 0 });
  if (!G.demo) {
    floater({ x: b.x + rand(-20, 20), y: b.owner === 'foe' ? b.base + 40 : b.base - b.h * (1 - b.vTop) - 24, text: `-${u.dmg}`, color: '#ff7b6e', t: 0 });
    SFX.hit();
  }
  if (b.hp <= 0) {
    for (let i = 0; i < 3; i++) G.fx.push({ kind: 'boom', x: b.x + rand(-30, 30), y: b.base - b.h * rand(.2, .6), t: -i * .15 });
    if (!G.demo) SFX.crash();
  }
}

// ---------- Actions (local player, bot-free rival, or the remote guest) ----------
// returns {kind: 'def'|'atk'|'fail'|'ink', msg}
function act(side, w) {
  const st = statsOf(side), enemy = enemyOf(side);
  st.tries++;
  const target = G.units.find(u => !u.dead && !u.doomed && u.owner === enemy && u.word === w);
  if (target) { killUnit(target, side); st.kills++; st.chars += [...w].length + 1; return { kind: 'def' }; }
  const nope = msg => { st.fails++; return { kind: 'fail', msg }; };
  const near = G.units.find(u => !u.dead && !u.doomed && u.owner === enemy && SPECIAL.test(u.word) && strip(u.word) === strip(w));
  if (near) return nope(`Li falta l'accent: «${near.word}».`);
  if (!/^[a-zàèéíïòóúüç·]+$/.test(w) || [...w].length < 2) return nope('Només lletres, mínim 2.');
  if (G.used.has(w)) return nope(`«${w}» ja s'ha fet servir en aquesta partida.`);
  if (DICT && !DICT.has(w)) {
    const acc = ACCENTS.get(strip(w));
    return nope(acc && !G.used.has(acc) ? `Li falta l'accent: potser «${acc}»?` : `«${w}» no és al diccionari.`);
  }
  const c = classify(w);
  if (G.side[side].ink < c.cost) { st.tries--; return { kind: 'ink' }; }
  G.side[side].ink -= c.cost; spawn(side, w);
  st.sent++; st.chars += [...w].length + 1;
  return { kind: 'atk' };
}
function actFeedback(r, raw) {
  if (r.kind === 'def') { flashInput('good'); SFX.kill(); }
  else if (r.kind === 'atk') { flashInput('good'); SFX.send(); }
  else if (r.kind === 'fail') showFail(r.msg);
  else if (r.kind === 'ink') {
    // not enough ink: keep the word in the box so it can be sent again in a moment (not a typing error)
    if (!input.value) { input.value = raw; input.setSelectionRange(raw.length, raw.length); }
    flashInput('bad'); beep(330, .08, 'triangle', .04); updateHint(true);
  }
}
// ---------- Player input ----------
function submit() {
  if (mode !== 'play') return;
  const raw = input.value, w = norm(raw);
  input.value = ''; updateHint();
  if (!w) return;
  if (G.kind === 'guest') return guestSubmit(raw, w);
  actFeedback(act('me', w), raw);
}
let failTimer = 0;
function showFail(msg) {
  flashInput('bad'); SFX.bad();
  hint.innerHTML = `<span class="no">${esc(msg)}</span>`; failTimer = 1.8;
}
function flashInput(cls) {
  input.classList.remove('good', 'bad'); void input.offsetWidth; input.classList.add(cls);
  clearTimeout(flashInput.t); flashInput.t = setTimeout(() => input.classList.remove(cls), 300);
}
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function updateHint(force) {
  if (mode !== 'play' || (failTimer > 0 && !force)) return;
  if (force) failTimer = 0;
  const w = norm(input.value);
  if (!w) { hint.innerHTML = 'Escriu una paraula per atacar, o la d\'un enemic per aturar-lo.'; return; }
  const foe = G.units.find(u => !u.dead && !u.doomed && u.owner === 'foe' && u.word.startsWith(w));
  if (foe) { hint.innerHTML = `<span class="def">Defensa:</span> <b>${esc(foe.word)}</b>`; return; }
  if (DICT && DICT.has(w) && !G.used.has(w)) {
    const c = classify(w), ok = G.side.me.ink >= c.cost;
    const wait = Math.ceil((c.cost - G.side.me.ink) / (INK_RATE * (G.timeLeft <= 60 ? 2 : 1)));
    hint.innerHTML = ok ? `<b>${CLASSES[c.key].name}</b> · ${c.cost} tinta · venç ${CLASSES[BEATS[c.key]].name.toLowerCase()} · <span class="def">prem Retorn</span>`
      : `<b>${CLASSES[c.key].name}</b> · ${c.cost} tinta · <span class="no">espera ${wait} s i torna a prémer Retorn</span>`;
  } else hint.innerHTML = '&nbsp;';
}
// while an accent is being composed (dead key: Option+e, ´, `…) Enter/space belong to the composition
let composing = false;
input.addEventListener('compositionstart', () => { composing = true; });
input.addEventListener('compositionend', () => { composing = false; setTimeout(updateHint, 0); });
input.addEventListener('keydown', e => {
  if (e.isComposing || composing || e.keyCode === 229) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); submit(); }
});
input.addEventListener('input', () => {
  if (!composing && /\s$/.test(input.value)) { submit(); return; }   // mobile keyboards don't send key ' '
  failTimer = 0; updateHint(); SFX.key();
});

// ---------- Bot ----------
function botThink(bot, owner, d) {
  const me = G.side[owner], other = enemyOf(owner);
  if (bot.task) {
    if (G.t < bot.busyUntil) return;
    const task = bot.task; bot.task = null;
    if (task.kind === 'def') {
      const u = G.units.find(x => x === task.unit && !x.dead && !x.doomed);
      if (u) { killUnit(u, owner); if (!G.demo) SFX.kill(); }
    } else if (task.kind === 'atk') {
      const c = classify(task.word);
      if (me.ink >= c.cost && !G.used.has(task.word)) { me.ink -= c.cost; spawn(owner, task.word); }
    }
    return;
  }
  const typeTime = w => d.react + [...w].length * 60 / d.cpm * (SPECIAL.test(w) ? 1.35 : 1) * rand(.85, 1.2);
  // defend: attackers first, then the closest runners; each unit is reconsidered every few seconds
  const threats = G.units.filter(u => !u.dead && !u.doomed && u.owner === other && G.t >= ((u.look || {})[owner] || 0))
    .sort((a, b) => (b.state === 'atk') - (a.state === 'atk') || (owner === 'foe' ? a.y - b.y : b.y - a.y));
  for (const u of threats) {
    if (!u.look) u.look = {};
    u.look[owner] = G.t + (u.state === 'atk' ? 1.5 : 3.5);
    if (Math.random() < d.defend) {
      bot.task = { kind: 'def', unit: u }; bot.busyUntil = G.t + typeTime(u.word); return;
    }
  }
  if (G.t < bot.nextSend) return;
  let want;
  const r = Math.random(), lead = leadEnemy(owner);
  const counter = lead && beaten(lead.cls);
  if (counter && Math.random() < d.counter && me.ink >= 3) want = counter;
  else if (me.ink >= 7 && r < .35) want = 'gegant';
  else if (me.ink >= 5 && r < .3 && Math.random() > d.plain) want = 'bruixot';
  else if (me.ink >= 4 && r < .75) want = 'cavaller';
  else if (me.ink >= 2) want = 'escuder';
  if (!want) return;
  let pool = BOT_WORDS.filter(w => !G.used.has(w) && classify(w).key === want && classify(w).cost <= me.ink);
  if (!pool.length) pool = BOT_WORDS.filter(w => !G.used.has(w) && classify(w).cost <= me.ink);
  if (!pool.length) return;
  const w = pick(pool);
  bot.task = { kind: 'atk', word: w }; bot.busyUntil = G.t + typeTime(w);
  bot.nextSend = G.t + rand(d.gap[0], d.gap[1]);
}

// ---------- Update ----------
function update(dt) {
  if (!G) return;
  if (G.kind === 'guest') return guestUpdate(dt);
  G.t += dt;
  const live = !G.over;
  if (live) {
    if (!G.demo) G.timeLeft = Math.max(0, G.timeLeft - dt);
    const rate = INK_RATE * (!G.demo && G.timeLeft <= 60 ? 2 : 1);
    for (const s of Object.values(G.side)) s.ink = Math.min(INK_MAX, s.ink + rate * dt);
    if (G.kind !== 'host') botThink(G.bot, 'foe', G.demo ? DIFFS.normal : diff);
    if (G.demo) botThink(G.bot2, 'me', DIFFS.normal);
  }
  for (const s of Object.values(G.side)) for (const b of s.b) b.flash = Math.max(0, b.flash - dt);
  updateArchers(dt);
  updateFights(dt);
  for (const u of G.units) {
    if (u.dead) continue;
    u.anim += dt;
    // a unit with an arrow on its way keeps walking but no longer attacks
    if (u.doomed && (u.state === 'atk' || u.state === 'fight')) { if (u.foe) endFight(u.foe); u.state = 'idle'; }
    if (u.state === 'run') {
      let step = u.speed * dt;
      while (step > 0 && u.seg < u.path.length - 1) {
        const [tx, ty] = u.path[u.seg + 1], dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
        if (Math.abs(dx) > 2) u.face = dx > 0 ? 1 : -1;
        if (d <= step) { u.x = tx; u.y = ty; step -= d; u.seg++; }
        else { u.x += dx / d * step; u.y += dy / d * step; step = 0; }
      }
      if (u.seg >= u.path.length - 1) {
        if (u.doomed) u.state = 'idle';
        else if (u.target.hp <= 0 && u.target.kind === 'tower') retarget(u);
        else { u.state = 'atk'; u.hitT = HIT_EVERY * .6; u.face = u.x < u.target.x ? 1 : -1; }
      }
    } else if (u.state === 'atk') {
      if (u.target.hp <= 0) { if (u.target.kind === 'tower') retarget(u); continue; }
      u.hitT += dt;
      if (u.hitT >= HIT_EVERY && live) { u.hitT -= HIT_EVERY; hitBuilding(u, u.target); }
    }
  }
  G.units = G.units.filter(u => !u.dead);
  G.fx = G.fx.filter(f => (f.t += dt) < ({ dead: 1.2, boom: .75, spark: .4 })[f.kind]);
  G.floaters = G.floaters.filter(f => (f.t += dt) < 1.1);
  if (failTimer > 0 && (failTimer -= dt) <= 0) updateHint();
  // demo: rebuild knocked-down buildings so the menu scene never ends
  if (G.demo) for (const s of Object.values(G.side)) for (const b of s.b) if (b.hp <= 0) b.hp = b.max;
  if (!G.demo && !G.over) {
    const meDown = castleOf('me').hp <= 0, foeDown = castleOf('foe').hp <= 0;
    if (meDown || foeDown || G.timeLeft <= 0) {
      G.over = true;
      if (meDown !== foeDown) G.result = foeDown ? 'win' : 'lose';
      else {
        const cm = crowns('me'), cf = crowns('foe');
        const hpm = G.side.me.b.reduce((s, b) => s + b.hp, 0), hpf = G.side.foe.b.reduce((s, b) => s + b.hp, 0);
        G.result = cm !== cf ? (cm > cf ? 'win' : 'lose') : hpm !== hpf ? (hpm > hpf ? 'win' : 'lose') : 'draw';
      }
      input.disabled = true;
      setTimeout(showEnd, 1400);
    }
  }
}

// ---------- Rendering ----------
let scale = 1, dpr = 1;
function fit() {
  const r = stage.getBoundingClientRect();
  const s = Math.min((r.width - 4) / W, (r.height - 4) / H);
  const cw = Math.max(1, Math.floor(W * s)), ch = Math.max(1, Math.floor(H * s));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  scale = cw / W;
}
const ro = new ResizeObserver(fit); ro.observe(stage);
// size on screen in CSS px → canvas units, so words stay readable when the arena is scaled down
const px = n => n / Math.max(.35, Math.min(1, scale));

// deterministic decoration layout
const DECOR = (() => {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const out = [];
  const trees = [[26, 60], [612, 50], [34, 400], [612, 410], [26, 600], [618, 620], [34, 948], [608, 940]];
  for (const [x, y] of trees) out.push({ k: 'tree', x, y, f: Math.floor(r() * 4) });
  for (let i = 0; i < 24; i++) {
    let x, y, tries = 0;
    do { x = 20 + r() * 600; y = 20 + r() * (H - 40); tries++; }
    while (tries < 60 && (Math.abs(y - (RIVER_Y + 32)) < 70 || LANES.some(l => Math.abs(x - l) < 60) || (Math.abs(x - 320) < 170 && (y < 330 || y > H - 330)) || Math.abs(x - 320) < 90));
    out.push({ k: 'deco' + String(1 + Math.floor(r() * 12)).padStart(2, '0'), x, y });
  }
  return out;
})();

function drawGround(t) {
  ctx.fillStyle = ctx.createPattern(IMG.water, 'repeat') || '#47aba9'; ctx.fillRect(0, 0, W, H);
  const ff = Math.floor(t * 8) % 8;
  for (let c = -1; c <= 10; c++) {
    ctx.drawImage(IMG.foam, ff * 192, 0, 192, 192, c * T - 64, RIVER_Y - T - 64, 192, 192);
    ctx.drawImage(IMG.foam, ((ff + 4) % 8) * 192, 0, 192, 192, c * T - 64, RIVER_Y + T - 64, 192, 192);
  }
  island(-2, -2, 13, RIVER_Y / T + 2);
  island(-2, RIVER_Y / T + 1, 13, H / T - RIVER_Y / T + 1);
}
function island(c0, r0, cols, rows) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const sx = c === 0 ? 0 : c === cols - 1 ? 2 : 1, sy = r === 0 ? 0 : r === rows - 1 ? 2 : 1;
    ctx.drawImage(IMG.ground, sx * T, sy * T, T, T, (c0 + c) * T, (r0 + r) * T, T, T);
  }
}
function drawBridges() {
  for (const lx of LANES) {
    const x = lx - 32;
    ctx.drawImage(IMG.bridge, 0, 64, 64, 64, x, RIVER_Y - 44, 64, 64);
    ctx.drawImage(IMG.bridge, 0, 128, 64, 64, x, RIVER_Y + 4, 64, 64);
    ctx.drawImage(IMG.bridge, 0, 192, 64, 64, x, RIVER_Y + 36, 64, 64);
  }
}
function drawBuilding(b, t) {
  const red = b.owner === 'foe', down = b.hp <= 0;
  const img = b.kind === 'castle' ? (down ? IMG.castle_destroyed : red ? IMG.castle_red : IMG.castle_blue)
    : (down ? IMG.tower_destroyed : red ? IMG.tower_red : IMG.tower_blue);
  ctx.save();
  if (b.flash > 0) ctx.filter = `brightness(${1 + b.flash * 3})`;
  if (down && b.kind === 'tower') ctx.drawImage(img, b.x - 75, b.base - b.h * (1 - b.vBot) - 125, 150, 150);
  else ctx.drawImage(img, b.x - b.w / 2, b.base - b.h, b.w, b.h);
  ctx.restore();
  if (!down && b.hp < b.max * .4) {
    const f = Math.floor(t * 10) % 7;
    const spots = b.kind === 'castle' ? [[-62, -.62], [56, -.5], [4, -.8]] : [[-8, -.7], [14, -.45]];
    for (const [dx, k] of spots.slice(0, b.hp < b.max * .2 ? 3 : 2))
      ctx.drawImage(IMG.fire, f * 128, 0, 128, 128, b.x + dx - 36, b.base + b.h * k - 50, 72, 72);
  }
}
function drawBuildingBar(b) {
  if (b.hp <= 0) return;
  const w = b.kind === 'castle' ? px(110) : px(70), h = px(13);
  const x = clamp(b.x - w / 2, 4, W - w - 4);
  const y = b.owner === 'foe' ? Math.max(4, b.base - b.h * (1 - b.vTop) - h - px(4)) : b.base - b.h * (1 - b.vBot) + px(4);
  roundRect(x - 2, y - 2, w + 4, h + 4, px(4)); ctx.fillStyle = '#0b0e18'; ctx.fill();
  ctx.fillStyle = b.owner === 'foe' ? '#e5483d' : '#3d8bf0';
  ctx.fillRect(x, y, w * b.hp / b.max, h);
  ctx.font = `700 ${px(12)}px "Pixelify Sans", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(b.hp), x + w / 2, y + h / 2 + 1); ctx.textAlign = 'left';
}
function drawUnit(u) {
  const C = CLASSES[u.cls], S = SHEETS[C.sheet], img = IMG[`${C.sheet}_${u.owner === 'me' ? 'blue' : 'red'}`];
  let sc = C.scale; if (u.cls === 'bruixot' && u.base === 'gegant') sc = 1.0;
  const sz = S.cell * sc;
  const atk = u.state === 'atk' || u.state === 'fight';
  const [row, n] = atk ? S.atk : S.run;
  const phase = u.state === 'fight' ? (u.fightT % FIGHT_HIT) / FIGHT_HIT : Math.min(1, u.hitT / HIT_EVERY * 1.6);
  const frame = atk ? Math.min(n - 1, Math.floor(phase * n)) : u.state === 'idle' ? 0 : Math.floor(u.anim * 10) % n;
  const k = Math.min(1, (G.t - u.born) / .2);
  ctx.save();
  ctx.translate(u.x, u.y);
  ctx.scale(u.face * k, k);
  if (C.giant) ctx.filter = 'saturate(1.4) brightness(.85)';
  ctx.drawImage(img, frame * S.cell, row * S.cell, S.cell, S.cell, -sz / 2, -sz * S.foot, sz, sz);
  ctx.restore();
  return sz * (S.foot - .3);  // head height above feet
}
function drawArcher(a) {
  const img = IMG[a.owner === 'me' ? 'archer_blue' : 'archer_red'], c = 192, sz = c * .78;
  const shooting = a.shootT >= 0;
  const frame = shooting ? Math.min(7, Math.floor(a.shootT / SHOOT_TIME * 8)) : Math.floor(a.anim * 8) % 6;
  ctx.save(); ctx.translate(a.x, a.y); ctx.scale(a.face, 1);
  ctx.drawImage(img, frame * c, (shooting ? a.row : 0) * c, c, c, -sz / 2, -sz * .63, sz, sz);
  ctx.restore();
}
function drawArrows() {
  for (const ar of G.arrows) {
    ar.x1 = ar.u.x; ar.y1 = ar.u.y - 34;          // follow the (still walking) target
    const k = Math.min(1, ar.t / ar.dur), x = ar.x0 + (ar.x1 - ar.x0) * k, y = ar.y0 + (ar.y1 - ar.y0) * k - Math.sin(k * Math.PI) * 18;
    const ang = Math.atan2(ar.y1 - ar.y0 - Math.cos(k * Math.PI) * 18 * Math.PI, ar.x1 - ar.x0);   // tangent of the arc
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.drawImage(IMG.arrow, 0, 0, 64, 64, -24, -24, 48, 48);
    ctx.restore();
  }
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function labelBox(u, head) {
  const mine = u.owner === 'me';
  const fs = px(mine ? 15 : 20);
  ctx.font = `${mine ? 700 : 900} ${fs}px Nunito, sans-serif`;
  const tw = ctx.measureText(u.word).width, pad = fs * .45, pw = tw + pad * 2, ph = fs * 1.45;
  return { u, fs, pad, pw, ph, x: clamp(u.x - pw / 2, 4, W - pw - 4), y: u.y - head - ph - 4 };
}
// push overlapping labels upwards so every word stays readable
function unstack(boxes) {
  const placed = [];
  for (const b of boxes.sort((a, c) => c.y - a.y)) {
    let moved = true, guard = 0;
    while (moved && guard++ < 20) {
      moved = false;
      for (const o of placed) {
        if (b.x < o.x + o.pw + 2 && o.x < b.x + b.pw + 2 && b.y < o.y + o.ph + 2 && o.y < b.y + b.ph + 2) { b.y = o.y - b.ph - 3; moved = true; }
      }
    }
    b.y = Math.max(2, b.y);
    placed.push(b);
  }
  return placed;
}
function drawLabel(L, typed) {
  const u = L.u, mine = u.owner === 'me', { fs, pad, pw, ph, x, y } = L;
  ctx.font = `${mine ? 700 : 900} ${fs}px Nunito, sans-serif`;
  const special = SPECIAL.test(u.word), atk = u.state === 'atk';
  roundRect(x, y, pw, ph, ph * .3);
  ctx.fillStyle = mine ? 'rgba(25,60,120,.85)' : atk ? '#fff3c4' : 'rgba(255,255,255,.97)'; ctx.fill();
  ctx.lineWidth = px(2.5); ctx.strokeStyle = special ? '#f6c744' : mine ? 'rgba(255,255,255,.3)' : '#b3261e'; ctx.stroke();
  if (u.hp < 2) {   // wounded in a fight: half a life left
    const bw = Math.min(pw, px(40)), bx = x + (pw - bw) / 2, by = y + ph + px(2);
    ctx.fillStyle = '#0b0e18'; ctx.fillRect(bx - 1, by - 1, bw + 2, px(5) + 2);
    ctx.fillStyle = mine ? '#3d8bf0' : '#e5483d'; ctx.fillRect(bx, by, bw / 2, px(5));
  }
  ctx.textBaseline = 'middle';
  const tx = x + pad, ty = y + ph / 2 + fs * .05;
  if (!mine && typed && u.word.startsWith(typed)) {
    const tw2 = ctx.measureText(typed).width;
    ctx.fillStyle = 'rgba(76,208,125,.35)'; ctx.fillRect(tx - 2, y + 3, tw2 + 4, ph - 6);
    ctx.fillStyle = '#16833f'; ctx.fillText(typed, tx, ty);
    ctx.fillStyle = '#1b1f2e'; ctx.fillText(u.word.slice(typed.length), tx + tw2, ty);
  } else {
    ctx.fillStyle = mine ? '#e9f1ff' : '#1b1f2e'; ctx.fillText(u.word, tx, ty);
  }
}

function render() {
  const t = performance.now() / 1000;
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  drawGround(t);
  drawBridges();
  const tf = Math.floor(t * 6) % 4;
  const items = DECOR.map(d => ({ y: d.y, draw: () => {
    if (d.k === 'tree') ctx.drawImage(IMG.tree, ((d.f + tf) % 4) * 192, 0, 192, 192, d.x - 58, d.y - 100, 116, 116);
    else ctx.drawImage(IMG[d.k], d.x - 24, d.y - 24, 48, 48);
  } }));
  if (!G) { items.forEach(i => i.draw()); return; }
  for (const s of Object.values(G.side)) for (const b of s.b) items.push({ y: b.base, draw: () => { drawBuilding(b, t); if (b.hp > 0) b.archers.forEach(drawArcher); } });
  const heads = new Map();
  for (const u of G.units) items.push({ y: u.y, draw: () => heads.set(u, drawUnit(u)) });
  items.sort((a, b) => a.y - b.y).forEach(i => i.draw());
  for (const f of G.fx) {
    if (f.t < 0) continue;
    if (f.kind === 'boom') { const fr = Math.min(8, Math.floor(f.t / .75 * 9)); ctx.drawImage(IMG.explosion, fr * 192, 0, 192, 192, f.x - 80, f.y - 80, 160, 160); }
    else if (f.kind === 'spark') { const fr = Math.min(8, Math.floor(f.t / .4 * 9)); ctx.drawImage(IMG.explosion, fr * 192, 0, 192, 192, f.x - 32, f.y - 32, 64, 64); }
    else { const fr = Math.min(13, Math.floor(f.t / 1.2 * 14)); ctx.drawImage(IMG.dead, (fr % 7) * 128, Math.floor(fr / 7) * 128, 128, 128, f.x - 48, f.y - 72, 96, 96); }
  }
  drawArrows();
  for (const s of Object.values(G.side)) for (const b of s.b) drawBuildingBar(b);
  const typed = mode === 'play' ? norm(input.value) : '';
  // labels on top, without overlaps; enemy words drawn last so they stay readable
  const boxes = unstack(G.units.filter(u => !u.doomed).map(u => labelBox(u, heads.get(u) || 40)));
  boxes.sort((a, b) => (a.u.owner === 'foe') - (b.u.owner === 'foe')).forEach(L => drawLabel(L, typed));
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    ctx.font = `900 ${px(18)}px Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = px(4); ctx.strokeStyle = '#1b1f2e'; ctx.strokeText(f.text, f.x, f.y - f.t * 30);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 30);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
  if (mode === 'play' && G.timeLeft <= 60 && G.timeLeft > 57) {
    ctx.font = `700 ${px(34)}px "Pixelify Sans", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = px(6); ctx.strokeStyle = '#1b1f2e'; ctx.strokeText('Tinta doble!', W / 2, RIVER_Y + 32);
    ctx.fillStyle = '#c9b4ff'; ctx.fillText('Tinta doble!', W / 2, RIVER_Y + 32); ctx.textAlign = 'left';
  }
}

function hud() {
  if (!G) return;
  for (const [id, o] of [['#myHp', 'me'], ['#foeHp', 'foe']]) {
    const bars = $(id).children;
    G.side[o].b.forEach((b, i) => {
      const hp = G.demo ? b.max : b.hp;
      bars[i].firstElementChild.style.width = (hp / b.max * 100) + '%';
      bars[i].lastElementChild.textContent = Math.ceil(hp);
      bars[i].classList.toggle('down', hp <= 0);
    });
  }
  const ink = G.demo ? INK_START : G.side.me.ink;
  cellEls.forEach((c, i) => { c.classList.toggle('full', ink >= i + 1); c.style.setProperty('--f', ink > i && ink < i + 1 ? ((ink - i) * 100).toFixed(0) + '%' : '0%'); });
  $('#inkN').textContent = Math.floor(ink);
  const tl = G.demo ? MATCH_TIME : Math.ceil(G.timeLeft);
  const clock = $('#clock'); clock.textContent = `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`;
  clock.classList.toggle('hot', !G.demo && G.timeLeft <= 60);
}

// ---------- Flow ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!document.hidden && (mode !== 'count' || (G && G.kind === 'guest'))) update(dt);
  hostTick(now);
  if (IMG.water) render();
  hud();
  if (mode === 'play' && input.value && (loop.n = (loop.n || 0) + 1) % 12 === 0) updateHint();
  requestAnimationFrame(loop);
}

function startMatch(key) {
  const pvp = key === 'pvp';
  if (!pvp) { diffKey = key; diff = DIFFS[key]; netClose(); }
  if (!actx) try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { }
  G = newWorld(false);
  if (pvp) { G.kind = 'host'; NET.match++; NET.cd = 3; }
  $('#foeName').textContent = pvp ? NET.oppName : `Bot · ${diff.name}`; $('#myName').textContent = playerName || 'Tu';
  $('#menu').hidden = true; $('#end').hidden = true;
  mode = 'count';
  const cd = $('#countdown'), n = $('#countN'); cd.hidden = false;
  let k = 3; n.textContent = k; beep(440, .1);
  const tick = setInterval(() => {
    k--;
    if (NET) NET.cd = k;
    if (k > 0) { n.textContent = k; beep(440, .1); }
    else {
      clearInterval(tick); cd.hidden = true; mode = 'play';
      input.disabled = false; input.value = ''; input.focus(); updateHint(); beep(880, .2);
    }
  }, 700);
}
function showEnd() {
  mode = 'end';
  const s = G.stats, mins = Math.max(.25, (MATCH_TIME - G.timeLeft) / 60), pvp = G.kind !== 'solo';
  const ppm = Math.round(s.chars / 5 / mins), acc = s.tries ? Math.round((s.tries - s.fails) / s.tries * 100) : 0;
  $('#endTitle').textContent = { win: 'Victòria!', lose: 'Derrota', draw: 'Empat', gone: 'Partida aturada' }[G.result];
  $('#endTitle').className = 'ribbon' + (G.result === 'lose' ? ' red' : G.result === 'win' ? '' : ' blue');
  const why = castleOf('foe').hp <= 0 ? 'Has enderrocat el castell!' : castleOf('me').hp <= 0 ? 'T\'han enderrocat el castell.' : 'S\'ha acabat el temps.';
  const foe = $('#foeName').textContent;
  $('#endSub').textContent = G.result === 'gone' ? 'El rival s\'ha desconnectat.' : pvp ? `${why} Contra ${foe}.` : `${why} Contra el bot ${diff.name.toLowerCase()}.`;
  // rematch: the host restarts; the guest waits for the host
  const guest = G.kind === 'guest', online = NET && NET.conn && NET.conn.open;
  $('#again').hidden = guest || (pvp && !online);
  $('#endWait').hidden = !guest || !online;
  $('#endWait').textContent = `Esperant que ${foe} torni a començar…`;
  if (G.kind === 'solo' && G.result === 'win' && diffKey === 'facil' && !unlocked) {
    unlocked = true; try { localStorage.setItem('paraulers-desbloquejat', '1'); } catch (e) { }
    refreshLocks();
    $('#endSub').textContent += ' Has desbloquejat Normal i Difícil!';
  }
  $('#endStats').innerHTML = [
    [`${crowns('me')}–${crowns('foe')}`, 'corones'], [ppm, 'paraules/min'], [acc + '%', 'precisió'],
    [s.sent, 'soldats enviats'], [s.kills, 'enemics aturats'], [s.dmg, 'dany fet'],
  ].map(([v, l]) => `<div><strong>${v}</strong>${l}</div>`).join('');
  $('#end').hidden = false;
  $('#again').focus();
}
function toMenu() {
  netClose();
  $('#end').hidden = true; $('#menu').hidden = false; mode = 'menu'; showScreen('scrMain');
  G = newWorld(true); input.disabled = true; hint.textContent = 'Tria un mode de joc per començar.';
}
// ---------- Menu screens ----------
const SCREENS = ['scrMain', 'scrSolo', 'scrMulti', 'scrHow'];
function showScreen(id) {
  SCREENS.forEach(s => { $('#' + s).hidden = s !== id; });
  if (id === 'scrMulti') { $('#mpHome').hidden = false; $('#mpRoom').hidden = true; $('#mpStatus').textContent = ''; }
}
$('#goSolo').onclick = () => showScreen('scrSolo');
$('#goMulti').onclick = () => showScreen('scrMulti');
$('#goHow').onclick = () => showScreen('scrHow');
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { netClose(); showScreen('scrMain'); });
// player name (remembered on this device only)
// ---------- Progress: Normal and Difícil unlock after beating Fàcil (saved in this browser) ----------
let unlocked = false;
try { unlocked = localStorage.getItem('paraulers-desbloquejat') === '1'; } catch (e) { }
function refreshLocks() {
  document.querySelectorAll('[data-lock]').forEach(b => { b.classList.toggle('locked', !unlocked); b.title = unlocked ? '' : 'Guanya el bot fàcil per desbloquejar-ho'; });
  $('#lockMsg').innerHTML = unlocked ? 'o prem <b>1</b>, <b>2</b> o <b>3</b> · <b>Retorn</b> = Normal' : 'Guanya el bot <b>fàcil</b> per desbloquejar Normal i Difícil.';
}
const isLocked = k => k !== 'facil' && !unlocked;
let playerName = '';
try { playerName = localStorage.getItem('paraulers-nom') || ''; } catch (e) { }
$('#name').value = playerName;
$('#name').addEventListener('input', () => {
  playerName = $('#name').value.trim().slice(0, 14);
  try { localStorage.setItem('paraulers-nom', playerName); } catch (e) { }
});
// ---------- Multiplayer (PeerJS: browser-to-browser, the host runs the match) ----------
// The host simulates everything and streams a compact snapshot ~20 times a second; the guest
// draws it mirrored (its own castle at the bottom) and sends the words it types.
const ROOM_LETTERS = 'ABCDEFGHJKLMNPRSTUVXZ';
const CLS_KEYS = Object.keys(CLASSES), ST_KEYS = ['run', 'atk', 'fight', 'idle'];
let NET = null;
const peerId = code => 'paraulers-' + code.toLowerCase();
function peerOptions() {
  // ?peerhost=localhost&peerport=9000 points to a self-hosted PeerServer (used for testing)
  const q = new URLSearchParams(location.search), host = q.get('peerhost');
  return host ? { host, port: +(q.get('peerport') || 9000), path: q.get('peerpath') || '/', secure: q.get('peersecure') === '1', debug: 0 } : { debug: 0 };
}
const mpStatus = (msg, warn) => { const st = $('#mpStatus'); st.textContent = msg; st.classList.toggle('warn', !!warn); };
function netAvailable() { return typeof window.Peer === 'function' && typeof RTCPeerConnection === 'function'; }
function netClose() {
  if (!NET) return;
  const n = NET; NET = null;
  try { n.conn && n.conn.close(); } catch (e) { }
  try { n.peer && n.peer.destroy(); } catch (e) { }
}
function send(msg) { try { if (NET && NET.conn && NET.conn.open) NET.conn.send(msg); } catch (e) { } }

// ---- lobby ----
function createRoom() {
  if (!netAvailable()) return mpStatus('El multijugador no funciona en aquesta vista. Obre el joc a la seva pàgina web.', true);
  netClose();
  const code = Array.from({ length: 4 }, () => ROOM_LETTERS[Math.floor(Math.random() * ROOM_LETTERS.length)]).join('');
  const peer = new Peer(peerId(code), peerOptions());
  NET = { role: 'host', peer, code, conn: null, match: 0, lastSnap: 0, oppName: '' };
  $('#mpRoomCode').textContent = code; $('#mpNote').textContent = '';
  $('#mpWait').textContent = 'Connectant amb el servidor'; $('#mpWait').classList.add('dots');
  $('#mpHome').hidden = true; $('#mpRoom').hidden = false;
  peer.on('open', () => { if (NET && NET.peer === peer) $('#mpWait').textContent = 'Esperant el rival'; });
  peer.on('error', e => {
    if (!NET || NET.peer !== peer) return;
    if (e.type === 'unavailable-id') return createRoom();          // code already in use: pick another
    $('#mpWait').classList.remove('dots'); $('#mpWait').textContent = '';
    $('#mpNote').textContent = 'No s\'ha pogut connectar amb el servidor de partides. Torna-ho a provar.';
  });
  peer.on('connection', conn => {
    if (NET.conn) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 400); }); return; }
    NET.conn = conn;
    conn.on('data', onHostData);
    conn.on('close', () => opponentGone());
  });
}
function joinRoom() {
  const code = $('#mpCode').value;
  if (code.length !== 4) return mpStatus('El codi té 4 lletres.', true);
  if (!netAvailable()) return mpStatus('El multijugador no funciona en aquesta vista. Obre el joc a la seva pàgina web.', true);
  netClose();
  mpStatus('Buscant la partida…');
  const peer = new Peer(peerOptions());
  NET = { role: 'guest', peer, code, conn: null, match: 0, seq: 0, oppName: '', snap: null };
  const timer = setTimeout(() => { if (NET && NET.peer === peer && !NET.welcomed) { mpStatus(`No s'ha trobat cap partida amb el codi ${code}.`, true); netClose(); } }, 9000);
  peer.on('open', () => {
    const conn = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
    NET.conn = conn;
    conn.on('open', () => conn.send({ t: 'hello', name: playerName }));
    conn.on('data', onGuestData);
    conn.on('close', () => opponentGone());
  });
  peer.on('error', e => {
    if (!NET || NET.peer !== peer) return;
    clearTimeout(timer);
    mpStatus(e.type === 'peer-unavailable' ? `No s'ha trobat cap partida amb el codi ${code}.` : 'No s\'ha pogut connectar amb el servidor de partides.', true);
    netClose();
  });
}
const cleanName = (v, dflt) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 14) : '') || dflt;
function opponentGone() {
  if (!NET) return;
  const playing = mode === 'play' || mode === 'count';
  netClose();
  if (playing && G && !G.over) {
    G.over = true; G.result = 'gone'; input.disabled = true;
    showEnd();
  } else if (mode === 'end') {
    $('#again').hidden = true; $('#endWait').hidden = false; $('#endWait').textContent = 'El rival ha marxat.';
  } else if (mode === 'menu' && !$('#scrMulti').hidden) {
    showScreen('scrMulti'); mpStatus('S\'ha perdut la connexió amb el rival.', true);
  }
}

// ---- host side ----
function onHostData(msg) {
  if (!msg || typeof msg !== 'object' || !NET) return;
  NET.heard = performance.now();
  if (msg.t === 'bye') return opponentGone();
  if (msg.t === 'hello' && !NET.oppName) {
    NET.oppName = cleanName(msg.name, 'Rival');
    send({ t: 'welcome', name: playerName || 'Amfitrió' });
    startMatch('pvp');
  } else if (msg.t === 'cmd' && mode === 'play' && G.kind === 'host' && typeof msg.w === 'string') {
    const r = act('foe', norm(msg.w).slice(0, 30));
    send({ t: 'res', id: msg.id, k: r.kind, msg: r.msg || '' });
  }
}
function snapshot() {
  const r = v => Math.round(v);
  const us = G.units.slice(-28).map(u => [u.id, u.owner === 'me' ? 0 : 1, CLS_KEYS.indexOf(u.cls), r(u.x), r(u.y), ST_KEYS.indexOf(u.state), u.hp, u.doomed ? 1 : 0, u.face, u.word, CLS_KEYS.indexOf(u.base)]);
  const fl = G.floaters.filter(f => f.t < .3).map(f => [f.id, r(f.x), r(f.y), f.text, f.color]);
  return {
    t: 's', m: NET.match, st: mode === 'end' ? 'end' : G.over ? 'over' : mode, cd: NET.cd || 0, tl: Math.round(G.timeLeft * 10) / 10,
    ink: [G.side.me.ink, G.side.foe.ink].map(v => Math.round(v * 100) / 100),
    b: [G.side.me.b.map(b => b.hp), G.side.foe.b.map(b => b.hp)], u: us, f: fl,
    res: G.over ? G.result : null, s2: G.over ? G.stats2 : null,
  };
}
function netTick(now) {
  if (!NET || !NET.conn || !NET.heard) return;
  if (now - NET.heard > 6000) return opponentGone();
  if (NET.role === 'guest' && now - (NET.pinged || 0) > 1000) { NET.pinged = now; send({ t: 'ping' }); }
}
window.addEventListener('pagehide', () => { send({ t: 'bye' }); });
function hostTick(now) {
  netTick(now);
  if (!NET || NET.role !== 'host' || !NET.conn || !G || G.kind !== 'host') return;
  if (now - NET.lastSnap < 50) return;
  NET.lastSnap = now; send(snapshot());
}

// ---- guest side ----
function onGuestData(msg) {
  if (!msg || typeof msg !== 'object' || !NET) return;
  NET.heard = performance.now();
  if (msg.t === 'bye') return opponentGone();
  if (msg.t === 'welcome') {
    NET.welcomed = true; NET.oppName = cleanName(msg.name, 'Amfitrió');
    mpStatus('Connectat! Començant…');
  } else if (msg.t === 'full') {
    mpStatus('Aquesta partida ja té dos jugadors.', true); netClose();
  } else if (msg.t === 's') {
    if (msg.m !== NET.match) { NET.match = msg.m; startGuestMatch(); }
    NET.snap = msg;
  } else if (msg.t === 'res' && G && G.kind === 'guest') {
    const raw = NET.sent && NET.sent[msg.id];
    if (msg.k === 'fail') { G.stats.fails++; showFail(String(msg.msg).slice(0, 120)); }
    else if (msg.k === 'ink') { G.stats.tries--; actFeedback({ kind: 'ink' }, raw || ''); }
    else if (msg.k === 'def') { G.stats.kills++; G.stats.chars += (raw || '').length + 1; SFX.kill(); }
    else if (msg.k === 'atk') { G.stats.sent++; G.stats.chars += (raw || '').length + 1; SFX.send(); }
  }
}
function startGuestMatch() {
  if (!actx) try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { }
  G = newWorld(false); G.kind = 'guest'; G.seen = new Map(); G.fseen = new Set();
  $('#foeName').textContent = NET.oppName || 'Rival'; $('#myName').textContent = playerName || 'Tu';
  $('#menu').hidden = true; $('#end').hidden = true;
  mode = 'count'; $('#countdown').hidden = false; input.value = ''; input.disabled = true;
}
function guestSubmit(raw, w) {
  // quick local checks so typos get instant feedback; the host has the final word
  const isDefence = G.units.some(u => !u.doomed && u.owner === 'foe' && u.word === w);
  if (!isDefence) {
    if (!/^[a-zàèéíïòóúüç·]+$/.test(w) || [...w].length < 2) { G.stats.tries++; G.stats.fails++; return showFail('Només lletres, mínim 2.'); }
    if (DICT && !DICT.has(w)) {
      G.stats.tries++; G.stats.fails++;
      const acc = ACCENTS.get(strip(w));
      return showFail(acc ? `Li falta l'accent: potser «${acc}»?` : `«${w}» no és al diccionari.`);
    }
    if (G.side.me.ink < classify(w).cost) return actFeedback({ kind: 'ink' }, raw);
  }
  G.stats.tries++;
  const id = ++NET.seq; if (!NET.sent) NET.sent = {}; NET.sent[id] = w;
  send({ t: 'cmd', id, w });
  flashInput('good');
}
function guestUpdate(dt) {
  G.t += dt;
  const s = NET && NET.snap;
  if (s) {
    G.timeLeft = s.tl;
    G.side.me.ink = s.ink[1]; G.side.foe.ink = s.ink[0];
    // buildings: my side is the host's top side
    [['me', s.b[1]], ['foe', s.b[0]]].forEach(([side, hps]) => G.side[side].b.forEach((b, i) => {
      const hp = hps[i];
      if (hp < b.hp) {
        b.flash = .25;
        G.fx.push({ kind: 'spark', x: b.x + rand(-b.w * .25, b.w * .25), y: b.base - b.h * rand(.35, .65), t: 0 });
        if (side === 'me') SFX.hit();
        if (hp <= 0) { for (let k = 0; k < 3; k++) G.fx.push({ kind: 'boom', x: b.x + rand(-30, 30), y: b.base - b.h * rand(.2, .6), t: -k * .15 }); SFX.crash(); }
      }
      b.hp = hp;
    }));
    // units: mirrored vertically, owners swapped
    const alive = new Set();
    for (const [id, o, ci, x, y, sti, hp, dm, face, word, bi] of s.u) {
      alive.add(id);
      let u = G.seen.get(id);
      const ty = H - y;
      if (!u) {
        u = { id, owner: o === 0 ? 'foe' : 'me', word: String(word).slice(0, 30), cls: CLS_KEYS[ci], base: CLS_KEYS[bi] || CLS_KEYS[ci], x, y: ty, tx: x, ty, anim: rand(0, 1), hitT: 0, fightT: 0, born: G.t, hp, face };
        G.seen.set(id, u); G.units.push(u);
      }
      u.tx = x; u.ty = ty; u.state = ST_KEYS[sti] || 'run'; u.hp = hp; u.face = face;
      if (dm && !u.doomed) { u.doomed = true; aimArcher(u, enemyOf(u.owner)); }
    }
    for (const u of G.units) if (!alive.has(u.id) && !u.dead) { u.dead = true; G.fx.push({ kind: 'dead', x: u.x, y: u.y, t: 0 }); G.seen.delete(u.id); }
    G.units = G.units.filter(u => !u.dead);
    for (const [id, x, y, text, color] of s.f) if (!G.fseen.has(id)) { G.fseen.add(id); G.floaters.push({ id, x, y: H - y, text: String(text).slice(0, 30), color, t: 0 }); }
    // match flow
    if (s.st === 'count' && mode === 'count') $('#countN').textContent = s.cd;
    if (s.st === 'play' && mode === 'count') {
      $('#countdown').hidden = true; mode = 'play';
      input.disabled = false; input.value = ''; input.focus(); updateHint(); beep(880, .2);
    }
    if (s.res && !G.over) {
      G.over = true; input.disabled = true;
      G.result = { win: 'lose', lose: 'win', draw: 'draw', gone: 'win' }[s.res] || 'draw';
      G.hostStats = s.s2;
      setTimeout(showEnd, 1400);
    }
  }
  for (const u of G.units) {
    u.anim += dt; u.x += (u.tx - u.x) * Math.min(1, dt * 14); u.y += (u.ty - u.y) * Math.min(1, dt * 14);
    if (u.state === 'atk') u.hitT = (u.hitT + dt) % HIT_EVERY;
    if (u.state === 'fight') u.fightT += dt;
  }
  for (const side of Object.values(G.side)) for (const b of side.b) b.flash = Math.max(0, b.flash - dt);
  updateArchers(dt);
  G.fx = G.fx.filter(f => (f.t += dt) < ({ dead: 1.2, boom: .75, spark: .4 })[f.kind]);
  G.floaters = G.floaters.filter(f => (f.t += dt) < 1.1);
  if (failTimer > 0 && (failTimer -= dt) <= 0) updateHint();
}

$('#mpCreate').onclick = createRoom;
$('#mpCancel').onclick = () => { netClose(); showScreen('scrMulti'); };
$('#mpCode').addEventListener('input', () => { $('#mpCode').value = $('#mpCode').value.toUpperCase().replace(/[^A-Z]/g, ''); });
$('#mpJoin').onclick = joinRoom;
$('#mpCode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); joinRoom(); } });
$('#again').onclick = () => startMatch(G && G.kind === 'host' ? 'pvp' : diffKey);
$('#toMenu').onclick = toMenu;
document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
  if (isLocked(b.dataset.d)) { beep(200, .12, 'triangle', .05); $('#lockMsg').classList.add('warn'); return; }
  startMatch(b.dataset.d);
});
document.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return;
  if (mode === 'menu' && !$('#goSolo').disabled) {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape') { showScreen('scrMain'); return; }
    const onSolo = !$('#scrSolo').hidden, onMain = !$('#scrMain').hidden;
    const k = (onSolo || onMain) && { '1': 'facil', '2': 'normal', '3': 'dificil' }[e.key];
    if (k && isLocked(k)) return;
    if (k || (onSolo && e.key === 'Enter')) { e.preventDefault(); startMatch(k || (unlocked ? 'normal' : 'facil')); }
  } else if (mode === 'end' && e.key === 'Enter' && document.activeElement !== $('#toMenu') && !$('#again').hidden) { e.preventDefault(); $('#again').click(); }
});
stage.addEventListener('pointerdown', () => { if (mode === 'play') input.focus(); });

// unit legend (side panel on wide screens)
function drawUnitCards() {
  const box = $('#unitInfo');
  box.innerHTML = Object.entries(CLASSES).map(([k, c]) => {
    const cost = k === 'bruixot' ? '+1' : c.cost;
    return `<div><canvas data-u="${k}" width="108" height="108"></canvas><span><strong>${c.name}</strong>${c.desc}<br>venç ${CLASSES[BEATS[k]].name.toLowerCase()}</span><em>${cost} tinta</em></div>`;
  }).join('');
  document.querySelectorAll('canvas[data-u]').forEach(c => {   // legend + how-to cycle
    const C = CLASSES[c.dataset.u], S = SHEETS[C.sheet], x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    if (C.giant) x.filter = 'saturate(1.4) brightness(.85)';
    const z = C.giant ? 1.35 : 1;
    x.drawImage(IMG[C.sheet + '_blue'], 0, 0, S.cell, S.cell, 54 - 96 * z, 64 - 120 * z + 6, 192 * z, 192 * z);
  });
}

if (/debug/.test(location.search)) window.__G = () => G;
const enableButtons = () => { document.querySelectorAll('[data-d], #goSolo, #goMulti').forEach(b => b.disabled = false); refreshLocks(); };
window.addEventListener('error', e => { const m = $('#loadMsg'); if (m && mode === 'menu') m.textContent = 'Error: ' + (e.message || e); });
(async function boot() {
  fit();
  await Promise.all(ASSET_LIST.map(loadImg));
  G = newWorld(true);
  try { drawUnitCards(); } catch (e) { }
  requestAnimationFrame(loop);
  // the game can start right away; until the dictionary arrives every word is accepted
  enableButtons();
  try {
    await loadDict();
    const valid = BOT_WORDS.filter(w => DICT.has(w));
    BOT_WORDS.length = 0; BOT_WORDS.push(...valid);
    $('#loadMsg').innerHTML = `${DICT.size.toLocaleString('ca')} paraules · gràfics Tiny Swords (Pixel Frog, CC0) · diccionari Softcatalà (LGPL)`;
  } catch (e) {
    $('#loadMsg').textContent = 'No s\'ha pogut carregar el diccionari: s\'accepta qualsevol paraula.';
  }
})();
}
