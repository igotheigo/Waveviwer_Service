/* Modo TV: o app inteiro com o controle remoto (setas, OK e Voltar) e o toca-discos em tela cheia.
   Liga sozinho na TV; em qualquer aparelho da para ligar ou desligar nos Ajustes (vale so para aquele aparelho).

   O foco anda por zonas: a pagina e a barra de baixo. Esquerda e direita ficam na mesma fileira; cima e baixo vao para a fileira mais
   perto, na mesma coluna; so no fim da pagina o foco passa para a barra. Assim ele nao fica pulando entre o menu e o conteudo.
   Tocando, os botoes somem depois de alguns segundos e fica so o disco; qualquer tecla traz de volta. */
import { $, $$, S, aviso, reduz } from './nucleo.js';
import { alternar } from './tocador.js';
import { som } from './som.js';

const App = window.WaveApp;                                   // a casca do Android (pasta android/)
const CALMA = 6000;                                           // sem tecla por este tempo, o tocador fica so com o disco
const le = () => { try { return localStorage.getItem('wv-tv') || 'auto'; } catch { return 'auto'; } };
const naTV = () => { try { if (App && App.tv && App.tv()) return true; } catch { /* casca antiga */ } return /android tv|googletv|google tv|mibox|mitv|aft[a-z]|bravia|smart-?tv|smarttv|tizen|web0s|webos|crkey|shield/i.test(navigator.userAgent); };
export const escolhaTV = le;
export const ehTV = () => { const v = le(); return v === 'sim' || v !== 'nao' && naTV(); };
export function escolherTV(v) { try { localStorage.setItem('wv-tv', v); } catch { /* sem memoria */ } aplicar(); }

const raizHtml = document.documentElement; let ligado = false, coluna = null, ultimo = null, chegou = false, voltou = false, calmaT = 0, trava = null;
function aplicar() {
  const era = ligado; ligado = ehTV(); raizHtml.classList.toggle('tv', ligado); if (!ligado) { mostrar(); clearTimeout(calmaT); }
  if (ligado && /android/i.test(navigator.userAgent)) window.wv?.v.braco3d?.aliviar();      // caixa de TV: braco 3D no modo leve
  if (era !== ligado) dispatchEvent(new Event('resize')); acordada();
}

