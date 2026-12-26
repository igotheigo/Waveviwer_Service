/* O motor de som. Dois modos:
   - 'album': Ouvir album. So toca, pausa e volta (ate onde ja ouviu). Nunca avanca. O lugar fica salvo no servidor.
   - 'solta': musica avulsa. Segue o resto do album, da para pular, e nada disso vai para o lobby.
   - 'lista': as favoritas. Cada musica traz o seu album em faixa.alb; quando muda de musica, sai o aviso 'disco' e quem cuida da tela
     troca o disco e manda tocar (com a tela apagada, na hora).
   O mesmo aviso sai quando o album vira de lado ou passa para o disco 2 (cruza()).
   Dois <audio>: enquanto um toca, o outro ja carrega a proxima faixa, para a troca ser quase sem silencio. */
import { S, api, aviso, espera, srcCapa } from './nucleo.js';

const MUDO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const url = (f) => S.local?.url(f.id) || '/api/som/' + f.id;            // baixada no celular: toca daqui

class Som extends EventTarget {
  constructor() {
    super();
    this.modo = null; this.album = null; this.i = 0; this.longe = 0; this.antes = []; this.total = 0; this.tocando = false; this.querTocar = false; this.vol = 1; this.falhas = 0;
    this.els = [new Audio(), new Audio()]; this.k = 0; this.livre = false;
    for (const a of this.els) {
      a.preload = 'auto';
      a.addEventListener('ended', () => { if (a === this.a && a.src !== MUDO) this.acabouFaixa(); });
      a.addEventListener('timeupdate', () => { if (a === this.a) this.andou(); });
      a.addEventListener('playing', () => { if (a === this.a && this.querTocar) { this.falhas = 0; this.muda({ esperando: false }); } });
      a.addEventListener('waiting', () => { if (a === this.a && this.querTocar) this.muda({ esperando: true }); });
      a.addEventListener('pause', () => { if (a === this.a && this.querTocar && !a.ended && !a.error && a.paused && !this.suspenso) { this.querTocar = false; this.tocando = false; this.muda(); this.salvar(); } });   // fone desligado, ligacao, outro app
      a.addEventListener('error', () => { if (a === this.a && this.album) this.deuErro(); });
    }
    addEventListener('pagehide', () => this.salvar(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.salvar(true); });
    this.midia();
  }
  get a() { return this.els[this.k]; }
  get b() { return this.els[1 - this.k]; }
  get faixa() { return this.album && this.album.lista[this.i]; }
  get disco() { return this.faixa && (this.faixa.alb || this.album); }       // o album que esta no prato
  get pos() { return this.pendente ?? this.a.currentTime ?? 0; }             // segundos dentro da faixa
  get noAlbum() { return (this.antes[this.i] || 0) + this.pos; }             // segundos dentro do album
  get teto() { return this.modo === 'album' ? this.longe : this.total; }     // ate onde da para ir
  muda(d = {}) { Object.assign(this, d); this.dispatchEvent(new Event('mudou')); this.estadoMidia(); }

  /* navegador de celular so deixa tocar depois de um toque: aproveita o toque para liberar os dois tocadores */
  liberar() { if (this.livre) return; this.livre = true; for (const a of this.els) if (!a.src) { a.src = MUDO; const p = a.play(); if (p) p.then(() => { if (a.src === MUDO) a.pause(); }).catch(() => { this.livre = false; }); } }

