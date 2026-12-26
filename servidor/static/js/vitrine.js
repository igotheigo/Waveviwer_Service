/* A vitrine da aba Albuns: capas em 45 graus, uma por cima da outra, mostrando um pedaco de cada; a do foco aparece inteira.
   Tela em pe: capas viradas para tras, rola para cima e para baixo, letras na direita.
   Tela deitada: capas de lado, rola para os lados, letras embaixo.

   A rolagem e a do proprio aparelho (embalo natural, da para parar com o dedo): um espaco vazio do tamanho da pilha rola, e o palco fica parado
   por cima dele. A posicao p = rolagem / passo diz tudo: album i fica em i - p. So existem na pagina as capas que aparecem. */
import { $, el, esc, reduz, selo, srcCapa } from './nucleo.js';

const PROJ = Math.SQRT1_2 / (1 - Math.SQRT1_2 / 5);      // quanto uma capa de lado 1 ocupa, inclinada 45 graus e vista a 5 lados de distancia
const lim = (v, a, b) => Math.min(b, Math.max(a, v)), ALFABETO = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
export const letraDe = (s) => { const c = (s || '').trim()[0]; return c && /[a-z]/i.test(c) ? c.toUpperCase() : '#'; };

export class Vitrine {
  /* rolo: quem rola com a tela em pe (a propria tela). letra(a) e sub(a) mudam com a ordem escolhida; letra null = sem barra de letras */
  constructor(raiz, rolo) {
    Object.assign(this, { raiz, rolo, l: [], nos: new Map(), i: 0, p: 0, letra: null, sub: null, assin: '', dedo: false });
    raiz.innerHTML = '<div class="vt-espaco"><div class="vt-palco"><div class="vt-nome" aria-live="polite"><b></b><p><small></small></p></div></div></div><div class="vt-letras" role="slider" aria-label="Ir para a letra" tabindex="0"></div><div class="vt-bolha" aria-hidden="true"></div>';
    this.espaco = $('.vt-espaco', raiz); this.palco = $('.vt-palco', raiz); this.nome = $('.vt-nome', raiz); this.letras = $('.vt-letras', raiz); this.bolha = $('.vt-bolha', raiz);
    const rolou = () => { if (raiz.hidden || !raiz.offsetWidth) return; if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.desenha(); }); this.assenta(); };
    rolo.addEventListener('scroll', () => { if (!this.lado) rolou(); }, { passive: true }); raiz.addEventListener('scroll', () => { if (this.lado) rolou(); }, { passive: true });
    const poe = () => { this.dedo = true; clearTimeout(this.t); }, tira = () => { this.dedo = false; this.assenta(); };
    this.inicio = 0; raiz.addEventListener('touchstart', poe, { passive: true }); raiz.addEventListener('touchend', tira, { passive: true }); raiz.addEventListener('touchcancel', tira, { passive: true });
    raiz.addEventListener('wheel', (e) => { if (this.lado && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); raiz.scrollLeft += e.deltaMode ? e.deltaY * 30 : e.deltaY; } }, { passive: false });
    this.palco.addEventListener('click', (e) => { const a = e.target.closest('.vt-al'); if (!a || e.ctrlKey || e.metaKey) return; if (+a.dataset.i !== this.i) { e.preventDefault(); this.vai(+a.dataset.i); } });      // tocar num pedaco traz o album; tocar de novo abre
    this.palco.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 8, PageUp: -8, Home: -1e9, End: 1e9 }[e.key]; if (!d) return; e.preventDefault(); this.vai(this.i + d); });
    this.montarLetras(); new ResizeObserver(() => { if (raiz.hidden || !raiz.offsetWidth) { this.medida = ''; return; } const k = innerWidth + 'x' + innerHeight + 'x' + raiz.offsetWidth + 'x' + raiz.offsetHeight; if (k !== this.medida) { this.medida = k; this.medir(); } }).observe(raiz); addEventListener('resize', () => { if (!raiz.hidden && raiz.offsetWidth) this.medir(); });
  }

  por(l, { letra, sub, chave }) {
    const mudou = this.assin !== (chave + l.map((a) => a.id + (a.capa || '')).join()), outra = this.chave !== chave; this.sub = sub; this.letra = letra;
    if (!mudou) { this.legenda(true); return; } const id = !outra && this.l[this.i] ? this.l[this.i].id : 0;
    this.assin = chave + l.map((a) => a.id + (a.capa || '')).join(); this.chave = chave; this.l = l; for (const n of this.nos.values()) n.remove(); this.nos.clear();
    this.i = Math.max(0, l.findIndex((a) => a.id === id)); this.p = this.i; this.dizia = -1; this.fazLetras(); this.medir();
  }

  /* ---------- medidas */
  medir() {
    const r = this.raiz, lado = innerWidth > innerHeight; if (!r.offsetWidth) return; if (lado !== this.lado) { this.lado = lado; r.classList.toggle('de-lado', lado); this.rolo.classList.toggle('vitrine-deitada', lado); this.letras.setAttribute('aria-orientation', lado ? 'horizontal' : 'vertical'); }
    const W = r.clientWidth, H = lado ? r.clientHeight : this.rolo.clientHeight, raizCss = getComputedStyle(document.documentElement), rem = parseFloat(raizCss.fontSize), pe = parseFloat(getComputedStyle(this.letras).getPropertyValue('--pe')) * rem || 90;
    Object.assign(this, { W, H, rem, pe, inicio: r.offsetTop, comLetras: !!this.letra && this.l.length > 1 });
    const letras = this.comLetras ? 2.1 * rem : 0; this.cab = lado ? 0 : this.procura();
    if (lado) { this.T = Math.max(90, Math.min((H - letras - 3.7 * rem) / 1.165 - 6, W * 0.5, 420)); this.passo = Math.max(30, this.T * 0.135); this.abre = this.T * PROJ - this.passo + 4; this.meio = (W - this.T * PROJ) / 2; this.fim = this.meio; }
    else { this.T = Math.max(120, Math.min((W - letras - 1.6 * rem) / 1.165, (H - pe - this.cab) * 0.42, 420)); this.passo = this.T * 0.18; this.abre = this.T * PROJ + 3.9 * rem - this.passo; const util = H - pe - this.cab; this.meio = this.cab + Math.max(0, (util - this.T * PROJ - 3.9 * rem) * 0.42); this.fim = H - pe - 1 * rem - this.T * PROJ - 3.4 * rem; }
    r.style.setProperty('--t', this.T.toFixed(1) + 'px'); const n = Math.max(0, this.l.length - 1) * this.passo; this.espaco.style.cssText = lado ? `width:${W + n}px;height:100%` : `height:${H + n}px`; this.palco.style.cssText = lado ? `width:${W}px;height:100%` : `height:${H}px`;
    r.classList.toggle('sem-letras', !this.comLetras); this.apertaLetras(); this.rola(this.i, false); this.desenha();
  }
  procura() { const e = $('.procura', this.rolo); return e && getComputedStyle(e).position === 'sticky' ? e.offsetHeight + 1.2 * this.rem : 0.6 * this.rem; }      // a busca fica presa no topo: o palco comeca embaixo dela
  get rolagem() { return this.lado ? this.raiz.scrollLeft : this.rolo.scrollTop - this.inicio; }
  rola(i, macio) { const v = i * this.passo, op = { behavior: macio && !reduz() ? 'smooth' : 'instant' }; if (this.lado) this.raiz.scrollTo({ left: v, ...op }); else if (i || this.rolo.scrollTop > this.inicio) this.rolo.scrollTo({ top: this.inicio + v, ...op }); }
  vai(i, macio = true) { this.rola(lim(i, 0, this.l.length - 1), macio); }
  /* parou no meio de dois albuns: termina no mais perto, sem lutar com o dedo */
  assenta() { clearTimeout(this.t); if (this.dedo || this.arrasta) return; this.t = setTimeout(() => { if (this.dedo || this.arrasta || this.raiz.hidden) return; if (this.raiz.offsetTop !== this.inicio) { this.medir(); return; } const p = this.rolagem / this.passo, i = Math.round(p); if (p > 0 && p < this.l.length - 1 && Math.abs(p - i) * this.passo > 1) this.rola(i, true); this.nitida(); }, 130); }

  /* ---------- desenho: cada capa vai para a posicao que a rolagem pede, no mesmo quadro */
  lugar(k, base) { return base + k * this.passo + lim(k, 0, 1) * this.abre; }
  desenha() {
    const n = this.l.length; if (!n || !this.T) return; const s = this.rolagem, bruto = s / this.passo, p = this.p = lim(bruto, 0, n - 1), i = Math.round(p), lado = this.lado, topo = lado ? 1.2 * this.rem : Math.max(0, this.cab + Math.min(0, s)) + 0.4 * this.rem;      // com o cabecalho a vista, a primeira capa encosta nele
    // nas pontas o foco anda ate a borda, para nao sobrar um buraco antes do primeiro nem depois do ultimo
    let base = Math.min(this.meio, topo + p * this.passo * 0.6); if (!lado) base = Math.max(base, Math.min(this.fim, this.fim - (n - 1 - p) * this.passo * 0.6)); this.base = base;
    const ate = lado ? this.W : this.H, de = Math.max(0, Math.ceil(p - (base + 30) / this.passo - 1)), fim = Math.min(n - 1, Math.floor(p + (ate - base - this.abre) / this.passo + 1)), corre = Math.abs(p - (this.pa ?? p)) > 2.5; this.pa = p;
    for (const [k, e] of this.nos) if (k < de - 3 || k > fim + 3) { e.remove(); this.nos.delete(k); }
    for (let k = de; k <= fim; k++) {
      let e = this.nos.get(k); if (!e) { e = this.capa(k, corre); this.nos.set(k, e); this.palco.append(e); } const v = this.lugar(k - p, base), folga = this.lugar(k + 1 - p, base) - v + 9, corta = k === n - 1 || folga > this.T * PROJ + 8 ? 'none' : lado ? `inset(-20% calc(100% - ${folga.toFixed(1)}px) -20% -20%)` : `inset(-20% -20% calc(100% - ${folga.toFixed(1)}px) -20%)`;
      e.style.transform = lado ? `translate3d(${v.toFixed(1)}px,0,0)` : `translate3d(0,${v.toFixed(1)}px,0)`; if (e.corta !== corta) e.style.clipPath = e.corta = corta;
    }
    if (i !== this.i || this.dizia !== i) { const a = this.nos.get(this.i); if (a) { a.classList.remove('foco'); a.tabIndex = -1; } const tinha = a && a === document.activeElement; this.i = i; const b = this.nos.get(i); if (b) { b.classList.add('foco'); b.tabIndex = 0; if (tinha) b.focus({ preventScroll: true }); } this.legenda(); }
    const cx = base + this.T * PROJ / 2, w = Math.min(lado ? Math.max(11 * this.rem, 2 * Math.min(cx, this.W - cx)) : this.W - (this.comLetras ? 2.1 * this.rem : 0), 26 * this.rem), x = lado ? lim(cx - w / 2, 0, this.W - w) : 0; this.nome.style.width = w + 'px'; this.nome.style.opacity = Math.max(0, 1 - Math.abs(p - i) * 3.2).toFixed(2); this.nome.style.transform = lado ? `translate3d(${x.toFixed(1)}px,0,0)` : `translate3d(${((this.W - (this.comLetras ? 2.1 * this.rem : 0) - w) / 2).toFixed(1)}px,${(base + this.T * PROJ + 0.55 * this.rem).toFixed(1)}px,0)`;
    if (!lado) { const y = Math.max(0, -s); if (y !== this.yl) { this.yl = y; this.apertaLetras(); } }
    if (corre) { clearTimeout(this.tn); this.tn = setTimeout(() => this.carrega(), 90); } else this.carrega();
  }
  capa(k, corre) { const a = this.l[k], e = el(`<a class="vt-al" href="#/album/${a.id}" data-i="${k}" tabindex="-1" aria-label="${esc(a.nome)}, ${esc(a.artista)}" draggable="false" style="z-index:${k + 1}"><span class="vt-capa" style="background-color:${a.cores ? a.cores.corpo : '#777'}"><img alt="" draggable="false" decoding="async"></span></a>`); e.falta = true; const i = $('img', e); i.onload = () => i.classList.add('on'); void corre; return e; }
  /* passando depressa, as imagens so carregam quando a mao desacelera */
  carrega() { for (const [k, e] of this.nos) if (e.falta) { e.falta = false; $('img', e).src = srcCapa(this.l[k], 'p'); } }
  /* a capa aberta troca para a imagem grande depois que para */
  nitida() { const e = this.nos.get(this.i), a = this.l[this.i]; if (!e || !a || !a.capa || e.grande || this.T * devicePixelRatio < 420) return; e.grande = true; const g = new Image(); g.src = srcCapa(a, 'g'); g.decode().then(() => { $('img', e).src = g.src; }, () => {}); }
  legenda(sempre) { const a = this.l[this.i]; if (!a || (this.dizia === this.i && !sempre)) return; this.dizia = this.i; $('b', this.nome).textContent = a.nome; $('small', this.nome).textContent = this.sub ? this.sub(a) : a.artista; const s = $('.selo', this.nome), h = selo(a); if (s) s.remove(); if (h) $('p', this.nome).append(el(h)); this.marcaLetra(); }

  /* ---------- letras: arrastar o dedo pula na hora; letra sem album fica apagada e leva a proxima que tem */
  fazLetras() {
    this.de = new Map(); if (this.letra) this.l.forEach((a, i) => { const c = this.letra(a); if (!this.de.has(c)) this.de.set(c, i); }); const numeros = this.de.has('#') && this.de.get('#') === 0; this.abc = numeros ? ['#', ...ALFABETO] : [...ALFABETO, ...(this.de.has('#') ? ['#'] : [])]; this.nl = 0;
  }
  /* pouco espaco: deixa so as que tem album e, se ainda nao couber, salteia com pontos. Arrastar continua passando por todas */
  apertaLetras() {
    if (!this.comLetras) return; const b = this.letras, lado = this.lado, y = lado ? 0 : Math.max(0, -this.rolagem), cima = Math.max(y, this.cab), alto = lado ? Math.min(this.W - 2 * this.rem, 46 * this.rem) : this.H - cima - this.pe - 1.2 * this.rem; b.style.cssText = lado ? `width:${alto}px;left:${(this.W - alto) / 2}px` : `top:${(this.rolo.getBoundingClientRect().top + cima + 0.3 * this.rem).toFixed(1)}px;height:${alto.toFixed(1)}px`; this.alto = alto;
    const cabe = Math.floor(alto / (lado ? 20 : 15)); let l = this.abc; if (l.length > cabe) l = l.filter((c) => this.de.has(c)); if (l.length > cabe) { const k = Math.ceil(l.length / Math.max(3, Math.floor(cabe / 2))); l = l.flatMap((c, i) => (i % k ? [] : i + k < l.length ? [c, '·'] : [c])); }
    const s = l.join(''); if (s === this.nl) return; this.nl = s; b.replaceChildren(...l.map((c) => { const e = document.createElement('span'); e.textContent = c; if (c !== '·' && !this.de.has(c)) e.className = 'sem'; e.dataset.l = c; return e; })); this.marcaLetra();
  }
  marcaLetra() { if (!this.comLetras || !this.l[this.i]) return; const c = this.letra(this.l[this.i]); this.letras.setAttribute('aria-valuetext', c); for (const e of this.letras.children) e.classList.toggle('on', e.dataset.l === c); }
  montarLetras() {
    const b = this.letras, pega = (e) => {
      const r = b.getBoundingClientRect(), q = lim(this.lado ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height, 0, 0.9999), k = Math.floor(q * this.abc.length); let j = k; while (j < this.abc.length && !this.de.has(this.abc[j])) j++; if (j === this.abc.length) { j = k; while (j > 0 && !this.de.has(this.abc[j])) j--; }
      const c = this.abc[j]; const h = this.bolha; h.textContent = c; h.style.transform = this.lado ? `translate3d(${lim(e.clientX - r.left + b.offsetLeft - 2.4 * this.rem, 0, this.W - 4.8 * this.rem).toFixed(0)}px,0,0)` : `translate3d(0,${lim(e.clientY - 2.4 * this.rem, 0, innerHeight - 5 * this.rem).toFixed(0)}px,0)`; if (c === this.ultima) return; this.ultima = c; this.vai(this.de.get(c), false);
    }, larga = () => { if (!this.arrasta) return; this.arrasta = false; this.ultima = ''; this.raiz.classList.remove('na-letra'); this.assenta(); };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* toque ja acabou */ } this.arrasta = true; this.raiz.classList.add('na-letra'); pega(e); }); b.addEventListener('pointermove', (e) => { if (this.arrasta) pega(e); }); b.addEventListener('pointerup', larga); b.addEventListener('pointercancel', larga); b.addEventListener('lostpointercapture', larga);
    b.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d || !this.l[this.i]) return; e.preventDefault(); let j = this.abc.indexOf(this.letra(this.l[this.i])) + d; while (this.abc[j] && !this.de.has(this.abc[j])) j += d; if (this.abc[j]) this.vai(this.de.get(this.abc[j]), false); });
  }
}
