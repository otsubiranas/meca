// Pantalla del professorat (es projecta a la classe)
const socket = io();
const $ = id => document.getElementById(id);
const FORMES = ['A', 'B', 'C', 'D'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let sessio = JSON.parse(sessionStorage.getItem('repte-host') || 'null');
let rellotge = null, ronda = null, classifFinal = null, nivellsFinal = [], jugadors = [];
const emb = n => `<img class="emb" src="img/riders/rider${String(n).padStart(2, '0')}.webp" alt="">`;

function mostra(id) {
  document.querySelectorAll('.pantalla').forEach(s => s.classList.add('amagat'));
  $(id).classList.remove('amagat');
  $('controls').classList.toggle('amagat', ['h-inici', 'h-sala', 'h-normes', 'h-final'].includes(id));
}

/* ---------- Inici: llista de jocs ---------- */
fetch('/api/jocs').then(r => r.json()).then(jocs => {
  $('s-joc').innerHTML = jocs.map(j => `<option value="${esc(j.fitxer)}" ${j.error ? 'disabled' : ''}>${esc(j.titol)} (${j.rondes} rondes)</option>`).join('');
});

// URL per als alumnes
async function urlAlumnes() {
  // Adreça de la pàgina dels alumnes: la mateixa carpeta que aquesta pàgina (p. ex. meca.stepupfigueres.com/games/repte)
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return (location.origin + location.pathname.replace(/[^/]*$/, '')).replace(/\/$/, '');
  const info = await fetch('/api/info').then(r => r.json());
  return info.ips.length ? `http://${info.ips[0]}:${info.port}` : location.origin;
}

// Desar els resultats al Drive: a la versió web es configura aquí (es guarda només en aquest ordinador)
if (window.ReptDrive && $('drive-config')) {
  const c = ReptDrive.config();
  const estat = !c.url ? '📁 Desar els resultats al Drive (opcional)'
    : c.clau ? '📁 Resultats al Drive: <b>activat</b>' : '📁 Resultats al Drive: <b>falta la contrasenya</b>';
  $('drive-config').innerHTML = `<details${c.url && !c.clau ? ' open' : ''}><summary>${estat}</summary>
    <label>URL de l'aplicació web (acaba en <code>/exec</code>)<input id="dr-url" type="url" autocomplete="off" value="${esc(c.url || '')}"></label>
    <label>Contrasenya (la <code>CLAU</code> de l'script)<input id="dr-clau" type="text" autocomplete="off" value="${esc(c.clau || '')}"></label>
    <div class="botons"><button class="secundari" id="dr-desa" type="button">Desa</button>${c.url ? '<button class="secundari" id="dr-treu" type="button">Desactiva</button>' : ''}</div>
    <small>Es guarda només en aquest ordinador.</small></details>`;
  $('dr-desa').onclick = () => ReptDrive.desa($('dr-url').value, $('dr-clau').value);
  if ($('dr-treu')) $('dr-treu').onclick = () => ReptDrive.desa('');
}
// Sense Firebase (o amb ?prova): només funciona entre pestanyes d'aquest navegador
socket.on('mode-prova', () => {
  if ($('avis-prova')) return;
  document.body.insertAdjacentHTML('afterbegin', '<div class="avis-prova" id="avis-prova">Mode de prova: els alumnes només poden entrar des d\'altres pestanyes d\'aquest navegador.</div>');
});

$('b-crea').onclick = () => {
  socket.emit('host:crea', { fitxer: $('s-joc').value }, async r => {
    if (!r.ok) return ($('e-inici').textContent = r.error);
    sessio = { pin: r.pin, hostToken: r.hostToken };
    sessionStorage.setItem('repte-host', JSON.stringify(sessio));
    entraSala(r.titol, r.pin);
  });
};

async function entraSala(titol, pin) {
  $('sala-titol').textContent = titol;
  $('sala-pin').textContent = pin;
  $('sala-url').textContent = (await urlAlumnes()).replace(/^https?:\/\//, '');
  pintaJugadors();
  mostra('h-sala');
}

socket.on('connect', () => {
  if (!sessio) return;
  socket.emit('host:reconnecta', sessio, r => {
    if (!r.ok) { sessionStorage.removeItem('repte-host'); sessio = null; return; }
    jugadors = r.jugadors;
    if (r.fase === 'sala') entraSala(r.titol, r.pin);
    else if (r.fase === 'normes') mostraNormes();
  });
});

/* ---------- Jugadors ---------- */
function pintaJugadors() {
  $('sala-n').textContent = jugadors.length;
  // Amb molts alumnes, fitxes més petites perquè tothom hi càpiga
  $('h-sala').classList.toggle('molts', jugadors.length > 16);
  $('sala-jugadors').innerHTML = jugadors.map(j =>
    `<button type="button" class="xip ${j.connectat ? '' : 'off'}" data-id="${j.id}" title="Clica per expulsar">${emb(j.emblema)}<span>${esc(j.nom)}</span></button>`).join('');
  $('b-comenca').disabled = jugadors.length === 0;
}
$('sala-jugadors').onclick = e => {
  const xip = e.target.closest('.xip'); if (!xip) return;
  if (confirm('Vols expulsar ' + xip.textContent + '?')) socket.emit('host:expulsa', xip.dataset.id);
};
socket.on('jugadors', llista => { jugadors = llista; pintaJugadors(); });

$('b-comenca').onclick = () => { socket.emit('host:normes'); mostraNormes(); };
$('b-somhi').onclick = () => socket.emit('host:comenca');
function mostraNormes() {
  // reinicia l'animació de les targetes cada cop que es mostra
  document.querySelectorAll('#h-normes .norma').forEach(n => { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; });
  mostra('h-normes');
  $('b-somhi').focus();
}
$('b-seguent').onclick = () => socket.emit('host:seguent');
$('b-acaba').onclick = () => { if (confirm('Segur que vols acabar la partida ara?')) socket.emit('host:acaba'); };
document.addEventListener('keydown', e => {
  // Espai o Enter = següent (si no s'està escrivint enlloc)
  if ((e.key === ' ' || e.key === 'Enter') && !$('controls').classList.contains('amagat') && e.target.tagName !== 'INPUT') {
    e.preventDefault(); socket.emit('host:seguent');
  }
});

/* ---------- Rellotge ---------- */
function compteEnrere(el, segons) {
  clearInterval(rellotge);
  const fi = Date.now() + segons * 1000;
  const pinta = () => { el.textContent = Math.max(0, Math.ceil((fi - Date.now()) / 1000)); };
  pinta();
  rellotge = setInterval(pinta, 250);
}


/* ---------- Avís i compte enrere abans d'escriure ---------- */
function compteEnrereFrase(prefix, d) {
  $(prefix + '-nivell').textContent = d.nivell || 'Escriptura';
  $(prefix + '-frase').textContent = d.frase;
  const el = $(prefix + '-compte');
  el.textContent = ''; el.className = 'compte';
  const mostraNum = t => { el.textContent = t; el.classList.remove('salta'); void el.offsetWidth; el.classList.add('salta'); };
  const timers = [];
  for (let k = 0; k < d.compte; k++) timers.push(setTimeout(() => mostraNum(d.compte - k), d.avis + k * 1000));
  timers.push(setTimeout(() => { mostraNum('Ja!'); el.classList.add('ja'); }, d.avis + d.compte * 1000 - 250));
  return () => timers.forEach(clearTimeout);
}
let paraCompte = null;
socket.on('preparats', d => {
  clearInterval(rellotge);
  if (paraCompte) paraCompte();
  paraCompte = compteEnrereFrase('hp', d);
  $('b-seguent').textContent = 'Preparats…';
  mostra('h-preparats');
});

/* ---------- Ronda ---------- */
socket.on('ronda', r => {
  ronda = r;
  if (paraCompte) { paraCompte(); paraCompte = null; }
  $('b-seguent').textContent = 'Salta ▶';
  if (r.tipus === 'escriptura') return rondaEscriptura(r);

  $('hq-text').textContent = r.text;
  $('hq-resp').textContent = 0;
  const img = $('hq-img');
  if (r.imatge) { img.src = r.imatge; img.classList.remove('amagat'); } else img.classList.add('amagat');
  $('hq-drecera').classList.toggle('amagat', r.tipus !== 'drecera');
  $('hq-opcions').innerHTML = r.tipus === 'pregunta'
    ? r.opcions.map((o, i) => `<div class="opcio c${i}"><span class="forma">${FORMES[i]}</span>${esc(o)}</div>`).join('')
    : '';
  compteEnrere($('hq-temps'), r.temps);
  mostra('h-pregunta');
});

socket.on('respostes', d => { $('hq-resp').textContent = d.n; $('he-resp').textContent = d.n; });

function rondaEscriptura(r) {
  $('he-nivell').textContent = r.nivell || 'Escriptura';
  $('he-frase').textContent = r.frase;
  $('he-resp').textContent = 0;
  // Personatges grans però que hi càpiguen tots: amb més de 10 alumnes, dues columnes de carrils
  const n = Math.max(1, r.jugadors.length), dues = n > 10;
  $('he-cursa').classList.toggle('dues', dues);
  $('h-escriptura').classList.toggle('compacta', dues);
  $('he-cursa').innerHTML = r.jugadors.map(carril).join('');
  compteEnrere($('he-temps'), r.temps);
  mostra('h-escriptura');
  ajustaCarrils();
}
// L'alçada dels carrils s'adapta a l'espai que queda a la pantalla (fins a 25-30 alumnes sense haver de baixar)
function ajustaCarrils() {
  const cursa = $('he-cursa');
  if ($('h-escriptura').classList.contains('amagat')) return;
  const n = Math.max(1, cursa.children.length), files = cursa.classList.contains('dues') ? Math.ceil(n / 2) : n;
  const lliure = innerHeight - cursa.getBoundingClientRect().top - 20 - 16 - (files - 1) * 3;
  cursa.style.setProperty('--carril', Math.max(32, Math.min(78, Math.floor(lliure / files))) + 'px');
}
addEventListener('resize', ajustaCarrils);

const carril = j => `<div class="carril" id="c-${j.id}"><div class="ciclista">
  <img src="img/riders/rider${String(j.emblema).padStart(2, '0')}.webp" alt=""><span class="nom">${esc(j.nom)}</span></div></div>`;

socket.on('cursa', d => {
  let c = $('c-' + d.id);
  if (!c) { $('he-cursa').insertAdjacentHTML('beforeend', carril(d)); c = $('c-' + d.id); }
  const ciclista = c.firstElementChild;
  if (d.acabat) {
    c.classList.add('acabat');
    ciclista.lastElementChild.textContent = `${d.nom} · ${d.ppm} ppm 🏁`;
  }
  // El ciclista avança fins al final del carril menys la seva amplada
  const max = c.clientWidth - ciclista.offsetWidth;
  ciclista.style.left = Math.max(0, max * d.pct / 100) + 'px';
});

/* ---------- Resultats ---------- */
socket.on('resultats', r => {
  clearInterval(rellotge);
  $('b-seguent').textContent = r.idx + 1 >= r.n ? 'Resultats finals ▶' : 'Següent ▶';
  const cos = $('hr-cos');
  if (r.tipus === 'pregunta') {
    $('hr-titol').textContent = r.text;
    const max = Math.max(1, ...r.recompte);
    cos.innerHTML = `<div class="grafic">${r.recompte.map((n, i) =>
      `<div class="col"><span>${n} ${i === r.correcta ? '✔' : ''}</span><div class="b c${i}" style="height:${(n / max) * 170 + 8}px"></div></div>`).join('')}</div>
      <div class="opcions">${r.opcions.map((o, i) =>
      `<div class="opcio c${i} ${i === r.correcta ? 'bona' : 'apagada'}"><span class="forma">${FORMES[i]}</span>${esc(o)} ${i === r.correcta ? '✔' : ''}</div>`).join('')}</div>`;
  } else if (r.tipus === 'drecera') {
    $('hr-titol').textContent = r.text;
    const tecles = [].concat(r.combinacio)[0].split('+').map(t => `<span class="tecla">${esc(t.length === 1 ? t.toUpperCase() : t[0].toUpperCase() + t.slice(1))}</span>`).join(' + ');
    cos.innerHTML = `<div class="drecera-caixa" style="font-size:2rem">${tecles}</div>
      <h2>${r.encerts} de ${r.classificacio.length} ho han fet bé</h2>`;
  } else {
    $('hr-titol').textContent = 'Resultats de la cursa: ' + (r.nivell || '');
    // Amb molts alumnes, dues taules compactes una al costat de l'altra
    const taula = (llista, des) => `<table class="taula"><tr><th>#</th><th>Nom</th><th class="num">PPM</th><th class="num">Precisió</th><th class="num">Errors</th><th class="num">Temps</th><th class="num">Punts</th></tr>
      ${llista.map((e, i) => `<tr><td>${des + i + 1}</td><td class="nom-cel">${emb(e.emblema)}${esc(e.nom)} ${e.acabat ? '🏁' : `(${e.progres}%)`}</td>
      <td class="num">${e.ppm}</td><td class="num">${e.precisio}%</td><td class="num">${e.errors}</td><td class="num">${e.segons}s</td><td class="num"><b>${e.punts}</b></td></tr>`).join('')}</table>`;
    const es = r.escriptura, mig = Math.ceil(es.length / 2);
    cos.innerHTML = es.length > 8
      ? `<div class="taules-dues">${taula(es.slice(0, mig), 0)}${taula(es.slice(mig), mig)}</div>`
      : taula(es, 0);
  }
  const ex = $('hr-explicacio');
  if (r.explicacio) { ex.textContent = r.explicacio; ex.classList.remove('amagat'); } else ex.classList.add('amagat');
  // Els 5 primers en targetes, en una sola filera. A l'última ronda no: es descobreix a l'entrega de premis
  const ultima = r.idx + 1 >= r.n;
  document.querySelector('#h-resultats > h2').textContent = ultima ? '🏆 Qui ha guanyat? Ho descobrirem a l\'entrega de premis!' : 'Classificació';
  $('hr-classif').innerHTML = ultima ? '' : r.classificacio.slice(0, 5).map((c, i) =>
    `<div class="targeta"><b class="pos">${i + 1}</b>${emb(c.emblema)}<span class="nom">${esc(c.nom)}</span><span class="pts">${c.total}</span></div>`).join('');
  mostra('h-resultats');
});

/* ---------- Final ---------- */
const mitjanaDe = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
const cel = v => v === null || v === undefined ? '–' : v;

socket.on('final', r => {
  clearInterval(rellotge);
  classifFinal = r.classificacio;
  nivellsFinal = r.nivells || [];
  sessionStorage.removeItem('repte-host');
  const cl = r.classificacio;
  entregaDePremis(cl);

  // Taula 1: classificació
  $('hf-taula').innerHTML = `<tr><th>#</th><th>Nom</th><th class="num">Total</th><th class="num">Punts preguntes</th><th class="num">Encerts</th>
    <th class="num">Temps mitjà resposta</th><th class="num">Punts escriptura</th></tr>` +
    cl.map((c, i) => `<tr><td>${i + 1}</td><td>${emb(c.emblema)}${esc(c.nom)}</td><td class="num"><b>${c.total}</b></td><td class="num">${c.puntsPreguntes}</td>
    <td class="num">${c.encerts}/${c.preguntes}</td><td class="num">${c.tempsMitja}s</td><td class="num">${c.puntsEscriptura}</td></tr>`).join('');

  // Taula 2: velocitat (ppm) i precisió, general i per fila del teclat
  const grups = ['General', ...nivellsFinal];
  const valors = c => [{ ppm: c.ppm, precisio: c.precisio, rondes: 1 }, ...nivellsFinal.map(n => c.nivells[n])];
  const parell = e => e && e.rondes ? `<td class="num sep">${e.ppm}</td><td class="num">${e.precisio}%</td>` : `<td class="num sep">–</td><td class="num">–</td>`;
  const mitjanes = grups.map((_, k) => {
    const v = cl.map(c => valors(c)[k]).filter(e => e && e.rondes);
    return { ppm: mitjanaDe(v.map(e => e.ppm)), precisio: mitjanaDe(v.map(e => e.precisio)), rondes: v.length };
  });
  $('hf-escriptura').innerHTML =
    `<tr><th rowspan="2">Nom</th>${grups.map(g => `<th colspan="2" class="grup">${esc(g)}</th>`).join('')}</tr>
     <tr>${grups.map(() => '<th class="num sep">PPM</th><th class="num">Precisió</th>').join('')}</tr>` +
    cl.map(c => `<tr><td>${emb(c.emblema)}${esc(c.nom)}</td>${valors(c).map(parell).join('')}</tr>`).join('') +
    `<tr class="mitjana"><td>Mitjana de la classe</td>${mitjanes.map(parell).join('')}</tr>`;
  mostra('h-final');
});

$('b-csv').onclick = () => {
  if (!classifFinal) return;
  const cap = ['Posicio', 'Nom', 'Total', 'Punts preguntes', 'Encerts', 'Preguntes', 'Temps mitja resposta (s)', 'Punts escriptura',
    'PPM general', 'Precisio general (%)', ...nivellsFinal.flatMap(n => ['PPM ' + n, 'Precisio ' + n + ' (%)'])];
  const files = classifFinal.map((c, i) => [i + 1, c.nom, c.total, c.puntsPreguntes, c.encerts, c.preguntes, c.tempsMitja, c.puntsEscriptura,
    c.ppm, c.precisio, ...nivellsFinal.flatMap(n => c.nivells[n] && c.nivells[n].rondes ? [c.nivells[n].ppm, c.nivells[n].precisio] : ['', ''])]);
  const csv = '﻿' + [cap, ...files].map(f => f.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'resultats-mecanografia-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
};
$('b-nova').onclick = () => location.reload();

/* ---------- Resultats desats al Drive ---------- */
socket.on('informe', d => {
  if (d.desactivat) return; // sense full de Drive configurat: no es mostra res
  const caixa = $('hf-drive');
  caixa.classList.remove('amagat', 'ok', 'ko', 'enCurs');
  caixa.classList.add(d.enCurs ? 'enCurs' : d.ok ? 'ok' : 'ko');
  $('hf-drive-text').textContent = (d.enCurs ? '⏳ ' : d.ok ? '✔ ' : '⚠ ') + d.missatge;
  $('b-desa').classList.toggle('amagat', !!(d.ok || d.enCurs));
});
$('b-desa').onclick = () => socket.emit('host:desa');

/* ---------- Entrega de premis (animació final) ---------- */
let timersCerimonia = [], aturaConfeti = null;
const ORDRE_PODI = [1, 0, 2]; // 2n a l'esquerra, 1r al mig, 3r a la dreta
function entregaDePremis(cl) {
  timersCerimonia.forEach(clearTimeout); timersCerimonia = [];
  if (aturaConfeti) aturaConfeti();
  const esc_ = $('hf-escenari'), cer = $('hf-cerimonia'), text = $('hf-text');
  $('hf-taules').classList.remove('visible');
  cer.classList.remove('final');
  esc_.className = 'escenari';
  esc_.innerHTML = ORDRE_PODI.filter(k => cl[k]).map(k => `
    <div class="grao g${k + 1}" id="grao-${k + 1}">
      <div class="guanyador">
        ${k === 0 ? '<div class="trofeu">🏆</div>' : ''}
        <img src="img/riders/rider${String(cl[k].emblema).padStart(2, '0')}.webp" alt="">
        <div class="medalla">${['🥇', '🥈', '🥉'][k]}</div>
      </div>
      <div class="bloc"><span class="pos">${k + 1}</span><b class="nom">${esc(cl[k].nom)}</b><span class="pts">${cl[k].total} punts</span></div>
    </div>`).join('');
  // Tots els participants, a sota del podi
  const pub = $('hf-public');
  pub.style.setProperty('--mida', cl.length > 30 ? '38px' : cl.length > 14 ? '46px' : '62px');
  pub.classList.toggle('molts', cl.length > 14);
  pub.innerHTML = cl.map((c, i) => `<div class="participant" id="pub-${i}">
    <img src="img/riders/rider${String(c.emblema).padStart(2, '0')}.webp" alt=""><span>${esc(c.nom)}</span></div>`).join('');
  const quan = (ms, fn) => timersCerimonia.push(setTimeout(fn, ms));
  // El guanyador surt del seu lloc entre el públic i puja a l'esglaó
  const revela = k => {
    const g = $('grao-' + (k + 1)), des = $('pub-' + k);
    if (!g) return;
    g.classList.add('revelat');
    const img = g.querySelector('.guanyador img');
    if (des && img && img.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const a = des.querySelector('img').getBoundingClientRect(), b = img.getBoundingClientRect();
      const dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height) - (b.top + b.height);
      const s = Math.max(.2, a.height / Math.max(1, b.height));
      img.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, transformOrigin: '50% 100%' },
        { transform: `translate(${dx * .45}px, ${Math.min(dy, 0) * .45 - 140}px) scale(${(s + 1) / 2})`, transformOrigin: '50% 100%', offset: .55 },
        { transform: 'none', transformOrigin: '50% 100%' }
      ], { duration: 1300, easing: 'cubic-bezier(.4,0,.3,1)' });
    }
    if (des) des.classList.add('pujat');
  };
  const nom = k => cl[k] ? cl[k].nom : '';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    esc_.classList.add('alcat'); [0, 1, 2].forEach(revela);
    text.textContent = cl[0] ? 'Guanyador: ' + nom(0) + '!' : '';
    cer.classList.add('final'); $('hf-taules').classList.add('visible');
    return;
  }
  text.textContent = '';
  quan(600, () => esc_.classList.add('alcat'));
  let t = 1800;
  if (cl[2]) { quan(t, () => { text.textContent = '🥉 Tercer lloc…'; }); quan(t + 900, () => { revela(2); text.textContent = '🥉 Tercer lloc: ' + nom(2); }); t += 2600; }
  if (cl[1]) { quan(t, () => { text.textContent = '🥈 Segon lloc…'; }); quan(t + 900, () => { revela(1); text.textContent = '🥈 Segon lloc: ' + nom(1); }); t += 2600; }
  if (cl[0]) {
    quan(t, () => { text.textContent = 'I el guanyador és…'; text.classList.add('redoble'); });
    quan(t + 2200, () => {
      text.classList.remove('redoble');
      revela(0); cer.classList.add('final');
      text.textContent = '🥇 ' + nom(0) + '! Felicitats!';
      aturaConfeti = confeti($('hf-confeti'));
    });
    t += 2200;
  }
  quan(t + 3500, () => $('hf-taules').classList.add('visible'));
}
$('b-repeteix').onclick = () => { if (classifFinal) entregaDePremis(classifFinal); };

