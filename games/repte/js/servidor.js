// Servidor del joc "Repte!"
// Node + Express (fitxers estàtics) + Socket.IO (temps real)
const path = require('path');
const fs = require('fs');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
// Desar els resultats a un full de càlcul de Google Drive (vegeu informes/README-drive.md)
const INFORMES_URL = process.env.INFORMES_URL || '';
const INFORMES_CLAU = process.env.INFORMES_CLAU || '';

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

// Llista de jocs disponibles (fitxers .json de la carpeta data/)
app.get('/api/jocs', (req, res) => {
  const fitxers = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
  const jocs = fitxers.map(f => {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
      return { fitxer: f, titol: j.titol || f, rondes: (j.rondes || []).length };
    } catch (e) {
      return { fitxer: f, titol: f + ' (ERROR al JSON: ' + e.message + ')', rondes: 0, error: true };
    }
  });
  res.json(jocs);
});

// Adreces IP locals, perquè el professorat sàpiga quina URL donar als alumnes
app.get('/api/info', (req, res) => {
  const ips = [];
  for (const llista of Object.values(os.networkInterfaces())) {
    for (const i of llista || []) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
  }
  res.json({ ips, port: PORT });
});

const server = http.createServer(app);
const io = new Server(server);

/* ------------------------------------------------------------------ */
/*  Estat                                                              */
/* ------------------------------------------------------------------ */
const partides = new Map(); // pin -> partida

const PUNTS_PREGUNTA = 1000;
const PUNTS_ESCRIPTURA = 1000;
const AVIS_MS = 2500;        // temps per llegir la frase abans del compte enrere
const COMPTE_ENRERE = 3;     // 3, 2, 1
// Personatges: public/img/riders/rider26.webp ... rider104.webp (99-104: dibuixos de la classe)
const EMB_MIN = 26, EMB_MAX = 132;
const embValid = n => n >= EMB_MIN && n <= EMB_MAX;

function nouPin() {
  let pin;
  do { pin = String(Math.floor(100000 + Math.random() * 900000)); } while (partides.has(pin));
  return pin;
}
const token = () => crypto.randomBytes(12).toString('hex');

function carregaJoc(fitxer) {
  const nom = path.basename(fitxer || 'grup1.json');
  const j = JSON.parse(fs.readFileSync(path.join(DATA_DIR, nom), 'utf8'));
  j.config = Object.assign({ tempsPregunta: 20, tempsEscriptura: 90, ppmObjectiu: 40 }, j.config || {});
  return j;
}

// Normalitza una combinació de tecles: "Ctrl+C" -> "ctrl+c"
const normCombo = s => String(s).toLowerCase().replace(/\s+/g, '').split('+').sort((a, b) => {
  const ord = ['ctrl', 'alt', 'shift'];
  const ia = ord.indexOf(a), ib = ord.indexOf(b);
  return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib);
}).join('+');

/* ------------------------------------------------------------------ */
/*  Utilitats de partida                                               */
/* ------------------------------------------------------------------ */
function llistaJugadors(p) {
  return [...p.jugadors.values()].map(j => ({ id: j.id, nom: j.nom, emblema: j.emblema, connectat: j.connectat, total: total(j) }));
}
const total = j => j.puntsPreguntes + j.puntsEscriptura;

