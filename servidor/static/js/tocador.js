/* A tela do toca-discos e a barrinha. Liga o motor de som (som.js) ao desenho (vitrola.js): a musica so entra quando a agulha encosta. */
import { $, Mola, tituloParte, S, api, aviso, corDaBarra, elastico, el, esc, espera, faltam, folha, guardarPrefs, ic, imgCapa, plural, prefs, puxar, qualidade, reduz, relogio, repinta, srcCapa, tempo } from './nucleo.js';
import { Vitrola } from './vitrola.js';
import { agulha, prepararAgulha, som } from './som.js';
import { porEmPlaylist } from './playlists.js';
import { discosDe, temLados, titulosDe } from './lados.js';
import { coracao, ehFavorito, estrelas, folhaMusica, notaDe, notinha, numero } from './gosto.js';

let raiz, mini, v, aberto = false, mola, discoDe = null, arrastando = false, fimDe = null, esperaVirar = false;
const naLista = () => som.modo === 'lista';
/* onde a agulha fica no disco: no album inteiro ou, nas favoritas, no trecho que a musica ocupa no disco dela */
const frac = () => { if (!som.total) return 0; const f = som.faixa, l = lado(); return naLista() ? f.de + (f.ate - f.de) * Math.min(1, som.pos / f.duracao) : l ? Math.min(1, Math.max(0, (som.noAlbum - l.ini) / l.dur)) : som.noAlbum / som.total; };
/* o caminho de volta: de um ponto do disco para segundos do album */
const emSegundos = (f) => { const q = som.faixa, l = lado(); return naLista() ? som.antes[som.i] + Math.min(q.duracao - 0.5, ((f - q.de) / (q.ate - q.de)) * q.duracao) : l ? l.ini + Math.min(l.dur - 0.5, f * l.dur) : f * som.total; };
/* lados (ajuste "Virar o disco"): o disco em que uma faixa esta, em album de dois ou mais discos; null quando o disco nao vira */
const partidos = new WeakMap();
const lados = (a) => { let l = partidos.get(a.lista); if (!l) partidos.set(a.lista, l = discosDe(a.lista)); return l; };
const lado = (i = som.i) => { if (!som.album || naLista() || !temLados(prefs())) return null; const l = lados(som.album); return l.length > 1 ? l.find((x) => i < x.ate) : null; };
/* o que deveria estar no prato agora: album e lado. discoDe guarda o que esta. */
const chave = () => { const l = lado(); return som.disco.id + (l ? '/' + l.k : ''); };
const marcas = (a) => { if (a.cortes) return a.cortes; const l = a === som.disco && lado(), fs = l ? a.lista.slice(l.de, l.ate) : a.lista; let s = 0; const t = l ? l.dur : a.duracao || 1; return fs.slice(0, -1).map((f) => (s += f.duracao) / t); };
const prato = (a, imagem) => ({ imagem, marcas: marcas(a), f: frac(), lado: lado()?.marca || '' });
const imagens = new Map();
function carregaImagem(a) { const u = srcCapa(a, 'g'); if (!imagens.has(u)) { if (imagens.size > (tv ? 2 : 6)) imagens.delete(imagens.keys().next().value); imagens.set(u, new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { if (i.dataset.reserva) return r(i); i.dataset.reserva = 1; i.src = srcCapa({ ...a, capa: '' }); }; i.src = u; })); } return imagens.get(u); }
const mudaTexto = (e, t) => { if (e.textContent !== t) e.textContent = t; };

