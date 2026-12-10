// Pantalla de l'alumne
const socket = io();
const $ = id => document.getElementById(id);
const FORMES = ['A', 'B', 'C', 'D'];
let ronda = null;          // ronda actual
let sessio = JSON.parse(localStorage.getItem('repte-sessio') || 'null');
let rellotge = null;
let netejaTecles = null;   // per treure listeners de dreceres

function mostra(id) {
  document.querySelectorAll('.pantalla').forEach(s => s.classList.add('amagat'));
  $(id).classList.remove('amagat');
  $('barra').classList.toggle('amagat', id === 'p-entrada');
}
function setPunts(n) { $('b-punts').textContent = n; }
const urlEmblema = n => 'img/riders/rider' + String(n).padStart(2, '0') + '.webp';
function setEmblema(n) {
  emblema = n;
  for (const id of ['b-emblema', 'espera-emblema', 'fi-emblema', 'sala-emblema']) $(id).src = urlEmblema(n);
  $('espera-emblema').classList.remove('amagat');
  marcaEmblema();
}

/* ---------------- Triar personatge (a la sala, després d'entrar) ---------------- */
// Personatges disponibles: rider26 ... rider132 (han de coincidir amb EMB_MIN/EMB_MAX de server.js)
// Primer els dibuixos de la classe (99-104), després la resta
const ORDRE = [99, 100, 101, 102, 103, 104, ...Array.from({ length: 98 - 26 + 1 }, (_, i) => i + 26), ...Array.from({ length: 132 - 105 + 1 }, (_, i) => i + 105)];
let emblema = parseInt(localStorage.getItem('repte-emblema'), 10);
if (!ORDRE.includes(emblema)) emblema = 0;
$('emblemes').innerHTML = ORDRE.map(n =>
  `<button type="button" role="radio" data-n="${n}" aria-label="Personatge ${n}"><img src="${urlEmblema(n)}" alt=""></button>`).join('');
function marcaEmblema() {
  $('emblemes').querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.n === emblema)));
}
$('emblemes').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  socket.emit('jug:emblema', +b.dataset.n, r => {
    if (!r || !r.ok) return;
    setEmblema(r.emblema);
    localStorage.setItem('repte-emblema', r.emblema);
  });
};
function mostraSala(nom) {
  $('sala-titol').textContent = 'Ja hi ets, ' + nom + '!';
  mostra('p-sala');
  // mostra el personatge triat sense haver de baixar
  const b = $('emblemes').querySelector('[aria-checked=true]');
  if (b) requestAnimationFrame(() => { $('emblemes').scrollTop = b.offsetTop - 60; });
}

/* ---------------- Entrar ---------------- */
const params = new URLSearchParams(location.search);
if (params.get('pin')) $('i-pin').value = params.get('pin');

$('f-entrada').addEventListener('submit', e => {
  e.preventDefault();
  const pin = $('i-pin').value.trim(), nom = $('i-nom').value.trim();
  socket.emit('jug:entra', { pin, nom, emblema: emblema || undefined }, r => {
    if (!r.ok) return ($('e-entrada').textContent = r.error);
    sessio = { pin, id: r.id };
    localStorage.setItem('repte-sessio', JSON.stringify(sessio));
    localStorage.setItem('repte-emblema', r.emblema);
    setEmblema(r.emblema);
    $('b-nom').textContent = r.nom;
    setPunts(0);
    mostraSala(r.nom);
  });
});

// Reconnexió automàtica (si es recarrega la pàgina o cau la xarxa)
socket.on('connect', () => {
  if (!sessio) return;
  socket.emit('jug:reconnecta', sessio, r => {
    if (!r.ok) { localStorage.removeItem('repte-sessio'); sessio = null; return mostra('p-entrada'); }
    $('b-nom').textContent = r.nom;
    setEmblema(r.emblema);
    setPunts(r.total);
    if (r.fase === 'sala') mostraSala(r.nom);
    else if (r.fase === 'normes') mostraNormesAlumne();
    else if ($('p-entrada').classList.contains('amagat') === false) {
      $('espera-titol').textContent = 'Has tornat, ' + r.nom + '!';
      $('espera-text').textContent = 'Espera la següent ronda.';
      mostra('p-espera');
    }
  });
});