function classificacio(p) {
  return [...p.jugadors.values()]
    .map(j => {
      const general = estadistiques(j.escriptures);
      const nivells = {};
      for (const n of nivellsDelJoc(p)) nivells[n] = estadistiques(j.escriptures.filter(e => e.nivell === n));
      return {
        id: j.id, nom: j.nom, emblema: j.emblema, total: total(j),
        puntsPreguntes: j.puntsPreguntes, puntsEscriptura: j.puntsEscriptura,
        encerts: j.encerts, preguntes: j.preguntesFetes,
        ppm: general.ppm, precisio: general.precisio, nivells,
        tempsMitja: mitjana(j.tempsRespostes)
      };
    })
    .sort((a, b) => b.total - a.total);
}
// Velocitat i precisió d'un conjunt de rondes d'escriptura (ponderat: tots els caràcters i segons junts)
function estadistiques(llista) {
  const suma = k => llista.reduce((x, e) => x + e[k], 0);
  const escrit = suma('escrit'), segons = suma('segons'), puls = suma('pulsacions'), errors = suma('errors');
  return {
    rondes: llista.length,
    ppm: segons ? Math.round((escrit / 5) / (segons / 60) * 10) / 10 : 0,
    precisio: puls ? Math.round((puls - errors) / puls * 1000) / 10 : 0
  };
}
// Nivells d'escriptura en l'ordre que surten al joc ("Fila central", "Fila central + fila de dalt", ...)
function nivellsDelJoc(p) {
  if (!p.nivells) p.nivells = [...new Set(p.joc.rondes.filter(r => r.tipus === 'escriptura').map(r => r.nivell || 'Escriptura'))];
  return p.nivells;
}
function mitjana(a) { return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : 0; }

function rondaPublica(r, idx, n) {
  // El que veuen els alumnes: MAI la resposta correcta
  const base = { idx, n, tipus: r.tipus, text: r.text, temps: r.temps, imatge: r.imatge || null, nivell: r.nivell || null };
  if (r.tipus === 'pregunta') base.opcions = r.opcions;
  if (r.tipus === 'escriptura') base.frase = r.frase;
  return base;
}

function emetHost(p, ev, data) { if (p.hostSocket) io.to(p.hostSocket).emit(ev, data); }

function iniciaRonda(p) {
  clearTimeout(p.timer);
  const r = p.joc.rondes[p.idx];
  if (!r) return finalitza(p);
  const cfg = p.joc.config;
  r.temps = r.temps || (r.tipus === 'escriptura' ? cfg.tempsEscriptura : cfg.tempsPregunta);
  // Abans d'escriure: avís "Ara haureu d'escriure aquesta frase" i compte enrere 3, 2, 1
  if (r.tipus === 'escriptura' && p.previ !== p.idx) {
    p.previ = p.idx;
    p.fase = 'previ';
    const avis = { idx: p.idx, n: p.joc.rondes.length, nivell: r.nivell || null, frase: r.frase, avis: AVIS_MS, compte: COMPTE_ENRERE };
    io.to('jug:' + p.pin).emit('preparats', avis);
    emetHost(p, 'preparats', avis);
    p.timer = setTimeout(() => iniciaRonda(p), AVIS_MS + COMPTE_ENRERE * 1000);
    return;
  }
  p.fase = 'ronda';
  p.inici = Date.now();
  p.respostes = new Map(); // jugadorId -> resultat
  p.progres = new Map();
  const pub = rondaPublica(r, p.idx, p.joc.rondes.length);
  io.to('jug:' + p.pin).emit('ronda', pub);
  p.rondaHost = Object.assign({}, pub, { correcta: r.correcta, combinacio: r.combinacio, jugadors: llistaJugadors(p), fi: Date.now() + r.temps * 1000 });
  emetHost(p, 'ronda', p.rondaHost);
  p.timer = setTimeout(() => tancaRonda(p), r.temps * 1000 + 800);
}

function comprovaTothom(p) {
  const actius = [...p.jugadors.values()].filter(j => j.connectat);
  if (actius.length && actius.every(j => p.respostes.has(j.id))) tancaRonda(p);
}

