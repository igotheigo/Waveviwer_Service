/* O que todas as telas usam: estado, pedidos ao servidor, avisos, folhas (paineis), icones e formatos. */
import { Mola, Rastro, elastico, pedirCalma, projeta, reduz } from './mola.js';
export { Mola, Rastro, elastico, projeta, reduz };
export const S = { user: null, local: null };
export const prefs = () => (S.user && S.user.prefs) || {};
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

export class ErroApi extends Error { constructor(msg, status) { super(msg); this.status = status; } }
const SEM_REDE = 'Sem conexão com o Waveviwer. Confira a internet e o Tailscale.', prazo = (ms) => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {});
/* S.local (baixados.js) so existe no celular que tem algo baixado: sem rede ele responde no lugar do servidor. extra.direto = so o servidor serve */
export async function api(metodo, url, corpo, { direto, limite, ...extra } = {}) {
  let r, d; const g = !direto && S.local;
  if (g && (g.semRede || g.fila(metodo, url))) { const era = g.semRede, v = await g.fora(metodo, url, corpo); if (v !== undefined) { if (!era) g.entregar(); return v; } }
  try { r = await fetch(url, { method: metodo, credentials: 'same-origin', headers: { 'X-WV': '1', ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo), ...(g || limite ? prazo(limite || (g.semRede ? 4000 : 15000)) : {}), ...extra }); if (g) { if (r.status > 501 && r.status < 505) throw 0; if (r.ok) d = await r.json(); } }
  catch { if (g) { g.caiu(); const v = await g.fora(metodo, url, corpo); if (v !== undefined) return v; } throw new ErroApi((g && g.motivo(url)) || SEM_REDE, 0); }
  d ??= await r.json().catch(() => null);
  if (!r.ok || !d) {
    if (r.status === 401 && S.user) { S.user = null; dispatchEvent(new Event('wv-saiu')); }
    throw new ErroApi((d && d.error) || 'O servidor não respondeu direito. Tente de novo.', r.ok ? 500 : r.status);
  }
  if (g) { if (g.semRede) g.voltou(); await g.chegou(metodo, url, corpo, d).catch(() => {}); }
  return d;
}

let guardaT = 0, pend = {};
export function guardarPrefs(p) {             // aplica na hora, grava em seguida (junta varias mudancas)
  if (!S.user) return;
  Object.assign(S.user.prefs, p); Object.assign(pend, p); aplicarPrefs(); clearTimeout(guardaT);
  guardaT = setTimeout(() => { const q = pend; pend = {}; api('PATCH', '/api/me/prefs', q).catch((e) => { if (e.status) aviso(e.message); }); }, 350);
}
const escuro = matchMedia('(prefers-color-scheme: dark)');
export function aplicarPrefs() {
  let t = prefs().tema;
  try { if (t) localStorage.setItem('wv-tema', t); else t = localStorage.getItem('wv-tema'); } catch { /* sem memoria no navegador */ }
  const r = document.documentElement; t = t || 'auto';
  r.dataset.tema = t === 'auto' ? (escuro.matches ? 'escuro' : 'claro') : t;
  pedirCalma(prefs().reduz_movimento); r.classList.toggle('sem-movimento', !!prefs().reduz_movimento); r.classList.toggle('sem-vidro', !!prefs().reduz_transparencia);
  dispatchEvent(new Event('wv-tema'));
}
escuro.addEventListener('change', aplicarPrefs);
export const corDaPagina = (cor) => { if (!document.body.classList.contains('com-tocador')) corDaBarra(cor); };      // com o tocador aberto, a barra do celular e dele
export const corDaBarra = (cor) => { $('meta[name=theme-color]').content = cor || (document.documentElement.dataset.tema === 'escuro' ? '#0d0d0f' : '#ffffff'); };