// Confeti senzill amb canvas (s'atura sol)
function confeti(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width = canvas.clientWidth, H = canvas.height = canvas.clientHeight;
  const colors = ['#ffd23f', '#d64545', '#2a7fc1', '#2e9e4f', '#ffffff', '#ff8fd0'];
  const peces = Array.from({ length: 180 }, () => ({
    x: Math.random() * W, y: -20 - Math.random() * H * .6, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10,
    vy: 2 + Math.random() * 3.5, vx: -1.5 + Math.random() * 3, a: Math.random() * 6.3, va: -.2 + Math.random() * .4,
    c: colors[Math.floor(Math.random() * colors.length)]
  }));
  const inici = performance.now(); let raf;
  const pas = ara => {
    ctx.clearRect(0, 0, W, H);
    const viu = ara - inici < 6000;
    for (const p of peces) {
      p.x += p.vx; p.y += p.vy; p.a += p.va;
      if (p.y > H + 20 && viu) { p.y = -20; p.x = Math.random() * W; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.cos(p.a * 2)); ctx.restore();
    }
    if (viu || peces.some(p => p.y < H + 20)) raf = requestAnimationFrame(pas); else ctx.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(pas);
  return () => { cancelAnimationFrame(raf); ctx.clearRect(0, 0, W, H); };
}
