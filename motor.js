'use strict';
/* Stockfish en segundo plano. analiza(fen, n, ms) -> [{u, v, pv}] con v en centipeones para quien mueve. */
const Motor = {
  cola: Promise.resolve(), w: null, lin: null,
  arranca() {
    if (this.listo) return this.listo;
    this.listo = new Promise((ok, mal) => {
      const w = this.w = new Worker('motor/stockfish-19-lite-single.js'), t = setTimeout(() => mal(new Error('El motor no responde')), 20000);
      w.onerror = e => { clearTimeout(t); mal(new Error(e.message || 'No se pudo cargar el motor')); };
      w.onmessage = e => { const l = String(e.data); if (l === 'uciok') w.postMessage('isready'); else if (l === 'readyok') { clearTimeout(t); ok(); } else this.lee(l); };
      w.postMessage('uci');
    });
    this.listo.catch(() => { if (this.w) this.w.terminate(); this.listo = null; });
    return this.listo;
  },
  lee(l) {
    const q = this.act; if (!q) return;
    if (l.startsWith('bestmove')) { this.act = null; clearTimeout(q.t); q.ok(q.r.filter(Boolean).sort((a, b) => b.v - a.v)); return; }
    if (/ (lower|upper)bound /.test(l)) return;            // resultado parcial, no es la evaluación final
    const m = / multipv (\d+) .*?score (cp|mate) (-?\d+) .*? pv (.+)$/.exec(l);
    if (m) { const v = +m[3]; q.r[m[1] - 1] = { v: m[2] === 'cp' ? v : v > 0 ? 30000 - v : -30000 - v, u: m[4].split(' ')[0], pv: m[4].split(' ') }; }
  },
  analiza(fen, n = 3, ms = 1000, vale = () => true) {
    const r = this.cola.then(async () => {
      if (!vale()) return null;
      await this.arranca();
      return new Promise((ok, mal) => {
        this.act = { r: [], ok };
        this.act.t = setTimeout(() => { this.act = null; this.w.terminate(); this.listo = null; mal(new Error('El motor no responde')); }, ms + 15000);
        for (const c of [`setoption name MultiPV value ${n}`, `position fen ${fen} 0 1`, `go movetime ${ms}`]) this.w.postMessage(c);
      });
    });
    this.cola = r.catch(() => {}); return r;
  }
};
