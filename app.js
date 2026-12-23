'use strict';
const VERSION = '1.0';          // súbela junto con CACHE en sw.js en cada cambio
const R = window.Reglas, $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const normal = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const miles = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/* ---------------- Datos guardados ---------------- */
const CLAVE = 'ajedrez-aperturas-v1';
const D = Object.assign({ color: 'w', modo: 'aprender', nivel: 'L', letras: 'es', ap: {}, fallos: {}, vistas: {}, ses: null }, (() => { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; } })());
const guarda = () => { try { localStorage.setItem(CLAVE, JSON.stringify(D)); } catch (e) { console.warn(e); } };
const san = (s, m) => R.san(s, m, D.letras === 'en');

/* ---------------- Libro ---------------- */
let P = [], AP = [], porPos = new Map(), indice = null;
const memo = new Map();
/* Jugadas de una posición del libro: u=uci, h=posición resultante, L/H=partidas por nivel, e=evaluación (blancas), w=% de puntos blancas */
function jugadas(id) {
  if (id < 0) return [];
  let r = memo.get(id);
  if (!r) {
    r = P[id] ? P[id].split(';').map(t => { const [u, h, L, H, e, w] = t.split(','); return { u, h: +h, L: +L, H: +H, e: e === '' ? null : +e, w: +w }; }) : [];
    memo.set(id, r);
  }
  return r;
}
const partidas = id => jugadas(id).reduce((a, j) => a + j.L + j.H, 0);
function prepara(d) {
  P = d.p;
  AP = d.a.map(([eco, en, es, id, l], i) => {
    const ms = l.split(' '), ids = [0]; let x = 0;
    for (const u of ms) { const j = jugadas(x).find(q => q.u === u); x = j ? j.h : -1; ids.push(x); }
    return { i, eco, en, es, id, ms, ids: new Set(ids), fam: en.split(': ')[0], famEs: es.split(': ')[0], n: 0, txt: ' ' + normal(es + ' ' + en + ' ' + eco) };
  });
  for (const a of AP) { const j = jugadas(a.id); a.n = j.reduce((s, q) => s + q.L + q.H, 0); porPos.set(a.id, a); }
}
/* Índice clave→posición, para reconocer transposiciones por caminos que no están en el libro. */
function creaIndice() {
  const m = new Map([[R.clave(R.deFen(R.INICIO)), 0]]), cola = [[0, R.deFen(R.INICIO)]], visto = new Uint8Array(P.length); visto[0] = 1; let i = 0;
  const paso = () => {
    const t = performance.now();
    while (i < cola.length && performance.now() - t < 12) {
      const [id, s] = cola[i]; cola[i++] = null;
      for (const j of jugadas(id)) if (j.h >= 0 && !visto[j.h]) { visto[j.h] = 1; const n = R.mueve(s, R.deUci(j.u)); m.set(R.clave(n), j.h); cola.push([j.h, n]); }
    }
    if (i < cola.length) setTimeout(paso, 4); else indice = m;
  };
  paso();
}
/* Partida = lista de nodos {s, id, u, m, san}. */
const raiz = () => ({ s: R.deFen(R.INICIO), id: 0 });
function sigue(n, u) {
  const m = R.deUci(u), s = R.mueve(n.s, m), j = jugadas(n.id).find(q => q.u === u); let id = j ? j.h : -1;
  if (id < 0 && indice) { const k = indice.get(R.clave(s)); if (k !== undefined) id = k; }
  return { s, id, u, m, san: san(n.s, m) };
}
const camino = us => us.reduce((a, u) => (a.push(sigue(a[a.length - 1], u)), a), [raiz()]);
function nombreDe(nodos) { for (let i = nodos.length - 1; i >= 0; i--) { const a = porPos.get(nodos[i].id); if (a) return a; } return null; }
const numerada = (nodos, i) => Math.floor((i + 1) / 2) + (i % 2 ? '. ' : '… ') + nodos[i].san;
const texto = nodos => nodos.slice(1).map((n, i) => (i % 2 ? '' : (i / 2 + 1) + '. ') + n.san).join(' ');