/* op.Vitrola: a TV traz o toca-discos dela (tv/vitrola.js); o resto da conversa entre som e disco e igual */
let tv = false;
export function montarTocador(onde, barrinha, op = {}) {
  raiz = onde; mini = barrinha; tv = !!op.Vitrola;
  raiz.innerHTML = `<header class="toc-topo"><button type="button" class="redondo leve fechar" aria-label="Fechar o toca-discos">${ic('baixo')}</button><p class="toc-modo"></p><button type="button" class="redondo leve visao"></button></header>
    <div class="toc-palco"><div class="vit"></div><button type="button" class="bt forte virar" hidden></button></div>
    <div class="toc-info"><div class="toc-cima"><div class="toc-nome"><h2></h2><p><a class="toc-artista"></a></p></div><span class="toc-gosto"></span></div><p class="toc-qual"></p>
      <div class="fio" role="slider" tabindex="0" aria-label="Posição na música" aria-valuemin="0"><i class="fio-pode"></i><i class="fio-foi"></i><b></b></div><div class="toc-tempos"><span></span><span></span></div>
      <div class="toc-botoes"><button type="button" class="redondo medio anterior" aria-label="Voltar">${ic('anterior')}</button><button type="button" class="redondo grande play"></button><button type="button" class="redondo medio proxima" aria-label="Próxima música">${ic('proxima')}</button></div>
      <div class="toc-pe"><button type="button" class="bt leve faixas">${ic('lista')}<span></span></button><button type="button" class="bt leve avaliar">${ic('estrela')}<span></span></button><label class="vol">${ic('som')}<input type="range" min="0" max="1" step="0.01" value="1" aria-label="Volume"></label></div></div>
    <div class="toc-fim" hidden></div>`;
  const p = prefs();
  v = new (op.Vitrola || Vitrola)($('.vit', raiz), { visao: p.visao || 'deitada', disco: p.disco || 'capa', giro: p.giro || 'calmo', braco: p.braco || 'curvo',
    aoTocar: () => { if (prefs().som_agulha !== false) agulha(); if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(8); som.tocar(); },
    aoPegar: () => { som.suspender(); },
    aoArrastar: (f) => { arrastando = true; mostraArrasto(f); },
    aoSoltar: (f, soToque) => { arrastando = false; if (f === null) { som.pausar(); atualiza(); return; } if (!soToque) som.irPara(emSegundos(f)); if (v.queria || !soToque) { som.liberar(); prepararAgulha(); encostar(); }      // por a agulha no disco com a mao toca, mesmo que estivesse parado
      else v.agulhaNoAr(frac()); atualiza(); } });
  v.dormir(true); som.cruza = (a, b) => { const x = lado(a); return !!x && x !== lado(b); };
  mola = tv ? some(raiz) : new Mola(1, (y) => { raiz.style.transform = y ? `translateY(${y * 100}%)` : ''; });
  $('.fechar', raiz).onclick = () => voltar(); $('.play', raiz).onclick = () => alternar(); $('.anterior', raiz).onclick = () => { som.anterior(); segueAgulha(); }; $('.proxima', raiz).onclick = () => { som.proxima(); segueAgulha(); };
  $('.virar', raiz).onclick = (e) => { e.stopPropagation(); alternar(true); }; $('.visao', raiz).onclick = () => { const n = v.visao === 'topo' ? 'deitada' : 'topo'; v.verDe(n); guardarPrefs({ visao: n }); botaoVisao(); };
  $('.toc-palco', raiz).addEventListener('click', (e) => { if (e.target.closest('.v-pega')) return; if (esperaVirar) alternar(true); else v.apressar(); });
  $('.faixas', raiz).onclick = () => folhaFaixas(); $('.avaliar', raiz).onclick = () => { const f = som.faixa; folhaMusica(f, som.disco, [['Pôr em uma playlist', () => porEmPlaylist({ faixas: [f.id] }, f.nome)]]); }; $('.vol input', raiz).oninput = (e) => som.volume(+e.target.value);
  for (const a of [$('.toc-topo', raiz), $('.toc-nome', raiz)]) puxar(a, { podeComecar: (e) => !e.target.closest('button,a'), tamanho: () => raiz.offsetHeight, mola, folga: 8, ao: (fechou, vel) => { if (fechou) voltar(vel); else mola.ir(0, { v: vel, resposta: 0.35, amort: 0.9 }); } });
  fio(); botaoVisao();
  som.addEventListener('mudou', atualiza); som.addEventListener('disco', (e) => trocar(e.detail)); addEventListener('wv-gosto', () => { if (som.album) atualiza(); }); som.addEventListener('tempo', anda);
  som.addEventListener('fim', (e) => acabou(e.detail)); som.addEventListener('travou', () => v.pausar());
  som.addEventListener('pediu-tocar', () => alternar(true)); som.addEventListener('pediu-pausar', () => { if (som.querTocar) alternar(false); });
  addEventListener('wv-prefs-vitrola', () => { const q = prefs(); if (q.disco && v.estilo !== q.disco) v.usarDisco(q.disco); if (q.giro && v.giro !== q.giro) v.usarGiro(q.giro); if (q.braco) v.usarBraco(q.braco); if (q.visao && v.visao !== q.visao) { v.verDe(q.visao); botaoVisao(); } });
  mini.innerHTML = `<button type="button" class="mini-abre" aria-label="Abrir o toca-discos"><i class="mini-disco"></i><span><b></b><small></small></span></button><button type="button" class="redondo mini-play"></button><i class="mini-fio"></i>`;
  $('.mini-abre', mini).onclick = () => { location.hash = '#/tocando'; }; $('.mini-play', mini).onclick = () => alternar();
  document.addEventListener('visibilitychange', async () => {      // a lista andou com a tela apagada: mostra o disco certo ao acender
    if (document.hidden || !aberto || !som.album || v.chegando || discoDe === chave() || !v.temDisco) return; const d = som.disco, i = await carregaImagem(d);
    if (aberto && som.disco === d && !v.chegando) { discoDe = chave(); v.direto({ ...prato(d, i), tocando: som.querTocar }); limites(); atualiza(); }
  });
  window.wv = { som, v };
}
/* na TV a tela aparece e some por transparencia, que a placa de video faz sozinha */
const some = (e) => ({ x: 1, fn(y) { this.x = y; e.style.transition = 'none'; e.style.opacity = 1 - y; }, pular(y) { this.fn(y); }, async ir(y) { this.x = y; void e.offsetWidth; e.style.transition = 'opacity .28s ease'; e.style.opacity = 1 - y; await espera(290); } });
export function escutaViva(id) {
  if (!som.album || som.album.id !== id || som.modo !== 'album' || fimDe) return null; const f = som.faixa;
  return { faixa: f.id, indice: som.i, faixa_nome: f.nome, pos: som.pos, longe: som.longe, ouvido: som.noAlbum, total: som.total, no_lobby: true, viva: true };
}
export function voltarAoDisco() { som.liberar(); location.hash = '#/tocando'; if (!som.querTocar) setTimeout(() => alternar(true), 60); }
export const reiniciarTocador = () => { som.parar(); v.esvaziar(); discoDe = null; };

