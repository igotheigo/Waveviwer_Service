/* O foco da TV. Nada aqui mede a tela a cada tecla: cada fileira sabe a posicao dos seus itens por conta, entao a resposta e na hora
   mesmo num processador fraco. Uma tela e uma pilha de fileiras; o foco e "fileira r, item c".

   Fileira: itens lado a lado (botoes, prateleira de capas). Grade: capas em varias linhas. Lista: linhas de musica.
   Grade e Lista so criam os elementos perto do foco: uma biblioteca de mil albuns pesa igual a uma de vinte. */
export const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const cria = (cls, tag = 'div') => { const e = document.createElement(tag); e.className = cls; return e; };

/* ---------- itens lado a lado. item: { el, ok, lados?(dir) } */
export class Fileira {
  constructor(el, itens, { c = 0, largura = 0, mostra = 0 } = {}) { Object.assign(this, { el, itens, c, largura, mostra, ini: 0 }); this.trilho = el.querySelector('.trilho') || el; }
  get item() { return this.itens[this.c]; }
  get vazia() { return !this.itens.length; }
  foca(sim) { const i = this.item; if (!i) return; i.el.classList.toggle('foco', sim); if (sim) this.desliza(); }
  desliza() { if (!this.largura) return; const n = this.mostra; if (this.c < this.ini) this.ini = this.c; if (this.c > this.ini + n - 1) this.ini = this.c - n + 1; this.trilho.style.transform = `translate3d(${-this.ini * this.largura}rem,0,0)`; }
  tecla(dir) {
    const i = this.item; if (i && i.lados && (dir === 'esq' || dir === 'dir') && i.lados(dir)) return true; const d = dir === 'dir' ? 1 : dir === 'esq' ? -1 : 0, c = this.c + d;
    if (!d) return false; if (c < 0 || c >= this.itens.length) return dir === 'dir' ? 'fim' : false; this.foca(false); this.c = c; this.foca(true); return true;
  }
  ok() { const i = this.item; if (i && i.ok) i.ok(i); }
  faixa() { return [this.el.offsetTop, this.el.offsetTop + this.el.offsetHeight]; }
}

/* ---------- capas em varias linhas. desenha(dado) devolve o elemento */
export class Grade {
  constructor(el, dados, { colunas, altura, desenha, ok, c = 0 }) { Object.assign(this, { el, dados, colunas, altura, desenha, aoOk: ok, c: Math.max(0, Math.min(c, dados.length - 1)), linhas: new Map() }); el.style.height = Math.ceil(dados.length / colunas) * altura + 'rem'; this.janela(); }
  get vazia() { return !this.dados.length; }
  get linha() { return Math.floor(this.c / this.colunas); }
  janela(solta = false) {
    const de = Math.max(0, this.linha - 2), ate = Math.min(Math.ceil(this.dados.length / this.colunas) - 1, this.linha + 3); for (const [l, e] of this.linhas) if (l < de - 1 || l > ate + 1) { e.remove(); this.linhas.delete(l); }
    for (let l = de; l <= ate; l++) { if (this.linhas.has(l)) continue; const e = cria('fila'); e.style.transform = `translate3d(0,${l * this.altura}rem,0)`; e.append(...this.dados.slice(l * this.colunas, (l + 1) * this.colunas).map((d) => this.desenha(d))); this.el.append(e); this.linhas.set(l, e); }
    clearTimeout(this.t); const pinta = () => { for (const e of this.linhas.values()) for (const i of e.querySelectorAll('img[data-src]')) { i.src = i.dataset.src; i.removeAttribute('data-src'); } }; if (solta) this.t = setTimeout(pinta, 140); else pinta();      // correndo com a tecla presa, as capas so carregam quando para
  }
  no() { const e = this.linhas.get(this.linha); return e && e.children[this.c % this.colunas]; }
  foca(sim) { const e = this.no(); if (e) e.classList.toggle('foco', sim); }
  tecla(dir, presa) {
    const k = this.colunas, n = this.dados.length, col = this.c % k; let c = this.c; if (dir === 'dir') { if (col === k - 1 || c === n - 1) return 'fim'; c++; } else if (dir === 'esq') { if (!col) return false; c--; } else if (dir === 'cima') { if (c < k) return false; c -= k; } else { if (Math.floor((n - 1) / k) === this.linha) return false; c = Math.min(n - 1, c + k); }
    this.foca(false); this.c = c; this.janela(presa); this.foca(true); return true;
  }
  ok() { this.aoOk(this.dados[this.c], this.c); }
  faixa() { const t = this.el.offsetTop + this.linha * this.altura * rem(); return [t, t + this.altura * rem()]; }
}