function tancaRonda(p) {
  if (p.fase !== 'ronda') return;
  clearTimeout(p.timer);
  p.fase = 'resultats';
  const r = p.joc.rondes[p.idx];

  // Qui no ha contestat
  for (const j of p.jugadors.values()) {
    if (p.respostes.has(j.id)) continue;
    if (r.tipus === 'escriptura') {
      // Si no ha acabat, es puntua amb el progrés que tingui
      const pr = p.progres.get(j.id);
      const res = puntuaEscriptura(p, r, pr || { escrit: 0, pulsacions: 0, errors: 0 }, r.temps);
      res.acabat = false;
      aplicaEscriptura(j, res, r);
      p.respostes.set(j.id, res);
    } else {
      j.preguntesFetes++;
      p.respostes.set(j.id, { correcte: false, punts: 0, resposta: null });
    }
  }

  registraDetall(p, r);
  const resum = { tipus: r.tipus, idx: p.idx, n: p.joc.rondes.length, explicacio: r.explicacio || null };
  if (r.tipus === 'pregunta') {
    resum.correcta = r.correcta;
    resum.opcions = r.opcions;
    resum.recompte = r.opcions.map((_, i) => [...p.respostes.values()].filter(x => x.resposta === i).length);
  }
  if (r.tipus === 'drecera') {
    resum.combinacio = r.combinacio;
    resum.encerts = [...p.respostes.values()].filter(x => x.correcte).length;
  }
  if (r.tipus === 'escriptura') {
    resum.escriptura = [...p.jugadors.values()].map(j => Object.assign({ nom: j.nom, emblema: j.emblema }, p.respostes.get(j.id)))
      .sort((a, b) => b.punts - a.punts);
  }
  resum.text = r.text;
  resum.nivell = r.nivell || null;
  resum.classificacio = classificacio(p);
  p.ultimResum = resum;
  emetHost(p, 'resultats', resum);

  const cl = resum.classificacio;
  // A l'última ronda no es diu la posició: es descobreix a l'entrega de premis
  const ultima = p.idx + 1 >= p.joc.rondes.length;
  for (const j of p.jugadors.values()) {
    const res = p.respostes.get(j.id) || {};
    io.to(j.socket).emit('resultat', Object.assign({}, res, {
      tipus: r.tipus, total: total(j),
      posicio: ultima ? null : cl.findIndex(c => c.id === j.id) + 1, de: cl.length, ultima,
      explicacio: r.explicacio || null,
      correctaText: r.tipus === 'pregunta' ? r.opcions[r.correcta] : (r.combinacio || null)
    }));
  }
}

function puntuaEscriptura(p, r, d, segons) {
  const frase = r.frase;
  const escrit = Math.max(0, Math.min(frase.length, d.escrit | 0)); // caràcters correctes fets
  const pulsacions = Math.max(escrit, d.pulsacions | 0);
  const errors = Math.max(0, Math.min(pulsacions, d.errors | 0));
  const progres = escrit / frase.length;
  const precisio = pulsacions ? (pulsacions - errors) / pulsacions : 0;
  const minuts = Math.max(segons, 1) / 60;
  const ppm = (escrit / 5) / minuts; // paraules per minut (paraula estàndard = 5 caràcters)
  const objectiu = r.ppmObjectiu || p.joc.config.ppmObjectiu;
  // 2/3 dels punts per precisió i 1/3 per velocitat (fins a arribar a l'objectiu). Tot multiplicat pel progrés.
  const pPrecisio = (PUNTS_ESCRIPTURA * 2 / 3) * precisio * precisio * progres;
  const pVelocitat = (PUNTS_ESCRIPTURA / 3) * Math.min(ppm / objectiu, 1) * progres;
  return {
    punts: Math.round(pPrecisio + pVelocitat),
    ppm: Math.round(ppm * 10) / 10,
    precisio: Math.round(precisio * 1000) / 10,
    progres: Math.round(progres * 100),
    errors, segons: Math.round(segons * 10) / 10, acabat: escrit >= frase.length,
    escrit, pulsacions
  };
}
function aplicaEscriptura(j, res, r) {
  j.puntsEscriptura += res.punts;
  j.escriptures.push({ nivell: r.nivell || 'Escriptura', escrit: res.escrit, pulsacions: res.pulsacions, errors: res.errors, segons: res.segons });
}

