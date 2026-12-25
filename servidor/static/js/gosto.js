/* Favoritos e notas: a memoria deste aparelho, o envio ao servidor, o coracao e as estrelas.
   Tudo muda na tela na hora; se o servidor recusar, volta como estava e avisa. So a propria pessoa ve. */
import { $, api, aviso, el, esc, folha, ic } from './nucleo.js';

const favs = new Map(), notas = new Map(), chave = (tipo, id) => tipo + ':' + id;
export const ehFavorito = (tipo, id) => favs.get(chave(tipo, id)) || false;
export const notaDe = (tipo, id) => notas.get(chave(tipo, id)) || 0;
export const numero = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const guarda = (tipo, id, x) => { if ('favorito' in x) favs.set(chave(tipo, id), x.favorito && (x.quando || true)); if ('nota' in x) notas.set(chave(tipo, id), x.nota); };
export function aprenderAlbum(a) { guarda('album', a.id, a); for (const f of a.lista) guarda('faixa', f.id, f); favs.set(chave('artista', a.ordem), a.artista_favorito); }
export function aprenderBiblioteca(d) { for (const a of d.albuns) guarda('album', a.id, a); for (const k of [...favs.keys()]) if (k.startsWith('artista:')) favs.delete(k); for (const k of d.artistas) favs.set(chave('artista', k), true); }
export function aprenderFavoritos(d) { for (const a of d.albuns) guarda('album', a.id, { ...a, favorito: true }); for (const f of d.faixas) guarda('faixa', f.id, f); for (const a of d.artistas) favs.set(chave('artista', a.chave), a.quando); }
export function aprenderFaixas(l) { for (const f of l) guarda('faixa', f.id, f); }
export function esquecerGosto() { favs.clear(); notas.clear(); }

let fila = Promise.resolve();
const avisa = (d) => dispatchEvent(new CustomEvent('wv-gosto', { detail: d }));
const manda = (url, corpo, volta) => { fila = fila.then(() => api('PUT', url, corpo)).catch((e) => { volta(); aviso(e.message); }); return fila; };
export function favoritar(tipo, id, sim, quando) {
  const k = chave(tipo, id), era = favs.get(k) || false; favs.set(k, sim && (typeof quando === 'number' ? quando : Date.now() / 1000)); avisa({ tipo, id, campo: 'favorito' });
  return manda('/api/favoritos', { tipo, alvo: id, sim, ...(typeof quando === 'number' ? { quando } : {}) }, () => { favs.set(k, era); avisa({ tipo, id, campo: 'favorito' }); });
}
export function darNota(tipo, id, n) {
  const k = chave(tipo, id), era = notas.get(k) || 0; if (era === n) return fila; notas.set(k, n); avisa({ tipo, id, campo: 'nota' });
  return manda('/api/notas', { tipo, alvo: id, nota: n }, () => { notas.set(k, era); avisa({ tipo, id, campo: 'nota' }); });
}
/* quem mostra favorito ou nota se inscreve aqui; some sozinho quando sai da tela */
export function ouvirGosto(e, fn) { const h = (q) => { if (!e.isConnected) { if (e.dataset.jaEntrou) removeEventListener('wv-gosto', h); return; } e.dataset.jaEntrou = 1; fn(q.detail); }; addEventListener('wv-gosto', h); requestAnimationFrame(() => { if (e.isConnected) e.dataset.jaEntrou = 1; }); }

/* ---------------- coracao */
export function coracao(tipo, id, nome, classe = 'leve') {
  const b = el(`<button type="button" class="redondo coracao ${classe}">${ic('coracao')}</button>`);
  const pinta = () => { const s = !!ehFavorito(tipo, id); b.setAttribute('aria-pressed', s); b.setAttribute('aria-label', `${s ? 'Tirar' : 'Pôr'} ${nome} ${s ? 'dos' : 'nos'} favoritos`); };
  pinta(); ouvirGosto(b, (d) => { if (d.tipo === tipo && String(d.id) === String(id)) pinta(); });
  let antes;                                   // tirou sem querer e pos de volta: a data antiga volta junto, e o lugar na lista tambem
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const era = ehFavorito(tipo, id), s = !era; if (era) antes = era; b.classList.toggle('bateu', s); favoritar(tipo, id, s, s ? antes : undefined); };
  return b;
}