/* ---------- vitrine: capas de lado em 45 graus, cada uma mostrando uma tira; a do foco aparece inteira, no meio.
   Por tecla so se mexem o trilho e uma capa: as da esquerda e as da direita do foco andam juntas com o trilho. So existem as capas a vista.
   desenha(dado) devolve a capa; aoMudar(dado, c) troca o nome embaixo */
export class Vitrine {
  constructor(el, dados, { lado = 14, passo = 2.2, largura = 60, desenha, ok, aoMudar, c = 0 }) {
    Object.assign(this, { el, dados, lado, passo, largura, desenha, aoOk: ok, aoMudar, nos: new Map(), c: Math.max(0, Math.min(c, dados.length - 1)) }); this.aberta = lado * 0.8236; this.trilho = cria('vtr-trilho'); el.append(this.trilho); this.janela(false, true);
  }
  get vazia() { return !this.dados.length; }
  /* nas pontas o foco encosta na borda, para nao sobrar vazio */
  inicio(c = this.c) { const m = (this.largura - this.aberta) / 2; return Math.max(Math.min(m, 3 + c * this.passo * 0.6), Math.min(this.largura - this.aberta - 3, this.largura - this.aberta - 3 - (this.dados.length - 1 - c) * this.passo * 0.6)); }
  janela(solta = false, ja = false) {
    const c = this.c, x = this.inicio(), de = Math.max(0, c - Math.ceil(x / this.passo) - 1), ate = Math.min(this.dados.length - 1, c + Math.ceil((this.largura - x - this.aberta) / this.passo) + 1); for (const [i, e] of this.nos) if (i < de - 4 || i > ate + 4) { e.remove(); this.nos.delete(i); }
    for (let i = de; i <= ate; i++) if (!this.nos.has(i)) { const e = cria('vtr'); e.style.zIndex = i + 1; e.append(this.desenha(this.dados[i])); this.vira(e, i, true); this.trilho.append(e); this.nos.set(i, e); }
    if (ja) { this.trilho.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { this.trilho.style.transition = ''; })); } for (const [i, e] of this.nos) this.vira(e, i, ja);
    this.trilho.style.transform = `translate3d(${(x - c * this.passo).toFixed(3)}rem,0,0)`; const e = this.nos.get(c); if (e) e.classList.add('aberto'); clearTimeout(this.tf); this.tf = setTimeout(() => { for (const [i, n] of this.nos) if (i !== this.c) n.classList.remove('aberto'); }, 300);      // a que fecha so e cortada depois de coberta
    if (this.aoMudar) this.aoMudar(this.dados[c], c); clearTimeout(this.t); const pinta = () => { for (const n of this.nos.values()) for (const i of n.querySelectorAll('img[data-src]')) { i.src = i.dataset.src; i.removeAttribute('data-src'); } }; if (solta) this.t = setTimeout(pinta, 140); else pinta();
  }
  vira(e, i, ja) { const v = i > this.c; if (e.depois === v) return; e.depois = v; e.style.transition = ja ? 'none' : ''; e.style.transform = `translate3d(${(i * this.passo + (v ? this.aberta - this.passo + 0.25 : 0)).toFixed(3)}rem,0,0)`; }
  no() { return this.nos.get(this.c); }
  foca(sim) { this.focada = sim; const e = this.no(); if (e) e.classList.toggle('foco', sim); }
  vai(c, solta, ja) { if (c === this.c) return; const f = this.focada, e = this.no(); if (e) e.classList.remove('foco'); this.c = c; this.janela(solta, ja); if (f) this.foca(true); }
  tecla(dir, presa) { const d = dir === 'dir' ? 1 : dir === 'esq' ? -1 : 0, c = this.c + d; if (!d) return false; if (c < 0) return false; if (c >= this.dados.length) return 'fim'; this.vai(c, presa); return true; }
  ok() { this.aoOk(this.dados[this.c], this.c); }
  faixa() { return [0, 1]; }                                        // cabe inteira na tela: nunca rola
}
/* barra de letras embaixo da vitrine: andar nela ja leva a vitrine junto; OK ou cima volta para as capas */
export class Letras extends Fileira {
  constructor(el, itens, aoAndar) { super(el, itens); this.aoAndar = aoAndar; }
  marca(l) { this.itens.forEach((i, k) => { const s = i.letra === l; i.el.classList.toggle('esta', s); if (s && !this.focada) this.c = k; }); }
  foca(sim) { this.focada = sim; super.foca(sim); }
  tecla(dir) { const x = super.tecla(dir); if (x === true) this.aoAndar(this.item); return x; }
  faixa() { return [0, 1]; }
}