/* ---------------- Valoración ---------------- */
const prob = cp => 100 / (1 + Math.exp(-0.00368208 * cp));          // % de victoria esperado
const signo = c => (c === 'w' ? 1 : -1);
const cifra = e => Math.abs(e) > 20000 ? (e > 0 ? '+' : '−') + 'M' + Math.ceil((30000 - Math.abs(e)) / 2) : (e > 0 ? '+' : e < 0 ? '−' : '') + (Math.abs(e) / 100).toFixed(1).replace('.', ',');
function palabras(e, yo) {
  const v = e * signo(yo), a = Math.abs(v), q = v > 0 ? 'tuya' : 'del rival';
  return a < 40 ? 'Posición igualada' : a < 100 ? 'Ligera ventaja ' + q : a < 250 ? 'Clara ventaja ' + q : 'Ventaja ganadora ' + q;
}
function juicio(p) { return p <= 2 ? ['Muy buena jugada', 'ok', '✓'] : p <= 5 ? ['Jugada buena', 'ok', '✓'] : p <= 10 ? ['Imprecisión', 'regular', '?!'] : p <= 20 ? ['Error', 'mal', '?'] : ['Error grave', 'mal', '??']; }
const fen = s => R.clave(s);
/* Opciones de una posición con su pérdida respecto a la mejor. La recomendada es, entre las casi iguales, la más jugada. */
async function opciones(n, vale) {
  const k = signo(n.s.t); let l = jugadas(n.id).filter(j => j.e !== null).map(j => ({ ...j, v: j.e * k })), motor = false;
  if (l.length < 2 && R.legales(n.s).length > l.length) {
    const r = await Motor.analiza(fen(n.s), 4, 1200, vale); if (!r) return null; motor = true;
    l = r.map(x => ({ u: x.u, h: -1, L: 0, H: 0, w: -1, v: x.v, e: x.v * k }));
  }
  return ordena(l, motor);
}
function ordena(l, motor) {
  if (!l.length) return { l, motor };
  const mejor = Math.max(...l.map(j => j.v)), tot = l.reduce((a, j) => a + j[D.nivel], 0) || 1;
  for (const j of l) { j.p = prob(mejor) - prob(j.v); j.pct = 100 * j[D.nivel] / tot; }
  const tt = l.reduce((a, j) => a + j.L + j.H, 0), casi = l.filter(j => j.p <= 2 && (j.L + j.H) >= tt * .04);
  const rec = casi.length ? casi.reduce((a, j) => (j.H * 2 + j.L > a.H * 2 + a.L ? j : a)) : l.find(j => j.v === mejor);
  l.sort((a, b) => (b === rec) - (a === rec) || a.p - b.p || b.H - a.H);
  return { l, motor, rec, mejor };
}
/* Motivos comprobables de una jugada, en una frase corta. */
const ART = { p: 'el peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function motivo(s, m) {
  const n = R.mueve(s, m), t = s.b[m.de].toLowerCase(), w = s.t === 'w', r = [], y0 = w ? 0 : 7;
  if (R.jaque(n)) r.push(R.legales(n).length ? 'da jaque' : 'jaque mate');
  if (t === 'k' && Math.abs(m.a - m.de) === 2) r.push('enroca y pone el rey a salvo');
  if (s.b[m.a]) r.push('captura ' + ART[s.b[m.a].toLowerCase()]); else if (t === 'p' && m.a === s.e) r.push('captura al paso');
  if (t === 'p' && !s.b[m.a]) {
    const c = R.cas(m.a);
    if ((w ? ['d4', 'e4'] : ['d5', 'e5']).includes(c)) r.push('ocupa el centro');
    else if ((w ? ['c4', 'f4'] : ['c5', 'f5']).includes(c)) r.push('presiona el centro desde un lado');
  }
  if ((t === 'n' || t === 'b') && m.de >> 3 === y0) r.push('desarrolla ' + ART[t]);
  if (!R.jaque(n)) {
    const o = R.legales({ ...n, t: s.t, e: -1 }, m.a).filter(q => n.b[q.a]).map(q => [n.b[q.a].toLowerCase(), q.a])
      .filter(([p, a]) => p !== 'k' && (VAL[p] > VAL[t] || !R.atacada(n.b, a, !w))).sort((a, b) => VAL[b[0]] - VAL[a[0]]);
    if (o.length) r.push('ataca ' + ART[o[0][0]] + ' de ' + R.cas(o[0][1]));
  }
  if (r.length < 2 && t !== 'p' && t !== 'k' && R.atacada(s.b, m.de, !w) && !R.atacada(n.b, m.a, !w) && !s.b[m.a]) r.push('aparta la pieza atacada');
  const f = r.slice(0, 2).join(' y '); return f ? f[0].toUpperCase() + f.slice(1) : '';
}

/* ---------------- Pestañas ---------------- */
function ve(p) {
  for (const s of document.querySelectorAll('.pantalla')) s.hidden = s.id !== p;
  for (const b of $('nav').children) { b.classList.toggle('activa', b.dataset.p === p); b.setAttribute('aria-current', b.dataset.p === p ? 'page' : 'false'); }
  document.querySelector('main').scrollTop = 0;
  if (p === 'entrenar') pintaSesion(); if (p === 'progreso') pintaProgreso(); if (p === 'buscar') pintaExplora();
}
$('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) ve(b.dataset.p); });
$('irBuscar').onclick = () => ve('buscar');
function segmento(id, dato, clave, alCambiar) {
  const pinta = () => { for (const b of $(id).children) { const a = b.dataset[dato] === D[clave]; b.classList.toggle('activa', a); b.setAttribute('aria-pressed', a); } };
  $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset[dato] === D[clave]) return; D[clave] = b.dataset[dato]; guarda(); pinta(); alCambiar && alCambiar(); });
  pinta(); return pinta;
}