/* ---------------- o que pode receber o foco agora */
const tocando = () => document.body.classList.contains('com-tocador');
const vale = (e) => !e.disabled && !e.closest('[hidden],[inert],[aria-hidden=true],.v-pega,.vol,.linha2 .mais') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const ALVO = 'a[href],button,input,select,[role=slider],[tabindex="0"]';
const dentro = (raiz) => (raiz ? $$(ALVO, raiz).filter(vale) : []);
function zonas() {                                            // de cima para baixo
  const folhas = $$('dialog[open]'); if (folhas.length) return [folhas[folhas.length - 1]];
  if (tocando()) return [$('#tocador')];
  const pagina = $$('main .tela').find((t) => !t.hidden); return [pagina, $('#pe')].filter(Boolean);
}
/* onde o foco estava em cada tela: as telas sao redesenhadas, entao guarda uma assinatura e nao o elemento */
const lembra = {}, assina = (e) => e.getAttribute('href') || [e.className, e.closest('[data-id]')?.dataset.id, ...['i', 'mais', 'n', 'v', 'k'].map((k) => e.dataset[k])].join('|'), tela = () => S.rota + '/' + (S.arg || '');
const lembrado = (z) => { const m = z.classList.contains('tela') && lembra[tela()]; return m && dentro(z).find((e) => assina(e) === m); };
const caixa = (e) => { const r = e.getBoundingClientRect(); return { e, r, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
const mesmaFileira = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.4 * Math.min(a.height, b.height);
function padrao(zona) {                                       // por onde comecar em cada tela
  const l = dentro(zona); if (!l.length) return null; const acha = (s) => l.find((e) => e.matches(s));
  if (zona.id === 'tocador') return acha('.virar') || acha('.de-novo') || acha('.play') || l[0];
  if (zona.id === 'pe') return acha('[aria-current]') || l[0];
  if (zona.tagName === 'DIALOG') return acha('[aria-current]') || l.find((e) => !e.classList.contains('fechar')) || l[0];
  return acha('.toca') || l.find((e) => e.matches('.cartao')) || l[0];
}
function focar(e, guarda = true) {
  if (!e) return; e.focus({ preventScroll: true }); if (document.activeElement !== e) return; const c = caixa(e); if (guarda) coluna = c.x; ultimo = { zona: zonas().find((z) => z.contains(e)), r: c.r, e };
  if (ultimo.zona && ultimo.zona.classList.contains('tela')) lembra[tela()] = assina(e);
  if (ultimo.zona && ultimo.zona.id === 'pe') return; const z = ultimo.zona, topo = z && z.classList.contains('tela') && c.r.bottom + z.scrollTop < innerHeight - $('#pe').offsetHeight - 24;
  const calmo = reduz() ? 'auto' : 'smooth'; if (topo) z.scrollTo({ top: 0, behavior: calmo }); e.scrollIntoView({ block: topo ? 'nearest' : 'center', inline: 'center', behavior: calmo });      // o que cabe na primeira tela aparece com o titulo da pagina
}
function anda(dir) {
  const zs = zonas(), a = document.activeElement, zi = zs.findIndex((z) => z.contains(a)); if (zi < 0 || !vale(a)) { garante(true); return; }
  const z = zs[zi], eu = caixa(a), outros = dentro(z).filter((e) => e !== a && !e.contains(a) && !a.contains(e)).map(caixa);
  if (dir === 'esq' || dir === 'dir') {
    const l = outros.filter((o) => mesmaFileira(o.r, eu.r) && (dir === 'dir' ? o.x > eu.x + 2 : o.x < eu.x - 2)).sort((p, q) => Math.abs(p.x - eu.x) - Math.abs(q.x - eu.x)); if (l.length) focar(l[0].e); return;
  }
  const desce = dir === 'baixo', dist = (o) => (desce ? o.r.top - eu.r.bottom : eu.r.top - o.r.bottom);
  const l = outros.filter((o) => (desce ? o.y > eu.y + 2 : o.y < eu.y - 2) && !mesmaFileira(o.r, eu.r)).sort((p, q) => dist(p) - dist(q));
  if (l.length) { const perto = l[0], x = coluna ?? eu.x, fila = l.filter((o) => mesmaFileira(o.r, perto.r)).sort((p, q) => longeDe(p.r, x) - longeDe(q.r, x)); focar(fila[0].e, false); return; }
  const viz = zs[zi + (desce ? 1 : -1)]; if (!viz) return; focar(lembrado(viz) || padrao(viz));
}
const longeDe = (r, x) => (x < r.left ? r.left - x : x > r.right ? x - r.right : 0) + Math.abs((r.left + r.right) / 2 - x) / 1000;
/* a tela mudou ou o foco se perdeu: volta para onde estava nela, ou para o comeco */
function garante(ja = false) {
  if (!ligado || !S.user && !$('#entrar form') || document.hidden) return; const zs = zonas(), a = document.activeElement; if (!ja && !chegou && a && a !== document.body && zs.some((z) => z.contains(a) && z !== a) && vale(a)) return;
  const z = zs[0]; if (!z || !dentro(z).length) return; let e = !chegou || voltou || !S.arg ? lembrado(z) : null; chegou = voltou = false;      // abrir um album comeca no botao de ouvir; voltar a ele, onde estava
  if (!e && ultimo && ultimo.zona === z && !ultimo.e.isConnected) { const x = (ultimo.r.left + ultimo.r.right) / 2, y = (ultimo.r.top + ultimo.r.bottom) / 2; e = dentro(z).map(caixa).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0]?.e; }
  focar(e || padrao(z));
}

/* ---------------- toca-discos em tela cheia: os botoes somem sozinhos */
const T = () => $('#tocador');
function mostrar() { T()?.classList.remove('quieto'); }
function acalma() {
  clearTimeout(calmaT); if (!ligado) return; calmaT = setTimeout(() => {
    if (!tocando() || $('dialog[open]') || !som.querTocar || $('.editando')) { acalma(); return; } T().classList.add('quieto'); $('.play', T()).focus({ preventScroll: true });
  }, CALMA);
}
/* tela acesa enquanto toca com o toca-discos aberto; parou, a TV pode descansar */
async function acordada() {
  const quer = ligado && tocando() && som.querTocar;
  try { if (App && App.acesa) App.acesa(!!quer); } catch { /* casca antiga */ }
  if (!('wakeLock' in navigator)) return;
  try { if (quer && !trava && !document.hidden) { trava = await navigator.wakeLock.request('screen'); trava.addEventListener('release', () => { trava = null; }); } else if (!quer && trava) { const t = trava; trava = null; await t.release(); } } catch { /* sem permissao: a tela segue a regra do aparelho */ }
}

/* ---------------- teclas */
const SETA = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esq', ArrowRight: 'dir' };
function tecla(k) {
  if (!ligado || k.ctrlKey || k.altKey || k.metaKey) return; const a = document.activeElement, dir = SETA[k.key], ok = k.key === 'Enter', come = () => { k.preventDefault(); k.stopImmediatePropagation(); };
  const quieto = T().classList.contains('quieto'); mostrar(); acalma();
  if (k.key === 'MediaPlayPause' || k.key === 'MediaPlay' || k.key === 'MediaPause') { come(); alternar(k.key === 'MediaPlay' ? true : k.key === 'MediaPause' ? false : undefined); return; }
  if (k.key === 'MediaTrackNext') { come(); som.proxima(); return; } if (k.key === 'MediaTrackPrevious') { come(); som.anterior(); return; }
  if (k.key === 'GoBack' || k.key === 'BrowserBack' || k.key === 'Escape') { if (voltarTV()) come(); return; }
  if (!dir && !ok) return; raizHtml.classList.add('com-controle');
  if (quieto && dir) { come(); return; }                       // a primeira seta so mostra os botoes
  const nota = a && a.matches('.estrelas') ? a : null;         // as estrelas so mudam depois de um OK: passar por cima nao da nota
  if (ok) { if (nota) { come(); if (nota.classList.toggle('editando')) aviso('Esquerda e direita mudam a nota. OK confirma.'); } else if (a && a.matches('input[type=checkbox]')) { come(); a.click(); } return; }
  if (nota && nota.classList.contains('editando')) { if (dir === 'esq' || dir === 'dir') return; come(); nota.classList.remove('editando'); anda(dir); return; }
  if (a && a.matches('.fio') && (dir === 'esq' || dir === 'dir')) return;      // na linha do tempo, esquerda e direita andam na musica
  if (a && a.matches('input:not([type=checkbox])') && a.value && (dir === 'esq' ? a.selectionStart > 0 : dir === 'dir' && a.selectionStart < a.value.length)) return;
  come(); anda(dir);
}
/* Voltar: fecha o que estiver aberto; na tela inicial devolve false e o app da TV sai */
export function voltarTV() {
  const e = $('.editando'); if (e) { e.classList.remove('editando'); return true; }
  const d = $$('dialog[open]').pop(); if (d) { d.dispatchEvent(new Event('cancel', { cancelable: true })); return true; }
  voltou = true; if (tocando()) { $('#tocador .fechar').click(); return true; }
  if (!S.user) return voltou = false; const barra = $('#pe'), raizes = ['lobby', 'albuns', 'playlists', 'ajustes'].includes(S.rota) && !S.arg;
  if (ligado && raizes && !barra.contains(document.activeElement)) { voltou = false; focar(padrao(barra)); return true; }      // primeiro Voltar leva para a barra, sem ter de descer a pagina toda
  if (S.rota === 'lobby') return voltou = false; if (raizes) { location.hash = '#/'; return true; } if (S.passos > 0) history.back(); else location.hash = '#/'; return true;
}

export function montarTV() {
  aplicar(); addEventListener('keydown', tecla, true); addEventListener('pointerdown', () => { raizHtml.classList.remove('com-controle'); mostrar(); acalma(); }, true); addEventListener('pointermove', () => { if (T().classList.contains('quieto')) mostrar(); acalma(); }, true);
  addEventListener('focusout', (e) => { if (e.target.classList?.contains('editando')) e.target.classList.remove('editando'); });
  setInterval(garante, 250); addEventListener('hashchange', () => { chegou = ligado; mostrar(); acalma(); setTimeout(acordada, 50); }); som.addEventListener('mudou', () => { if (!som.querTocar) mostrar(); acordada(); }); document.addEventListener('visibilitychange', acordada);
  Object.assign(window, { __wvVoltar: () => voltarTV(), __wvPausar: () => { if (som.querTocar) alternar(false); }, __wvTecla: (key) => dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true })) });
  acalma();
}