/* ---------- linhas de musica. titulos: { indice: elemento } entra antes da linha. Direita abre as opcoes da linha */
export class Lista {
  constructor(el, dados, { altura = 3, alturaTitulo = 3.2, titulos = {}, desenha, ok, opcoes, c = 0 }) {
    let y = 0; const topo = dados.map((d, i) => { if (titulos[i]) y += alturaTitulo; const t = y; y += altura; return t; }); Object.assign(this, { el, dados, altura, alturaTitulo, titulos, desenha, aoOk: ok, opcoes, topo, nos: new Map(), c: Math.max(0, Math.min(c, dados.length - 1)) }); el.style.height = y + 'rem'; this.janela();
  }
  get vazia() { return !this.dados.length; }
  janela() {
    const de = Math.max(0, this.c - 14), ate = Math.min(this.dados.length - 1, this.c + 16); for (const [i, es] of this.nos) if (i < de - 6 || i > ate + 6) { es.forEach((e) => e.remove()); this.nos.delete(i); }
    for (let i = de; i <= ate; i++) { if (this.nos.has(i)) continue; const l = this.desenha(this.dados[i], i), es = [l]; l.style.transform = `translate3d(0,${this.topo[i]}rem,0)`; if (this.titulos[i]) { const t = this.titulos[i]; t.style.transform = `translate3d(0,${this.topo[i] - this.alturaTitulo}rem,0)`; es.push(t); } this.el.append(...es); this.nos.set(i, es); }
  }
  no(i = this.c) { return this.nos.get(i)?.[0]; }
  refaz(i) { const es = this.nos.get(i); if (!es) return; const n = this.desenha(this.dados[i], i); n.style.transform = es[0].style.transform; if (es[0].classList.contains('foco')) n.classList.add('foco'); es[0].replaceWith(n); es[0] = n; }
  foca(sim) { const e = this.no(); if (e) e.classList.toggle('foco', sim); }
  tecla(dir) {
    if (dir === 'dir') { if (this.opcoes) { this.opcoes(this.dados[this.c], this.c); return true; } return 'fim'; } const d = dir === 'baixo' ? 1 : dir === 'cima' ? -1 : 0, c = this.c + d; if (!d || c < 0 || c >= this.dados.length) return false; this.foca(false); this.c = c; this.janela(); this.foca(true); return true;
  }
  ok() { this.aoOk(this.dados[this.c], this.c); }
  faixa() { const r = rem(), t = this.el.offsetTop + this.topo[this.c] * r; return [t - (this.titulos[this.c] ? this.alturaTitulo * r : 0), t + this.altura * r]; }
}

/* ---------- uma tela: fileiras empilhadas num rolo que sobe e desce */
export class Tela {
  constructor(cls = '') { this.el = cria('tela ' + cls, 'section'); this.janelaEl = this.el; this.rolo = cria('rolo'); this.el.append(this.rolo); this.fs = []; this.r = 0; this.y = 0; }
  get f() { return this.fs[this.r]; }
  /* troca as fileiras mantendo o foco onde estava, se ainda existir */
  poe(fs, r = this.r) { const tinha = this.focada; this.fs = fs.filter((f) => !f.vazia); this.r = Math.max(0, Math.min(r, this.fs.length - 1)); if (tinha) this.foca(true); else this.rola(false); }
  foca(sim) { this.focada = sim; if (this.f) this.f.foca(sim); if (sim) this.rola(); }
  tecla(dir, presa) {
    if (!this.f) return false; const x = this.f.tecla(dir, presa); if (x) { if (x === true) this.rola(); return x; } if (dir === 'esq' || dir === 'dir') return false;
    const r = this.r + (dir === 'baixo' ? 1 : -1); if (r < 0 || r >= this.fs.length) return dir === 'baixo' ? 'fim' : false; this.f.foca(false); this.r = r; this.foca(true); return true;
  }
  ok() { if (this.f) this.f.ok(); }
  /* o que cabe na primeira altura fica com a pagina no topo; depois, o foco fica perto do meio, com o titulo da fileira a vista */
  rola(anda = true) {
    if (!this.f) return; const H = this.janelaEl.clientHeight, r = rem(), total = this.rolo.scrollHeight, [a, b] = this.f.faixa(); let y = 0; if (b > H - 2.2 * r) y = Math.max(0, Math.min(total - H, (a + b) / 2 - H * 0.5)); if (a - y < 1.2 * r) y = Math.max(0, a - 1.2 * r);
    y = Math.round(y); if (y === this.y) return; this.y = y; this.rolo.style.transition = anda ? '' : 'none'; this.rolo.style.transform = `translate3d(0,${-y}px,0)`; if (this.aoRolar) this.aoRolar(y);
  }
  topo() { if (this.f) this.f.foca(false); this.focada = false; this.r = 0; this.y = 0; this.rolo.style.transition = ''; this.rolo.style.transform = 'translate3d(0,0,0)'; if (this.aoRolar) this.aoRolar(0); }
}
