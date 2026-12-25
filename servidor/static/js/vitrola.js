/* Toca-discos em 3D (so CSS). Uma cena so para as duas visoes: "topo" (0 graus) e "deitada" (perto de 45 graus); trocar de visao e
   inclinar a cena. Medidas em "u": o tampo tem 100 x 100 u, x para a direita, y para baixo, z para cima (sai do tampo).

   Como a troca de disco funciona: existe um relogio "t" que vai de 0 (disco na capa, fora da tela) a FIM (disco no prato).
   Por o disco = o relogio anda para a frente. Tirar = anda para tras, pelo MESMO caminho. Da para virar no meio, sem pulo.
   Depois que o disco assenta, o braco vai sozinho ate o sulco; o aviso aoTocar() sai no quadro em que a agulha encosta. */
import { Mola, elastico, reduz } from './mola.js';
import { ALTO, Braco, COMP, PIVO } from './braco.js';

const C = [44, 53], P = PIVO, L = COMP;       // centro do prato, pivo do braco, comprimento ate a agulha
const RP = 38, RD = 36.4, FORA = 34.2, DENTRO = 15.8, ROTULO = 12.4;   // raios: prato, disco, primeiro sulco, ultimo, rotulo
const Z = { prato: 3.6, disco: 4.2, pivo: ALTO };
const FIM = 2.3, INCL = 50, PERSP = 330;
const GRAU = Math.PI / 180;
const DIST = Math.hypot(P[0] - C[0], P[1] - C[1]), A0 = Math.atan2(P[0] - C[0], C[1] - P[1]) / GRAU;
const DESCANSO = -1.5;
const raio = (f) => FORA - (FORA - DENTRO) * f;
const angulo = (f) => { const r = raio(f); return A0 - Math.acos((DIST * DIST + L * L - r * r) / (2 * DIST * L)) / GRAU; };
const fracao = (a) => { const b = (A0 - a) * GRAU, r = Math.sqrt(DIST * DIST + L * L - 2 * DIST * L * Math.cos(b)); return (FORA - r) / (FORA - DENTRO); };
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const trecho = (t, a, b) => { const x = lim((t - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };
const mistura = (a, b, k) => a + (b - a) * k;
const camadas = (n, cls, z0, z1) => Array.from({ length: n }, (_, i) => `<i class="${cls}" style="--k:${i / Math.max(1, n - 1)};transform:translateZ(calc(var(--u)*${mistura(z0, z1, i / Math.max(1, n - 1)).toFixed(2)}))"></i>`).join('');

/* pinta uma face numa tela quadrada: capa inteira ou vinil preto, sulcos, um vao liso entre as faixas e a letra do lado */
export function pintarFace(cv, px, { imagem, marcas, estilo, lado }) {
  const g = cv.getContext('2d'); cv.width = cv.height = px;
  const m = px / 2, e = m / RD, volta = (r) => { g.beginPath(); g.arc(m, m, r * e, 0, 7); };
  const cobre = (r) => { const i = imagem, w = i.naturalWidth || 1, h = i.naturalHeight || 1, k = Math.max(2 * r * e / w, 2 * r * e / h); g.save(); volta(r); g.clip(); g.drawImage(i, m - w * k / 2, m - h * k / 2, w * k, h * k); g.restore(); };
  const preto = estilo === 'preto', risco = (r, larg, cor) => { g.strokeStyle = cor; g.lineWidth = larg * e; volta(r); g.stroke(); };
  if (preto) { g.fillStyle = '#121113'; volta(RD); g.fill(); } else cobre(RD);
  const passo = Math.max(0.24, 1.25 / e); let s = 7;
  for (let r = DENTRO - 0.6; r < FORA + 0.6; r += passo) { s = (s * 16807) % 2147483647; const n = s / 2147483647; risco(r, passo * 0.5, preto ? `rgba(255,255,255,${(0.02 + n * 0.055).toFixed(3)})` : n > 0.5 ? `rgba(255,255,255,${(n * 0.1).toFixed(3)})` : `rgba(0,0,0,${(0.05 + n * 0.12).toFixed(3)})`); }
  for (const f of marcas) { const r = raio(f); risco(r, 0.62, preto ? '#1d1c1f' : 'rgba(0,0,0,.2)'); risco(r - 0.36, 0.12, preto ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.4)'); }
  if (preto) { risco(ROTULO + 1.5, 2.6, '#161517'); cobre(ROTULO); risco(ROTULO, 0.16, 'rgba(0,0,0,.45)'); }
  else { risco(DENTRO - 1.7, 0.12, 'rgba(255,255,255,.28)'); }
  risco(RD - 0.35, 0.7, preto ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.22)'); risco(RD - 0.8, 0.12, 'rgba(255,255,255,.22)');
  g.globalCompositeOperation = 'destination-out'; volta(0.95); g.fill(); g.globalCompositeOperation = 'source-over'; risco(1.15, 0.3, 'rgba(0,0,0,.35)');
  if (lado) {      // a letra do lado, pequena, perto do pino
    const y = m + 6.6 * e; g.beginPath(); g.arc(m, y, 2.7 * e, 0, 7); g.fillStyle = 'rgba(12,12,14,.62)'; g.fill();
    g.fillStyle = '#fff'; g.font = `700 ${(3.3 * e).toFixed(1)}px system-ui,Roboto,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lado, m, y + 0.18 * e);
  }
}
export { C, DENTRO, DESCANSO, DIST, FORA, INCL, RD, RP, Z, angulo, lim, mistura, trecho };

export class Vitrola {
  /* fn: aoTocar() agulha encostou; aoPousar() disco no prato; aoArrastar(f) braco na mao; aoSoltar(f|null) null = tirou do disco */
  constructor(raiz, { visao = 'deitada', disco = 'capa', giro = 'calmo', braco = 'curvo', ...fn } = {}) {
    this.fn = fn; this.raiz = raiz; this.t = 0; this.tv = 1; this.ritmo = 0; this.alvoRitmo = 0; this.voltas = 0; this.f = 0; this.max = 1; this.temDisco = false; this.passe = 0;
    this.estilo = disco; this.giro = giro;
    raiz.classList.add('vitrola');
    raiz.innerHTML = `<div class="v-palco"><i class="v-chao"></i>${camadas(8, 'v-lado', -7, -0.4)}<i class="v-tampo"></i>
      <span class="v-nome"><i class="v-luz"></i>Waveviwer</span>
      ${camadas(6, 'v-prato', 0.5, Z.prato)}<i class="v-feltro"></i><i class="v-sombra"></i>
      ${'<div class="v-disco"><i class="v-fio"></i><canvas class="v-face"></canvas><i class="v-brilho"></i></div>'.repeat(2)}
      ${camadas(6, 'v-pino', Z.disco, Z.disco + 1.5)}
      ${camadas(7, 'v-torre', 0.4, Z.pivo - 1.4)}<i class="v-topo"></i>
      <i class="v-apoio"></i>
      <div class="v-braco v-somb"><b class="v-tubo"></b><b class="v-cabeca"></b></div>
      <div class="v-braco v-real"><b class="v-peso"></b><b class="v-tubo"></b><b class="v-cabeca"></b><b class="v-capsula"></b><button type="button" class="v-pega" aria-label="Braço do toca-discos"></button></div></div>
      <canvas class="v-gl" aria-hidden="true"></canvas><div class="v-palco v-alto"><div class="v-capa"><img alt="" draggable="false"></div></div>`;
    const q = (s) => raiz.querySelector(s);
    Object.assign(this, { palco: q('.v-palco'), alto3d: q('.v-alto'),  sombra: q('.v-sombra'), capa: q('.v-capa'), img: q('.v-capa img'), real: q('.v-real'), somb: q('.v-somb'), pega: q('.v-pega') });
    // dois discos: o que esta no prato e o que esta saindo na troca rapida (eles se revezam)
    const [d1, d2] = [...raiz.querySelectorAll('.v-disco')].map((e) => ({ el: e, face: e.querySelector('.v-face'), brilho: e.querySelector('.v-brilho'), dx: new Mola(0) }));
    this.novo = d1; this.velho = d2; d2.el.style.visibility = 'hidden';
    this.braco3d = Braco.cria(q('.v-gl'), braco); raiz.classList.toggle('com-gl', !!this.braco3d); if (this.braco3d) this.braco3d.aoVoltar = () => this.acorda();
    this.incl = new Mola(visao === 'topo' ? 0 : INCL); this.braco = new Mola(DESCANSO); this.alto = new Mola(0); this.vel = new Mola(0);
    this.visao = visao; this.assenta();
    this.ro = new ResizeObserver(() => this.medir()); this.ro.observe(raiz);
    this.agarrar();
    document.addEventListener('visibilitychange', this.aoVer = () => { if (document.hidden) this.terminaJa(); else { this.redesenhar(); this.acorda(); } });
    this.medir();
  }

  medir() {
    const w = this.raiz.clientWidth, h = this.raiz.clientHeight; if (!w || !h) return;
    // cabe inteiro nas duas visoes; a deitada cresce na borda da frente por causa da perspectiva
    this.u = Math.min(w / 100 * 0.93, h / 100 * 0.93); this.uD = Math.min(w / 100 * 0.885, h / 100 * 1.12);
    this.w = w; this.h = h;
    this.raiz.style.setProperty('--u', this.u + 'px'); this.raiz.style.perspective = this.u * PERSP + 'px'; if (this.braco3d) this.braco3d.tamanho(w, h, devicePixelRatio || 1); this.recolorir();
    if (this.imagem && Math.abs((this.px || 0) - this.pxFace()) > 60) this.pintar();
    this.acorda();
  }
  pxFace() { return Math.min(1100, Math.round(RD * 2 * this.u * Math.min(3, devicePixelRatio || 1))); }

  /* ---------- o que a tela pede ---------- */
  verDe(visao) { this.visao = visao; this.incl.alvo = visao === 'topo' ? 0 : INCL; this.incl.w = 2 * Math.PI / 0.55; if (reduz()) this.incl.x = this.incl.alvo; this.acorda(); }
  usarDisco(estilo) { this.estilo = estilo; this.pintar(); this.acorda(); }
  usarBraco(tipo) { if (this.braco3d && this.braco3d.tipo !== tipo) { this.braco3d.usar(tipo); this.acorda(); } }
  redesenhar() { if (this.braco3d) this.braco3d.ultimo = ''; }      // voltou para a tela: o navegador pode ter jogado o desenho fora
  recolorir() { if (!this.braco3d) return; const e = getComputedStyle(this.raiz), v = (n, r) => e.getPropertyValue(n).trim() || r; this.braco3d.cores(v('--corpo', '#777777'), v('--corpo2', '#444444'), v('--ponta', '#f4f1ea')); this.acorda(); }      // o metal reflete a cor do album
  usarGiro(g) { this.giro = g; if (this.rodando) this.vel.alvo = this.rpm(); this.acorda(); }
  rpm() { return reduz() ? 0 : this.giro === 'real' ? 200 : 64; }     // graus por segundo; 33 1/3 rpm = 200

  /* poe um disco: se ja houver outro no prato, ele volta para a capa dele primeiro, pelo mesmo caminho */
  async por({ imagem, marcas = [], f = 0, desde = 0, lado = '' }) {      // desde: a tela ja trouxe a capa voando ate o lugar dela
    const passe = ++this.passe; this.f = f; this.chegando = true; if (this.virando) this.assenta();
    if (this.temDisco && this.t > 0) {
      this.erguer(); this.braco.alvo = DESCANSO; this.braco.w = 2 * Math.PI / 0.45; this.rodar(false); this.para(0, 2.1);
      await this.ate(() => this.t <= 0 || passe !== this.passe);
      if (passe !== this.passe) return false;
    }
    Object.assign(this, { imagem, marcas, lado }); this.img.src = imagem.src; this.temDisco = true; this.pintar();
    if (reduz()) { this.t = FIM; this.raiz.classList.remove('v-surge'); void this.raiz.offsetWidth; this.raiz.classList.add('v-surge'); this.acorda(); if (this.fn.aoPousar) this.fn.aoPousar(); return this.agulha(f, passe); }
    this.t = desde; this.para(FIM, 1);
    await this.ate(() => this.t >= FIM - 0.42 || passe !== this.passe); if (passe !== this.passe) return false;
    this.erguer();                                                       // o braco ja levanta enquanto o disco desce
    await this.ate(() => this.t >= FIM - 0.04 || passe !== this.passe); if (passe !== this.passe) return false;
    if (this.fn.aoPousar) this.fn.aoPousar();
    return this.agulha(f, passe);
  }
  /* musica de outro album logo em seguida: um disco sai por um lado enquanto o outro entra pelo outro (dir 1 = proxima, -1 = anterior).
     Sao molas: apertar de novo no meio continua de onde os discos estao. */
  async trocaRapida({ imagem, marcas = [], f = 0, dir = 1, encosta = true, lado = '' }) {
    if (!this.temDisco || this.t < FIM - 0.04 || reduz()) { if (encosta) return this.por({ imagem, marcas, f, lado }); this.direto({ imagem, marcas, f, lado }); return true; }
    if (this.virando) this.assenta();
    const passe = ++this.passe; this.chegando = encosta; this.f = f; this.erguer();
    [this.novo, this.velho] = [this.velho, this.novo]; const sai = this.velho.dx, entra = this.novo.dx;
    sai.alvo = -dir * 128; sai.w = 2 * Math.PI / 0.62; entra.x = dir * 128; entra.v = sai.v; entra.alvo = 0; entra.w = 2 * Math.PI / 0.62;
    Object.assign(this, { imagem, marcas, lado }); this.img.src = imagem.src; this.pintar(); this.rodar(encosta);
    this.braco.alvo = angulo(f); this.braco.w = 2 * Math.PI / 0.5; this.acorda();
    await this.ate(() => passe !== this.passe || Math.abs(entra.x) < 1.5); if (passe !== this.passe) return false;
    if (this.fn.aoPousar) this.fn.aoPousar();
    return encosta ? this.agulha(f, passe) : true;
  }
  /* vira o disco: o braco vai para o descanso, o disco sobe, da meia volta no ar e desce com o outro lado para cima. "tv" vai de 0 a 1;
     no meio (disco de perfil) troca a face que aparece. Pedir de novo no ar continua de onde ele esta. */
  async virar({ imagem, marcas = [], f = 0, dir = 1, encosta = true, lado = '' }) {
    if (!this.temDisco || this.t < FIM - 0.04 || reduz()) return this.trocaRapida({ imagem, marcas, f, dir, encosta, lado });
    const passe = ++this.passe; this.chegando = encosta; this.f = f; this.erguer(); this.rodar(false); this.braco.alvo = DESCANSO; this.braco.w = 2 * Math.PI / 0.5; this.pressa = 1;
    if (!this.virando || this.tv >= 0.5) {
      [this.novo, this.velho] = [this.velho, this.novo]; for (const d of [this.novo, this.velho]) { d.dx.x = d.dx.alvo = 0; d.dx.v = 0; }
      if (this.virando) { this.tv = 1 - this.tv; this.dirV = -this.dirV; } else { this.tv = 0; this.dirV = dir; }
    }
    Object.assign(this, { imagem, marcas, lado }); this.img.src = imagem.src; this.pintar(); this.acorda();
    await this.ate(() => passe !== this.passe || !this.virando); if (passe !== this.passe) return false;
    if (this.fn.aoPousar) this.fn.aoPousar();
    return encosta ? this.agulha(this.f, passe) : true;
  }
  get virando() { return this.tv < 1; }
  /* leva a agulha ate a posicao f do disco (0 = borda, 1 = fim) e encosta */
  async agulha(f = this.f, passe = ++this.passe) {
    this.chegando = true; this.f = f;
    if (!reduz()) { await this.ate(() => passe !== this.passe || this.t >= FIM - 0.04 && !this.virando); if (passe !== this.passe) return false; }     // o disco ainda esta descendo ou virando
    this.rodar(true); this.erguer();
    this.braco.alvo = angulo(f); this.braco.w = 2 * Math.PI / 0.5; this.braco.z = 1; if (reduz()) this.braco.x = this.braco.alvo; this.acorda();
    await this.ate(() => passe !== this.passe || (this.alto.x > 0.6 || reduz()) && Math.abs(this.braco.x - this.braco.alvo) < 0.5); if (passe !== this.passe) return false;
    this.alto.alvo = 0; this.alto.w = 2 * Math.PI / 0.24; if (reduz()) this.alto.x = 0; this.acorda();
    await this.ate(() => passe !== this.passe || this.alto.x < 0.05); if (passe !== this.passe) return false;
    this.chegando = false; this.tocando = true; if (this.fn.aoTocar) this.fn.aoTocar();
    return true;
  }
  agulhaNoAr(f) { if (this.virando) { this.f = f; return; } this.passe++; this.chegando = false; this.f = f; this.erguer(); this.rodar(false); this.braco.alvo = angulo(f); this.braco.w = 2 * Math.PI / 0.5; if (reduz()) this.braco.x = this.braco.alvo; this.acorda(); }
  pausar() { this.passe++; this.chegando = this.tocando = false; this.erguer(); this.rodar(false); }     // agulha no ar, prato parando
  async guardar() {                                                    // acabou: braco volta, disco volta para a capa
    const passe = ++this.passe; this.chegando = this.tocando = false; this.erguer(); this.rodar(false); this.braco.alvo = DESCANSO; this.braco.w = 2 * Math.PI / 0.6; this.acorda();
    await this.ate(() => passe !== this.passe || Math.abs(this.braco.x - DESCANSO) < 2); if (passe !== this.passe) return false;
    this.alto.alvo = 0; if (!this.temDisco) return true;
    if (reduz()) { this.t = 0; this.temDisco = false; this.acorda(); return true; }
    this.para(0, 1.3); await this.ate(() => passe !== this.passe || this.t <= 0); if (passe !== this.passe) return false;
    this.temDisco = false; return true;
  }
  descansar() { this.passe++; this.chegando = false; this.erguer(); this.rodar(false); this.braco.alvo = DESCANSO; this.braco.w = 2 * Math.PI / 0.7; if (reduz()) this.braco.x = DESCANSO; this.acorda(); }
  esvaziar() { this.passe++; this.chegando = this.tocando = false; this.temDisco = false; this.t = 0; this.ritmo = this.alvoRitmo = 0; this.vel.x = 0; this.assenta(); this.rodar(false); this.braco.x = this.braco.alvo = DESCANSO; this.braco.v = 0; this.alto.x = this.alto.alvo = 0; this.esperas = []; this.desenha(); }
  assenta() { for (const d of [this.novo, this.velho]) { d.dx.x = d.dx.alvo = 0; d.dx.v = 0; } this.velho.dx.x = this.velho.dx.alvo = 999; this.tv = 1; }
  dormir(sim) { this.dormindo = sim; if (sim) { cancelAnimationFrame(this.raf); this.raf = 0; } else { this.redesenhar(); this.acorda(); } }      // tela fechada: nao gasta bateria
  lugarDaCapa() { const t = this.t, d = this.temDisco; this.t = 0.45; this.temDisco = true; this.desenha(); const r = this.capa.getBoundingClientRect(); this.t = t; this.temDisco = d; this.desenha(); return r; }
  apressar() { this.pressa = 3; if (this.alvoRitmo) this.alvoRitmo = Math.sign(this.alvoRitmo) * 5; }      // toque na tela durante a troca: vai mais rapido
  get trocando() { return this.t > 0 && this.t < FIM - 0.04 || (this.alvoRitmo > 0 && this.t < FIM - 0.04); }
  seguir(f) { if (this.naMao || !this.tocando) return; this.f = f; this.braco.alvo = angulo(f); this.braco.w = 2 * Math.PI / 0.5; if (reduz()) this.braco.x = this.braco.alvo; }
  limite(f, min = 0) { this.max = f; this.min = min; }                   // entre onde o braco pode andar (modo Ouvir album; lista de favoritas)
  direto({ imagem, marcas = [], f = 0, tocando = false, lado = '' }) {            // sem animacao: abre a tela com o disco ja no prato
    this.passe++; this.chegando = false; Object.assign(this, { imagem, marcas, lado }); this.img.src = imagem.src; this.temDisco = true; this.t = FIM; this.ritmo = this.alvoRitmo = 0; this.f = f; this.assenta();
    this.braco.x = this.braco.alvo = angulo(f); this.braco.v = 0; this.alto.x = this.alto.alvo = tocando ? 0 : 1; this.tocando = tocando; this.rodar(tocando); if (tocando) this.vel.x = this.rpm(); this.pintar(); this.acorda();
  }
  destruir() { this.passe++; if (this.braco3d) this.braco3d.destruir(); this.ro.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0; document.removeEventListener('visibilitychange', this.aoVer); }

  /* ---------- por dentro ---------- */
  erguer() { this.tocando = false; this.alto.alvo = 1; this.alto.w = 2 * Math.PI / 0.28; if (reduz()) this.alto.x = 1; this.acorda(); }
  rodar(sim) { this.rodando = sim; this.vel.alvo = sim ? this.rpm() : 0; this.vel.w = 2 * Math.PI / (sim ? 1.1 : 1.5); this.raiz.classList.toggle('v-ligada', sim); this.acorda(); }
  para(alvo, ritmo) { this.alvoT = alvo; this.alvoRitmo = alvo > this.t ? ritmo : -ritmo; this.acorda(); }
  ate(cond) { return new Promise((r) => { (this.esperas ||= []).push([cond, r]); this.acorda(); }); }
  acorda() { if (!this.raf && !this.dormindo) { this.antes = 0; this.raf = requestAnimationFrame((t) => this.quadro(t)); } }
  quadro(agora) {
    const dt = this.antes ? Math.min(0.05, (agora - this.antes) / 1000) : 1 / 60; this.antes = agora;
    if (this.braco3d && !this.braco3d.leve && Math.abs(this.braco.v) > 6) { this.lentos = Math.max(0, (this.lentos || 0) + (dt > 0.034 ? 1 : -0.5)); if (this.lentos > 14) this.braco3d.aliviar(); }
    const mexeu = this.avanca(dt); this.desenha();
    if (mexeu && !document.hidden && this.raiz.isConnected) this.raf = requestAnimationFrame((t) => this.quadro(t)); else { this.raf = 0; if (document.hidden) this.terminaJa(); }
  }
  /* tela apagada: o relogio de quadros para. Termina a troca de uma vez, para a musica nao ficar esperando a agulha. */
  async terminaJa() { for (let n = 0; n < 6000 && document.hidden && (this.chegando || (this.esperas || []).length); n++) { this.avanca(1 / 60); await null; } }
  avanca(dt) {
    if (this.alvoRitmo) {                                              // o ritmo tambem muda aos poucos: virar no meio nao da tranco
      this.ritmo += (this.alvoRitmo - this.ritmo) * (1 - Math.exp(-dt * 14)); this.t += this.ritmo * dt;
      if (this.alvoRitmo > 0 ? this.t >= this.alvoT : this.t <= this.alvoT) { this.t = this.alvoT; this.ritmo = this.alvoRitmo = 0; }
    }
    if (this.virando && this.braco.x < angulo(0) - 5) { this.tv = Math.min(1, this.tv + dt / 1.2 * (this.pressa || 1)); if (this.tv >= 1) this.assenta(); }      // so com o braco fora do caminho
    const parado = [this.incl, this.braco, this.alto, this.vel, this.novo.dx, this.velho.dx].map((m) => m.anda(dt)).every(Boolean);
    this.voltas = (this.voltas + this.vel.x * dt) % 360;
    if (this.esperas) { const fica = [], solta = []; for (const e of this.esperas) (e[0]() ? solta : fica).push(e); this.esperas = fica; solta.forEach((e) => e[1]()); }
    return !parado || !!this.alvoRitmo || this.virando || this.vel.x > 0.01 || (this.esperas || []).length > 0;
  }
  desenha() {
    const u = this.u, t = this.t, T = this.incl.x, k = T / INCL, p = (v) => (v * u).toFixed(2) + 'px';
    const esc = mistura(1, this.uD / this.u, k); this.esc = esc; this.oy = mistura(0, 7, k) * u;
    this.palco.style.transform = this.alto3d.style.transform = `translate(-50%,-50%) translateY(${this.oy.toFixed(2)}px) scale3d(${esc.toFixed(4)},${esc.toFixed(4)},${esc.toFixed(4)}) rotateX(${T.toFixed(3)}deg)`;
    // ---- capa e disco
    const chega = trecho(t, 0, 0.45), sai = trecho(t, 0.35, 1.05), some = trecho(t, 0.95, 1.42), vai = trecho(t, 1.0, 1.8), desce = trecho(t, 1.7, FIM);
    const visivel = this.temDisco && (t > 0 || this.alvoRitmo > 0), { el: disco, face, brilho } = this.novo, dx = this.novo.dx.x;
    disco.style.visibility = this.sombra.style.visibility = visivel ? 'visible' : 'hidden';
    const fora = this.velho.dx.x, saindo = visivel && Math.abs(fora) < 127; this.velho.el.style.visibility = saindo ? 'visible' : 'hidden';
    const levanta = (d) => Z.disco + lim(Math.abs(d) / 10) * 3.4;                    // na troca rapida o disco sobe um pouco para passar por cima da borda
    if (saindo) {
      this.velho.el.style.transform = `translate3d(${p(C[0] - RD + fora)},${p(C[1] - RD)},${p(levanta(fora))})`; this.velho.el.style.opacity = (1 - trecho(Math.abs(fora), 64, 122)).toFixed(3);
      this.velho.face.style.transform = `rotate(${this.voltas.toFixed(2)}deg)`; this.velho.brilho.style.transform = `rotate(${mistura(-24, 8, k)}deg)`;
    }
    // virando no ar: os dois lados sao os dois discos, um de costas para o outro
    const pv = this.virando ? trecho(this.tv, 0, 1) : 1, noAr = this.virando ? Math.sin(Math.PI * pv) * (RD + 5) : 0, volta = this.virando ? this.dirV * 180 * (pv < 0.5 ? pv : pv - 1) : 0;
    if (this.virando) {
      const { el: e, face: fv, brilho: b } = this.velho; if (noAr > 0.01 && e.parentNode !== this.alto3d) this.alto3d.append(e); e.style.visibility = visivel && pv < 0.5 ? 'visible' : 'hidden'; if (pv >= 0.5) disco.style.visibility = visivel ? 'visible' : 'hidden'; else disco.style.visibility = 'hidden';
      e.style.transform = `translate3d(${p(C[0] - RD)},${p(C[1] - RD)},${p(Z.disco + noAr)}) rotateY(${volta.toFixed(3)}deg)`; e.style.opacity = 1; fv.style.transform = `rotate(${this.voltas.toFixed(2)}deg)`; b.style.transform = `rotate(${(mistura(-24, 8, k) + volta).toFixed(2)}deg)`;
    } else if (this.velho.el.parentNode !== this.palco) this.palco.insertBefore(this.velho.el, this.novo.el.parentNode === this.palco ? this.novo.el : null);
    const camada = visivel && (vai < 1 || noAr > 0.01) ? this.alto3d : this.palco; if (disco.parentNode !== camada) camada.append(disco);      // voando passa por cima do braco; no prato fica por baixo
    if (visivel) {
      const bx = 50, by = mistura(52, 78, k), bz = 42, longe = (1 - chega) * 74;      // onde a capa fica, de frente para quem olha
      const x = mistura(bx, C[0], vai) + dx, y = mistura(by, C[1], vai), z = mistura(mistura(bz, 24, vai), levanta(dx), desce) + noAr, rx = -T * (1 - vai);
      const puxa = sai * 25 * (1 - vai);
      disco.style.transform = `translate3d(${p(x - RD)},${p(y - RD)},${p(z)}) rotateX(${rx.toFixed(3)}deg) translateY(${p(longe - puxa)}) rotateY(${volta.toFixed(3)}deg)`;
      disco.style.opacity = t < 0.45 ? 0 : (1 - trecho(Math.abs(dx), 64, 122)).toFixed(3);           // antes disso a capa ainda esta aparecendo
      face.style.transform = `rotate(${this.voltas.toFixed(2)}deg)`;
      brilho.style.transform = `rotate(${mistura(-24, 8, k) + (1 - vai) * 40 + volta}deg)`;
      const alto = (z - Z.disco) / 24;
      this.sombra.style.transform = `translate3d(${p(C[0] - 46 + alto * 5)},${p(C[1] - 46 + alto * 9)},${p(Z.prato + 0.25)}) scale(${((0.84 + alto * 0.12) * Math.max(0.12, Math.abs(Math.cos(volta * GRAU)))).toFixed(3)},${(0.84 + alto * 0.12).toFixed(3)})`;
      this.sombra.style.opacity = (vai * mistura(0.75, 0.3, lim(alto)) * (1 - lim(Math.abs(dx) / 40))).toFixed(3);
      const mostra = some < 1; this.capa.style.visibility = mostra ? 'visible' : 'hidden';
      if (mostra) {
        this.capa.style.transform = `translate3d(${p(bx - 38)},${p(by - 38)},${p(bz)}) rotateX(${(-T).toFixed(3)}deg) translate3d(0,${p(longe + sai * 20 + some * 60)},${p(0.8)}) scale(${(1 - some * 0.06).toFixed(4)})`;
        this.capa.style.opacity = (chega * (1 - some)).toFixed(3);
      }
    } else this.capa.style.visibility = 'hidden';
    // ---- braco: a ponta sobe e desce; o desenho 3D fica em braco.js e aqui so se move o ponto de pegar (e o braco simples, sem WebGL)
    const a = this.braco.x, h = this.alto.x, noDisco = lim((a - 8) / 6), assentado = visivel && desce > 0.98 && Math.abs(dx) < 20 && noAr < 0.5, inc = mistura(-1.5, -1.96, noDisco) + h * 4.2;
    this.real.style.transform = `translate3d(${p(P[0] - 5)},${p(P[1])},${p(Z.pivo)}) rotateZ(${a.toFixed(3)}deg) rotateX(${inc.toFixed(3)}deg)`;
    if (this.braco3d) this.braco3d.desenha({ T, s: u * esc, oy: this.oy, d: u * PERSP, a, inc, disco: assentado, C, RD, RP, Zd: Z.disco + 0.05, Zp: Z.prato, r0: DESCANSO * GRAU });
    else { this.somb.style.transform = `translate3d(${p(P[0] - 5 + 1.4 + h * 1.5)},${p(P[1] + 1.6 + h * 2)},${p(noDisco > 0.5 && assentado ? Z.disco + 0.15 : Z.prato + 0.15)}) rotateZ(${a.toFixed(3)}deg)`; this.somb.style.opacity = (0.34 - h * 0.14).toFixed(3); }
  }

  /* ---------- pegar o braco com o dedo ---------- */
  noTampo(cx, cy, z) {                                                 // ponto da tela -> ponto do tampo na altura z (desfaz a perspectiva)
    const r = this.raiz.getBoundingClientRect(), sx = cx - r.left - r.width / 2, sy = cy - r.top - r.height / 2, d = this.u * PERSP, T = this.incl.x * GRAU, s = Math.sin(T), c = Math.cos(T), zz = z * this.u * this.esc;
    const Y = (sy * (d - zz * c) + d * (zz * s - this.oy)) / (d * c + sy * s), X = sx * (d - Y * s - zz * c) / d;
    return [X / (this.u * this.esc) + 50, Y / (this.u * this.esc) + 50];
  }
  agarrar() {
    const b = this.pega;
    b.addEventListener('pointerdown', (e) => {
      if (this.t < FIM || !this.temDisco || this.virando) return;
      b.setPointerCapture(e.pointerId); this.queria = this.tocando || this.chegando; this.passe++; this.chegando = false; const ang = (q) => { const [x, y] = this.noTampo(q.clientX, q.clientY, 7); return Math.atan2(P[0] - x, y - P[1]) / GRAU; };
      const desvio = ang(e) - this.braco.x; this.naMao = true; this.erguer(); if (this.fn.aoPegar) this.fn.aoPegar(); let andou = false; const era = this.f;
      const mover = (q) => {
        let a = ang(q) - desvio; const teto = angulo(this.max), piso = this.min ? angulo(this.min) : 0; andou ||= Math.abs(a - this.braco.x) > 0.4;
        if (a > teto) a = teto + elastico(a - teto, 14); if (piso && a < piso && a > angulo(0) - 4) a = piso + elastico(a - piso, 5); if (a < DESCANSO) a = DESCANSO + elastico(a - DESCANSO, 10);
        this.braco.x = this.braco.alvo = a; this.braco.v = 0; this.acorda(); if (andou && this.fn.aoArrastar) this.fn.aoArrastar(a < angulo(0) - 4 ? null : lim(fracao(a), this.min || 0, this.max));
      };
      const largar = (cancelou) => {
        b.onpointermove = b.onpointerup = b.onpointercancel = null; this.naMao = false; const a = this.braco.x, fora = a < angulo(0) - 4;
        if (fora) { this.braco.alvo = DESCANSO; this.rodar(false); this.alto.alvo = 0; }
        if (this.fn.aoSoltar) this.fn.aoSoltar(cancelou === true || !andou ? era : fora ? null : lim(fracao(a), this.min || 0, this.max), !andou || cancelou === true); this.acorda();
      };
      b.onpointermove = mover; b.onpointerup = largar; b.onpointercancel = () => largar(true);
    });
  }

  /* ---------- a face do disco: uma imagem so, pintada uma vez, com um vao liso entre uma faixa e outra ---------- */
  pintar() {
    if (!this.imagem || !this.u) return; this.recolorir();
    pintarFace(this.novo.face, this.px = this.pxFace(), this);
    this.novo.brilho.classList.toggle('no-preto', this.estilo === 'preto');
  }
}