/* ---------------- cores do album: pintam qualquer pedaco da tela */
export function despinta(e) { e.removeAttribute('style'); e.classList.remove('pintado'); return e; }
export function pinta(e, c) { for (const k of ['fundo', 'texto', 'texto2', 'forte', 'no_forte', 'corpo', 'corpo2', 'na_corpo']) e.style.setProperty('--' + k.replace('_', '-'), c[k]); e.style.setProperty('--ponta', c.forte); e.style.colorScheme = c.claro ? 'light' : 'dark'; e.classList.add('pintado'); return e; }
/* cores que ja apareceram em alguma lista ('album:12', 'lista:5'): a pagina abre direto com a cor dela, sem mostrar antes a do album anterior */
const CORES = new Map();
export const aprenderCores = (tipo, l) => { for (const x of l) { const c = x && (x.cores || x.capas?.[0]?.cores); if (c) CORES.set(`${tipo}:${x.id}`, c); } };
export const abrirComCor = (e, chave, outra) => { const c = CORES.get(chave); if (outra) { if (c) pinta(e, c); else despinta(e); } if (c) corDaPagina(c.fundo); };
/* A cor troca de uma vez, nunca com transition no fundo: no Android, pedacos da tela ficavam presos na cor antiga. Onde a troca pede suavidade
   (o tocador), a cor velha fica numa folha por cima do fundo, atras de tudo, que some por opacidade */
