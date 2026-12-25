/* A TV: abas em cima, telas embaixo, toca-discos em tela cheia e paineis por cima. As teclas chegam todas aqui e vao para a camada da frente.
   Setas andam, OK escolhe, Voltar volta um nivel. Ver foco.js para o jeito que o foco anda. */
import { $, S, api, aplicarPrefs, aviso, el, esc, espera, ic, prefs, relogio } from '../js/nucleo.js';
import { titulosDe, temLados, discosDe } from '../js/lados.js';
import { som } from '../js/som.js';
import { abre, alternar, fecha, montarTocador, segueAgulha } from '../js/tocador.js';
import { notaDe } from '../js/gosto.js';
import { Fileira, Lista, Tela } from './foco.js';
import { abrirPainel, fecharPainel, pedirNota, pilha } from './painel.js';
import { opcoesFaixa, telaAjustes, telaAlbum, telaAlbuns, telaArtista, telaBuscar, telaErro, telaOuvindo, telaPlaylist, telaPlaylists, tinge } from './telas.js';
import { VitrolaTV } from './vitrola.js';

S.passos = 0;
const App = window.WaveApp, palco = $('#palco'), abasEl = $('#abas'), toc = $('#tocador'), corpo = document.body;
const ABAS = [['', 'Ouvindo', telaOuvindo], ['albuns', 'Álbuns', telaAlbuns], ['playlists', 'Playlists', telaPlaylists], ['buscar', 'Buscar', telaBuscar], ['ajustes', 'Ajustes', () => telaAjustes(sobre)]];
let abas, tela = null, naAba = true, rota = null, pedido = 0, voltando = false; const guardadas = new Map();      // telas por endereco: voltar devolve o foco onde estava
const tocando = () => corpo.classList.contains('com-tocador');

/* ---------------- abas */
function montarAbas() {
  const itens = ABAS.map(([r, nome]) => ({ el: el(`<div class="aba">${nome}</div>`), rota: r, ok: () => { if (rota === r) desce(); else trocaAba(r); } })), agora = { el: el('<div class="aba agora" hidden><i></i><span></span></div>'), ok: () => { location.hash = '#/tocando'; } };
  const p = el('<div class="pilula"></div>'); p.append(...itens.map((i) => i.el)); abasEl.append(p, agora.el); abas = new Fileira(abasEl, itens); abas.agora = agora; abas.fixos = itens;
}
function trocaAba(r) { const h = '#/' + r; if (location.hash === h || !location.hash && !r) ir(); else location.replace(h); }
function chipAgora() {
  const a = som.album, g = abas.agora, tem = !!a; if (g.el.hidden === tem) { g.el.hidden = !tem; const c = abas.c; abas.itens = tem ? [...abas.fixos, g] : abas.fixos; if (c >= abas.itens.length) { abas.foca(false); abas.c = 0; if (naAba) abas.foca(true); } } if (!tem) return;
  const t = som.faixa.nome, s = g.el.querySelector('span'); if (s.textContent !== t) { s.textContent = t; g.el.querySelector('i').style.backgroundImage = `url("${som.disco.capa ? `/capas/${som.disco.capa}-p.jpg` : ''}")`; } g.el.classList.toggle('tocando', som.querTocar);
}
const sobe = () => { if (tela) tela.topo(); naAba = true; abas.foca(true); };
const desce = () => { if (!tela || !tela.f) return; abas.foca(false); naAba = false; tela.foca(true); };