/* ---------------- Aperturas: buscar por nombre o por jugadas ---------------- */
let ex = [raiz()], primeraNegra = null, todas = false;
const tabEx = new Tablero($('tabExplora'), m => {
  const n = ex[ex.length - 1];
  if (R.blanca(n.s.b[m.de]) !== (n.s.t === 'w')) primeraNegra = m;       // primera jugada de negras sin esperar a las blancas
  else ex.push(sigue(n, R.uci(m)));
  todas = false; pintaExplora(true);
});
const pintaColor = segmento('segColor', 'c', 'color', () => { primeraNegra = null; pintaExplora(); });
function pintaExplora(anima) {
  const q = normal($('texto').value), n = ex[ex.length - 1], negras = D.color === 'b', ini = ex.length === 1;
  $('zonaTablero').hidden = !!q;
  if (!q) {
    const s = primeraNegra ? { ...R.mueve({ ...n.s, t: 'b', e: -1 }, primeraNegra), t: 'w' } : n.s;
    tabEx.pon({ s, lado: D.color, puede: primeraNegra ? '' : ini && negras ? 'wb' : n.s.t, ult: primeraNegra || n.m, anima });
    $('textoExplora').textContent = primeraNegra ? `Respuesta de las negras: 1… ${san({ ...n.s, t: 'b' }, primeraNegra)}, contra cualquier salida blanca.`
      : ini ? (negras ? 'Mueve la primera jugada de las blancas, o directamente tu respuesta con las negras.' : 'Haz un primer movimiento y verás las aperturas que empiezan así.') : texto(ex);
    $('exAtras').hidden = $('exInicio').hidden = ini && !primeraNegra; $('exPractica').hidden = !!primeraNegra;
  }
  const pal = q.split(' ').filter(Boolean), un = primeraNegra && R.uci(primeraNegra);
  let l = AP.filter(a => q ? pal.every(p => a.txt.includes(' ' + p)) : un ? a.ms[1] === un : ini || (n.id >= 0 && a.ids.has(n.id)));
  const g = new Map(); for (const a of l) { let f = g.get(a.fam); if (!f) g.set(a.fam, f = []); f.push(a); }
  const fs = [...g.values()].map(v => ({ v, n: Math.max(...v.map(a => a.n)) })).sort((a, b) => b.n - a.n);
  $('tituloLista').textContent = q ? `${l.length} ${l.length === 1 ? 'resultado' : 'resultados'}` : ini && !un ? 'Las más jugadas' : `${l.length} ${l.length === 1 ? 'apertura' : 'aperturas'} con ${ex.length > 2 ? 'estas jugadas' : 'este movimiento'}`;
  const max = todas ? 1e9 : 25; let h = '';
  // Con pocas familias se enseñan las variantes sueltas; con muchas, una fila por familia
  if (fs.length > 3 || (!q && l.length > 60)) h = fs.slice(0, max).map(({ v }) => filaAp(v.find(a => a.en === a.fam) || v.reduce((x, a) => (a.ms.length < x.ms.length ? a : x)), v)).join('');
  else h = l.sort((a, b) => b.n - a.n).slice(0, max).map(a => filaAp(a)).join('');
  const total = fs.length > 3 || (!q && l.length > 60) ? fs.length : l.length;
  $('lista').innerHTML = h ? `<div class="lista">${h}</div>` + (total > max ? `<button class="boton sec" id="verTodas">Ver las ${total}</button>` : '')
    : `<p class="ayuda">${q ? 'No hay aperturas con ese nombre. Prueba con otra palabra, en español o en inglés.' : 'Ninguna apertura con nombre sigue por aquí. Puedes practicar la posición igualmente o deshacer.'}</p>`;
  const vt = $('verTodas'); if (vt) vt.onclick = () => { todas = true; pintaExplora(); };
}
function filaAp(a, grupo) {
  const p = D.ap[a.en], t = texto(camino(a.ms)); 
  return `<button class="fila" data-a="${a.i}"><span class="crece"><b>${esc(grupo ? a.famEs : a.es)}</b><span>${esc(t)}</span></span><span class="num">${grupo && grupo.length > 1 ? grupo.length + ' líneas' : p ? 'practicada' : ''}</span></button>`;
}
$('lista').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ficha(AP[+b.dataset.a]); });
$('texto').addEventListener('input', () => { todas = false; pintaExplora(); });
$('texto').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('exAtras').onclick = () => { if (primeraNegra) primeraNegra = null; else if (ex.length > 1) ex.pop(); todas = false; pintaExplora(); };
$('exInicio').onclick = () => { ex = [raiz()]; primeraNegra = null; todas = false; pintaExplora(); };
$('exPractica').onclick = () => empieza({ ms: ex.slice(1).map(n => n.u), color: D.color, desde: ex.length - 1 });