/* ---------------- comecar */
export function tocarAlbum(album, { recomecar = false, de } = {}) {
  som.liberar(); prepararAgulha(); const e = album.escuta, segue = e && e.no_lobby && !recomecar && e.longe > 0; fimDe = null;
  if (segue) som.preparar(album, 'album', e.indice, e.pos, e.longe); else som.preparar(album, 'album');
  comecar(album, de);
}
export function tocarSolta(album, i, de) {
  som.liberar(); prepararAgulha(); const guardou = som.modo === 'album' && som.album ? som.album : null; fimDe = null;
  som.preparar(album, 'solta', i); comecar(album, de);
  if (guardou) aviso(`"${guardou.nome}" ficou guardado em Ouvindo.`);
}
/* as favoritas: cada musica vem com o disco dela */
export function tocarLista(faixas, { i = 0, pos = 0, de, nome = 'Favoritos', lugar = null } = {}) {
  if (!faixas.length) return; som.liberar(); prepararAgulha(); const guardou = som.modo === 'album' && som.album ? som.album : null; fimDe = null; cancelaFim();
  som.preparar({ id: 'lista', nome, lista: faixas, lugar }, 'lista', i, pos, 0, lugar); comecar(som.disco, de);
  if (guardou) aviso(`"${guardou.nome}" ficou guardado em Ouvindo.`);
}
async function comecar(album, de) {
  const passe = (comecar.n = (comecar.n || 0) + 1), mesmo = discoDe === chave() && v.temDisco, jaAberto = aberto; cancelaFim(); esperaVirar = false;
  if (!mesmo && !jaAberto) v.esvaziar();
  limites(); atualiza();
  const imagem = await carregaImagem(album); if (passe !== comecar.n) return;
  const voa = de && !mesmo && !jaAberto && !reduz(); if (!jaAberto) { abre.voando = voa ? { album, de, passe } : null; abre.comecando = true; location.hash = '#/tocando'; }
  if (mesmo) { v.dormir(false); v.agulha(frac()); atualiza(); return; }
  discoDe = chave(); if (!voa) { if (!jaAberto) await espera(reduz() ? 0 : 160); if (passe === comecar.n) { v.por(prato(album, imagem)); atualiza(); } }
}
/* mudou de musica na lista: troca o disco (ou so anda o braco, se for o mesmo). Passou do disco 1 para o 2: vira.
   Sem ninguem olhando, a musica entra na hora. Com "Eu viro", o fim do disco 1 espera a pessoa. */