  /* deixa pronto (carregando), sem tocar: quem manda tocar e a agulha */
  preparar(album, modo, i = 0, pos = 0, longe = 0, lugar = null) {         // lugar: em qual lista guardar onde parou (null = nao guardar)
    if (this.album) this.salvar();
    this.querTocar = false; this.tocando = false; this.els.forEach((a) => a.pause());
    let s = 0; this.antes = album.lista.map((f) => { const x = s; s += f.duracao; return x; }); this.total = s;
    Object.assign(this, { album, modo, i, lugar, falhas: 0, salvoEm: 0, esperando: false, recomeca: modo === 'album' && !longe && !pos }); this.longe = modo === 'album' ? Math.max(longe, this.antes[i] + pos) : 0;
    this.carregar(pos); this.muda(); if (modo === 'album' || lugar) this.salvar();
  }
  carregar(pos = 0) {
    this.ouviu = 0; this.contou = false; this.antesPos = null;
    const u = url(this.faixa), pronto = this.b.dataset?.u === u;
    if (pronto) this.k = 1 - this.k;
    const a = this.a; if (!pronto || a.error) { a.src = u; a.dataset.u = u; a.load(); } a.volume = this.vol;
    this.pendente = pos || null;
    if (pos) { const poe = () => { if (this.a === a && this.pendente != null) { try { a.currentTime = this.pendente; } catch { /* ainda nao */ } this.pendente = null; } }; if (a.readyState >= 1) poe(); else a.addEventListener('loadedmetadata', poe, { once: true }); }
    else if (a.currentTime > 0.05) a.currentTime = 0;
    this.metadados();
  }
  suspender() { if (this.querTocar) { this.suspenso = true; this.a.pause(); } }      // agulha na mao: cala, mas continua querendo tocar
  async tocar() {
    if (!this.album) return; this.suspenso = false; this.querTocar = true; const a = this.a;
    try { await a.play(); if (this.a === a && this.querTocar) { this.tocando = true; this.muda(); } }
    catch (e) { if (this.a !== a || !this.querTocar || e.name === 'AbortError') return; if (e.name === 'NotAllowedError') { this.querTocar = false; this.tocando = false; this.muda(); aviso('O navegador segurou o som. Toque em play de novo.'); } }
  }
  pausar() { this.suspenso = false; this.querTocar = false; this.tocando = false; this.a.pause(); this.muda({ esperando: false }); this.salvar(); }
  parar() { this.salvar(); this.querTocar = this.tocando = false; this.els.forEach((a) => { a.pause(); a.removeAttribute('src'); delete a.dataset.u; a.load(); }); this.livre = true; this.album = this.modo = null; this.pendente = null; this.muda(); if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } }

  /* vai para um segundo do album, sem passar do teto. Devolve onde ficou. */
  irPara(s) {
    s = Math.min(Math.max(0, s), Math.max(0, this.teto - (this.modo === 'album' ? 0 : 0.5))); let i = this.album.lista.length - 1; while (i > 0 && this.antes[i] > s) i--;
    const pos = Math.min(s - this.antes[i], Math.max(0, this.album.lista[i].duracao - 0.4)), tocava = this.querTocar, era = this.i;
    if (i !== this.i) { const velho = this.a; this.i = i; this.carregar(pos); if (velho !== this.a) velho.pause(); if (this.modo === 'lista' || this.cruza(era, i)) this.trocarDisco(i > era ? 1 : -1, tocava); else if (tocava && !this.suspenso) this.tocar(); } else if (this.a.readyState >= 1) { this.pendente = null; this.a.currentTime = pos; } else this.pendente = pos;
    this.muda(); this.salvar(); return this.antes[i] + pos;
  }
  cruza() { return false; }                                  // a tela diz se entre duas faixas o disco vira (do disco 1 para o 2)
  trocarDisco(dir, toca, fim = false) { if (toca) { this.suspenso = true; this.a.pause(); } this.dispatchEvent(new CustomEvent('disco', { detail: { dir, toca, fim } })); }      // fim: acabou sozinho, ninguem pediu
  irFaixa(i) { return this.irPara(this.antes[i] + 0.001); }
  podeFaixa(i) { return this.modo !== 'album' || this.antes[i] <= this.longe + 0.01; }
  anterior() { if (this.pos > 4 || this.i === 0) this.irFaixa(this.i); else this.irFaixa(this.i - 1); }
  proxima() { if (this.modo === 'album') return; if (this.i < this.album.lista.length - 1) this.irFaixa(this.i + 1); }

  andou() {
    if (this.pendente != null) return; const n = this.noAlbum; this.contar(); if (this.modo === 'album' && this.querTocar && n > this.longe) this.longe = Math.min(n, this.antes[this.i] + this.faixa.duracao);
    this.dispatchEvent(new Event('tempo'));
    if (this.querTocar && this.pos > 8) { const p = this.album.lista[this.i + 1]; if (p && this.b.dataset.u !== url(p)) { this.b.src = url(p); this.b.dataset.u = url(p); this.b.load(); } }   // adianta a proxima
    if (this.querTocar && Date.now() - (this.salvoEm || 0) > 10000) this.salvar();
  }
  /* mais ouvidas: vale quando metade da musica, ou 4 minutos, tocou de verdade (pular para o meio nao conta) */
  contar() {
    const p = this.a.currentTime, d = p - (this.antesPos ?? p); this.antesPos = p; if (this.contou || !this.querTocar || d <= 0 || d > 2.5) return; this.ouviu += d;
    if (this.ouviu >= Math.min(240, this.faixa.duracao * 0.5)) { this.contou = true; api('POST', '/api/tocadas', { faixa: this.faixa.id }).catch(() => {}); }
  }
  acabouFaixa() {
    if (this.modo === 'album') this.longe = Math.max(this.longe, this.antes[this.i] + this.faixa.duracao);
    if (this.i < this.album.lista.length - 1) { this.i++; this.carregar(0); if (this.modo === 'lista' || this.cruza(this.i - 1, this.i)) this.trocarDisco(1, true, true); else this.tocar(); this.muda(); this.salvar(); return; }
    this.querTocar = this.tocando = false; const fim = this.album, modo = this.modo;
    if (modo === 'album') this.terminar(); else if (this.lugar) { api('PUT', '/api/onde/' + this.lugar, {}).then(() => this.dispatchEvent(new Event('salvou'))).catch(() => {}); this.lugar = null; } this.muda(); this.dispatchEvent(new CustomEvent('fim', { detail: { album: fim, modo } }));
  }
  async terminar() {                           // o fim nao pode se perder: insiste se a rede cair bem na hora
    const aid = this.album.id, corpo = { faixa: this.faixa.id, pos: this.faixa.duracao, longe: this.total, terminou: true }; this.terminou = aid;
    for (let k = 1; ; k++) {
      try { await api('PUT', '/api/escutas/' + aid, corpo); this.dispatchEvent(new Event('salvou')); return; }
      catch (e) { if (k > 6 || (e.status && e.status < 500)) { aviso(e.message); return; } await espera(3000 * k); }
    }
  }
  salvar(saindo = false) {                     // o modo album guarda no lobby; uma lista, na propria lista
    if (this.modo === 'lista' && this.lugar && this.album) { this.salvoEm = Date.now(); api('PUT', '/api/onde/' + this.lugar, { faixa: this.faixa.id, pos: this.pos }, saindo ? { keepalive: true } : {}).catch(() => {}); return; }
    if (this.modo !== 'album' || !this.album || this.terminou === this.album.id && !this.querTocar && this.longe >= this.total - 0.5) return;
    this.terminou = null; this.salvoEm = Date.now(); const corpo = { faixa: this.faixa.id, pos: this.pos, longe: this.longe, ...(this.recomeca ? { recomeca: true } : {}) }; this.recomeca = false;
    api('PUT', '/api/escutas/' + this.album.id, corpo, saindo ? { keepalive: true } : {}).then(() => this.dispatchEvent(new Event('salvou'))).catch(() => { this.salvoEm = Date.now() - 6000; if (corpo.recomeca) this.recomeca = true; });
  }
  deuErro() {
    const pos = this.pos, a = this.a; if (a.dataset.u?.startsWith('blob:')) S.local?.ruim(this.faixa.id); delete a.dataset.u; if (!this.querTocar && !a.error) return;
    if (this.falhas++ < 4) { this.pendente = pos || null; this.muda({ esperando: this.querTocar }); clearTimeout(this.tenta); this.tenta = setTimeout(() => { if (this.a !== a || !this.album) return; this.carregar(pos); if (this.querTocar) this.tocar(); }, 1200 * this.falhas); return; }
    this.querTocar = this.tocando = false; this.muda({ esperando: false }); this.salvar(); this.dispatchEvent(new Event('travou'));
    aviso(`Não consegui tocar "${this.faixa.nome}".`, 'Tentar de novo', () => { this.falhas = 0; this.carregar(pos); this.tocar(); });
  }
  volume(v) { this.vol = v; this.els.forEach((a) => { a.volume = v; }); }

  /* tela apagada, fone e relogio: no modo album o botao de avancar nem aparece */
  midia() {
    if (!('mediaSession' in navigator)) return; const h = (n, f) => { try { navigator.mediaSession.setActionHandler(n, f); } catch { /* navegador sem esse botao */ } }; this.h = h;
    h('play', () => { this.dispatchEvent(new Event('pediu-tocar')); }); h('pause', () => this.dispatchEvent(new Event('pediu-pausar'))); h('previoustrack', () => this.anterior());
    h('seekbackward', (d) => this.irPara(this.noAlbum - (d.seekOffset || 10))); h('seekto', (d) => this.irPara(this.antes[this.i] + Math.min(d.seekTime, this.faixa.duracao - 0.5)));
  }
  metadados() {
    if (!('mediaSession' in navigator) || !this.faixa) return; const f = this.faixa, a = this.disco, solta = this.modo !== 'album';
    this.h('nexttrack', solta ? () => this.proxima() : null); this.h('seekforward', solta ? (d) => this.irPara(this.noAlbum + (d.seekOffset || 10)) : null);
    navigator.mediaSession.metadata = new MediaMetadata({ title: f.nome, artist: f.artista || a.artista, album: a.nome, artwork: a.capa ? [{ src: srcCapa(a), sizes: '420x420', type: 'image/jpeg' }, { src: srcCapa(a, 'g'), sizes: '1200x1200', type: 'image/jpeg' }] : [] });
  }
  estadoMidia() {
    if (!('mediaSession' in navigator) || !this.album) return; navigator.mediaSession.playbackState = this.querTocar ? 'playing' : 'paused';
    try { navigator.mediaSession.setPositionState({ duration: this.faixa.duracao, playbackRate: 1, position: Math.min(this.pos, this.faixa.duracao) }); } catch { /* posicao fora da faixa por um instante */ }
  }
}
export const som = new Som();