let fichaTodas = false;
function ficha(a) {
  const d = $('ficha'), nodos = camino(a.ms), f = nodos[nodos.length - 1], idea = IDEAS[a.fam];
  const v = AP.filter(b => b !== a && b.ids.has(a.id) && b.fam === a.fam).sort((x, y) => y.n - x.n), pr = D.ap[a.en], max = fichaTodas ? 1e9 : 12;
  const js = jugadas(a.id).filter(j => j.e !== null), k = signo(f.s.t), e = js.length ? k * Math.max(...js.map(j => j.e * k)) : null;
  d.innerHTML = `<div class="fichaCab"><div><h1>${esc(a.es)}</h1><p class="sub">${esc(a.en)} · ${a.eco}</p></div><button class="chip" id="fCierra">Cerrar</button></div>
    <div class="tablero fijo" id="fTab"></div><p style="margin-top:10px"><strong>${esc(texto(nodos))}</strong></p>
    ${idea ? `<p>${esc(idea)}</p>` : ''}
    ${e !== null ? `<p class="sub">Evaluación: ${cifra(e)} (${Math.abs(e) < 40 ? 'igualada' : 'mejor para ' + (e > 0 ? 'blancas' : 'negras')}).${pr ? ` La has terminado ${pr.v} ${pr.v === 1 ? 'vez' : 'veces'}.` : ''}</p>` : ''}
    <div class="dos"><button class="boton ${D.color === 'w' ? '' : 'sec'}" data-col="w">Aprender con blancas</button><button class="boton ${D.color === 'b' ? '' : 'sec'}" data-col="b">Aprender con negras</button></div>
    ${v.length ? `<h2>Variantes</h2><div class="lista">${v.slice(0, max).map(b => filaAp(b)).join('')}</div>${v.length > max ? `<button class="boton sec" id="fTodas">Ver las ${v.length}</button>` : ''}` : ''}`;
  new Tablero($('fTab')).pon({ s: f.s, lado: D.color, ult: f.m });
  $('fCierra').onclick = () => d.close();
  if ($('fTodas')) $('fTodas').onclick = () => { fichaTodas = true; const y = d.scrollTop; ficha(a); d.scrollTop = y; };
  for (const b of d.querySelectorAll('[data-col]')) b.onclick = () => { d.close(); D.color = b.dataset.col; pintaColor(); empieza({ ap: a.en, ms: a.ms, color: D.color, desde: 0 }); };
  for (const b of d.querySelectorAll('[data-a]')) b.onclick = () => { fichaTodas = false; ficha(AP[+b.dataset.a]); d.scrollTop = 0; };
  if (!d.open) { d.showModal(); d.scrollTop = 0; }
}
$('ficha').addEventListener('close', () => { fichaTodas = false; });
$('ficha').addEventListener('click', e => { if (e.target === $('ficha')) $('ficha').close(); });

/* ---------------- Entrenamiento ---------------- */
/* S: {ap, ms (línea a seguir), color, desde, nodos, estado, juicio, bien, total, repaso} */
let S = null, turno = 0;
const MIN_PROPIAS = 8;
function empieza(o) {
  S = { ap: o.ap || null, ms: o.ms || [], color: o.color, desde: o.desde || 0, nodos: camino(o.us || (o.ms || []).slice(0, o.desde || 0)), libre: !!o.libre, bien: o.bien || 0, total: o.total || 0, fin: !!o.fin, repaso: o.repaso || null };
  ve('entrenar');
}
function guardaSesion() { if (!S || S.repaso) return; D.ses = { ap: S.ap, ms: S.ms, color: S.color, desde: S.desde, libre: S.libre, bien: S.bien, total: S.total, fin: S.fin, us: S.nodos.slice(1).map(n => n.u) }; guarda(); }
const ultimo = () => S.nodos[S.nodos.length - 1];
/* Jugada que manda la línea elegida, si todavía estamos en ella. */
function deLinea() { const i = S.nodos.length - 1; return !S.libre && i < S.ms.length && S.nodos.slice(1).every((n, k) => n.u === S.ms[k]) ? S.ms[i] : null; }
const VERDE = '#1f7a3a', AZUL = '#2b62b8', ROJO = '#c23a2e';
const tabEn = new Tablero($('tabEntrena'), (m, arr) => juega(R.uci(m), arr));
function pintaSesion() {
  $('sinSesion').hidden = !!S; $('sesion').hidden = !S; if (!S) return;
  S.juicio = null; S.pista = 0; S.ver = false; avanza(false);
}
function cabecera() {
  const i = S.nodos.length - 1, a = (S.ap && deLinea() && AP.find(x => x.en === S.ap)) || nombreDe(S.nodos);
  $('nombreActual').textContent = S.repaso ? 'Repaso de fallos' : a ? a.es : 'Posición inicial';
  $('subActual').textContent = i ? texto(S.nodos.slice(0, 1).concat(S.nodos.slice(1))).split(' ').slice(-6).join(' ') : `Juegas con ${S.color === 'w' ? 'blancas' : 'negras'}`;
  $('enLinea').hidden = !S.ms.length || !!S.repaso; $('enLinea').textContent = S.libre ? 'Rival: libre' : 'Rival: sigue la línea';
  $('enAtras').disabled = !S.repaso && S.nodos.length - 1 <= S.desde + (S.color === 'b' && S.desde % 2 === 0 ? 1 : 0); $('enAtras').hidden = $('enReinicia').hidden = !!S.repaso;
}
function barra(e) { const v = e === null || e === undefined ? null : prob(e); $('barraEval').style.visibility = v === null ? 'hidden' : ''; if (v !== null) { $('barraEval').firstChild.style.width = v + '%'; $('barraEval').setAttribute('aria-label', 'Evaluación ' + cifra(e)); } }
function dibuja(op = {}) { const n = ultimo(); tabEn.pon({ s: n.s, lado: S.color, puede: op.puede || '', ult: n.m, flechas: op.flechas || [], anima: op.anima }); }
const flecha = (u, c, g, o) => { const m = R.deUci(u); return { de: m.de, a: m.a, c, g, o }; };

