// Repte! – Connexió entre la pantalla del professorat i els alumnes, sense servidor propi (com el Tour de France).
// El "servidor" del joc corre dins del navegador del professorat (js/servidor.js) i els missatges passen per
// Firebase Realtime Database:
//   repte/<PIN>/meta            la sala existeix (s'esborra sola quan es tanca la pantalla del professorat)
//   repte/<PIN>/c2s/<id>        missatges dels alumnes cap al professorat
//   repte/<PIN>/s2c/<alumne>/…  missatges del professorat cap a cada alumne
//   repte/<PIN>/vius/<alumne>   alumnes connectats ara mateix
// Fa servir la mateixa base de dades que el Tour de France, però en una carpeta pròpia ("repte"), que necessita
// aquesta regla a Firebase (Realtime Database → Regles), al costat de la del Tour:
//   "repte": { "$sala": { ".read": true, ".write": true } }
// Amb ?prova a l'adreça (o si Firebase no es pot carregar) funciona en "mode de prova": tot dins del mateix
// navegador, entre pestanyes, sense internet.
(function () {
  const FIREBASE_CONFIG = {
    databaseURL: 'https://tour-de-france-2225c-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'tour-de-france-2225c'
  };
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const clau = pin => String(pin);
  // Firebase no accepta valors "undefined" ni certes claus: cada missatge viatja com a text JSON
  const empaqueta = (cid, obj) => ({ c: cid, m: JSON.stringify(obj) });
  const desempaqueta = v => { try { return JSON.parse(v.m); } catch (e) { return null; } };

  async function xarxaFirebase() {
    const { initializeApp } = await import(SDK + 'firebase-app.js');
    const F = await import(SDK + 'firebase-database.js');
    const db = F.getDatabase(initializeApp(FIREBASE_CONFIG, 'repte'));
    const r = cami => F.ref(db, 'repte/' + cami);
    return {
      prova: false,
      async obreSala(pin, { missatge, marxa }) {
        const k = clau(pin);
        await F.set(r(k + '/meta'), { joc: 'repte', creada: F.serverTimestamp() });
        F.onDisconnect(r(k)).remove(); // si es tanca la pantalla del professorat, la sala desapareix
        F.onChildAdded(r(k + '/c2s'), s => { const v = s.val(); const m = v && desempaqueta(v); if (m) missatge(v.c, m); });
        F.onChildRemoved(r(k + '/vius'), s => marxa(s.key));
      },
      enviaAlumne(pin, cid, obj) { F.push(r(clau(pin) + '/s2c/' + cid), empaqueta(cid, obj)); },
      async existeix(pin) { return (await F.get(r(clau(pin) + '/meta'))).exists(); },
      entra(pin, cid, rep) {
        const k = clau(pin);
        F.set(r(k + '/vius/' + cid), true);
        F.onDisconnect(r(k + '/vius/' + cid)).remove();
        return F.onChildAdded(r(k + '/s2c/' + cid), s => { const m = desempaqueta(s.val() || {}); if (m) rep(m); });
      },
      surt(pin, cid) { F.remove(r(clau(pin) + '/vius/' + cid)); },
      enviaProfessor(pin, cid, obj) { F.push(r(clau(pin) + '/c2s'), empaqueta(cid, obj)); }
    };
  }

  // Mode de prova: pestanyes del mateix navegador (BroadcastChannel + localStorage)
  function xarxaLocal() {
    const canal = new BroadcastChannel('repte-prova');
    const oients = new Set();
    canal.onmessage = e => oients.forEach(f => f(e.data));
    const escolta = f => { oients.add(f); return () => oients.delete(f); };
    return {
      prova: true,
      async obreSala(pin, { missatge, marxa }) {
        escolta(d => {
          if (d.pin !== pin) return;
          if (d.a === 'hi-ha') canal.postMessage({ pin, a: 'si', q: d.q });
          if (d.a === 'prof') { const m = desempaqueta(d); if (m) missatge(d.c, m); }
          if (d.a === 'marxa') marxa(d.c);
        });
      },
      enviaAlumne(pin, cid, obj) { canal.postMessage(Object.assign({ pin, a: 'alumne' }, empaqueta(cid, obj))); },
      // Pregunta a les altres pestanyes si n'hi ha cap amb aquesta sala oberta
      existeix(pin) {
        return new Promise(res => {
          const q = Math.random().toString(36).slice(2);
          const treu = escolta(d => { if (d.pin === pin && d.a === 'si' && d.q === q) { treu(); res(true); } });
          canal.postMessage({ pin, a: 'hi-ha', q });
          setTimeout(() => { treu(); res(false); }, 600);
        });
      },
      entra(pin, cid, rep) {
        addEventListener('pagehide', () => canal.postMessage({ pin, a: 'marxa', c: cid }));
        return escolta(d => { if (d.pin === pin && d.a === 'alumne' && d.c === cid) { const m = desempaqueta(d); if (m) rep(m); } });
      },
      surt(pin, cid) { canal.postMessage({ pin, a: 'marxa', c: cid }); },
      enviaProfessor(pin, cid, obj) { canal.postMessage(Object.assign({ pin, a: 'prof' }, empaqueta(cid, obj))); }
    };
  }

  let promesa = null;
  window.Xarxa = {
    connecta() {
      if (!promesa) {
        const prova = new URLSearchParams(location.search).has('prova');
        promesa = prova ? Promise.resolve(xarxaLocal())
          : xarxaFirebase().catch(e => { console.warn('Firebase no disponible: mode de prova', e); return xarxaLocal(); });
      }
      return promesa;
    }
  };
})();
