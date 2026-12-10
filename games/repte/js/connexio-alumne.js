// Repte! – Pàgina de l'alumne: fa el paper de socket.io però parla amb la pantalla del professorat a través de js/xarxa.js.
// La sala (PIN) es coneix quan l'alumne entra (jug:entra) o es reconnecta (jug:reconnecta).
(function () {
  // Mode de prova: cada pestanya és un alumne diferent (si no, compartirien la sessió desada)
  if (new URLSearchParams(location.search).has('prova')) Object.defineProperty(window, 'localStorage', { value: sessionStorage });
  const cid = 'a' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const handlers = {};
  const pendents = {};
  let seq = 0, pin = null, deixa = null, net = null;
  const dispara = (ev, data) => (handlers[ev] || []).forEach(h => h(data));

  function rep(m) {
    if (m.ack !== undefined) { const cb = pendents[m.ack]; delete pendents[m.ack]; if (cb) cb(m.d); }
    else dispara(m.ev, m.d);
  }
  function canviaSala(nou) {
    if (nou === pin) return;
    if (deixa) { deixa(); net.surt(pin, cid); }
    pin = nou;
    deixa = net.entra(pin, cid, rep);
  }

  async function emet(ev, data, cb) {
    net = net || await Xarxa.connecta();
    if (ev === 'jug:entra' || ev === 'jug:reconnecta') {
      const nou = String((data && data.pin) || '').trim();
      // Si no hi ha cap partida amb aquest PIN, ningú no contestaria: responem aquí mateix
      let hiEs = false;
      try { hiEs = !!nou && await net.existeix(nou); }
      catch (e) { console.error(e); if (cb) cb({ ok: false, error: 'No es pot connectar amb la partida. Torna-ho a provar.' }); return; }
      if (!hiEs) {
        if (cb) cb(ev === 'jug:entra' ? { ok: false, error: 'No existeix cap partida amb aquest PIN.' } : { ok: false });
        return;
      }
      canviaSala(nou);
    }
    if (!pin) return;
    const m = { ev, d: data === undefined ? null : data };
    if (cb) { m.id = ++seq; pendents[m.id] = cb; }
    net.enviaProfessor(pin, cid, m);
  }

  window.io = function () {
    const socket = {
      on(ev, h) { (handlers[ev] = handlers[ev] || []).push(h); return socket; },
      emit(ev, data, cb) { emet(ev, data, cb); return socket; }
    };
    Xarxa.connecta().then(n => { net = n; dispara('connect'); });
    return socket;
  };
})();