async function avanza(anima = true) {
  const yo = ++turno, vale = () => yo === turno, n = ultimo(); cabecera(); guardaSesion();
  if (!R.legales(n.s).length) { dibuja({ anima }); barra(null); $('panel').innerHTML = `<div class="msg"><strong>${R.jaque(n.s) ? (n.s.t === S.color ? 'Jaque mate: gana el rival' : 'Jaque mate: has ganado') : 'Tablas por ahogado'}</strong></div><button class="boton" data-x="otra">Otra partida</button>`; return; }
  if (n.s.t !== S.color) {
    dibuja({ anima }); pinta(null, 'El rival está pensando…');
    try {
      const [u] = await Promise.all([eligeRival(n, vale), new Promise(r => setTimeout(r, anima ? 550 : 300))]);
      if (!vale() || !u) return; S.nodos.push(sigue(n, u)); D.vistas[huella(ultimo().s)] = 1; S.juicio = null; avanza();
    } catch (e) { if (vale()) fallaMotor(e); }
    return;
  }
  dibuja({ anima, puede: S.color }); S.op = null;
  if (!jugadas(n.id).some(j => j.e !== null)) pinta(null, 'Fuera del libro: el motor está calculando…');
  try {
    const o = await opciones(n, vale); if (!vale() || !o) return; S.op = o; barra(o.mejor * signo(S.color)); turnoMio(false);
  } catch (e) { if (vale()) fallaMotor(e); }
}
function fallaMotor(e) { console.error(e); $('panel').innerHTML = `<div class="msg"><p><strong>El motor no ha podido arrancar.</strong> Dentro del libro todo sigue funcionando. Deshaz la jugada o vuelve a intentarlo.</p></div><button class="boton" data-x="reintentaMotor">Volver a intentar</button>`; }
const huella = s => { let h = 5381; for (const c of R.clave(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
/* El rival sigue la línea elegida y después juega como la gente de ese nivel, con preferencia por lo que aún no has visto. */
async function eligeRival(n, vale) {
  const l = deLinea(); if (l) return l;
  let c = jugadas(n.id).filter(j => j[D.nivel] > 0), peso = j => j[D.nivel];
  if (!c.length) c = jugadas(n.id).filter(j => j.L + j.H > 0), peso = j => j.L + j.H;
  if (!c.length) { const r = await Motor.analiza(fen(n.s), 4, 700, vale); if (!r) return null; const b = r[0].v; c = r.filter(x => prob(b) - prob(x.v) < 5); peso = x => 1 / (1 + prob(b) - prob(x.v)); }
  const max = Math.max(...c.map(peso)); c = c.filter(j => peso(j) >= max * .02);
  const ps = c.map(j => Math.pow(peso(j), .75) * (D.vistas[huella(R.mueve(n.s, R.deUci(j.u)))] ? 1 : 2));
  let x = Math.random() * ps.reduce((a, b) => a + b, 0); for (let i = 0; i < c.length; i++) if ((x -= ps[i]) <= 0) return c[i].u;
  return c[0].u;
}
/* Lista que se enseña: jugada de la línea, recomendada y alternativas razonables. */
function visibles() {
  const lin = deLinea(), l = S.op.l.filter((j, i) => i === 0 || j.p <= 6 || j.u === lin).slice(0, 5);
  if (lin) { const j = S.op.l.find(q => q.u === lin); if (j && !l.includes(j)) l.push(j); l.sort((a, b) => (b.u === lin) - (a.u === lin)); }
  return l.slice(0, 4);
}
function turnoMio() {
  const v = visibles(), lin = deLinea(), ayuda = (D.modo === 'aprender' && !S.repaso) || S.ver, f = [];
  if (ayuda) v.forEach((j, i) => { if (i < 3) f.push(flecha(j.u, i ? AZUL : VERDE, i ? .1 : .17, i ? .55 : .85)); });
  tabEn.flechas = f.reverse(); tabEn.pinta(); pinta(ayuda ? v : [], '', lin);
}
function pinta(v, estado, lin) {
  const n = ultimo(), i = S.nodos.length - 1; let h = '', otras = '';
  if (S.repaso) h += `<p class="sub">Fallo ${S.repaso.i + 1} de ${S.repaso.l.length}. ${S.ver ? '' : 'Encuentra la mejor jugada.'}</p>`;
  if (S.juicio) h += `<p class="juicio"><strong class="${S.juicio.c}">${S.juicio.t}</strong></p>`;
  if (!S.repaso && i > S.desde && n.s.t === S.color) { const x = rival(n, i); h += x[0]; otras = x[1]; }
  if (estado) h += `<p class="sub">${estado}</p>`;
  if (v && v.length) {
    h += `<h2>Tus mejores opciones</h2><div class="lista">` + v.map((j, q) => {
      const m = R.deUci(j.u), et = j.u === lin ? 'Sigue la apertura' : j.u === S.op.rec.u ? 'Recomendada' : juicio(j.p)[0] === 'Muy buena jugada' ? 'Igual de buena' : juicio(j.p)[0], c = j.u === lin || j === S.op.rec ? 'ok' : juicio(j.p)[1];
      const mot = motivo(n.s, m), nom = j.h >= 0 && porPos.get(j.h);
      return `<button class="opcion" data-u="${j.u}"><span class="san">${san(n.s, m)}</span><span class="crece"><b class="${c}">${et}</b><span>${esc([mot, nom && nom !== nombreDe(S.nodos) ? nom.es.split(': ').pop() : ''].filter(Boolean).join(' · '))}</span></span><span class="num">${cifra(j.e)}${j.pct >= 1 ? `<br>${Math.round(j.pct)} %` : ''}</span></button>`;
    }).join('') + '</div>';
    const trampa = S.op.l.filter(j => j.p > 8 && j.pct >= 8 && j.u !== lin).sort((a, b) => b.pct - a.pct)[0];
    if (trampa) h += `<p class="ayuda">Evita <strong class="mal">${san(n.s, R.deUci(trampa.u))}</strong>: la juega el ${Math.round(trampa.pct)} % y es ${juicio(trampa.p)[0].toLowerCase()}.</p>`;
    h += `<p class="ayuda">${palabras(S.op.mejor * signo(S.color), S.color)}. Toca una opción o mueve en el tablero.${S.op.motor ? ' Posición fuera del libro, calculada por el motor.' : ''}</p>`;
  } else if (v && !estado) {
    h += `<h2>Te toca</h2><p>¿Qué jugarías aquí?${lin ? ' Sigue la línea de la apertura.' : ''}</p><div class="dos"><button class="boton sec" data-x="pista">Pista</button><button class="boton sec" data-x="ver">Ver la solución</button></div>`;
  }
  if (S.fin && !S.repaso) h = `<div class="msg"><strong class="ok">Apertura completada${S.total ? `: ${S.bien} de ${S.total} aciertos a la primera` : ''}</strong><p>Repítela para ver otras respuestas del rival, o sigue jugando.</p><button class="boton" data-x="otra">Repetir la apertura</button></div>` + h;
  $('panel').innerHTML = h + otras;
}
/* Qué ha jugado el rival, con qué frecuencia, y las otras respuestas para verlas. */
function rival(n, i) {
  const a = S.nodos[i - 1], js = jugadas(a.id), tot = js.reduce((s, j) => s + j[D.nivel], 0), j = js.find(q => q.u === n.u), k = signo(a.s.t);
  const con = js.filter(q => q.e !== null), mejor = con.length ? Math.max(...con.map(q => q.e * k)) : null, p = j && j.e !== null && mejor !== null ? prob(mejor) - prob(j.e * k) : 0;
  const h = `<p>El rival juega <strong>${numerada(S.nodos, i)}</strong>${j && tot && j[D.nivel] ? `, como el ${Math.max(1, Math.round(100 * j[D.nivel] / tot))} % de los jugadores de su nivel` : ''}.${p > 10 ? ` <strong class="ok">Es ${juicio(p)[0].toLowerCase()}: aprovéchalo.</strong>` : ''}</p>`; let otras = '';
  const o = js.filter(q => q[D.nivel] >= Math.max(1, tot * .02)).sort((x, y) => y[D.nivel] - x[D.nivel]).slice(0, 6);
  if (o.length > 1 || (o.length && o[0] !== j)) otras = `<h2>¿Y si el rival juega otra cosa?</h2><div class="respuestas">${o.map(q => `<button class="chip ${q === j ? 'activa' : ''}" data-r="${q.u}">${san(a.s, R.deUci(q.u))} <span class="num">${Math.round(100 * q[D.nivel] / tot)} %</span></button>`).join('')}</div>`;
  return [h, otras];
}
async function juega(u, arrastrada) {
  if (!S || S.pausa || ultimo().s.t !== S.color) return;
  const yo = ++turno, vale = () => yo === turno, n = ultimo(), lin = deLinea(), k = signo(S.color); let o = S.op;
  S.fin = false;
  const sig = sigue(n, u); S.nodos.push(sig); cabecera(); dibuja({ anima: !arrastrada });
  try {
    if (!o) { pinta(null, 'Comprobando tu jugada…'); o = await opciones(n, vale); if (!vale() || !o) return; }
    let j = o.l.find(q => q.u === u), e = j && j.e;
    if (!j) {
      if (!R.legales(sig.s).length) e = R.jaque(sig.s) ? k * 29999 : 0;
      else {
        const js = jugadas(sig.id).filter(q => q.e !== null), kr = -k;
        if (js.length > 1) e = kr * Math.max(...js.map(q => q.e * kr));
        else { pinta(null, 'Comprobando tu jugada…'); const r = await Motor.analiza(fen(sig.s), 1, 900, vale); if (!vale() || !r) return; e = r[0].v * kr; }
      }
    }
    const p = Math.max(0, prob(o.mejor) - prob(e * k)), [t, c, sim] = juicio(p), enLinea = u === lin, bien = enLinea || (p <= 5 && !lin) , rec = lin || o.rec.u;
    barra(e);
    const ayudado = S.ver || (D.modo === 'aprender' && !S.repaso);
    if (!ayudado && !S.reintento && (bien || p > 5)) {   // una jugada buena fuera de la línea no cuenta como fallo
      S.total++; if (bien) S.bien++; anota(n, bien); }
    S.reintento = false; S.ver = false; S.pista = 0;
    if (bien) {
      S.juicio = { c: 'ok', t: enLinea ? `✓ ${sig.san}: sigue la apertura` : `✓ ${sig.san}: ${t.toLowerCase()}` };
      if (S.repaso) { dibuja(); $('panel').innerHTML = `<div class="msg"><strong class="ok">${S.juicio.t}</strong><p>${esc(motivo(n.s, sig.m))}</p></div><button class="boton" data-x="sigRepaso">Siguiente</button>`; return; }
      const mias = S.nodos.slice(1).filter((x, q) => (q % 2 ? 'b' : 'w') === S.color).length;
      if (!S.hecha && mias >= Math.max(MIN_PROPIAS, Math.ceil(S.ms.length / 2) + 3)) { S.hecha = S.fin = true; const q = S.ap || (nombreDe(S.nodos) || {}).en; if (q) { const a = D.ap[q] = D.ap[q] || { v: 0, b: 0, t: 0 }; a.v++; a.b += S.bien; a.t += S.total; a.c = S.color; a.f = Date.now(); } }
      avanza(false); return;
    }
    // Se para para que veas la alternativa
    const mr = R.deUci(rec), sr = san(n.s, mr), buena = lin && p <= 5, mot = motivo(n.s, mr);
    tabEn.pon({ s: n.s, lado: S.color, flechas: [flecha(u, buena ? AZUL : ROJO, .12, .75), flecha(rec, VERDE, .17)] });
    $('panel').innerHTML = `<div class="msg"><strong class="${buena ? 'ok' : c}">${buena ? `${sig.san} es buena, pero sale de la línea` : `${sim} ${sig.san}: ${t.toLowerCase()}`}</strong>
      <p>${lin ? 'La apertura sigue con' : 'Mejor era'} <strong class="ok">${sr}</strong>${mot ? '. ' + esc(mot) : ''}.${buena ? '' : ` La evaluación pasa de ${cifra(o.mejor * k)} a ${cifra(e)}.`}</p></div>
      <div class="dos"><button class="boton" data-x="reintenta">Reintentar</button><button class="boton sec" data-x="${S.repaso ? 'sigRepaso' : 'acepta'}">${S.repaso ? 'Siguiente' : 'Seguir con ' + sig.san}</button></div>`;
  } catch (e) { if (vale()) { S.nodos.pop(); dibuja({ puede: S.color }); fallaMotor(e); } }
}
/* Un fallo se guarda para repasarlo y desaparece tras acertarlo dos veces seguidas. */
function anota(n, bien) {
  const k = R.clave(n.s), f = D.fallos[k];
  if (!bien) D.fallos[k] = { us: S.nodos.slice(1, -1).map(x => x.u), ap: S.repaso ? (f || {}).ap : (nombreDe(S.nodos.slice(0, -1)) || {}).es, c: S.color, n: ((f && f.n) || 0) + 1, r: 0, lin: S.repaso ? S.ms : deLineaAntes() };
  else if (f) { f.r++; if (f.r >= 2) delete D.fallos[k]; }
  guarda();
}
function deLineaAntes() { const i = S.nodos.length - 2; return !S.libre && i < S.ms.length && S.nodos.slice(1, -1).every((n, q) => n.u === S.ms[q]) ? S.ms : []; }
function repasa() {
  const l = Object.values(D.fallos).sort((a, b) => b.n - a.n).slice(0, 20); if (!l.length) return; abreRepaso({ l, i: 0 });
}
function abreRepaso(r) { const f = r.l[r.i]; if (!f) { S = null; if (D.ses) empieza(D.ses); ve('progreso'); return; } empieza({ us: f.us, ms: f.lin || [], color: f.c, repaso: r }); }

$('panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !S) return;
  if (b.dataset.u) return juega(b.dataset.u);
  if (b.dataset.r) { if (b.dataset.r === ultimo().u) return; S.nodos.pop(); S.nodos.push(sigue(ultimo(), b.dataset.r)); S.juicio = null; S.ver = false; S.pista = 0; return avanza(); }
  const x = b.dataset.x;
  if (x === 'otra') reinicia();
  if (x === 'ver') { S.ver = true; if (!S.reintento) { S.total++; S.nodos.push(sigue(ultimo(), S.op.rec.u)); anota(S.nodos[S.nodos.length - 2], false); S.nodos.pop(); S.reintento = true; } turnoMio(); }
  if (x === 'pista') { const m = R.deUci(deLinea() || S.op.rec.u); S.pista++; if (S.pista === 1) { b.textContent = `Mueve ${ART[ultimo().s.b[m.de].toLowerCase()]}`; tabEn.ult = { de: m.de, a: m.de }; tabEn.pinta(); } else { b.textContent = motivo(ultimo().s, m) || `Mira la casilla ${R.cas(m.a)}`; } }
  if (x === 'reintenta') { S.nodos.pop(); S.reintento = true; S.juicio = null; avanza(false); }
  if (x === 'acepta') { S.juicio = null; avanza(false); }
  if (x === 'sigRepaso') { S.repaso.i++; abreRepaso(S.repaso); }
  if (x === 'reintentaMotor') avanza(false);
});
function reinicia() { empieza({ ap: S.ap, ms: S.ms, color: S.color, desde: S.desde, libre: S.libre }); }
$('enReinicia').onclick = reinicia;
$('enAtras').onclick = () => { const min = S.desde; do S.nodos.pop(); while (S.nodos.length - 1 > min && ultimo().s.t !== S.color); if (S.nodos.length < 1) S.nodos = [raiz()]; S.juicio = null; S.fin = false; S.ver = false; S.pista = 0; avanza(false); };
$('enLinea').onclick = () => { S.libre = !S.libre; cabecera(); guardaSesion(); if (ultimo().s.t === S.color && S.op) turnoMio(); };
segmento('segModo', 'm', 'modo', () => { if (S && !S.repaso && S.op && ultimo().s.t === S.color) { S.ver = false; S.reintento = false; turnoMio(); } });

/* ---------------- Progreso ---------------- */
function pintaProgreso() {
  const f = Object.values(D.fallos), l = Object.entries(D.ap).map(([en, v]) => ({ a: AP.find(x => x.en === en), v })).filter(x => x.a).sort((x, y) => y.v.f - x.v.f);
  $('progreso').innerHTML = `<h1>Progreso</h1><div class="card">${f.length ? `<strong>${f.length} ${f.length === 1 ? 'posición' : 'posiciones'} por repasar</strong><p class="ayuda">Son las que fallaste en modo Examen. Cada una desaparece al acertarla dos veces seguidas.</p><button class="boton" id="repasar">Repasar fallos</button>` : '<strong>No tienes fallos pendientes</strong><p class="ayuda">Aquí se guardan las posiciones que falles en modo Examen, para repasarlas.</p>'}</div>
    <h2>Aperturas practicadas</h2>${l.length ? `<div class="lista">${l.map(({ a, v }) => `<button class="fila" data-a="${a.i}"><span class="crece"><b>${esc(a.es)}</b><span>Con ${v.c === 'w' ? 'blancas' : 'negras'} · ${v.v} ${v.v === 1 ? 'vez' : 'veces'}</span></span><span class="num">${v.t ? Math.round(100 * v.b / v.t) + ' % aciertos' : 'solo con ayuda'}</span></button>`).join('')}</div>` : '<p class="ayuda">Todavía ninguna. Una apertura cuenta cuando llegas a unas 8 jugadas tuyas.</p>'}`;
  if (f.length) $('repasar').onclick = repasa;
}
$('progreso').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ficha(AP[+b.dataset.a]); });

