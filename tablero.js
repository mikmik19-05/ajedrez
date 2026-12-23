'use strict';
/* Tablero táctil: tocar-tocar o arrastrar. */
class Tablero {
  constructor(el, alMover) {
    this.el = el; this.alMover = alMover; this.lado = 'w'; this.puede = ''; this.sel = -1; this.flechas = []; this.leg = [];
    el.innerHTML = '<div class="casillas"></div><svg class="flechas" viewBox="0 0 8 8"></svg>';
    this.cs = el.firstChild; this.svg = el.lastChild;
    if (alMover) {
      el.addEventListener('pointerdown', e => this.baja(e));
      el.addEventListener('pointermove', e => this.arrastra(e));
      el.addEventListener('pointerup', e => this.sube(e));
      el.addEventListener('pointercancel', () => this.suelta());
    }
  }
  /* op: s, lado, puede ('w','b','wb',''), ult {de,a}, flechas [{de,a,c}], anima */
  pon(op) {
    this.suelta(); this.sel = -1; this.leg = [];
    Object.assign(this, { flechas: [], ult: null, puede: '' }, op); this.pinta();
    if (op.anima && this.ult && this.el.offsetWidth && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const p = this.pieza(this.ult.a), A = this.xy(this.ult.de), B = this.xy(this.ult.a);
      if (p && p.animate) { p.style.zIndex = 3; p.animate([{ transform: `translate(${(A[0] - B[0]) * 100}%,${(A[1] - B[1]) * 100}%)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' }); }
    }
  }
  xy(i) { const x = i & 7, y = i >> 3; return this.lado === 'w' ? [x, 7 - y] : [7 - x, y]; }
  desde(e) {
    const r = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
    return this.lado === 'w' ? (7 - y) * 8 + x : y * 8 + 7 - x;
  }
  celda(i) { const [x, y] = this.xy(i); return this.cs.children[y * 8 + x]; }
  pieza(i) { return this.celda(i).querySelector('.pz'); }
  pinta() {
    let h = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const i = this.lado === 'w' ? (7 - y) * 8 + x : y * 8 + 7 - x, p = this.s.b[i];
      let k = 'c' + (((i & 7) + (i >> 3)) % 2 ? '' : ' o');
      if (this.ult && (i === this.ult.de || i === this.ult.a)) k += ' ult';
      if (i === this.sel) k += ' sel';
      if (this.leg.some(m => m.a === i)) k += ' dest' + (p ? ' cap' : '');
      h += `<div class="${k}">` + (y === 7 ? `<small class="f">${Reglas.cas(i)[0]}</small>` : '') + (x === 0 ? `<small class="r">${(i >> 3) + 1}</small>` : '') +
        (p ? `<div class="pz" style="background-image:url(piezas/${Reglas.blanca(p) ? 'w' : 'b'}${p.toUpperCase()}.svg)"></div>` : '') + '</div>';
    }
    this.cs.innerHTML = h;
    this.svg.innerHTML = this.flechas.map(f => {
      const [a, b] = this.xy(f.de), [c, d] = this.xy(f.a), l = Math.hypot(c - a, d - b), ux = (c - a) / l, uy = (d - b) / l;
      const x1 = a + .5 + ux * .3, y1 = b + .5 + uy * .3, x2 = c + .5 - ux * .32, y2 = d + .5 - uy * .32, g = f.g || .15;
      return `<g opacity="${f.o || .85}" fill="${f.c}" stroke="${f.c}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${g}"/><polygon stroke="none" points="${c + .5 - ux * .05},${d + .5 - uy * .05} ${x2 - uy * g * 1.6},${y2 + ux * g * 1.6} ${x2 + uy * g * 1.6},${y2 - ux * g * 1.6}"/></g>`;
    }).join('');
  }
  suya(i) { const p = i >= 0 && this.s.b[i]; return p && this.puede.includes(Reglas.blanca(p) ? 'w' : 'b'); }
  baja(e) {
    if (!this.puede || this.arr) return;
    const i = this.desde(e), m = this.leg.filter(q => q.a === i);
    if (m.length) { this.elige(m); return; }
    if (!this.suya(i)) { if (this.sel >= 0) { this.sel = -1; this.leg = []; this.pinta(); } return; }
    const col = Reglas.blanca(this.s.b[i]) ? 'w' : 'b';
    this.sel = i; this.leg = Reglas.legales(col === this.s.t ? this.s : { ...this.s, t: col, e: -1 }, i); this.pinta();
    const pz = this.pieza(i), r = pz.getBoundingClientRect();
    this.arr = { pz, x: r.left + r.width / 2, y: r.top + r.height / 2, x0: e.clientX, y0: e.clientY };
    try { this.el.setPointerCapture(e.pointerId); } catch (x) {}
  }
  arrastra(e) {
    const a = this.arr; if (!a) return;
    if (!a.va && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 6) return;
    a.va = true; a.pz.classList.add('arr'); a.pz.style.transform = `translate(${e.clientX - a.x}px,${e.clientY - a.y}px) scale(1.25)`;
  }
  sube(e) {
    const a = this.arr; if (!a) return; this.suelta(); if (!a.va) return;
    const i = this.desde(e), m = this.leg.filter(q => q.a === i);
    if (m.length) this.elige(m, true);
  }
  suelta() { if (this.arr) { this.arr.pz.classList.remove('arr'); this.arr.pz.style.transform = ''; this.arr = null; } }
  elige(ms, arrastrada) {
    if (ms.length === 1) return this.alMover(ms[0], arrastrada);
    const d = document.getElementById('corona'), c = Reglas.blanca(this.s.b[ms[0].de]) ? 'w' : 'b', z = d.querySelector('.coronas'); z.innerHTML = '';
    const nom = { q: 'Dama', r: 'Torre', b: 'Alfil', n: 'Caballo' };
    for (const m of ms) { const b = document.createElement('button'); b.setAttribute('aria-label', nom[m.pr]); b.style.backgroundImage = `url(piezas/${c}${m.pr.toUpperCase()}.svg)`; b.onclick = () => { d.close(); this.alMover(m); }; z.append(b); }
    d.showModal();
  }
}