// Una fila per alumne i ronda: serveix per als informes (quines preguntes costen més, evolució, etc.)
function registraDetall(p, r) {
  if (!p.detall) p.detall = [];
  for (const j of p.jugadors.values()) {
    const res = p.respostes.get(j.id) || {};
    const fila = { 'Ronda': p.idx + 1, 'Tipus': r.tipus, 'Pregunta o frase': r.tipus === 'escriptura' ? r.frase : r.text,
      'Nivell': r.nivell || '', 'Nom': j.nom, 'Punts': res.punts || 0 };
    if (r.tipus === 'escriptura') {
      Object.assign(fila, { 'PPM': res.ppm, 'Precisió (%)': res.precisio, 'Errors': res.errors, 'Progrés (%)': res.progres,
        'Temps (s)': res.segons, 'Correcte': res.acabat ? 'Acabada' : 'No acabada' });
    } else {
      const resposta = res.resposta === null || res.resposta === undefined ? '(sense resposta)'
        : r.tipus === 'pregunta' ? r.opcions[res.resposta] : String(res.resposta);
      Object.assign(fila, { 'Correcte': res.correcte ? 'Sí' : 'No', 'Resposta': resposta, 'Temps (s)': res.temps === undefined ? '' : res.temps });
    }
    p.detall.push(fila);
  }
}

// Data i hora de Barcelona, en format que el full de càlcul entén
function araLocal() {
  const d = new Date();
  const f = o => new Intl.DateTimeFormat('sv-SE', Object.assign({ timeZone: 'Europe/Madrid' }, o)).format(d);
  return { data: f({ year: 'numeric', month: '2-digit', day: '2-digit' }), hora: f({ hour: '2-digit', minute: '2-digit' }) };
}

// Envia els resultats de la partida al full de càlcul (Apps Script). Torna { ok, missatge }.
async function desaAlDrive(p) {
  if (!INFORMES_URL) return { ok: false, desactivat: true, missatge: 'No hi ha cap full de Drive configurat.' };
  const { data, hora } = p.quan || (p.quan = araLocal());
  const comu = { 'Data': data, 'Hora': hora, 'Joc': p.joc.titol || '', 'Partida': p.pin };
  const cl = classificacio(p);
  const resultats = cl.map((c, i) => {
    const fila = Object.assign({}, comu, {
      'Posició': i + 1, 'Nom': c.nom, 'Alumnes': cl.length, 'Total': c.total,
      'Punts preguntes': c.puntsPreguntes, 'Encerts': c.encerts, 'Preguntes': c.preguntes,
      '% encerts': c.preguntes ? Math.round(c.encerts / c.preguntes * 100) : '',
      'Temps mitjà resposta (s)': c.tempsMitja, 'Punts escriptura': c.puntsEscriptura,
      'PPM general': c.ppm, 'Precisió general (%)': c.precisio
    });
    for (const n of nivellsDelJoc(p)) {
      const e = c.nivells[n];
      fila['PPM ' + n] = e && e.rondes ? e.ppm : '';
      fila['Precisió ' + n + ' (%)'] = e && e.rondes ? e.precisio : '';
    }
    return fila;
  });
  const detall = (p.detall || []).map(f => Object.assign({}, comu, f));
  try {
    const resp = await fetch(INFORMES_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ clau: INFORMES_CLAU, fulls: { 'Resultats': resultats, 'Detall': detall } })
    });
    const text = await resp.text();
    let r; try { r = JSON.parse(text); } catch (e) { r = { ok: false, error: 'Resposta inesperada del Drive (HTTP ' + resp.status + ')' }; }
    if (!r.ok) throw new Error(r.error || 'error desconegut');
    p.desat = true;
    return { ok: true, missatge: `Resultats desats al Drive (${resultats.length} ${resultats.length === 1 ? 'alumne' : 'alumnes'}).` };
  } catch (e) {
    console.error('No s\'han pogut desar els resultats al Drive:', e.message);
    return { ok: false, missatge: 'No s\'han pogut desar al Drive: ' + e.message };
  }
}
async function informaDesat(p) {
  if (p.desat) return emetHost(p, 'informe', { ok: true, missatge: 'Els resultats ja estan desats al Drive.' });
  if (INFORMES_URL) emetHost(p, 'informe', { enCurs: true, missatge: 'Desant els resultats al Drive…' });
  emetHost(p, 'informe', await desaAlDrive(p));
}