/* ---------------- Ajustes ---------------- */
const txtNivel = () => { $('textoNivel').textContent = D.nivel === 'L' ? 'Responde como jugadores de menos de 1500 en Lichess, parecido a menos de 1000–1200 en chess.com. Incluye sus errores habituales.' : 'Responde como jugadores de más de 1700 en Lichess, con jugadas más teóricas.'; };
segmento('segNivel', 'n', 'nivel', txtNivel); txtNivel();
segmento('segLetras', 'l', 'letras', () => { ex = camino(ex.slice(1).map(n => n.u)); if (S) S.nodos = camino(S.nodos.slice(1).map(n => n.u)); });
$('version').textContent = 'Versión ' + VERSION;

/* ---------------- Sin conexión y actualizaciones ---------------- */
function offline(ok, t) { $('estadoOffline').textContent = ok ? '✓ Lista para usar sin conexión' : 'Aún no está lista para usar sin conexión'; $('estadoOffline').className = ok ? 'ok' : 'regular'; $('detalleOffline').textContent = t; }
async function registra() {
  if (!('serviceWorker' in navigator)) return offline(false, 'Este navegador no permite guardar la app. En iPhone usa Safari; en Android, Chrome.');
  offline(false, 'Guardando los archivos… Mantén la app abierta con internet unos segundos.');
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.tipo === 'estado') offline(e.data.ok, e.data.ok ? 'El libro de aperturas y el motor están guardados en este dispositivo.' : 'Faltan archivos por guardar. Abre la app con internet y espera unos segundos.'); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia) location.reload(); });
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const nueva = () => { if (reg.waiting && navigator.serviceWorker.controller) $('avisoVersion').hidden = false; };
    nueva(); reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', nueva); });
    $('btnActualizar').onclick = () => { if (reg.waiting) reg.waiting.postMessage('activa'); else location.reload(); };
    const act = await navigator.serviceWorker.ready; act.active.postMessage('comprueba');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) { console.warn(e); offline(false, 'No se han podido guardar los archivos. Vuelve a abrir la app con internet.'); }
}

/* ---------------- Arranque ---------------- */
(async () => {
  registra(); $('tituloLista').textContent = 'Cargando aperturas…';
  try {
    const r = await fetch('libro.json'); if (!r.ok) throw new Error(r.status); prepara(await r.json());
  } catch (e) { console.error(e); $('tituloLista').textContent = 'No se ha podido cargar el libro de aperturas. Abre la app con internet una vez.'; return; }
  if (D.ses) { try { const o = D.ses; S = { ...o, nodos: camino(o.us), repaso: null }; } catch (e) { S = null; } }
  ve('buscar'); setTimeout(creaIndice, 300); setTimeout(() => Motor.arranca().catch(() => {}), 1500);
})();