export function repinta(e, c, suave) {
  const velha = suave && !reduz() && getComputedStyle(e).backgroundColor; e.querySelector(':scope>.cor-velha')?.remove(); pinta(e, c); if (!velha) return;
  const f = el('<i class="cor-velha" aria-hidden="true"></i>'); f.style.background = velha; e.append(f); f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
}
export const urlCapa = (h, t = 'p') => `/capas/${h}-${t}.jpg`;
/* sem capa: um desenho feito so das cores e do nome, igual em todo lugar */
export function capaSemImagem(a) {
  const c = a.cores, ini = (a.nome || '?').trim();
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="${c.corpo}"/><g fill="none" stroke="${c.fundo}" stroke-width="22">${[90, 150, 210, 270, 330, 390, 450].map((r) => `<circle cx="600" cy="0" r="${r}"/>`).join('')}</g><circle cx="600" cy="0" r="46" fill="${c.forte}"/><text x="40" y="548" font-family="system-ui,sans-serif" font-weight="700" font-size="${ini.length > 14 ? 52 : 74}" letter-spacing="-2" fill="${c.na_corpo}">${esc(ini.length > 20 ? ini.slice(0, 19) + '…' : ini)}</text></svg>`);
}
export const srcCapa = (a, t = 'p') => (a.capa ? urlCapa(a.capa, t) : capaSemImagem(a));
export const imgCapa = (a, t = 'p', extra = '') => `<img src="${srcCapa(a, t)}" alt="" draggable="false" decoding="async" ${extra}>`;

/* ---------------- cartao de album, e o lugar de uma capa na tela (de onde o disco sai voando) */
export const selo = (a) => (a.nivel === 'hires' ? '<i class="selo">Hi-Res</i>' : a.nivel === '24bits' ? '<i class="selo fraco">24 bits</i>' : '');
export const cartao = (a, extra = '') => `<a class="cartao" href="#/album/${a.id}"><span class="capa">${imgCapa(a, 'p', 'loading="lazy"')}${selo(a)}</span><b>${esc(a.nome)}</b><small>${esc(extra || a.artista)}</small></a>`;
export const daCapa = (e) => { const r = e && e.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.top < innerHeight ? { left: r.left, top: r.top, width: r.width } : null; };
export const erroNaTela = (raiz, e, denovo) => { raiz.innerHTML = `<div class="vazio"><h2>Não deu para abrir</h2><p>${esc(e.message)}</p><button type="button" class="bt forte">Tentar de novo</button></div>`; $('button', raiz).onclick = denovo; };

/* ---------------- avisos curtos (com acao opcional) */
let avisoT = 0;
export function aviso(texto, acao, fn, ms = acao ? 7000 : 4200) {
  const c = $('#avisos'); clearTimeout(avisoT);
  const a = el(`<div class="aviso vidro" role="status"><span>${esc(texto)}</span>${acao ? `<button type="button">${esc(acao)}</button>` : ''}</div>`);
  const some = () => { a.classList.remove('on'); setTimeout(() => a.remove(), 260); };
  if (acao) $('button', a).onclick = () => { some(); fn(); };
  c.replaceChildren(a); requestAnimationFrame(() => requestAnimationFrame(() => a.classList.add('on')));
  avisoT = setTimeout(some, ms);
}

/* ---------------- folha: sobe de baixo no celular, abre no meio na tela larga; pode ser puxada com o dedo */
export function folha({ titulo, corpo, cores }) {
  const d = el(`<dialog class="folha-tela" aria-label="${esc(titulo)}"><div class="folha"><div class="pega"><i></i></div><header><h2>${esc(titulo)}</h2><button type="button" class="redondo fechar" aria-label="Fechar">${ic('x')}</button></header><div class="folha-corpo"></div></div></dialog>`);
  const f = $('.folha', d); if (cores) pinta(f, cores);
  $('.folha-corpo', d).append(...[corpo].flat()); document.body.append(d); d.showModal(); $('.fechar', d).blur();
  const larga = () => innerWidth > 700;
  const m = new Mola(1, (y) => { f.style.transform = larga() ? `scale(${1 - 0.04 * y})` : `translateY(${y * 100}%)`; f.style.opacity = larga() ? 1 - y : 1; d.style.setProperty('--veu', Math.max(0, 1 - y)); });
  m.fn(1); m.ir(0, { resposta: 0.35 });
  let acabou; const fim = new Promise((r) => { acabou = r; });
  const tira = (v) => { d.close(); d.remove(); acabou(v); };
  const fechar = async (v) => { if (d.dataset.saindo) return; d.dataset.saindo = 1; await m.ir(1, { resposta: 0.3 }); tira(v); };
  d.addEventListener('cancel', (e) => { e.preventDefault(); fechar(); });
  d.addEventListener('pointerdown', (e) => { if (e.target === d) fechar(); });
  $('.fechar', d).onclick = () => fechar();
  for (const p of [$('.pega', d), $('header', d)]) puxar(p, { podeComecar: (e) => !larga() && !e.target.closest('button') && !d.dataset.saindo, tamanho: () => f.offsetHeight, mola: m, ao: (fechou, v) => { if (fechou) { d.dataset.saindo = 1; m.ir(1, { v, resposta: 0.3 }).then(() => tira()); } else m.ir(0, { v, resposta: 0.3, amort: 0.85 }); } });
  return { el: d, fechar, fim };
}
/* puxar para baixo para fechar: segue o dedo 1 para 1, resiste para cima e decide pelo impulso */
export function puxar(alca, { podeComecar, tamanho, mola, ao, folga = 0 }) {
  alca.addEventListener('pointerdown', (e) => {
    if (!podeComecar(e)) return;
    const y0 = e.clientY, x0 = mola.x, h = tamanho(), r = new Rastro(); let pegou = !folga; r.poe(y0);
    const comeca = () => { pegou = true; alca.setPointerCapture(e.pointerId); mola.parar(); }; if (pegou) comeca();
    const mover = (q) => { if (q.pointerId !== e.pointerId) return; const dy = q.clientY - y0; if (!pegou) { if (Math.abs(dy) < folga) return; comeca(); } r.poe(q.clientY); const y = x0 + dy / h; mola.x = y < 0 ? elastico(y, 0.18) : y; mola.fn(mola.x); };
    const largar = (q) => { if (q.pointerId !== e.pointerId) return; alca.removeEventListener('pointermove', mover); alca.removeEventListener('pointerup', largar); alca.removeEventListener('pointercancel', largar); if (!pegou) return; const v = r.vel() / h; ao(mola.x + projeta(v, 0.995) > 0.45, v); };
    alca.addEventListener('pointermove', mover); alca.addEventListener('pointerup', largar); alca.addEventListener('pointercancel', largar);
  });
}
export function confirma({ titulo, texto, acao, digitar }) {
  const c = el(`<form class="pilha"><p>${esc(texto)}</p>${digitar ? `<label class="campo"><span>Digite <b>${esc(digitar)}</b> para confirmar</span><input autocomplete="off" autocapitalize="none" spellcheck="false"></label>` : ''}<div class="botoes"><button type="button" class="bt nao">Cancelar</button><button class="bt perigo">${esc(acao)}</button></div></form>`);
  const f = folha({ titulo, corpo: c });
  if (digitar) { const b = $('.perigo', c), i = $('input', c); b.disabled = true; i.oninput = () => { b.disabled = i.value.trim() !== digitar; }; }
  $('.nao', c).onclick = () => f.fechar(false); c.onsubmit = (e) => { e.preventDefault(); f.fechar(true); };
  return f.fim.then((v) => v === true);
}

/* ---------------- formatos */
export const relogio = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, q = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}`; };
export const tempo = (s) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
export const faltam = (s) => { const t = tempo(s); return `${/^1 (min|h)$/.test(t) ? 'Falta' : 'Faltam'} ${t}`; };
export const tamanho = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(b < 10737418240 ? 1 : 0).replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB');
export const khz = (h) => (h / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export const plural = (n, um, mais) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : mais}`;
export const NIVEL = { hires: 'Hi-Res', '24bits': '24 bits', cd: 'Sem perda', perda: 'Comprimido' };
const M4A = { AAC: 1, ALAC: 1 };
export const formato = (q) => (M4A[q.codec] ? 'M4A' : q.codec);
/* 'FLAC 24 bits / 96 kHz', 'MP3 320 kbps', 'M4A 256 kbps' */
export const qualidade = (q) => (q.bits ? `${formato(q)}${q.codec === 'ALAC' ? ' (ALAC)' : ''} ${q.bits} bits / ${khz(q.hz)} kHz` : `${formato(q)}${q.codec === 'AAC' ? ' (AAC)' : ''} ${q.vbr ? 'cerca de ' : ''}${q.kbps} kbps`);

/* titulo de disco ou lado dentro da lista de faixas */
export const tituloParte = (t) => (t ? `<li class="qual-disco"><h3>${t.nome}</h3><small>${plural(t.n, 'faixa', 'faixas')}, ${tempo(t.dur)}</small></li>` : '');

const T = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>', grade: '<rect x="4.500" y="4.500" width="6.200" height="6.200" rx="1.500"/><rect x="13.300" y="4.500" width="6.200" height="6.200" rx="1.500"/><rect x="4.500" y="13.300" width="6.200" height="6.200" rx="1.500"/><rect x="13.300" y="13.300" width="6.200" height="6.200" rx="1.500"/>', vitrine: '<path d="M8 4.500h8M6.700 8h10.600"/><path d="M6.500 11.500h11l1.800 8H4.700z"/>', volta: '<path d="M14.5 5L8 12l6.500 7"/>', baixo: '<path d="M5 9l7 6.500L19 9"/>', dir: '<path d="M9.500 5l6.500 7-6.500 7"/>', mais: '<path d="M12 5v14M5 12h14"/>', certo: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  ouvindo: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.700"/><path d="M12 6.300a5.700 5.700 0 0 1 5.700 5.700"/>', albuns: '<rect x="4" y="8" width="16" height="12" rx="2.200"/><path d="M6.500 4.800h11M5.300 6.400h13.400" />', busca: '<circle cx="10.500" cy="10.500" r="6.200"/><path d="M15.200 15.200L20 20"/>',
  ajustes: '<path d="M4 7.500h9M18 7.500h2M4 16.500h2M11 16.500h9"/><circle cx="15.500" cy="7.500" r="2.500"/><circle cx="8.500" cy="16.500" r="2.500"/>', lista: '<path d="M8.500 6.500H20M8.500 12H20M8.500 17.500H20"/><path d="M4.200 6.500h.1M4.200 12h.1M4.200 17.500h.1" stroke-width="2.600"/>',
  topo: '<circle cx="10.200" cy="13.200" r="6.700"/><circle cx="10.200" cy="13.200" r="1.600"/><path d="M20 3.500v6.200l-4.300 5"/>', deitada: '<ellipse cx="10.700" cy="14.700" rx="7.700" ry="3.900"/><path d="M10.700 14.700h.1" stroke-width="2.600"/><path d="M20.500 6v4.200l-4.200 4"/>',
  coracao: '<path d="M12 20.200S3.500 15.200 3.500 9.200A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 8.500 2.700c0 6-8.500 11-8.500 11z"/>', mistura: '<path d="M3.500 7h3c4.500 0 6.500 10 11 10h3M3.500 17h3c1.700 0 3-1.400 4.100-3.200M13.500 9.900C14.600 8.300 15.900 7 17.500 7h3M18 4.300L20.700 7 18 9.700M18 14.300l2.700 2.700-2.700 2.700"/>',
  alca: '<path d="M5 8.500h14M5 12h14M5 15.500h14"/>', barras: '<path d="M5.500 19v-6M12 19V5M18.500 19v-9.500" stroke-width="3.200"/>', musicas: '<path d="M4 6.500h12M4 11.500h8M4 16.500h6M19.500 7v9.200"/><circle cx="17" cy="16.800" r="2.500"/>',
  pontos: '<path d="M5.500 12h.1M12 12h.1M18.500 12h.1" stroke-width="3"/>', som: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.700 7.700 0 0 1 0 11"/>', limpa: '<path d="M8.500 8.500l7 7M15.500 8.500l-7 7"/><circle cx="12" cy="12" r="8.500"/>', baixar: '<path d="M12 4v10.500M7.300 10.200L12 14.900l4.700-4.700M5.500 19.500h13"/>', atencao: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.600v5.200M12 16.100h.1" stroke-width="2.300"/>', baixado: '<circle cx="12" cy="12" r="8.500"/><path d="M8.200 12.300l2.700 2.700 5-5.400"/>', nuvem: '<path d="M4.500 4.500l15 15M8.600 8.700A5.200 5.200 0 0 0 7 18h9.500M10.600 6.800a5.200 5.200 0 0 1 6 4.300A3.500 3.500 0 0 1 19.300 16"/>', gira: '<path d="M19 12a7 7 0 1 1-2.300-5.200M17.500 3v4.300h-4.300"/>',
};
const C = { estrela: '<path d="M12 2.700l2.800 5.900 6.400.9-4.700 4.500 1.200 6.400L12 17.300l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.9z"/>', play: '<path d="M7.500 5.100v13.800c0 .9 1 1.400 1.700.9l10.300-6.900a1.100 1.100 0 0 0 0-1.800L9.200 4.200c-.7-.5-1.700 0-1.700.9z"/>', pausa: '<rect x="6" y="4.500" width="4.300" height="15" rx="1.300"/><rect x="13.700" y="4.500" width="4.300" height="15" rx="1.300"/>',
  anterior: '<path d="M19 6.300v11.400c0 .8-.9 1.300-1.600.8L9 12.800a1 1 0 0 1 0-1.600l8.400-5.700c.7-.5 1.600 0 1.600.8z"/><rect x="4.500" y="5" width="2.700" height="14" rx="1.200"/>', proxima: '<path d="M5 6.300v11.400c0 .8.9 1.300 1.600.8l8.400-5.700a1 1 0 0 0 0-1.600L6.600 5.500C5.900 5 5 5.500 5 6.300z"/><rect x="16.800" y="5" width="2.700" height="14" rx="1.200"/>' };
export const ic = (n) => (C[n] ? `<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${C[n]}</svg>` : `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${T[n]}</svg>`);