async function trocar({ dir, toca, fim }) {
  esperaVirar = !!(fim && aberto && !document.hidden && som.modo === 'album' && lado() && prefs().lados === 'eu'); if (esperaVirar) { som.pausar(); v.descansar(); atualiza(); return; }
  const passe = (comecar.n = (comecar.n || 0) + 1), d = som.disco; limites(); atualiza(); if (!aberto || document.hidden) { if (toca) som.tocar(); return; }
  if (discoDe === chave() && v.temDisco) { if (toca) v.agulha(frac()); else v.agulhaNoAr(frac()); atualiza(); return; }
  v.chegando = toca; const imagem = await carregaImagem(d); if (passe !== comecar.n) return; if (!aberto || document.hidden) { v.chegando = false; if (toca) som.tocar(); return; }
  const encosta = v.chegando, [de, k] = String(discoDe).split('/'), vira = lado() && k && de === String(d.id); discoDe = chave();      // mesmo album: vira. Outro album: troca
  if (vira) v.virar({ ...prato(d, imagem), dir, encosta }); else v.trocaRapida({ ...prato(d, imagem), dir, encosta }); atualiza();
}
/* agulha no ponto certo, virando ou trocando o disco antes, se for preciso */
const encostar = () => { if (v.temDisco && discoDe !== chave()) trocar({ dir: 1, toca: true }); else v.agulha(frac()); };
const limites = () => { const f = som.faixa; if (som.modo === 'album') { const l = lado(); v.limite(l ? Math.min(1, Math.max(0, (som.longe - l.ini) / l.dur)) : som.longe / som.total); } else if (naLista()) v.limite(f.ate, f.de); else v.limite(1); };
/* a capa sai do lugar onde foi tocada e voa ate a frente do toca-discos */
async function voar({ album, de, passe }) {
  const ate = v.lugarDaCapa(), imagem = await carregaImagem(album), c = el(`<img class="voa" alt="" src="${srcCapa(album, 'g')}">`);
  Object.assign(c.style, { width: ate.width + 'px', height: ate.height + 'px' }); document.body.append(c);
  const m = new Mola(0, (k) => { const s = (de.width + (ate.width - de.width) * k) / ate.width; c.style.transform = `translate(${de.left + (ate.left - de.left) * k}px,${de.top + (ate.top - de.top) * k}px) scale(${s})`; }); m.fn(0);
  raiz.style.opacity = 0; const o = new Mola(0, (k) => { raiz.style.opacity = k; }); o.ir(1, { resposta: 0.35 }).then(() => { raiz.style.opacity = ''; });
  await m.ir(1, { resposta: 0.5 }); if (passe === comecar.n && aberto) { v.por({ ...prato(album, imagem), desde: 0.45 }); atualiza(); requestAnimationFrame(() => requestAnimationFrame(() => c.remove())); } else c.remove();
}
export function alternar(quer) {
  if (!som.album) return; som.liberar(); prepararAgulha(); const vaiTocar = quer ?? !(som.querTocar || v.chegando);
  if (!vaiTocar) { v.chegando = false; som.pausar(); v.pausar(); atualiza(); return; }
  if (fimDe) { const { album, modo } = fimDe; if (modo === 'album') tocarAlbum({ ...album, escuta: null }, { recomecar: true }); else if (modo === 'lista') tocarLista(album.lista, { nome: album.nome, lugar: album.lugar }); else tocarSolta(album, 0); return; }
  if (!aberto || document.hidden) { som.tocar(); return; }            // sem ninguem olhando o toca-discos, a musica entra na hora
  if (v.trocando) v.apressar(); if (!v.chegando) encostar(); atualiza();
}
export const segueAgulha = () => { if (discoDe !== chave() || naLista() && v.chegando) return; if (v.temDisco && som.querTocar) v.seguir(frac()); else if (v.temDisco) v.agulhaNoAr(frac()); };