/* ---------------- telas e enderecos */
async function ir() {
  if (!S.user) return; let [, r = '', arg = ''] = location.hash.match(/^#\/([a-z]*)\/?(.*)$/) || []; if (r === 'tocando') { if (pilha.length) while (pilha.length) fecharPainel(); acorda(); await abre(); focaToc(null); acorda(); if (!tela) mostraTela('', ''); return; }
  if (r === 'contas' || r === 'favoritos') { r = ''; } fecha(); acesa(); await mostraTela(r, arg);
}
async function mostraTela(r, arg) {
  const chave = r + '/' + arg, aba = ABAS.findIndex(([x]) => x === r), p = ++pedido, mesma = tela && tela.chave === chave; if (tela) guardadas.set(tela.chave, onde(tela)); const volta = (voltando || mesma) && guardadas.get(chave); voltando = false; while (pilha.length) fecharPainel();
  if (aba >= 0) { abas.fixos.forEach((i, k) => i.el.classList.toggle('esta', k === aba)); } rota = r; corpo.classList.toggle('sub', aba < 0);
  let nova; const t0 = setTimeout(() => { if (p === pedido) corpo.classList.add('buscando'); }, 350);
  try { nova = aba >= 0 ? await ABAS[aba][2]() : r === 'album' ? await telaAlbum(+arg) : r === 'artista' ? await telaArtista(decodeURIComponent(arg)) : r === 'playlist' ? await telaPlaylist(arg) : await telaOuvindo(); } catch (e) { nova = telaErro(e, () => mostraTela(r, arg)); } finally { clearTimeout(t0); if (p === pedido) corpo.classList.remove('buscando'); } if (p !== pedido) return;
  nova.chave = chave; const antes = tela; if (antes) antes.foca(false); tela = nova; tela.aoRolar = (y) => corpo.classList.toggle('rolado', y > 8); corpo.classList.remove('rolado');
  if (volta) { tela.r = Math.min(volta.r, Math.max(0, tela.fs.length - 1)); tela.fs.forEach((f, i) => { const c = volta.cs[i]; if (c === undefined) return; if (f instanceof Fileira) f.c = Math.min(c, f.itens.length - 1); else { f.c = Math.min(c, f.dados.length - 1); f.janela(); } }); }
  palco.append(tela.el); if (tela.cores) corpo.style.setProperty('--topo', tela.cores.texto); else corpo.style.removeProperty('--topo'); const h = tela.corDoTopo; if (h) corpo.style.setProperty('--topo', h.texto);
  if (antes && !mesma) { void tela.el.offsetWidth; tela.el.classList.add('entra'); setTimeout(() => antes.el.remove(), 230); } else if (antes) antes.el.remove();
  if (aba < 0) naAba = false; if (naAba) { abas.foca(false); abas.c = Math.max(0, aba); abas.foca(!tocando()); tela.rola(false); } else { abas.foca(false); if (aba >= 0) abas.c = aba; if (tela.f) tela.foca(!tocando()); else if (aba >= 0) sobe(); }
}
const onde = (t) => ({ r: t.r, cs: t.fs.map((f) => f.c) });

/* ---------------- toca-discos: com os botoes escondidos, OK pausa e as setas mostram os botoes; baixo leva as faixas */
let focoToc = null, calmaT = 0; const CALMA = 5000;
const visivel = (e) => e && !e.hidden && !e.disabled && !e.closest('[hidden]');
const fileirasToc = () => (toc.classList.contains('no-fim') ? [['.fim-nota'], ['.de-novo', '.sair']] : [['.virar'], ['.fio'], ['.anterior', '.play', '.proxima', '.toc-gosto .coracao', '.visao'], ['.faixas', '.avaliar']]).map((l) => l.map((s) => $(s, toc)).filter(visivel)).filter((l) => l.length);
function focaToc(e) { if (focoToc) focoToc.classList.remove('foco'); focoToc = e; if (e) e.classList.add('foco'); }
const padraoToc = () => $('.virar:not([hidden])', toc) || (toc.classList.contains('no-fim') ? $('.de-novo', toc) : $('.play', toc));
function acorda() { toc.classList.remove('quieto'); if (!focoToc || !visivel(focoToc) || !toc.contains(focoToc)) focaToc(padraoToc()); clearTimeout(calmaT); calmaT = setTimeout(() => { if (!tocando() || pilha.length || !som.querTocar || toc.classList.contains('no-fim')) { if (tocando()) acorda(); return; } toc.classList.add('quieto'); focaToc($('.play', toc)); }, CALMA); acesa(); }
function teclaToc(dir, ok) {
  const quieto = toc.classList.contains('quieto'); if (!focoToc || !visivel(focoToc)) focaToc(padraoToc()); acorda();
  if (ok) { const e = quieto ? $('.play', toc) : focoToc; if (e.matches('.faixas')) painelFaixas(); else if (e.matches('.avaliar')) { const f = som.faixa; pedirNota('faixa', f.id, f.nome, som.disco.cores); } else if (e.matches('.fim-nota')) { const a = som.album; if (a) pedirNota('album', a.id, a.nome, a.cores); } else if (e.matches('.fio')) alternar(); else e.click(); setTimeout(() => { if (tocando() && !visivel(focoToc)) focaToc(padraoToc()); }, 60); return; }
  if (quieto) { if (dir === 'baixo') painelFaixas(); return; } const fs = fileirasToc(), r = fs.findIndex((l) => l.includes(focoToc)), l = fs[r]; if (!l) { focaToc(padraoToc()); return; }
  if (dir === 'esq' || dir === 'dir') { if (focoToc.matches('.fio')) { som.irPara(Math.max(som.antes[som.i], Math.min(som.antes[som.i] + som.faixa.duracao - 1, som.noAlbum + (dir === 'dir' ? 10 : -10)))); segueAgulha(); return; } const e = l[l.indexOf(focoToc) + (dir === 'dir' ? 1 : -1)]; if (e) focaToc(e); return; }
  const n = fs[r + (dir === 'baixo' ? 1 : -1)]; if (n) focaToc(n.includes($('.play', toc)) ? $('.play', toc) : n[0]); else if (dir === 'baixo' && !toc.classList.contains('no-fim')) painelFaixas();
}
function painelFaixas() {
  const a = som.album; if (!a) return; const lista = som.modo === 'lista', um = lista || discosDe(a.lista).length < 2, tits = lista ? {} : Object.fromEntries(Object.entries(titulosDe(a.lista, temLados(prefs()))).map(([i, x]) => [i, el(`<div class="titulo-parte"><b>${x.nome}</b></div>`)]));
  const t = abrirPainel(lista ? a.nome : 'Faixas', som.disco.cores, (p) => { const l = new Lista(el('<div class="lista"></div>'), a.lista, { c: som.i, titulos: tits, altura: lista ? 3.6 : 3, desenha: (f, i) => el(`<div class="faixa ${i === som.i ? 'atual' : ''} ${som.podeFaixa(i) ? '' : 'ainda-nao'}"><i>${i === som.i ? ic('ouvindo') : um ? i + 1 : f.n || i + 1}</i><span><b>${esc(f.nome)}</b>${f.alb ? `<small>${esc(f.artista || f.alb.artista)}</small>` : ''}</span><u>${relogio(f.duracao)}</u></div>`),
    ok: (f, i) => { if (!som.podeFaixa(i)) { aviso('Ouvindo o álbum, não dá para pular. Esta ainda não tocou.'); return; } fecharPainel(t); som.irFaixa(i); segueAgulha(); acorda(); }, opcoes: (f) => opcoesFaixa(f, f.alb || a) }); p.rolo.append(l.el); p.poe([l]); }, 'largo'); t.aoFechar = acorda;
}

/* ---------------- teclas */
const SETA = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esq', ArrowRight: 'dir' }; let ultima = 0;
function tecla(k) {
  if (k.ctrlKey || k.altKey || k.metaKey) return; const dir = SETA[k.key], ok = k.key === 'Enter' || k.key === 'Select', campo = k.target.tagName === 'INPUT', come = () => { k.preventDefault(); k.stopImmediatePropagation(); };
  if (k.key === 'MediaPlayPause' || k.key === 'MediaPlay' || k.key === 'MediaPause') { come(); alternar(k.key === 'MediaPlay' ? true : k.key === 'MediaPause' ? false : undefined); if (tocando()) acorda(); return; } if (k.key === 'MediaTrackNext') { come(); som.proxima(); segueAgulha(); return; } if (k.key === 'MediaTrackPrevious') { come(); som.anterior(); segueAgulha(); return; }
  if (k.key === 'Escape' || k.key === 'GoBack' || k.key === 'BrowserBack' || k.key === 'Backspace' && !campo && !(tela && tela.digita && !tocando())) { come(); voltar(); return; }
  if (!S.user) { teclaEntrar(k, dir, ok, come); return; } if (!dir && !ok) { if (tela && tela.digita && !tocando() && !pilha.length && (k.key.length === 1 || k.key === 'Backspace')) { come(); tela.digita(k.key); } return; }
  come(); const t = performance.now(); if (k.repeat && (ok || t - ultima < 95)) return; ultima = t;      // tecla presa: no maximo umas dez casas por segundo, senao a TV acumula atraso
  const p = pilha[pilha.length - 1]; if (p) { if (ok) p.ok(); else if (p.tecla(dir, k.repeat) === false && dir === 'esq') fecharPainel(p); return; }
  if (tocando()) { teclaToc(dir, ok); return; }
  if (naAba) { if (ok) abas.ok(); else if (dir === 'baixo') desce(); else if (dir !== 'cima') { const c = abas.c; abas.tecla(dir); const i = abas.item; if (abas.c !== c && i.rota !== undefined) { clearTimeout(tecla.t); tecla.t = setTimeout(() => { if (naAba && abas.item === i && rota !== i.rota) trocaAba(i.rota); }, 220); } } return; }      // parar numa aba ja mostra a tela dela
  if (!tela) return; if (ok) { tela.ok(); return; } if (tela.tecla(dir, k.repeat) === false && dir === 'cima' && !corpo.classList.contains('sub')) sobe();
}
/* Voltar: painel, toca-discos, pagina, abas. Devolve false quando nao ha mais para onde voltar: o app da TV sai */
function voltar() {
  if (pilha.length) { fecharPainel(); return true; } if (!S.user) return false; voltando = true; if (tocando()) { $('.fechar', toc).click(); return true; }
  if (corpo.classList.contains('sub')) { if (S.passos > 0) history.back(); else location.replace('#/'); return true; } voltando = false; if (!naAba) { sobe(); return true; } if (rota !== '') { abas.foca(false); abas.c = 0; abas.foca(true); trocaAba(''); return true; } return false;
}

/* ---------------- entrar */
function telaEntrar(primeira) {
  tela = null; palco.replaceChildren(tinge(el(`<form class="entrar"><h1>Waveviwer</h1><p>${primeira ? 'Crie a primeira conta pelo celular ou computador. Depois entre aqui com ela.' : 'Entre com a sua conta. OK abre o teclado.'}</p>${primeira ? '' : '<input name="username" placeholder="Usuário" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32"><input name="password" type="password" placeholder="Senha" autocomplete="current-password">'}<p class="erro" role="alert"></p><button class="bt forte">${primeira ? 'Já criei' : 'Entrar'}</button></form>`), { fundo: '#17324d', texto: '#f3f6fb', texto2: '#b4c3d4', forte: '#ff8e5e', no_forte: '#2a0f04', corpo: '#23486b', corpo2: '#10263c', na_corpo: '#f3f6fb', claro: false }));
  const f = $('form', palco); f.elements[0].focus(); f.onsubmit = async (e) => { e.preventDefault(); if (primeira) { location.reload(); return; } const b = $('button', f), er = $('.erro', f); b.disabled = true; er.textContent = ''; try { S.user = (await api('POST', '/api/login', { username: f.username.value, password: f.password.value })).user; entrou(); } catch (x) { er.textContent = x.message; b.disabled = false; b.focus(); } };
}
function teclaEntrar(k, dir, ok, come) { const l = [...palco.querySelectorAll('input,button')], i = l.indexOf(document.activeElement); if (dir === 'cima' || dir === 'baixo') { come(); (l[Math.max(0, Math.min(l.length - 1, i + (dir === 'baixo' ? 1 : -1)))] || l[0]).focus(); } else if (ok && i >= 0 && i < l.length - 1 && l[i].value) { come(); const n = l[i + 1]; if (n.tagName === 'BUTTON') n.click(); else n.focus(); } }

/* ---------------- tela acesa so enquanto toca com o toca-discos aberto */
let trava = null;
async function acesa() {
  const quer = tocando() && som.querTocar; try { if (App && App.acesa) App.acesa(!!quer); } catch { /* casca antiga */ } if (!('wakeLock' in navigator)) return;
  try { if (quer && !trava && !document.hidden) { trava = await navigator.wakeLock.request('screen'); trava.addEventListener('release', () => { trava = null; }); } else if (!quer && trava) { const t = trava; trava = null; await t.release(); } } catch { /* sem permissao */ }
}
/* ---------------- numeros para achar problema sem adivinhar */
let quadros = '';
/* conta os quadros do braco enquanto o disco entra: ele ja anda quadro a quadro, entao medir nao custa nada */
class Vitrola extends VitrolaTV {
  por(o) { this.q = { n: 0, ms: 0, pior: 0, ate: performance.now() + 4000 }; return super.por(o); }
  quadro(t) { const q = this.q; if (q && this.antes) { const d = t - this.antes; q.n++; q.ms += d; q.pior = Math.max(q.pior, d); if (q.n > 9) quadros = `${Math.round(1000 * q.n / q.ms)} quadros por segundo, pior espera ${Math.round(q.pior)} ms`; if (t > q.ate) this.q = null; } return super.quadro(t); }
}
function sobre() {
  let placa = 'não informada'; try { const c = document.createElement('canvas'), g = c.getContext('webgl'), i = g && g.getExtension('WEBGL_debug_renderer_info'); placa = !g ? 'sem 3D' : i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch { /* sem 3D */ }
  return [['Navegador', (navigator.userAgent.match(/Chrome\/([\d.]+)/) || [, navigator.userAgent])[1]], ['Placa de vídeo', placa], ['Tela', `${innerWidth} x ${innerHeight}, escala ${devicePixelRatio}`], ['Processadores', navigator.hardwareConcurrency || '?'], ['Última troca de disco', quadros || 'toque um álbum e volte aqui'], ['App', App && App.versao ? App.versao() : 'navegador']];
}

/* ---------------- comecar */
function entrou() { aplicar(); abasEl.hidden = false; palco.replaceChildren(); naAba = false; ir(); }      // abre ja no Continuar: um OK e a musica toca
function aplicar() { aplicarPrefs(); document.documentElement.dataset.tema = 'escuro'; document.documentElement.classList.add('sem-vidro'); }
async function comecar() {
  let s; try { s = await api('GET', '/api/state'); } catch (e) { $('#carregando').remove(); palco.append(el(`<div class="vazio"><h1>Sem conexão</h1><p>${esc(e.message)}</p></div>`)); await espera(6000); location.reload(); return; } $('#carregando').remove(); S.user = s.user; aplicar(); addEventListener('wv-tema', () => { document.documentElement.dataset.tema = 'escuro'; });
  montarAbas(); montarTocador(toc, el('<div></div>'), { Vitrola }); $('.toc-botoes', toc).append($('.toc-gosto', toc), $('.visao', toc));
  addEventListener('keydown', tecla, true); addEventListener('hashchange', () => { S.passos++; ir(); }); addEventListener('wv-saiu', () => location.reload()); addEventListener('tv-refaz', () => { if (rota !== null && !tocando()) { const [r, a] = [rota, tela ? tela.chave.slice(rota.length + 1) : '']; mostraTela(r, a); } });
  let faixa = null; som.addEventListener('mudou', () => { chipAgora(); acesa(); if (tocando() && !som.querTocar) toc.classList.remove('quieto'); const f = som.album && som.faixa.id; if (f !== faixa) { faixa = f; const l = tela && tela.lista; if (l) l.dados.forEach((x, i) => { const n = l.no(i); if (n) n.classList.toggle('atual', x.id === f); }); } }); som.addEventListener('fim', () => { setTimeout(() => { if (tocando()) { toc.classList.remove('quieto'); focaToc(null); acorda(); } }, 2600); });
  let pedindo = false;                                         // apareceu "Virar para o disco 2": o foco vai para ele, e um OK vira
  new MutationObserver(() => { const v = visivel($('.virar', toc)); if (v !== pedindo) { pedindo = v; if (v) focoToc && focaToc(null); } if (tocando() && (!focoToc || !visivel(focoToc))) acorda(); }).observe(toc, { attributes: true, subtree: true, attributeFilter: ['hidden', 'class'] });
  Object.assign(window, { __wvVoltar: voltar, __wvPausar: () => { if (som.querTocar) alternar(false); }, __wvTecla: (key) => dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true })), tvEstado: () => ({ rota, naAba, r: tela && tela.r, c: tela && tela.f && tela.f.c, y: tela && tela.y }) }); void notaDe; void Tela;
  if (S.user) entrou(); else telaEntrar(s.setup_needed);
}
comecar();