// Normes: es llegeixen a la pantalla gran
function mostraNormesAlumne() {
  $('espera-titol').textContent = 'Abans de començar…';
  $('espera-text').textContent = 'Llegeix les normes a la pantalla de la classe. 📋';
  mostra('p-espera');
}
socket.on('normes', mostraNormesAlumne);

socket.on('expulsat', () => {
  localStorage.removeItem('repte-sessio'); sessio = null;
  $('e-entrada').textContent = 'Has estat expulsat de la partida.';
  mostra('p-entrada');
});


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
  if (netejaTecles) { netejaTecles(); netejaTecles = null; }
  if (paraCompte) paraCompte();
  $('b-ronda').textContent = (d.idx + 1) + ' / ' + d.n;
  paraCompte = compteEnrereFrase('pp', d);
  mostra('p-preparats');
});

/* ---------------- Rondes ---------------- */
socket.on('ronda', r => {
  ronda = r;
  if (paraCompte) { paraCompte(); paraCompte = null; }
  clearInterval(rellotge);
  if (netejaTecles) { netejaTecles(); netejaTecles = null; }
  $('b-ronda').textContent = (r.idx + 1) + ' / ' + r.n;
  if (r.tipus === 'pregunta') return mostraPregunta(r);
  if (r.tipus === 'drecera') return mostraDrecera(r);
  if (r.tipus === 'escriptura') return mostraEscriptura(r);
});

function esperant(text) {
  if (netejaTecles) { netejaTecles(); netejaTecles = null; }
  $('espera-titol').textContent = text || 'Resposta enviada!';
  $('espera-text').textContent = 'Esperant la resta de la classe…';
  mostra('p-espera');
}

function mostraPregunta(r) {
  $('q-text').textContent = r.text;
  const img = $('q-img');
  if (r.imatge) { img.src = r.imatge; img.classList.remove('amagat'); } else img.classList.add('amagat');
  const cont = $('q-opcions');
  cont.innerHTML = '';
  r.opcions.forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'opcio c' + i;
    b.innerHTML = `<span class="forma">${FORMES[i]}</span><span></span>`;
    b.lastChild.textContent = o;
    b.onclick = () => { socket.emit('jug:resposta', { idx: r.idx, resposta: i }); esperant(); };
    cont.appendChild(b);
  });
  mostra('p-pregunta');
}

function mostraDrecera(r) {
  $('d-text').textContent = r.text;
  mostra('p-drecera');
  const handler = e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) return; // només el modificador
    e.preventDefault();
    let lletra = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    if (e.code && e.code.startsWith('Key')) lletra = e.code.slice(3).toLowerCase(); // independent de la distribució
    const parts = ['ctrl']; // Cmd (Mac) compta com a Ctrl
    if (e.altKey) parts.push('alt');
    if (e.shiftKey) parts.push('shift');
    parts.push(lletra);
    socket.emit('jug:resposta', { idx: r.idx, resposta: parts.join('+') });
    esperant('Has premut ' + parts.map(p => p === 'ctrl' ? 'Ctrl' : p.length === 1 ? p.toUpperCase() : p).join(' + '));
  };
  // Evitem que Ctrl+C/V/Z facin res a la pàgina
  const bloqueja = e => e.preventDefault();
  document.addEventListener('keydown', handler, true);
  ['copy', 'paste', 'cut'].forEach(ev => document.addEventListener(ev, bloqueja, true));
  netejaTecles = () => {
    document.removeEventListener('keydown', handler, true);
    ['copy', 'paste', 'cut'].forEach(ev => document.removeEventListener(ev, bloqueja, true));
  };
}