function finalitza(p) {
  clearTimeout(p.timer);
  p.fase = 'final';
  const cl = classificacio(p);
  emetHost(p, 'final', { classificacio: cl, titol: p.joc.titol, nivells: nivellsDelJoc(p) });
  informaDesat(p);
  for (const j of p.jugadors.values()) {
    io.to(j.socket).emit('final', Object.assign({}, cl.find(c => c.id === j.id), {
      posicio: cl.findIndex(c => c.id === j.id) + 1, de: cl.length, nivellsJoc: nivellsDelJoc(p)
    }));
  }
}

/* ------------------------------------------------------------------ */
/*  Sockets                                                            */
/* ------------------------------------------------------------------ */
io.on('connection', socket => {
  /* ---------- PROFESSORAT ---------- */
  socket.on('host:crea', ({ fitxer }, cb) => {
    try {
      const joc = carregaJoc(fitxer);
      const p = {
        pin: nouPin(), hostToken: token(), hostSocket: socket.id, joc,
        jugadors: new Map(), fase: 'sala', idx: -1, creada: Date.now()
      };
      partides.set(p.pin, p);
      socket.data.hostPin = p.pin;
      cb({ ok: true, pin: p.pin, hostToken: p.hostToken, titol: joc.titol, rondes: joc.rondes.length });
    } catch (e) {
      cb({ ok: false, error: 'No s\'ha pogut carregar el joc: ' + e.message });
    }
  });

  socket.on('host:reconnecta', ({ pin, hostToken }, cb) => {
    const p = partides.get(pin);
    if (!p || p.hostToken !== hostToken) return cb({ ok: false });
    p.hostSocket = socket.id;
    socket.data.hostPin = pin;
    cb({ ok: true, pin, titol: p.joc.titol, fase: p.fase, jugadors: llistaJugadors(p) });
    if (p.fase === 'ronda') {
      // Temps que queda, i qui ja ha respost
      socket.emit('ronda', Object.assign({}, p.rondaHost, { temps: Math.max(0, (p.rondaHost.fi - Date.now()) / 1000) }));
      socket.emit('respostes', { n: p.respostes.size, de: p.jugadors.size });
    } else if (p.fase === 'resultats') socket.emit('resultats', p.ultimResum);
    else if (p.fase === 'final') finalitza(p);
  });

  const hostP = () => { const p = partides.get(socket.data.hostPin); return p && p.hostSocket === socket.id ? p : null; };

  // Pantalla de normes abans de la primera ronda
  socket.on('host:normes', () => {
    const p = hostP(); if (!p || p.fase !== 'sala') return;
    p.fase = 'normes';
    io.to('jug:' + p.pin).emit('normes');
  });
  socket.on('host:comenca', () => { const p = hostP(); if (p && (p.fase === 'sala' || p.fase === 'normes')) { p.idx = 0; iniciaRonda(p); } });
  socket.on('host:seguent', () => {
    const p = hostP(); if (!p) return;
    if (p.fase === 'ronda') return tancaRonda(p);
    if (p.fase === 'resultats') { p.idx++; iniciaRonda(p); }
  });
  socket.on('host:salta', () => { const p = hostP(); if (p && p.fase === 'ronda') tancaRonda(p); });
  socket.on('host:acaba', () => { const p = hostP(); if (p) finalitza(p); });
  socket.on('host:desa', () => {
    const p = hostP(); if (p && p.fase === 'final') informaDesat(p);
  });

  socket.on('host:expulsa', id => {
    const p = hostP(); if (!p) return;
    const j = p.jugadors.get(id); if (!j) return;
    io.to(j.socket).emit('expulsat');
    p.jugadors.delete(id);
    emetHost(p, 'jugadors', llistaJugadors(p));
  });

  /* ---------- ALUMNES ---------- */
  socket.on('jug:entra', ({ pin, nom, emblema }, cb) => {
    pin = String(pin || '').trim();
    nom = String(nom || '').trim().slice(0, 20);
    const p = partides.get(pin);
    if (!p) return cb({ ok: false, error: 'No existeix cap partida amb aquest PIN.' });
    if (!nom) return cb({ ok: false, error: 'Escriu el teu nom.' });
    if (p.fase === 'final') return cb({ ok: false, error: 'La partida ja ha acabat.' });
    if ([...p.jugadors.values()].some(j => j.nom.toLowerCase() === nom.toLowerCase()))
      return cb({ ok: false, error: 'Aquest nom ja està agafat.' });
    emblema = parseInt(emblema, 10);
    if (!embValid(emblema)) emblema = EMB_MIN + Math.floor(Math.random() * (EMB_MAX - EMB_MIN + 1));
    const j = {
      id: token(), nom, emblema, socket: socket.id, connectat: true,
      puntsPreguntes: 0, puntsEscriptura: 0, encerts: 0, preguntesFetes: 0,
      tempsRespostes: [], escriptures: []
    };
    p.jugadors.set(j.id, j);
    socket.data = { pin, jugId: j.id };
    socket.join('jug:' + pin);
    cb({ ok: true, id: j.id, nom, emblema, titol: p.joc.titol });
    emetHost(p, 'jugadors', llistaJugadors(p));
    if (p.fase === 'ronda') socket.emit('ronda', rondaPublica(p.joc.rondes[p.idx], p.idx, p.joc.rondes.length));
    else if (p.fase === 'normes') socket.emit('normes');
  });

  socket.on('jug:reconnecta', ({ pin, id }, cb) => {
    const p = partides.get(pin);
    const j = p && p.jugadors.get(id);
    if (!j) return cb({ ok: false });
    j.socket = socket.id; j.connectat = true;
    socket.data = { pin, jugId: id };
    socket.join('jug:' + pin);
    cb({ ok: true, nom: j.nom, emblema: j.emblema, titol: p.joc.titol, total: total(j), fase: p.fase });
    emetHost(p, 'jugadors', llistaJugadors(p));
    if (p.fase === 'ronda' && !p.respostes.has(id)) {
      socket.emit('ronda', rondaPublica(p.joc.rondes[p.idx], p.idx, p.joc.rondes.length));
    } else if (p.fase === 'normes') socket.emit('normes');
    else if (p.fase === 'final') finalitza(p);
  });

  const jugCtx = () => {
    const p = partides.get(socket.data.pin);
    const j = p && p.jugadors.get(socket.data.jugId);
    return p && j && j.socket === socket.id ? { p, j } : null;
  };

  // Canvi de personatge, només a la sala d'espera
  socket.on('jug:emblema', (n, cb) => {
    const c = jugCtx(); cb = typeof cb === 'function' ? cb : () => {};
    if (!c || c.p.fase !== 'sala') return cb({ ok: false });
    n = parseInt(n, 10);
    if (!embValid(n)) return cb({ ok: false });
    c.j.emblema = n;
    cb({ ok: true, emblema: n });
    emetHost(c.p, 'jugadors', llistaJugadors(c.p));
  });

  // Resposta a pregunta (multiopció o drecera)
  socket.on('jug:resposta', ({ idx, resposta }) => {
    const c = jugCtx(); if (!c) return;
    const { p, j } = c;
    if (p.fase !== 'ronda' || idx !== p.idx || p.respostes.has(j.id)) return;
    const r = p.joc.rondes[p.idx];
    if (r.tipus === 'escriptura') return;
    const t = (Date.now() - p.inici) / 1000;
    let correcte;
    if (r.tipus === 'drecera') {
      const valides = [].concat(r.combinacio).map(normCombo);
      correcte = valides.includes(normCombo(resposta));
    } else {
      correcte = resposta === r.correcta;
    }
    // Resposta instantània = 1000, al límit del temps = 500
    const punts = correcte ? Math.round(PUNTS_PREGUNTA * (1 - Math.min(t / r.temps, 1) / 2)) : 0;
    j.preguntesFetes++;
    if (correcte) { j.encerts++; j.puntsPreguntes += punts; }
    j.tempsRespostes.push(t);
    p.respostes.set(j.id, { correcte, punts, resposta, temps: Math.round(t * 10) / 10 });
    socket.emit('rebut');
    emetHost(p, 'respostes', { n: p.respostes.size, de: [...p.jugadors.values()].filter(x => x.connectat).length });
    comprovaTothom(p);
  });

  // Progrés d'escriptura (per a la cursa en directe)
  socket.on('jug:progres', d => {
    const c = jugCtx(); if (!c) return;
    const { p, j } = c;
    if (p.fase !== 'ronda' || d.idx !== p.idx || p.respostes.has(j.id)) return;
    p.progres.set(j.id, d);
    const frase = p.joc.rondes[p.idx].frase;
    emetHost(p, 'cursa', { id: j.id, nom: j.nom, emblema: j.emblema, pct: Math.min(100, Math.round((d.escrit / frase.length) * 100)), errors: d.errors });
  });

  socket.on('jug:acabat', d => {
    const c = jugCtx(); if (!c) return;
    const { p, j } = c;
    if (p.fase !== 'ronda' || d.idx !== p.idx || p.respostes.has(j.id)) return;
    const r = p.joc.rondes[p.idx];
    if (r.tipus !== 'escriptura') return;
    const segons = (Date.now() - p.inici) / 1000; // temps mesurat pel servidor
    const res = puntuaEscriptura(p, r, d, segons);
    aplicaEscriptura(j, res, r);
    p.respostes.set(j.id, res);
    socket.emit('rebut', res);
    emetHost(p, 'cursa', { id: j.id, nom: j.nom, emblema: j.emblema, pct: res.progres, errors: res.errors, acabat: true, ppm: res.ppm });
    emetHost(p, 'respostes', { n: p.respostes.size, de: [...p.jugadors.values()].filter(x => x.connectat).length });
    comprovaTothom(p);
  });

  socket.on('disconnect', () => {
    const c = partides.get(socket.data && socket.data.pin);
    if (c) {
      const j = c.jugadors.get(socket.data.jugId);
      if (j && j.socket === socket.id) {
        j.connectat = false;
        emetHost(c, 'jugadors', llistaJugadors(c));
        if (c.fase === 'ronda') comprovaTothom(c);
      }
    }
  });
});

// Neteja partides de més de 6 hores
setInterval(() => {
  for (const [pin, p] of partides) if (Date.now() - p.creada > 6 * 3600 * 1000) { clearTimeout(p.timer); partides.delete(pin); }
}, 10 * 60 * 1000);

server.listen(PORT, () => {
  console.log(`\n  Repte! en marxa!`);
  console.log(`  Professorat: http://localhost:${PORT}/host.html`);
  for (const llista of Object.values(os.networkInterfaces()))
    for (const i of llista || []) if (i.family === 'IPv4' && !i.internal) console.log(`  Alumnes:     http://${i.address}:${PORT}`);
  console.log('');
});