/* o encostar da agulha: um "tum" grave e macio (corpo que desce de 210 para 95 Hz, madeira em 330 Hz), sem chiado. O 330 e o que o alto-falante do celular consegue mostrar */
let ac = null, batida = null;
export function ondaAgulha(taxa) {
  const n = Math.floor(taxa * 0.34), d = new Float32Array(n); let fase = 0, pico = 0;
  for (let i = 0; i < n; i++) {
    const t = i / taxa, entra = t < 0.006 ? 0.5 - 0.5 * Math.cos(Math.PI * t / 0.006) : 1, sai = Math.min(1, (n - 1 - i) / (taxa * 0.04));
    fase += 2 * Math.PI * (95 + 115 * Math.exp(-t / 0.03)) / taxa;
    d[i] = entra * sai * (Math.sin(fase) * Math.exp(-t / 0.075) + 0.38 * Math.sin(2 * fase) * Math.exp(-t / 0.045) + 0.3 * Math.sin(2 * Math.PI * 330 * t) * Math.exp(-t / 0.028));
    pico = Math.max(pico, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= pico;
  return d;
}
export function agulha() {
  try {
    ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    if (!batida) { const d = ondaAgulha(ac.sampleRate); batida = ac.createBuffer(1, d.length, ac.sampleRate); batida.copyToChannel(d, 0); }
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = batida; g.gain.value = 0.5 * som.vol; s.connect(g).connect(ac.destination); s.start();
  } catch { /* sem som de agulha */ }
}
export const prepararAgulha = () => { try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch { /* sem som de agulha */ } };
