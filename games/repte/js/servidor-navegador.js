// Repte! – Fa córrer js/servidor.js (el mateix codi que el servidor Node) dins del navegador del professorat,
// amb mòduls simulats (express, socket.io, fs...).
window.ServidorNavegador = function (codiServidor, JOCS, env) {
  const rutes = {};
  const socketsServidor = new Map();
  let connexio = null;

  class SocketServidor {
    constructor(id, envia) { this.id = id; this.data = {}; this.handlers = {}; this.rooms = new Set([id]); this.envia = envia; }
    on(ev, h) { this.handlers[ev] = h; }
    emit(ev, data) { this.envia(ev, data); }
    join(r) { this.rooms.add(r); }
    rep(ev, data, cb) { const h = this.handlers[ev]; if (h) h(data, cb || (() => {})); }
    desconnecta() { socketsServidor.delete(this.id); this.rep('disconnect'); }
  }
  class Server {
    on(ev, fn) { if (ev === 'connection') connexio = fn; }
    to(room) {
      return { emit: (ev, data) => { for (const s of socketsServidor.values()) if (s.rooms.has(room)) s.emit(ev, data); } };
    }
  }
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const express = () => ({ use() {}, get(p, h) { rutes[p] = h; } });
  express.static = () => null;
  const moduls = {
    path: { join: (...a) => a.join('/'), basename: p => String(p).split('/').pop() },
    fs: { readdirSync: () => Object.keys(JOCS), readFileSync: p => JSON.stringify(JOCS[String(p).split('/').pop()]) },
    os: { networkInterfaces: () => ({}) },
    crypto: { randomBytes: n => ({ toString: () => hex(n) }) },
    http: { createServer: () => ({ listen: (p, cb) => cb && cb() }) },
    express,
    'socket.io': { Server }
  };
  const consola = { log() {}, error: console.error };
  new Function('require', 'process', '__dirname', 'console', codiServidor)(
    n => moduls[n], { env: env || {} }, '', consola);

  return {
    // Connecta un client nou. "envia(ev, data)" li fa arribar els esdeveniments.
    connecta(id, envia) {
      const s = new SocketServidor(id, envia);
      socketsServidor.set(id, s);
      connexio(s);
      return s;
    },
    api(path) { return new Promise(res => rutes[path]({}, { json: res })); }
  };
};