/* ---------------- Escriptura ---------------- */
function mostraEscriptura(r) {
  const frase = [...r.frase.normalize('NFC')];
  let pos = 0, pulsacions = 0, errors = 0, inici = Date.now(), acabat = false;
  $('e-nivell').textContent = r.nivell || 'Escriptura';
  $('e-text').textContent = r.text || 'Escriu la frase';
  $('e-errors').textContent = 0; $('e-precisio').textContent = 100;

  const caixa = $('e-frase');
  caixa.innerHTML = '';
  const spans = frase.map(ch => {
    const s = document.createElement('span');
    s.textContent = ch === ' ' ? ' ' : ch;
    caixa.appendChild(s);
    return s;
  });
  const pinta = () => spans.forEach((s, i) => { s.className = i < pos ? 'fet' : i === pos ? 'actual' : ''; });
  pinta();
  mostra('p-escriptura');

  const input = $('e-input');
  input.value = '';
  input.focus();
  caixa.onclick = () => input.focus();

  const restant = () => Math.max(0, Math.ceil(r.temps - (Date.now() - inici) / 1000));
  $('e-temps').textContent = restant();
  rellotge = setInterval(() => { $('e-temps').textContent = restant(); }, 250);

  let ultimEnviament = 0;
  const enviaProgres = (forca) => {
    const ara = Date.now();
    if (!forca && ara - ultimEnviament < 300) return;
    ultimEnviament = ara;
    socket.emit('jug:progres', { idx: r.idx, escrit: pos, pulsacions, errors });
  };

  const processa = text => {
    if (acabat) return;
    for (const ch of [...text.normalize('NFC')]) {
      pulsacions++;
      if (ch === frase[pos]) {
        pos++;
      } else {
        errors++;
        const s = spans[pos];
        if (s) { s.classList.add('malament'); setTimeout(() => s.classList.remove('malament'), 250); }
      }
      if (pos >= frase.length) break;
    }
    pinta();
    $('e-errors').textContent = errors;
    $('e-precisio').textContent = Math.round(((pulsacions - errors) / pulsacions) * 100);
    enviaProgres(false);
    if (pos >= frase.length) {
      acabat = true;
      clearInterval(rellotge);
      socket.emit('jug:acabat', { idx: r.idx, escrit: pos, pulsacions, errors });
    }
  };

  const onInput = e => {
    if (e.isComposing) return;     // accents (tecla morta): esperem el caràcter final
    const v = input.value; input.value = '';
    if (v) processa(v);
  };
  const onCompEnd = () => { const v = input.value; input.value = ''; if (v) processa(v); };
  const noEnganxis = e => { e.preventDefault(); $('e-avis').textContent = 'No es pot enganxar! 😉'; };

  input.addEventListener('input', onInput);
  input.addEventListener('compositionend', onCompEnd);
  input.addEventListener('paste', noEnganxis);
  input.addEventListener('drop', noEnganxis);
  $('e-avis').textContent = 'Clica sobre la frase si no pots escriure.';

  netejaTecles = () => {
    clearInterval(rellotge);
    if (!acabat) enviaProgres(true);
    input.removeEventListener('input', onInput);
    input.removeEventListener('compositionend', onCompEnd);
    input.removeEventListener('paste', noEnganxis);
    input.removeEventListener('drop', noEnganxis);
    input.blur();
  };
}

socket.on('rebut', res => {
  if (res && ronda && ronda.tipus === 'escriptura') {
    esperant('Frase acabada! ' + res.ppm + ' ppm · ' + res.precisio + '% precisió');
  }
});