/* ---------------- abrir e fechar (a rota #/tocando manda) */
export async function abre() {
  if (aberto) return; if (!som.album) { location.replace('#/'); return; }
  aberto = true; raiz.hidden = false; raiz.inert = false; document.body.classList.add('com-tocador'); v.dormir(false); v.medir(); atualiza(); corDaBarra(som.disco.cores.fundo);
  const voo = abre.voando, vai = abre.comecando; abre.voando = null; abre.comecando = false;
  if (voo) { mola.pular(0); await voar(voo); return; }
  if (!vai && !fimDe) { const a = som.disco; if (discoDe !== chave() || !v.temDisco || som.querTocar !== !!v.tocando) { const i = await carregaImagem(a); if (aberto && som.disco === a) { esperaVirar = false; discoDe = chave(); v.direto({ ...prato(a, i), tocando: som.querTocar }); atualiza(); } } }
  mola.fn(mola.x = 1); raiz.focus({ preventScroll: true }); await mola.ir(0, { resposta: 0.42 });
}
export async function fecha() {
  if (!aberto) return; aberto = false; document.body.classList.remove('com-tocador'); raiz.inert = true; const vel = voltar.v; voltar.v = 0;
  if (v.chegando) { v.chegando = false; som.tocar(); }       // fechou no meio da troca do disco: a musica nao espera
  await mola.ir(1, { resposta: 0.36, ...(vel ? { v: vel } : {}) }); if (!aberto) { raiz.hidden = true; v.dormir(true); }
}
function voltar(vel) { voltar.v = vel || 0; if (S.passos > 0) history.back(); else location.replace('#/'); }