/* ---------------- estrelas: toque ou deslize; meia em meia. Tocar na nota que ja esta tira a nota. */
const E = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.700l2.800 5.900 6.400.9-4.700 4.500 1.200 6.400L12 17.300l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.9z"/></svg>'.repeat(5);
export function estrelas(tipo, id, rotulo) {
  const e = el(`<div class="nota"><div class="estrelas" role="slider" tabindex="0" aria-label="${esc(rotulo)}" aria-valuemin="0" aria-valuemax="5"><span>${E}</span><span class="cheias">${E}</span></div><output></output></div>`), s = $('.estrelas', e), o = $('output', e);
  const mostra = (v) => { s.style.setProperty('--n', v); s.setAttribute('aria-valuenow', v); s.setAttribute('aria-valuetext', v ? `${numero(v)} de 5 estrelas` : 'Sem nota'); o.textContent = v ? numero(v) : ''; e.classList.toggle('sem', !v); };
  mostra(notaDe(tipo, id)); let mao = false; ouvirGosto(e, (d) => { if (!mao && d.campo === 'nota' && d.tipo === tipo && String(d.id) === String(id)) mostra(notaDe(tipo, id)); });
  s.addEventListener('pointerdown', (ev) => {
    if (ev.button) return; const r = s.getBoundingClientRect(), era = notaDe(tipo, id), x0 = ev.clientX, y0 = ev.clientY; let v = era, andou = false; mao = true; s.classList.add('na-mao');
    const em = (q) => { const k = (q.clientX - r.left) / r.width; return k < -0.03 ? 0 : Math.min(5, Math.max(0.5, Math.ceil(k * 10) / 2)); };
    const poe = (n) => { if (n !== v) { v = n; mostra(n); if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(4); } }; poe(em(ev));
    const mover = (q) => { if (q.pointerId !== ev.pointerId) return; if (!andou && Math.abs(q.clientX - x0) > 6 && Math.abs(q.clientX - x0) > Math.abs(q.clientY - y0)) { andou = true; s.setPointerCapture(ev.pointerId); } if (andou) poe(em(q)); };
    const larga = (q) => { if (q.pointerId !== ev.pointerId) return; removeEventListener('pointermove', mover); removeEventListener('pointerup', larga); removeEventListener('pointercancel', larga); mao = false; s.classList.remove('na-mao');
      if (q.type === 'pointercancel') { mostra(era); return; } if (!andou && v === era && era) { mostra(0); darNota(tipo, id, 0); aviso('Nota tirada.', 'Desfazer', () => darNota(tipo, id, era)); return; } darNota(tipo, id, v); };
    addEventListener('pointermove', mover); addEventListener('pointerup', larga); addEventListener('pointercancel', larga);
  });
  s.addEventListener('keydown', (k) => { const n = notaDe(tipo, id), v = { ArrowRight: n + 0.5, ArrowUp: n + 0.5, ArrowLeft: n - 0.5, ArrowDown: n - 0.5, Home: 0, End: 5, Delete: 0, Backspace: 0 }[k.key]; if (v === undefined) return; k.preventDefault(); k.stopPropagation(); darNota(tipo, id, Math.min(5, Math.max(0, v))); });
  return e;
}
export const notinha = (n) => (n ? `<span class="notinha" aria-label="Nota ${numero(n)}">${ic('estrela')}${numero(n)}</span>` : '');

/* ---------------- folha de uma musica: nota, favorito e, onde fizer sentido, atalhos */
export function folhaMusica(f, disco, acoes = []) {
  const c = el(`<div class="folha-musica"><p class="dica">${esc(f.artista || disco.artista)}, ${esc(disco.nome)}</p><div class="dar"></div><div class="grupo"></div></div>`); $('.dar', c).append(estrelas('faixa', f.id, `Nota de ${f.nome}`), coracao('faixa', f.id, f.nome));
  const g = $('.grupo', c); if (!acoes.length) g.remove(); const x = folha({ titulo: f.nome, corpo: c, cores: disco.cores });
  for (const [texto, fn] of acoes) { const b = el(`<button type="button" class="linha"><span>${esc(texto)}</span></button>`); b.onclick = () => { x.fechar(); fn(); }; g.append(b); }
  return x;
}