/* ---------------- Resultats ---------------- */
socket.on('resultat', r => {
  if (netejaTecles) { netejaTecles(); netejaTecles = null; }
  clearInterval(rellotge);
  const f = $('p-feedback');
  f.classList.remove('ok', 'ko', 'neutre');
  $('f-detall').textContent = '';
  if (r.tipus === 'escriptura') {
    f.classList.add(r.punts > 0 ? 'neutre' : 'ko');
    $('f-icona').textContent = r.acabat ? '🏁' : '⌛';
    $('f-titol').textContent = r.acabat ? 'Frase completada!' : 'S\'ha acabat el temps';
    $('f-detall').textContent = `${r.ppm} paraules/minut · ${r.precisio}% precisió · ${r.errors} errors`;
  } else {
    f.classList.add(r.correcte ? 'ok' : 'ko');
    $('f-icona').textContent = r.correcte ? '✔' : '✖';
    $('f-titol').textContent = r.correcte ? 'Correcte!' : (r.resposta === null || r.resposta === undefined ? 'No has respost' : 'Incorrecte');
    if (!r.correcte && r.correctaText) $('f-detall').textContent = 'La resposta era: ' + r.correctaText.toUpperCase().replace(/\+/g, ' + ');
  }
  $('f-punts').textContent = '+ ' + (r.punts || 0) + ' punts';
  const ex = $('f-explicacio');
  if (r.explicacio) { ex.textContent = r.explicacio; ex.classList.remove('amagat'); } else ex.classList.add('amagat');
  $('f-posicio').textContent = r.ultima || !r.posicio
    ? `${r.total} punts · La classificació, a l'entrega de premis! 🏆`
    : `Vas ${r.posicio}è de ${r.de} · ${r.total} punts`;
  setPunts(r.total);
  mostra('p-feedback');
});

// Mentre el projector fa l'entrega de premis, l'alumne no veu encara la seva posició
const DURADA_ENTREGA = 9500;
let timerFinal = null;
socket.on('final', r => {
  if (netejaTecles) { netejaTecles(); netejaTecles = null; }
  if (paraCompte) { paraCompte(); paraCompte = null; }
  localStorage.removeItem('repte-sessio');
  clearTimeout(timerFinal);
  $('espera-titol').textContent = '🏆 Entrega de premis!';
  $('espera-text').textContent = 'Mira la pantalla de la classe…';
  mostra('p-espera');
  timerFinal = setTimeout(() => mostraFinal(r), DURADA_ENTREGA);
});
function mostraFinal(r) {
  $('fi-medalla').classList.toggle('podi-alumne', r.posicio <= 3);
  $('fi-medalla').textContent = ['🥇', '🥈', '🥉'][r.posicio - 1] || '🎉';
  $('fi-posicio').textContent = `Has quedat ${r.posicio}è de ${r.de}`;
  $('fi-taula').innerHTML = `
    <tr><th>Puntuació total</th><td class="num"><b>${r.total}</b></td></tr>
    <tr><td>Punts de preguntes</td><td class="num">${r.puntsPreguntes}</td></tr>
    <tr><td>Preguntes encertades</td><td class="num">${r.encerts} / ${r.preguntes}</td></tr>
    <tr><td>Punts d'escriptura</td><td class="num">${r.puntsEscriptura}</td></tr>`;
  // Estadístiques d'escriptura per fila del teclat
  const fila = (nom, e) => `<tr><td>${nom}</td><td class="num">${e && e.rondes ? e.ppm + ' ppm' : '–'}</td><td class="num">${e && e.rondes ? e.precisio + '%' : '–'}</td></tr>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('fi-nivells').innerHTML = `<tr><th>Escriptura</th><th class="num">Velocitat</th><th class="num">Precisió</th></tr>` +
    (r.nivellsJoc || []).map(n => fila(esc(n), r.nivells[n])).join('') +
    `<tr class="general"><td><b>General</b></td><td class="num"><b>${r.ppm} ppm</b></td><td class="num"><b>${r.precisio}%</b></td></tr>`;
  setPunts(r.total);
  mostra('p-final');
}