/* ---------------- o que esta escrito na tela */
function botaoVisao() { const b = $('.visao', raiz), topo = v.visao === 'topo'; b.innerHTML = ic(topo ? 'deitada' : 'topo'); b.setAttribute('aria-label', topo ? 'Ver a 45 graus' : 'Ver de cima'); }
function mostraArrasto(f) {
  const e = $('.toc-modo', raiz); if (f === null) { mudaTexto(e, 'Solte para tirar a agulha'); return; }
  if (naLista()) { mudaTexto(e, relogio(emSegundos(f) - som.antes[som.i])); return; }
  let s = emSegundos(f), i = som.album.lista.length - 1; while (i > 0 && som.antes[i] > s) i--; s -= som.antes[i];
  mudaTexto(e, `${i + 1}. ${som.album.lista[i].nome}, ${relogio(s)}`);
}
function atualiza() {
  const a = som.album, d = som.disco; document.body.classList.toggle('com-mini', !!a); mini.hidden = !a; if (!a) return;
  if (raiz.dataset.album !== String(d.id)) { const suave = !tv && !!raiz.dataset.album; raiz.dataset.album = d.id; repinta(raiz, d.cores, suave && aberto); repinta(mini, d.cores, suave && !aberto); v.recolorir(); $('.mini-disco', mini).style.backgroundImage = `url("${srcCapa(d)}")`; if (aberto) corDaBarra(d.cores.fundo); }
  const f = som.faixa, album = som.modo === 'album', toca = som.querTocar || !!v.chegando;
  raiz.classList.toggle('modo-album', album); raiz.classList.toggle('esperando', !!som.esperando);
  const l = lado(), espera = esperaVirar && discoDe !== chave() && !v.chegando, ant = espera && lados(a)[l.k - 1], b2 = $('.virar', raiz); if (!espera) esperaVirar = false;
  if (!arrastando) mudaTexto($('.toc-modo', raiz), ant ? `Fim do ${ant.nome.replace(/^./, (x) => x.toLowerCase())}` : album ? (l ? l.nome : discosDe(a.lista).length > 1 ? `Ouvindo o disco ${f.disco}` : 'Ouvindo o álbum') : naLista() ? a.nome : 'Música solta');
  b2.hidden = !ant; if (ant) mudaTexto(b2, `Virar para o ${l.nome.replace(/^./, (x) => x.toLowerCase())}`);
  mudaTexto($('.toc-nome h2', raiz), f.nome); const ar = $('.toc-artista', raiz); mudaTexto(ar, `${f.artista || d.artista}, ${d.nome}`); ar.href = '#/album/' + d.id;
  const g = $('.toc-gosto', raiz); if (g.dataset.f !== String(f.id)) { g.dataset.f = f.id; g.replaceChildren(coracao('faixa', f.id, f.nome, 'limpo')); }
  const n = notaDe('faixa', f.id); mudaTexto($('.avaliar span', raiz), n ? numero(n) : 'Nota'); $('.avaliar', raiz).setAttribute('aria-label', n ? `Nota desta música: ${numero(n)}. Mudar` : 'Dar nota a esta música'); $('.avaliar', raiz).classList.toggle('sem', !n);
  const q = $('.toc-qual', raiz), aqui = som.a.dataset.u?.startsWith('blob:'), k1 = aqui ? S.local.qual(f, som.a.dataset.u) : f, h = `${esc(qualidade(k1))}${k1.nivel === 'hires' ? '<b class="selo">Hi-Res</b>' : k1.nivel === '24bits' ? '<b class="selo fraco">24 bits</b>' : ''}${aqui ? `<i class="daqui" aria-label="Baixada neste celular">${ic('baixado')}</i>` : ''}`; if (q.dataset.h !== h) { q.dataset.h = h; q.innerHTML = h; }
  const px = $('.proxima', raiz); px.hidden = album; px.disabled = som.i >= a.lista.length - 1;
  for (const b of [$('.play', raiz), $('.mini-play', mini)]) { const k = toca ? 'pausa' : 'play'; if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = ic(k); b.setAttribute('aria-label', toca ? 'Pausar' : 'Tocar'); } }
  mudaTexto($('.faixas span', raiz), `${naLista() ? 'Música' : 'Faixa'} ${som.i + 1} de ${a.lista.length}`);
  mudaTexto($('b', mini), f.nome); mudaTexto($('small', mini), album ? `Ouvindo ${a.nome}` : f.artista || d.artista); mini.classList.toggle('gira', som.tocando);
  if (!som.querTocar && v.tocando && !arrastando) v.pausar();
  limites(); if (naLista() && a.lista[som.i + 1]) carregaImagem(a.lista[som.i + 1].alb); anda();
}
let fioNaMao = null, segundo = '';
function anda(e) {
  if (!som.album) return; if (tv && e && e.type === 'tempo') { const q = som.i + '/' + Math.floor(som.pos); if (q === segundo) return; segundo = q; }      // na TV, uma vez por segundo basta
  const f = som.faixa, d = f.duracao, p = fioNaMao ?? Math.min(som.pos, d), pode = som.modo === 'album' ? Math.min(d, Math.max(0, som.longe - som.antes[som.i])) : d;
  if (aberto) {
    const e = $('.fio', raiz); e.style.setProperty('--p', p / d); e.style.setProperty('--l', pode / d); e.setAttribute('aria-valuemax', Math.round(d)); e.setAttribute('aria-valuenow', Math.round(p)); e.setAttribute('aria-valuetext', `${relogio(p)} de ${relogio(d)}`);
    const [x, y] = raiz.querySelectorAll('.toc-tempos span'); mudaTexto(x, relogio(p)); mudaTexto(y, som.modo === 'album' ? `${faltam(som.total - som.noAlbum)} do álbum` : relogio(d)); if (som.modo === 'album') limites(); if (!arrastando) v.seguir(frac());
  }
  mini.style.setProperty('--p', som.modo === 'album' ? som.noAlbum / som.total : p / d);
}
function fio() {
  const e = $('.fio', raiz);
  e.addEventListener('pointerdown', (ev) => {
    e.setPointerCapture(ev.pointerId); const r = e.getBoundingClientRect(), d = som.faixa.duracao, teto = som.modo === 'album' ? Math.min(d, Math.max(0, som.longe - som.antes[som.i])) : d - 0.5;
    const em = (q) => { let s = ((q.clientX - r.left) / r.width) * d; if (s > teto) s = teto + (elastico(((s - teto) / d) * r.width, 60) / r.width) * d; return Math.max(0, Math.min(d, s)); };
    fioNaMao = em(ev); e.classList.add('na-mao'); anda();
    e.onpointermove = (q) => { fioNaMao = em(q); anda(); };
    e.onpointerup = e.onpointercancel = (q) => { e.onpointermove = e.onpointerup = e.onpointercancel = null; const s = Math.min(teto, fioNaMao); fioNaMao = null; e.classList.remove('na-mao'); if (q.type === 'pointerup') { som.irPara(som.antes[som.i] + s); segueAgulha(); } anda(); };
  });
  e.addEventListener('keydown', (k) => { const s = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[k.key]; if (!s) return; k.preventDefault(); k.stopPropagation(); som.irPara(Math.max(som.antes[som.i], som.noAlbum + s)); segueAgulha(); });
}
function folhaFaixas() {
  const a = som.album, album = som.modo === 'album';
  const tits = naLista() ? {} : titulosDe(a.lista), umSo = naLista() || discosDe(a.lista).length < 2;
  const c = el(`<ol class="lista-faixas">${a.lista.map((f, i) => `${tituloParte(tits[i])}<li><button type="button" data-i="${i}" ${som.podeFaixa(i) ? '' : 'disabled'} ${i === som.i ? 'aria-current="true"' : ''}><i>${i === som.i ? ic('ouvindo') : umSo ? i + 1 : f.n || i + 1}</i><span><b>${esc(f.nome)}</b>${f.alb ? `<small>${esc(f.artista || f.alb.artista)}</small>` : ''}</span>${ehFavorito('faixa', f.id) && !f.alb ? `<em class="amada" aria-label="Favorita">${ic('coracao')}</em>` : ''}${notinha(notaDe('faixa', f.id))}<small>${relogio(f.duracao)}</small></button></li>`).join('')}</ol>`);
  const x = folha({ titulo: naLista() ? a.nome : 'Faixas', corpo: album ? [el('<p class="dica">Ouvindo o álbum, a ordem é a do disco: dá para voltar, mas não para pular. As que ainda não tocaram ficam apagadas.</p>'), c]   : c, cores: som.disco.cores });
  requestAnimationFrame(() => $('[aria-current]', c)?.scrollIntoView({ block: 'center' }));
  c.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; x.fechar(); som.irFaixa(+b.dataset.i); segueAgulha(); };
}
/* ---------------- fim do disco */
async function acabou({ album, modo }) {
  fimDe = { album, modo }; v.chegando = false;
  if (modo !== 'album') { v.descansar(); atualiza(); return; }
  if (!aberto) { discoDe = null; v.esvaziar(); aviso(`Você ouviu "${album.nome}" inteiro.`, notaDe('album', album.id) ? 'Ver o álbum' : 'Dar nota', () => { location.hash = '#/album/' + album.id; }, 12000); atualiza(); return; }
  await v.guardar(); discoDe = null; if (fimDe?.album !== album || !aberto) return; let vezes = 1; try { vezes = (await api('GET', '/api/albuns/' + album.id)).escuta?.vezes || 1; } catch { /* sem a conta de vezes */ }
  if (fimDe?.album !== album || !aberto) return;
  const f = $('.toc-fim', raiz); f.innerHTML = `${imgCapa(album, 'g')}<h2>Você ouviu ${esc(album.nome)} inteiro</h2><p>${vezes > 1 ? `É a ${vezes}ª vez. ` : ''}${plural(album.lista.length, 'faixa', 'faixas')}, ${tempo(album.duracao)}.</p><div class="fim-nota"></div><div class="botoes"><button type="button" class="bt forte de-novo">Ouvir de novo</button><button type="button" class="bt leve sair">Voltar para Ouvindo</button></div>`;
  const tinha = notaDe('album', album.id); $('.fim-nota', f).append(el(`<b>${tinha ? 'Sua nota ainda é essa?' : 'Que nota você dá?'}</b>`), estrelas('album', album.id, `Nota de ${album.nome}`));
  f.hidden = false; raiz.classList.add('no-fim'); requestAnimationFrame(() => f.classList.add('on'));
  const some = cancelaFim;
  $('.de-novo', f).onclick = () => { some(); tocarAlbum({ ...album, escuta: null }, { recomecar: true }); }; $('.sair', f).onclick = () => { some(); fimDe = null; som.parar(); location.hash = '#/'; };
}
function cancelaFim() { const f = $('.toc-fim', raiz); f.classList.remove('on'); f.hidden = true; raiz.classList.remove('no-fim'); }
addEventListener('keydown', (e) => {
  if (tv || !som.album || e.target.closest?.('input,textarea,select,dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && !e.target.closest?.('button,a')) { e.preventDefault(); alternar(); } else if (aberto && e.key === 'Escape') voltar(); else if (aberto && e.key === 'v') $('.visao', raiz).click();
});
