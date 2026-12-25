/* O toca-discos da TV. Mesmo desenho e mesmas medidas do js/vitrola.js, mas feito para uma caixa de TV fraca:
   - a mesa inteira (tampo, lados, prato, base do braco, sombras) e pintada UMA vez por album numa imagem so;
   - so tres pecas se mexem: o disco, o brilho parado por cima dele e o braco;
   - disco e capa andam com animacoes que a placa de video faz sozinha (transform e opacity), entao nao travam se o processador estiver ocupado;
   - o braco e o mesmo 3D do celular, ja desenhado em imagens (ferramentas/assar_braco.py): a placa da Mi Box nao roda o WebGL dele.
   Quem usa (js/tocador.js) nao ve diferenca: as funcoes tem os mesmos nomes e o mesmo jeito. */
import { Mola, reduz } from '../js/mola.js';
import { ALTO, PIVO as P } from '../js/braco.js';
import { C, DESCANSO, INCL, RD, RP, Z, angulo, lim, mistura, pintarFace, trecho } from '../js/vitrola.js';

const GRAU = Math.PI / 180, FIM = 2.3, PERSP = 330, SUBIDA = 0.913;      // SUBIDA: quanto o braco encolhe na vista de 45 graus quando ergue 4,2 graus
const mistCor = (a, b, k) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join()})`; };
const rgb = (c) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c.trim()); if (m) return m.slice(1).map((x) => parseInt(x, 16)); const n = c.match(/[\d.]+/g); return n ? n.slice(0, 3).map(Number) : [120, 120, 120]; };
const comAlfa = (c, a) => `rgba(${rgb(c).join()},${a})`;

let info = null; const folhas = new Map(), VOLTAS = 600;                // VOLTAS: segundos de giro numa animacao so; no fim ela recomeca do mesmo angulo
/* aberta fora do fio principal e guardada aberta: com <img>, o navegador so abre na hora de desenhar e trava a entrada do disco */
async function abrirFolha(u) {
  try { return await createImageBitmap(await (await fetch(u)).blob()); } catch { return new Promise((r, x) => { const i = new Image(); i.onload = () => r(i); i.onerror = x; i.src = u; }); }
}
async function folhaDoBraco(tipo, visao) {
  const nome = `braco-${tipo}-${visao}`; info ||= fetch('/tv/braco.json').then((r) => r.json());
  if (!folhas.has(nome)) { folhas.forEach((f) => f.then((i) => i.close && i.close(), () => {})); folhas.clear(); folhas.set(nome, abrirFolha(`/tv/${nome}.webp`)); }      // so uma por vez: poupa memoria
  const d = await info; return { img: await folhas.get(nome), q: d.conjuntos[nome], angulos: d.angulos, px: d.px, sombra: d.sombra };
}

export class VitrolaTV {
  constructor(raiz, { visao = 'deitada', disco = 'capa', giro = 'calmo', braco = 'curvo', ...fn } = {}) {
    Object.assign(this, { raiz, fn, visao, estilo: disco, giro, tipo: braco, f: 0, max: 1, min: 0, passe: 0, temDisco: false, chegando: false, tocando: false, rodando: false, naMao: false, lado: '', marcas: [], indo: new Set(), noPrato: Promise.resolve(), esperas: [], ang: 0, vel: 0 });
    raiz.classList.add('vitrola', 'vitrola-tv');
    raiz.innerHTML = '<canvas class="tb-mesa"></canvas><i class="tb-luz"></i><div class="tb-disco"><canvas></canvas></div><div class="tb-disco"><canvas></canvas></div><i class="tb-brilho"></i><i class="tb-pino"></i><canvas class="tb-braco"></canvas><img class="tb-capa" alt="">';
    const q = (s) => raiz.querySelector(s), ds = [...raiz.querySelectorAll('.tb-disco')].map((e) => ({ el: e, face: e.firstChild }));
    Object.assign(this, { mesa: q('.tb-mesa'), luz: q('.tb-luz'), novo: ds[0], velho: ds[1], brilho: q('.tb-brilho'), pino: q('.tb-pino'), cvBraco: q('.tb-braco'), capa: q('.tb-capa') });
    this.braco = new Mola(DESCANSO); this.alto = new Mola(0);
    this.ro = new ResizeObserver(() => this.medir()); this.ro.observe(raiz);
    document.addEventListener('visibilitychange', this.aoVer = () => { if (document.hidden) this.pular(); });
    this.vestir(); this.medir();
  }

  /* ---------- medidas: um ponto do tampo (u) vira um ponto da tela */
  medir() {
    const w = this.raiz.clientWidth, h = this.raiz.clientHeight; if (!w || !h) return; if (w === this.w && h === this.h && this.kv === this.visao) return;
    const deitada = this.visao !== 'topo'; this.w = w; this.h = h; this.kv = this.visao; this.T = deitada ? INCL : 0; this.k = deitada ? 1 : 0;
    this.s = deitada ? Math.min(w / 100 * 0.86, h / 100 * 1.08) : Math.min(w, h) / 100 * 0.94; this.d = this.s * PERSP; this.oy = deitada ? this.s * 6 : 0; this.dpr = Math.min(2, devicePixelRatio || 1);
    const lado = Math.round(2 * RD * this.s); for (const { el } of [this.novo, this.velho]) this.poeTam(el, lado); this.poeTam(this.brilho, lado); this.poeTam(this.capa, Math.round(76 * this.s));
    this.pintarMesa(); if (this.imagem) this.pintar(); this.arrumar(); this.desenhaBraco();
  }
  poeTam(e, l) { Object.assign(e.style, { width: l + 'px', height: l + 'px', marginLeft: -l / 2 + 'px', marginTop: -l / 2 + 'px' }); }
  proj(x, y, z) { const s = this.s, st = Math.sin(this.T * GRAU), ct = Math.cos(this.T * GRAU), X = (x - 50) * s, V = (y - 50) * s, W = z * s, Y = V * ct - W * st, q = this.d / (this.d - (V * st + W * ct)); return [X * q, Y * q + this.oy]; }
  plano(x, y, z, resto = '') { const s = this.s, p = (v) => (v * s).toFixed(2) + 'px'; return `translate3d(0,${this.oy.toFixed(2)}px,0) perspective(${this.d.toFixed(1)}px) rotateX(${this.T}deg) translate3d(${p(x - 50)},${p(y - 50)},${p(z)})${resto}`; }

  /* ---------- a mesa, pintada uma vez */
  recolorir() {
    const e = getComputedStyle(this.raiz), v = (n, r) => e.getPropertyValue(n).trim() || r, c = { fundo: v('--fundo', '#17324d'), corpo: v('--corpo', '#777777'), corpo2: v('--corpo2', '#444444'), na: v('--na-corpo', '#ffffff') }, k = Object.values(c).join();
    if (k === this.kc) return; this.kc = k; this.c = c; this.pintarMesa();
  }
  pintarMesa() {
    if (!this.w || !this.c) return; const { w, h, dpr, s, c } = this, cv = this.mesa, W = Math.round(w * dpr), H = Math.round(h * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d', { alpha: false }); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = c.fundo; g.fillRect(0, 0, W, H); g.setTransform(dpr, 0, 0, dpr, W / 2, H / 2);
    const P3 = (x, y, z) => this.proj(x, y, z), liga = (ps) => { g.beginPath(); ps.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    const roda = (cx, cy, r, z, n = 120) => liga(Array.from({ length: n }, (_, i) => P3(cx + Math.cos((i / n) * 2 * Math.PI) * r, cy + Math.sin((i / n) * 2 * Math.PI) * r, z)));
    const caixa = (m, r, z) => { const ps = []; for (const [cx, cy, a] of [[100 - m - r, m + r, -90], [100 - m - r, 100 - m - r, 0], [m + r, 100 - m - r, 90], [m + r, m + r, 180]]) for (let i = 0; i <= 14; i++) { const t = (a + (i / 14) * 90) * GRAU; ps.push(P3(cx + Math.cos(t) * r, cy + Math.sin(t) * r, z)); } liga(ps); };
    const entre = (a, b, cores) => { const x = g.createLinearGradient(...a, ...b); cores.forEach(([p, q]) => x.addColorStop(p, q)); return x; };
    // sombra no chao
    const [sx, sy] = P3(50, 57, -7.4), rx = 74 * s, sombra = mistCor('#000000', c.corpo2, 0.34); g.save(); g.translate(sx, sy); g.scale(1, Math.max(0.68, Math.cos(this.T * GRAU))); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); for (const [p, a] of [[0, 0.46], [0.56, 0.46], [0.78, 0.15], [1, 0]]) gr.addColorStop(p, comAlfa(sombra, a)); g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore();
    const fd = g.createLinearGradient(w * 0.38, 0, w * 0.5, 0); fd.addColorStop(0, comAlfa(c.fundo, 0)); fd.addColorStop(1, c.fundo); g.fillStyle = fd; g.fillRect(w * 0.38, -h / 2, w * 0.12 + 1, h);      // a sombra termina antes da coluna do lado
    // lados e tampo
    if (this.T) for (let i = 0; i < 16; i++) { const k = i / 15; g.fillStyle = mistCor(c.corpo2, '#000000', (1 - k) * 0.34); caixa(0, 7, mistura(-7, -0.3, k)); g.fill(); }
    g.fillStyle = entre(P3(24, 0, 0), P3(76, 100, 0), [[0, mistCor(c.corpo, '#ffffff', 0.13)], [0.42, c.corpo], [1, mistCor(c.corpo, '#000000', 0.09)]]); caixa(0, 7, 0); g.fill();
    g.strokeStyle = mistCor(c.corpo, '#ffffff', 0.26); g.lineWidth = 0.24 * s; caixa(0.12, 6.9, 0); g.stroke();
    // prato de metal e feltro
    const metal = entre(P3(C[0] - RP, C[1], 2), P3(C[0] + RP, C[1], 2), [[0, '#5d5d62'], [0.18, '#e9e9ec'], [0.34, '#8f8f96'], [0.5, '#f7f7f8'], [0.68, '#85858b'], [0.84, '#d9d9dd'], [1, '#55555a']]);
    g.fillStyle = 'rgba(0,0,0,.2)'; roda(C[0] + 0.8, C[1] + 1, RP + 0.9, 0); g.fill(); g.fillStyle = metal; for (let i = 0; i < 12; i++) { roda(C[0], C[1], RP, mistura(0.2, Z.prato, i / 11)); g.fill(); }
    g.fillStyle = entre(P3(C[0] - 30, C[1] - 30, Z.prato), P3(C[0] + 30, C[1] + 30, Z.prato), [[0, '#fafafa'], [0.25, '#b0b0b6'], [0.5, '#ededf0'], [0.75, '#a8a8ae'], [1, '#f4f4f6']]); roda(C[0], C[1], RP, Z.prato); g.fill(); g.fillStyle = '#2b2a2d'; roda(C[0], C[1], RP * 0.935, Z.prato); g.fill();
    // nome, luz apagada
    const o = P3(78.5, 92.9, 0.1), ax = P3(79.5, 92.9, 0.1), ay = P3(78.5, 93.9, 0.1); g.save(); g.transform(ax[0] - o[0], ax[1] - o[1], ay[0] - o[0], ay[1] - o[1], o[0], o[1]); g.font = '600 2.9px system-ui,Roboto,sans-serif'; g.fillStyle = mistCor(c.corpo, c.na, 0.68); g.fillText('Waveviwer', 0, 0); g.restore();
    g.fillStyle = 'rgba(0,0,0,.4)'; roda(75.8, 92.05, 0.7, 0.1, 20); g.fill(); const [lx, ly] = P3(75.8, 92.05, 0.1), lt = Math.max(3, 1.3 * s); Object.assign(this.luz.style, { width: lt + 'px', height: lt + 'px', transform: `translate(${lx - lt / 2}px,${ly - lt / 2}px) scale(1,${Math.cos(this.T * GRAU)})` });
    // anel da base do braco na cor do album; em cima, a base pronta
    g.fillStyle = mistCor(c.corpo2, c.corpo, 0.25); for (const z of [0.05, 0.2, 0.35, 0.5]) { roda(P[0], P[1], 7, z, 60); g.fill(); } g.fillStyle = entre(P3(P[0] - 6, P[1] - 6, 0.8), P3(P[0] + 6, P[1] + 6, 0.8), [[0, mistCor(c.corpo, '#ffffff', 0.2)], [1, mistCor(c.corpo2, c.corpo, 0.72)]]); roda(P[0], P[1], 6.8, 0.8, 60); g.fill();
    if (this.folha) for (const k of ['sombraBase', 'base']) this.carimba(g, this.folha.q[k], k === 'base' ? 1 : this.folha.sombra);
    const [px0, py0] = P3(C[0], C[1], Z.disco + 1.5), pt = 1.7 * s; Object.assign(this.pino.style, { width: pt + 'px', height: pt * (this.T ? 1.25 : 1) + 'px', borderRadius: this.T ? `${pt / 2}px/${pt * 0.36}px` : '50%', transform: `translate(${px0 - pt / 2}px,${py0 - pt * (this.T ? 0.32 : 0.5)}px)` });
  }
  carimba(g, [x, y, w, h, dx, dy], q) { const k = this.s / this.folha.px; g.drawImage(this.folha.img, x, y, w, h, dx * k, dy * k + this.oy, w * q * k, h * q * k); }

  /* ---------- o braco: a imagem do angulo mais perto, com o restinho do giro e a subida feitos por conta */
  async vestir() {                                                      // carrega as imagens do braco e da visao de agora
    const k = this.tipo + this.visao; try { const f = await folhaDoBraco(this.tipo, this.visao); if (k !== this.tipo + this.visao) return; this.folha = f; this.area = null; this.kb = ''; this.pintarMesa(); this.desenhaBraco(); } catch { /* sem as imagens, a musica toca igual */ }
  }
  desenhaBraco() {
    if (!this.folha || !this.w) return; const { q, angulos, sombra, px } = this.folha, { s, dpr } = this, k = s / px, a = this.braco.x, h = lim(this.alto.x, 0, 1.2), kb = [a.toFixed(2), h.toFixed(2), s, this.kv].join(); if (kb === this.kb) return; this.kb = kb;
    if (!this.area || this.area.s !== s) {                              // um quadro que cabe o braco em qualquer angulo
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [l, m] of [[q.braco, 1], [q.sombra0, sombra], [q.sombra1, sombra]]) for (const [, , w, hh, x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w * m); y1 = Math.max(y1, y + hh * m); }
      const f = 14, r = { s, x: (x0 - f) * k, y: (y0 - f) * k, w: (x1 - x0 + 2 * f) * k, h: (y1 - y0 + 2 * f) * k }; this.area = r; this.cvBraco.width = Math.round(r.w * dpr); this.cvBraco.height = Math.round(r.h * dpr); Object.assign(this.cvBraco.style, { width: r.w + 'px', height: r.h + 'px', transform: `translate(${r.x}px,${r.y + this.oy}px)` });
    }
    let i = 0; while (i < angulos.length - 1 && Math.abs(angulos[i + 1] - a) < Math.abs(angulos[i] - a)) i++;
    const g = this.cvBraco.getContext('2d'), r = this.area, resto = (a - angulos[i]) * GRAU, ct = Math.cos(this.T * GRAU) || 1, [X, Y0] = this.proj(P[0], P[1], ALTO), Y = Y0 - this.oy, sobe = this.T ? 1 - (1 - SUBIDA) * h : 1;
    const poe = (sy) => { g.setTransform(dpr, 0, 0, dpr, -r.x * dpr, -r.y * dpr); g.translate(X, Y); g.scale(1, ct); g.rotate(resto); g.scale(1, sy / ct); g.translate(-X, -Y); }, carimbo = ([x, y, w, hh, dx, dy], m) => g.drawImage(this.folha.img, x, y, w, hh, dx * k, dy * k, w * m * k, hh * m * k);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cvBraco.width, this.cvBraco.height); const e = lim(h); poe(1); if (e < 1) { g.globalAlpha = 1 - e; carimbo(q.sombra0[i], sombra); } if (e > 0) { g.globalAlpha = e; carimbo(q.sombra1[i], sombra); } g.globalAlpha = 1; poe(sobe); carimbo(q.braco[i], 1);
  }
  mexe() { if (!this.raf && !this.dormindo) { this.antes = 0; this.raf = requestAnimationFrame((t) => this.quadro(t)); } }
  quadro(t) {
    const dt = this.antes ? Math.min(0.06, (t - this.antes) / 1000) : 1 / 60; this.antes = t; if (this.conta) this.conta(dt);
    const parado = [this.braco, this.alto].map((m) => m.anda(dt)).every(Boolean); this.desenhaBraco(); this.confere();
    this.raf = 0; if (!parado) this.raf = requestAnimationFrame((q) => this.quadro(q));
  }
  confere() { const fica = [], solta = []; for (const e of this.esperas) (e[0]() ? solta : fica).push(e); this.esperas = fica; solta.forEach((e) => e[1]()); }
  ate(cond) { return new Promise((r) => { this.esperas.push([cond, r]); if (document.hidden) this.pular(); else this.mexe(); }); }
  vai(a, resp) { this.braco.alvo = a; this.braco.w = 2 * Math.PI / resp; if (reduz()) this.braco.x = a; this.mexe(); }
  erguer() { this.tocando = false; this.alto.alvo = 1; this.alto.w = 2 * Math.PI / 0.28; if (reduz()) this.alto.x = 1; this.mexe(); }

  /* ---------- o giro: arranca, segue e para, tudo na placa de video */
  rpm() { return reduz() ? 0 : this.giro === 'real' ? 200 : 64; }
  agora() { const g = this.g; if (!g) return [this.ang, 0]; const t = (performance.now() - g.t0) / 1000; if (t >= g.dur) return [g.a1 + g.v1 * (t - g.dur), g.v1]; const k = t / g.dur; return [g.a0 + g.v0 * t + (g.v1 - g.v0) * t * k / 2, g.v0 + (g.v1 - g.v0) * k]; }
  rodar(sim) {
    const muda = sim !== this.rodando; this.rodando = sim; this.luz.classList.toggle('acesa', sim); this.raiz.classList.toggle('v-ligada', sim); const v1 = sim ? this.rpm() : 0; if (!muda && this.g && this.g.v1 === v1 || !muda && !this.g && !v1) return; this.girarAte(v1, sim ? 1.0 : 1.3);
  }
  girarAte(v1, dur) {
    const [a0, v0] = this.agora(), face = this.novo.face; dur *= Math.min(1, Math.abs(v1 - v0) / Math.max(1, this.rpm())); for (const x of this.giros || []) x.cancel(); this.giros = []; if (this.dormindo) { this.ang = a0 % 360; this.g = null; face.style.transform = `rotate(${this.ang}deg)`; return; }
    const g = this.g = { t0: performance.now(), dur, a0: a0 % 360, v0, v1 }; g.a1 = g.a0 + (v0 + v1) / 2 * dur; face.style.transform = `rotate(${g.a1 % 360}deg)`;
    if (!v1 && dur <= 0.02) return;                                      // uma animacao so por peca (arranque e giro juntos): com duas, o navegador tira o giro da placa de video
    const reto = v1 ? VOLTAS : 0, total = dur + reto, ks = dur > 0.02 ? Array.from({ length: 11 }, (_, i) => { const k = i / 10, t = k * dur; return { offset: t / total, transform: `rotate(${(g.a0 + v0 * t + (v1 - v0) * t * k / 2).toFixed(3)}deg)` }; }) : [{ offset: 0, transform: `rotate(${g.a1.toFixed(3)}deg)` }];
    if (v1) ks.push({ offset: 1, transform: `rotate(${(g.a1 + v1 * reto).toFixed(3)}deg)` }); const a = face.animate(ks, { duration: total * 1000, fill: 'forwards' }); this.giros.push(a); a.onfinish = () => { if (this.g !== g) return; if (v1) this.girarAte(v1, 0); else a.cancel(); };
  }
  usarGiro(g) { this.giro = g; if (this.rodando) this.girarAte(this.rpm(), 0.6); }

  /* ---------- disco e capa em qualquer ponto do caminho (o mesmo caminho do celular) */
  discoEm(t, dx = 0, volta = 0, noAr = 0) {
    const { k, T, s } = this, chega = trecho(t, 0, 0.45), sai = trecho(t, 0.35, 1.05), vai = trecho(t, 1.0, 1.8), desce = trecho(t, 1.7, FIM), cima = Z.disco + lim(Math.abs(dx) / 10) * 3.4;
    const x = mistura(50, C[0], vai) + dx, y = mistura(mistura(52, 78, k), C[1], vai), z = mistura(mistura(42, 24, vai), cima, desce) + noAr, ty = (1 - chega) * 74 - sai * 25 * (1 - vai);
    return { transform: this.plano(x, y, z, ` rotateX(${(-T * (1 - vai)).toFixed(3)}deg) translateY(${(ty * s).toFixed(2)}px) rotateY(${volta.toFixed(2)}deg)`), opacity: t < 0.45 ? 0 : 1 - trecho(Math.abs(dx), 34, 84) };
  }
  capaEm(t) { const { k, T, s } = this, chega = trecho(t, 0, 0.45), sai = trecho(t, 0.35, 1.05), some = trecho(t, 0.95, 1.42), ty = (1 - chega) * 74 + sai * 20 + some * 60; return { transform: this.plano(50, mistura(52, 78, k), 42, ` rotateX(${-T}deg) translate3d(0,${(ty * s).toFixed(2)}px,${(0.8 * s).toFixed(2)}px) scale(${(1 - some * 0.06).toFixed(4)})`), opacity: chega * (1 - some) }; }
  /* roda uma animacao inteira na placa de video e deixa o elemento no ponto final */
  anima(e, em, dur, n = 24) {
    const ks = Array.from({ length: n + 1 }, (_, i) => em(i / n)), fim = ks[n], poe = () => { e.style.transform = fim.transform; e.style.opacity = fim.opacity; }; if (reduz() || document.hidden) { poe(); return Promise.resolve(); }
    const a = e.animate(ks, { duration: dur * 1000, easing: 'linear', fill: 'both' }); this.indo.add(a); return new Promise((r) => { a.onfinish = a.oncancel = () => { this.indo.delete(a); poe(); a.onfinish = a.oncancel = null; a.cancel(); r(); }; });
  }
  pular() { for (const a of [...this.indo]) { try { a.finish(); } catch { a.cancel(); } } this.braco.x = this.braco.alvo; this.braco.v = 0; this.alto.x = this.alto.alvo; this.alto.v = 0; this.desenhaBraco(); this.confere(); }      // ninguem olhando: termina tudo na hora
  frente(sim) { this.novo.el.style.zIndex = this.velho.el.style.zIndex = sim ? 5 : ''; this.brilho.style.opacity = this.pino.style.opacity = sim || !this.temDisco ? 0 : 1; }      // no ar o disco passa por cima do braco
  arrumar() {                                                           // tudo parado no lugar certo
    for (const a of [...this.indo]) a.cancel(); if (!this.s) return; const d = this.discoEm(FIM); Object.assign(this.novo.el.style, { transform: d.transform, opacity: this.temDisco ? 1 : 0 }); this.velho.el.style.opacity = 0; this.velho.el.style.transform = d.transform; this.capa.style.opacity = 0; this.brilho.style.transform = this.plano(C[0], C[1], Z.disco + 0.05); this.frente(false);
  }
  trocarPecas() { const [a] = this.agora(); for (const x of this.giros || []) x.cancel(); this.giros = []; this.novo.face.style.transform = `rotate(${a % 360}deg)`; [this.novo, this.velho] = [this.velho, this.novo]; this.ang = a % 360; this.g = null; this.rodando = false; this.novo.face.style.transform = `rotate(${this.ang}deg)`; }
  pintar() { if (!this.imagem || !this.s) return; this.recolorir(); pintarFace(this.novo.face, Math.min(900, Math.round(2 * RD * this.s * this.dpr)), this); this.brilho.classList.toggle('no-preto', this.estilo === 'preto'); }
  leva(op) { Object.assign(this, { imagem: op.imagem, marcas: op.marcas || [], lado: op.lado || '' }); }

  /* ---------- o que a tela pede (mesmos nomes do js/vitrola.js) */
  async por(op) {
    if (this.temDisco) return this.trocaRapida({ dir: 1, encosta: true, ...op }); const passe = ++this.passe; this.f = op.f || 0; this.chegando = true; this.leva(op); this.temDisco = true; this.pintar(); this.arrumar();
    if (reduz()) { if (this.fn.aoPousar) this.fn.aoPousar(); return this.agulha(this.f, passe); }
    this.capa.src = op.imagem.src; this.novo.el.style.opacity = 0; this.frente(true); if (this.capa.decode) await this.capa.decode().catch(() => {});
    const pousa = this.noPrato = Promise.all([this.anima(this.capa, (k) => this.capaEm(k * 1.42), 1.42, 16), this.anima(this.novo.el, (k) => this.discoEm(k * FIM), FIM, 30)]).then(() => { this.frente(false); });
    setTimeout(() => { if (passe === this.passe) this.erguer(); }, (FIM - 0.42) * 1000);
    await pousa; if (passe !== this.passe) return false; if (this.fn.aoPousar) this.fn.aoPousar(); return this.agulha(this.f, passe);
  }
  async trocaRapida({ dir = 1, encosta = true, ...op }) {
    if (!this.temDisco) return this.por(op); if (reduz()) { this.direto({ ...op, tocando: false }); return encosta ? this.agulha(op.f, this.passe) : true; }
    const passe = ++this.passe; this.chegando = encosta; this.f = op.f || 0; this.erguer(); this.vai(angulo(this.f), 0.5); this.arrumar(); this.trocarPecas(); this.leva(op); this.pintar(); this.brilho.style.opacity = this.pino.style.opacity = 0;
    const w = 2 * Math.PI / 0.62, em = (t) => (1 + w * t) * Math.exp(-w * t), dur = 0.85, F = FIM; this.novo.el.style.opacity = 0; this.velho.el.style.opacity = 1;
    const pousa = this.noPrato = Promise.all([this.anima(this.velho.el, (k) => this.discoEm(F, -dir * 90 * (1 - em(k * dur))), dur), this.anima(this.novo.el, (k) => this.discoEm(F, dir * 90 * em(k * dur) * (k < 1 ? 1 : 0)), dur)]).then(() => { this.frente(false); });
    if (encosta) this.rodar(true); await pousa; if (passe !== this.passe) return false; if (this.fn.aoPousar) this.fn.aoPousar(); return encosta ? this.agulha(this.f, passe) : true;
  }
  async virar({ dir = 1, encosta = true, ...op }) {
    if (!this.temDisco || reduz()) return this.trocaRapida({ dir, encosta, ...op }); const passe = ++this.passe; this.chegando = encosta; this.f = op.f || 0; this.erguer(); this.rodar(false); this.vai(DESCANSO, 0.5); await this.noPrato;
    const feito = this.noPrato = (async () => {
      this.virando = true; await this.ate(() => this.braco.x < angulo(0) - 5 || this.braco.alvo > angulo(0) - 5); this.arrumar(); this.trocarPecas(); this.leva(op); this.pintar(); this.frente(true); this.novo.el.style.opacity = 0; this.velho.el.style.opacity = 1;
      const em = (k, qual) => { const pv = trecho(k, 0, 1), meio = pv < 0.5; return { ...this.discoEm(FIM, 0, dir * 180 * (qual ? pv - 1 : pv), Math.sin(Math.PI * pv) * (RD + 5)), opacity: meio === !qual ? 1 : 0 }; };
      await Promise.all([this.anima(this.velho.el, (k) => em(k, 0), 1.2, 40), this.anima(this.novo.el, (k) => em(k, 1), 1.2, 40)]); this.virando = false; this.frente(false);
    })();
    await feito; if (passe !== this.passe) return false; if (this.fn.aoPousar) this.fn.aoPousar(); return encosta ? this.agulha(this.f, passe) : true;
  }
  async agulha(f = this.f, passe = ++this.passe) {
    this.chegando = true; this.f = f; await this.noPrato; if (passe !== this.passe) return false; this.rodar(true); this.erguer(); this.vai(angulo(f), 0.5);
    await this.ate(() => passe !== this.passe || (this.alto.x > 0.6 || reduz()) && Math.abs(this.braco.x - this.braco.alvo) < 0.5); if (passe !== this.passe) return false;
    this.alto.alvo = 0; this.alto.w = 2 * Math.PI / 0.24; if (reduz()) this.alto.x = 0; this.mexe(); await this.ate(() => passe !== this.passe || this.alto.x < 0.05); if (passe !== this.passe) return false;
    this.chegando = false; this.tocando = true; if (this.fn.aoTocar) this.fn.aoTocar(); return true;
  }
  agulhaNoAr(f) { this.f = f; if (this.virando) return; this.passe++; this.chegando = false; this.erguer(); this.rodar(false); this.vai(angulo(f), 0.5); }
  pausar() { this.passe++; this.chegando = this.tocando = false; this.erguer(); this.rodar(false); }
  async guardar() {
    const passe = ++this.passe; this.chegando = this.tocando = false; this.erguer(); this.rodar(false); this.vai(DESCANSO, 0.6); await this.ate(() => passe !== this.passe || Math.abs(this.braco.x - DESCANSO) < 2); if (passe !== this.passe) return false;
    this.alto.alvo = 0; this.mexe(); if (!this.temDisco) return true; if (reduz()) { this.temDisco = false; this.arrumar(); return true; }
    this.frente(true); await Promise.all([this.anima(this.novo.el, (k) => this.discoEm(FIM * (1 - k)), 1.8, 30), this.anima(this.capa, (k) => this.capaEm(FIM * (1 - k)), 1.8, 30)]); if (passe !== this.passe) return false; this.temDisco = false; this.arrumar(); return true;
  }
  descansar() { this.passe++; this.chegando = false; this.erguer(); this.rodar(false); this.vai(DESCANSO, 0.7); }
  esvaziar() { this.passe++; this.chegando = this.tocando = this.temDisco = this.virando = false; this.arrumar(); this.rodar(false); this.braco.x = this.braco.alvo = DESCANSO; this.braco.v = 0; this.alto.x = this.alto.alvo = 0; this.confere(); this.desenhaBraco(); }
  direto({ f = 0, tocando = false, ...op }) { this.passe++; this.chegando = this.virando = false; this.leva(op); this.temDisco = true; this.f = f; this.pintar(); this.arrumar(); this.noPrato = Promise.resolve(); this.braco.x = this.braco.alvo = angulo(f); this.braco.v = 0; this.alto.x = this.alto.alvo = tocando ? 0 : 1; this.tocando = tocando; this.rodar(tocando); this.desenhaBraco(); }
  seguir(f) { if (!this.tocando) return; this.f = f; const a = angulo(f); if (Math.abs(a - this.braco.x) < 0.05 && Math.abs(a - this.braco.alvo) < 0.05) return; this.vai(a, 0.5); }
  limite(f, min = 0) { this.max = f; this.min = min; }
  dormir(sim) { if (this.dormindo === sim) return; const [a] = this.agora(); this.dormindo = sim; if (sim) { for (const x of this.giros || []) x.cancel(); this.giros = []; this.ang = a % 360; this.g = null; cancelAnimationFrame(this.raf); this.raf = 0; } else { if (this.rodando) this.girarAte(this.rpm(), 0.6); this.desenhaBraco(); this.mexe(); } }
  async verDe(visao) { this.visao = visao; if (this.kv === visao) return; if (!reduz()) { this.raiz.style.opacity = 0; await new Promise((r) => setTimeout(r, 200)); } try { await folhaDoBraco(this.tipo, visao); } catch { /* segue sem */ } this.folha = null; this.kb = ''; this.medir(); await this.vestir(); this.raiz.style.opacity = ''; }
  usarDisco(e) { this.estilo = e; this.pintar(); }
  usarBraco(t) { if (t !== this.tipo) { this.tipo = t; this.vestir(); } }
  apressar() { for (const a of this.indo) a.playbackRate = 3; }
  get trocando() { return this.indo.size > 0; }
  lugarDaCapa() { return this.raiz.getBoundingClientRect(); }
  destruir() { this.passe++; this.ro.disconnect(); cancelAnimationFrame(this.raf); for (const x of this.giros || []) x.cancel(); document.removeEventListener('visibilitychange', this.aoVer); }
}
