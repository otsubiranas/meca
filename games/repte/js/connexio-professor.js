// Repte! – Pantalla del professorat: engega el joc dins del navegador (js/servidor.js) i obre la sala a Firebase
// perquè els alumnes s'hi connectin (js/xarxa.js). Fa el paper de socket.io per a js/host.js.
(function () {
  const handlers = {};
  const dispara = (ev, data) => (handlers[ev] || []).forEach(h => h(data));

  // Full de càlcul del Drive on es desen els resultats (aplicació web d'Apps Script: informes/README-drive.md).
  // La contrasenya NO va aquí (aquesta web és pública): s'escriu un cop a cada ordinador i s'hi queda guardada.
  const DRIVE_URL = 'https://script.google.com/macros/s/AKfycbwxZetOvJfylXHItYrl_niBulNoOKl79PtUfnKnjnAKF22P0uZS_cpEYyO4gi1bGwqcQA/exec';
  const drive = Object.assign({ url: DRIVE_URL }, JSON.parse(localStorage.getItem('repte-drive') || 'null') || {});
  window.ReptDrive = {
    config: () => Object.assign({}, drive),
    desa(url, clau) {
      if (url) localStorage.setItem('repte-drive', JSON.stringify({ url: url.trim(), clau: (clau || '').trim() }));
      else localStorage.removeItem('repte-drive');
      location.reload();
    }
  };

  const json = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(u + ': ' + r.status); return r.json(); });
  const llest = (async () => {
    const [llista, codi, net] = await Promise.all([
      json('data/llista.json'),
      fetch('js/servidor.js', { cache: 'no-cache' }).then(r => r.text()),
      Xarxa.connecta()
    ]);
    const JOCS = {};
    for (const f of llista) {
      try { JOCS[f] = await json('data/' + f); }
      catch (e) { JOCS[f] = { titol: f + ' (no s\'ha pogut llegir: ' + e.message + ')', rondes: [] }; }
    }
    // Sense contrasenya no s'envia res (el full ho rebutjaria)
    const srv = ServidorNavegador(codi, JOCS, drive.url && drive.clau ? { INFORMES_URL: drive.url, INFORMES_CLAU: drive.clau } : {});
    return { srv, net };
  })();
  llest.catch(e => { console.error(e); alert('No s\'ha pogut engegar el joc: ' + e.message); });

  // Alumnes connectats a la sala: id de connexió -> socket del servidor
  const alumnes = new Map();
  let pinObert = null, enJoc = false;
  async function obreSala(pin) {
    const { srv, net } = await llest;
    pinObert = pin;
    await net.obreSala(pin, {
      missatge(cid, m) {
        let s = alumnes.get(cid);
        if (!s) {
          s = srv.connecta(cid, (ev, d) => net.enviaAlumne(pin, cid, { ev, d: d === undefined ? null : d }));
          alumnes.set(cid, s);
        }
        s.rep(m.ev, m.d, m.id ? d => net.enviaAlumne(pin, cid, { ack: m.id, d: d === undefined ? null : d }) : undefined);
      },
      marxa(cid) { const s = alumnes.get(cid); if (s) { alumnes.delete(cid); s.desconnecta(); } }
    });
    if (net.prova) dispara('mode-prova');
  }

  // Si es tanca o es recarrega aquesta pàgina, la partida s'acaba: avisem abans
  addEventListener('beforeunload', e => { if (pinObert && enJoc) { e.preventDefault(); e.returnValue = ''; } });

  window.io = function () {
    let s = null;
    const socket = {
      on(ev, h) { (handlers[ev] = handlers[ev] || []).push(h); return socket; },
      async emit(ev, data, cb) {
        await llest;
        if (ev === 'host:crea') {
          const cbOriginal = cb;
          cb = async r => {
            if (r && r.ok) {
              try { await obreSala(r.pin); enJoc = true; }
              catch (e) {
                console.error(e);
                r = { ok: false, error: 'Firebase no deixa obrir la sala (' + e.message + '). Cal afegir la regla del Repte! a Firebase: mira el README del joc.' };
              }
            }
            if (cbOriginal) cbOriginal(r);
          };
        }
        s.rep(ev, data, cb);
      }
    };
    llest.then(({ srv }) => {
      s = srv.connecta('professorat', (ev, d) => { if (ev === 'final') enJoc = false; dispara(ev, d); });
      dispara('connect');
    });
    return socket;
  };

  // fetch('/api/...') de js/host.js va al servidor del navegador
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = (url, opts) => {
    if (typeof url === 'string' && url.startsWith('/api/')) {
      return llest.then(({ srv }) => srv.api(url.split('?')[0])).then(d => ({ ok: true, json: () => Promise.resolve(d) }));
    }
    return fetchOriginal(url, opts);
  };
})();
