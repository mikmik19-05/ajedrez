'use strict';
/* Reglas del ajedrez: jugadas legales, notación y clave de posición. Casillas 0=a1 … 63=h8. */
(function (g) {
  const INICIO = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
  const cas = i => 'abcdefgh'[i & 7] + ((i >> 3) + 1);
  const num = s => s.charCodeAt(0) - 97 + (s.charCodeAt(1) - 49) * 8;
  const blanca = p => p < 'a';
  const N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], R = [[1, 0], [-1, 0], [0, 1], [0, -1]], Q = D.concat(R);
  const RAYOS = { b: D, r: R, q: Q };

  function deFen(f) {
    const [t, turno, c, e] = f.split(' '), b = Array(64).fill('');
    t.split('/').forEach((fila, r) => { let x = 0; for (const ch of fila) { if (ch > '0' && ch < '9') x += +ch; else b[(7 - r) * 8 + x++] = ch; } });
    return { b, t: turno, c: c === '-' ? '' : c, e: !e || e === '-' ? -1 : num(e) };
  }
  function atacada(b, s, porBlancas) {
    const x = s & 7, y = s >> 3, en = (dx, dy) => { const X = x + dx, Y = y + dy; return X < 0 || X > 7 || Y < 0 || Y > 7 ? '' : b[Y * 8 + X]; };
    const P = porBlancas ? c => c.toUpperCase() : c => c;
    const dy = porBlancas ? -1 : 1;
    if (en(-1, dy) === P('p') || en(1, dy) === P('p')) return true;
    for (const [a, c] of N) if (en(a, c) === P('n')) return true;
    for (const [a, c] of Q) if (en(a, c) === P('k')) return true;
    for (const [a, c] of Q) {
      const larga = P(a && c ? 'b' : 'r'), dama = P('q');
      for (let k = 1; k < 8; k++) {
        const X = x + a * k, Y = y + c * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break;
        const p = b[Y * 8 + X]; if (!p) continue;
        if (p === larga || p === dama) return true; break;
      }
    }
    return false;
  }
  const jaque = (s, color = s.t) => atacada(s.b, s.b.indexOf(color === 'w' ? 'K' : 'k'), color !== 'w');

  function mueve(s, m) {
    const b = s.b.slice(), p = b[m.de], w = s.t === 'w', t = p.toLowerCase(); let e = -1;
    b[m.de] = '';
    if (t === 'p') {
      if (m.a === s.e) b[m.a + (w ? -8 : 8)] = '';
      if (Math.abs(m.a - m.de) === 16) e = (m.a + m.de) / 2;
    }
    if (t === 'k' && Math.abs(m.a - m.de) === 2) {
      const corto = m.a > m.de; b[corto ? m.a - 1 : m.a + 1] = b[corto ? m.a + 1 : m.a - 2]; b[corto ? m.a + 1 : m.a - 2] = '';
    }
    b[m.a] = m.pr ? (w ? m.pr.toUpperCase() : m.pr) : p;
    let c = s.c;
    if (c) {
      const quita = { 4: 'KQ', 60: 'kq', 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };
      for (const q of [m.de, m.a]) if (quita[q]) for (const l of quita[q]) c = c.replace(l, '');
    }
    return { b, t: w ? 'b' : 'w', c, e };
  }
  function legales(s, desde) {
    const r = [], w = s.t === 'w', b = s.b;
    const mete = (de, a, pr) => { const m = { de, a }; if (pr) m.pr = pr; const n = mueve(s, m); if (!jaque(n, s.t)) r.push(m); };
    for (let de = 0; de < 64; de++) {
      if (desde !== undefined && de !== desde) continue;
      const p = b[de]; if (!p || blanca(p) !== w) continue;
      const t = p.toLowerCase(), x = de & 7, y = de >> 3;
      if (t === 'p') {
        const d = w ? 1 : -1, ult = w ? 7 : 0;
        const peon = a => { if (a >> 3 === ult) for (const q of 'qrbn') mete(de, a, q); else mete(de, a); };
        if (!b[de + 8 * d]) { peon(de + 8 * d); if (y === (w ? 1 : 6) && !b[de + 16 * d]) mete(de, de + 16 * d); }
        for (const dx of [-1, 1]) {
          if (x + dx < 0 || x + dx > 7) continue;
          const a = de + 8 * d + dx; if ((b[a] && blanca(b[a]) !== w) || (a === s.e && s.e >= 0)) peon(a);
        }
      } else if (t === 'n' || t === 'k') {
        for (const [dx, dy] of t === 'n' ? N : Q) {
          const X = x + dx, Y = y + dy; if (X < 0 || X > 7 || Y < 0 || Y > 7) continue;
          const a = Y * 8 + X; if (!b[a] || blanca(b[a]) !== w) mete(de, a);
        }
        if (t === 'k') {
          const [K, D2] = w ? ['K', 'Q'] : ['k', 'q'];
          if (s.c.includes(K) && !b[de + 1] && !b[de + 2] && !atacada(b, de, !w) && !atacada(b, de + 1, !w)) mete(de, de + 2);
          if (s.c.includes(D2) && !b[de - 1] && !b[de - 2] && !b[de - 3] && !atacada(b, de, !w) && !atacada(b, de - 1, !w)) mete(de, de - 2);
        }
      } else for (const [dx, dy] of RAYOS[t]) for (let k = 1; k < 8; k++) {
        const X = x + dx * k, Y = y + dy * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break;
        const a = Y * 8 + X; if (!b[a]) { mete(de, a); continue; }
        if (blanca(b[a]) !== w) mete(de, a); break;
      }
    }
    return r;
  }
  /* Igual que board.epd() de python-chess: la casilla al paso solo aparece si la captura es legal. */
  function clave(s) {
    let f = '';
    for (let y = 7; y >= 0; y--) {
      let v = 0;
      for (let x = 0; x < 8; x++) { const p = s.b[y * 8 + x]; if (p) { if (v) f += v; v = 0; f += p; } else v++; }
      if (v) f += v; if (y) f += '/';
    }
    let ep = '-';
    if (s.e >= 0) {
      const w = s.t === 'w', pe = w ? 'P' : 'p', y = s.e + (w ? -8 : 8);
      for (const dx of [-1, 1]) {
        const x = (s.e & 7) + dx; if (x < 0 || x > 7 || s.b[y + dx] !== pe) continue;
        if (!jaque(mueve(s, { de: y + dx, a: s.e }), s.t)) { ep = cas(s.e); break; }
      }
    }
    return f + ' ' + s.t + ' ' + (s.c || '-') + ' ' + ep;
  }
  const uci = m => cas(m.de) + cas(m.a) + (m.pr || '');
  const deUci = u => { const m = { de: num(u), a: num(u.slice(2)) }; if (u[4]) m.pr = u[4]; return m; };
  const ES = { k: 'R', q: 'D', r: 'T', b: 'A', n: 'C' }, EN = { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N' };
  function san(s, m, ingles) {
    const L = ingles ? EN : ES, t = s.b[m.de].toLowerCase(), n = mueve(s, m); let r;
    const cap = s.b[m.a] || (t === 'p' && m.a === s.e);
    if (t === 'k' && Math.abs(m.a - m.de) === 2) r = m.a > m.de ? 'O-O' : 'O-O-O';
    else if (t === 'p') r = (cap ? cas(m.de)[0] + 'x' : '') + cas(m.a) + (m.pr ? '=' + L[m.pr] : '');
    else {
      const o = legales(s).filter(k => k.a === m.a && k.de !== m.de && s.b[k.de] === s.b[m.de]); let d = '';
      if (o.length) {
        if (!o.some(k => (k.de & 7) === (m.de & 7))) d = cas(m.de)[0];
        else if (!o.some(k => k.de >> 3 === m.de >> 3)) d = cas(m.de)[1]; else d = cas(m.de);
      }
      r = L[t] + d + (cap ? 'x' : '') + cas(m.a);
    }
    if (jaque(n)) r += legales(n).length ? '+' : '#';
    return r;
  }
  g.Reglas = { INICIO, cas, num, blanca, deFen, atacada, jaque, mueve, legales, clave, uci, deUci, san };
})(typeof window === 'undefined' ? self : window);
