/* Aba Playlists: as fixas (Favoritos, Avaliadas, Mais ouvidas), as da pessoa e as compartilhadas pelas outras contas. */
import { $, $$, Mola, Rastro, S, abrirComCor, api, aprenderCores, aviso, cartao, confirma, corDaPagina, daCapa, despinta, el, erroNaTela, esc, folha, ic, imgCapa, pinta, plural, relogio, srcCapa, tempo, urlCapa } from './nucleo.js';
import { som } from './som.js';
import { tocarLista } from './tocador.js';
import { botaoBaixar } from './baixar.js';
import { aprenderFavoritos, aprenderFaixas, coracao, ehFavorito, folhaMusica, notaDe, notinha, numero, ouvirGosto } from './gosto.js';

const FIXAS = { favoritos: ['Favoritos', 'coracao', '/api/favoritos'], avaliadas: ['Avaliadas', 'estrela', '/api/avaliadas'], 'mais-ouvidas': ['Mais ouvidas', 'barras', '/api/mais-ouvidas'] };
const musicas = (n) => plural(n, 'música', 'músicas');
/* capa: foto da pessoa, mosaico de 4 capas, uma capa so, ou (nas fixas) o desenho na cor do primeiro disco */
function capaLista(p, t = 'p') {
  if (FIXAS[p.id]) { const c = p.capas[0]?.cores; return `<span class="capa fixa" ${c ? `style="background:${c.corpo};color:${c.na_corpo}"` : ''}>${ic(FIXAS[p.id][1]).replace('<svg', `<svg data-n="${FIXAS[p.id][1]}"`)}</span>`; }
  if (p.foto) return `<span class="capa"><img src="${urlCapa(p.foto, t)}" alt="" draggable="false"></span>`;
  if (p.capas.length === 4) return `<span class="capa mosaico">${p.capas.map((a) => imgCapa(a, 'p')).join('')}</span>`;
  return `<span class="capa ${p.capas.length ? '' : 'fixa'}">${p.capas.length ? imgCapa(p.capas[0], t) : ic('musicas')}</span>`;
}
const linhaDe = (p) => (p.id === 'favoritos' || p.id === 'avaliadas' ? plural(p.n, 'item', 'itens') : musicas(p.n));

/* ---------------- a aba */
export async function telaPlaylists(raiz) {
  let d; try { d = await api('GET', '/api/playlists'); } catch (e) { if (!raiz.dataset.pronta) erroNaTela(raiz, e, () => telaPlaylists(raiz)); else aviso(e.message); return; } aprenderCores('lista', [...d.fixas, ...d.minhas, ...d.outras]); if (S.rota !== 'playlists') return;
  const c = (p, extra) => `<a class="cartao" href="#/playlist/${p.id}">${capaLista(p)}<b>${esc(p.nome)}</b><small>${esc(extra || linhaDe(p))}</small></a>`, y = raiz.scrollTop;
  raiz.innerHTML = `<div class="miolo"><header class="cabeca"><h1>Playlists</h1>${d.fora ? '' : `<button type="button" class="redondo leve nova" aria-label="Criar playlist">${ic('mais')}</button>`}</header>
    ${d.fora && !d.fixas.length && !d.minhas.length && !d.outras.length ? vazio('Nenhuma playlist baixada neste celular.') : ''}<div class="fixas">${d.fixas.map((p) => c(p)).join('')}</div>${d.fora && !d.minhas.length ? '' : '<h2>Suas playlists</h2>'}${d.minhas.length ? `<div class="grade">${d.minhas.map((p) => c(p, linhaDe(p) + (p.publica ? ', compartilhada' : ''))).join('')}</div>` : d.fora ? '' : '<div class="convite"><p>Junte músicas de álbuns diferentes numa lista sua.</p><button type="button" class="bt forte nova">Criar playlist</button></div>'}
    ${d.outras.length ? `<h2>De outras pessoas</h2><div class="grade">${d.outras.map((p) => c(p, `${linhaDe(p)}, de ${p.dono}`)).join('')}</div>` : ''}</div>`;
  raiz.dataset.pronta = 1; raiz.scrollTop = y; $$('.nova', raiz).forEach((b) => { b.onclick = () => novaPlaylist(); });
}
export function novaPlaylist(oque, nome) {
  const f = el(`<form class="pilha"><label class="campo"><span>Nome</span><input name="nome" maxlength="80" required autocomplete="off" enterkeyhint="done"></label><p class="erro" role="alert"></p><button class="bt forte">${oque ? 'Criar e pôr' : 'Criar playlist'}</button></form>`), x = folha({ titulo: 'Nova playlist', corpo: f });
  f.nome.focus(); f.onsubmit = async (e) => { e.preventDefault(); const b = $('button', f); b.disabled = true; try { const p = await api('POST', '/api/playlists', { nome: f.nome.value, ...oque }); x.fechar(); if (oque) aviso(`"${nome}" está em "${p.nome}".`, 'Abrir', () => { location.hash = '#/playlist/' + p.id; }); else location.hash = '#/playlist/' + p.id; } catch (q) { $('.erro', f).textContent = q.message; b.disabled = false; } };
}
/* de qualquer lugar: musica (faixas: [id]) ou album inteiro (album: id) para uma playlist */
export async function porEmPlaylist(oque, nome) {
  let d; try { d = await api('GET', '/api/playlists'); } catch (e) { aviso(e.message); return; }
  const c = el(`<div class="grupo escolher"><button type="button" class="linha nova"><i class="quadro">${ic('mais')}</i><span><b>Nova playlist</b></span></button>${d.minhas.map((p) => `<button type="button" class="linha" data-id="${p.id}">${capaLista(p)}<span><b>${esc(p.nome)}</b><small>${linhaDe(p)}</small></span></button>`).join('')}</div>`), x = folha({ titulo: 'Pôr em uma playlist', corpo: c });
  c.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; await x.fechar(); if (b.classList.contains('nova')) { novaPlaylist(oque, nome); return; } const p = d.minhas.find((q) => q.id === +b.dataset.id);
    try {
      const r = await api('POST', `/api/playlists/${p.id}/faixas`, oque), n = r.novas.length; if (!n) { aviso(oque.album ? `Todas já estavam em "${p.nome}".` : `Já estava em "${p.nome}".`); return; }
      aviso(oque.album ? `${musicas(n)} em "${p.nome}".` : `"${nome}" está em "${p.nome}".`, 'Desfazer', async () => { try { await api('DELETE', `/api/playlists/${p.id}/faixas`, { faixas: r.novas }); } catch (q) { aviso(q.message); } });
    } catch (q) { aviso(q.message); }
  };
}

/* ---------------- uma playlist */
const ABA = {};
export async function telaPlaylist(raiz) {
  const id = S.arg, fixa = FIXAS[id], outra = raiz.dataset.id !== id; if (outra) { raiz.innerHTML = ''; raiz.dataset.id = id; raiz.scrollTop = 0; } abrirComCor(raiz, 'lista:' + id, outra);
  let d; try { d = await api('GET', fixa ? fixa[2] : '/api/playlists/' + id); } catch (e) { erroNaTela(raiz, e, () => telaPlaylist(raiz)); return; } if (S.rota !== 'playlist' || S.arg !== id) return;
  if (id === 'favoritos') aprenderFavoritos(d); else aprenderFaixas(d.faixas); for (const f of d.faixas) f.alb = d.discos[f.album]; aprenderCores('album', [...Object.values(d.discos), ...(d.albuns || [])]);
  const p = fixa ? { id, nome: fixa[0], capas: d.faixas.length ? [d.faixas[0].alb] : d.albuns?.length ? [d.albuns[0]] : [], foto: '' } : d, cor = p.cores || p.capas[0]?.cores; if (cor) { aprenderCores('lista', [{ id, cores: cor }]); pinta(raiz, cor); corDaPagina(cor.fundo); } else { despinta(raiz); corDaPagina(''); }
  const partes = id === 'favoritos' ? [['faixas', 'Músicas'], ['albuns', 'Álbuns'], ['artistas', 'Artistas']] : id === 'avaliadas' ? [['faixas', 'Músicas'], ['albuns', 'Álbuns']] : [['faixas', '']];
  if (!ABA[id] || (outra && !d[ABA[id]].length)) ABA[id] = (partes.find(([k]) => d[k].length) || partes[0])[0];
  const seg = d.faixas.reduce((s, f) => s + f.duracao, 0), y = raiz.scrollTop, meta = [partes.length > 1 ? '' : d.faixas.length ? `${musicas(d.faixas.length)}, ${tempo(seg)}` : 'Vazia', fixa ? '' : !p.minha ? `de ${p.dono}` : p.publica ? 'Compartilhada' : ''].filter(Boolean).join(' · ');
  raiz.innerHTML = `<div class="pag-album pag-lista"><div class="lado">${capaLista(p, 'g').replace('class="capa', 'class="grande capa')}</div><div class="conteudo"><header><h1>${esc(p.nome)}</h1>${meta ? `<p class="meta">${esc(meta)}</p>` : ''}</header>
    ${partes.length > 1 ? `<div class="filtros abas" role="tablist">${partes.map(([k, t]) => `<button type="button" role="tab" data-a="${k}">${t}<small>${d[k].length.toLocaleString('pt-BR')}</small></button>`).join('')}</div>` : ''}<div class="parte"></div></div></div>`;
  const parte = $('.parte', raiz), mostrar = () => { $$('.abas button', raiz).forEach((b) => { b.setAttribute('aria-selected', b.dataset.a === ABA[id]); b.setAttribute('aria-pressed', b.dataset.a === ABA[id]); }); ({ faixas: parteMusicas, albuns: parteAlbuns, artistas: parteArtistas })[ABA[id]](parte, d, p, raiz); };
  mostrar(); raiz.scrollTop = y; if (partes.length > 1) $('.abas', raiz).onclick = (e) => { const b = e.target.closest('button'); if (b) { ABA[id] = b.dataset.a; mostrar(); } };
}
const vazio = (t, acao) => `<div class="vazio curto"><h2>Nada aqui ainda</h2><p>${t}</p>${acao ? '<a class="bt forte" href="#/albuns">Ver os álbuns</a>' : ''}</div>`;
function parteAlbuns(parte, d, p) { parte.onclick = null; parte.innerHTML = d.albuns.length ? `<div class="grade">${d.albuns.map((a) => cartao(a, notaDe('album', a.id) || a.nota ? `★ ${numero(notaDe('album', a.id) || a.nota)} · ${a.artista}` : a.artista)).join('')}</div>` : vazio(p.id === 'avaliadas' ? 'Dê uma nota na página de um álbum e ele aparece aqui.' : 'Toque no coração na página de um álbum e ele fica guardado aqui.'); }
function parteArtistas(parte, d) {
  parte.onclick = null; parte.innerHTML = d.artistas.length ? `<div class="grupo">${d.artistas.map((a, i) => `<div class="linha artista" data-i="${i}"><a href="#/artista/${encodeURIComponent(a.nome)}">${imgCapa(a.disco, 'p', 'loading="lazy"')}<span><b>${esc(a.nome)}</b><small>${plural(a.albuns, 'álbum', 'álbuns')}</small></span></a></div>`).join('')}</div>` : vazio('Abra um artista pelo nome dele na página do álbum e toque no coração.');
  $$('.artista', parte).forEach((l) => { const a = d.artistas[+l.dataset.i]; l.append(coracao('artista', a.chave, a.nome, 'limpo')); });
}
const DICA = { favoritos: 'Toque no coração do toca-discos, ou nos três pontos de uma faixa, e a música fica guardada aqui.', avaliadas: 'Dê estrelas a uma música e ela aparece aqui, da maior nota para a menor.', 'mais-ouvidas': 'As músicas que você mais ouve aparecem aqui. A conta começou agora.' };
function parteMusicas(parte, d, p, raiz) {
  const fav = p.id === 'favoritos', L = d.faixas; if (!L.length) { parte.onclick = null; parte.innerHTML = vazio(DICA[p.id] || (p.minha ? 'Abra um álbum, toque nos três pontos e escolha "Pôr em uma playlist".' : 'Quem criou ainda não pôs músicas.'), !fav && p.minha); menuVazio(parte, d, p, raiz); return; }
  const lugar = String(p.id), viva = som.album && som.album.lugar === lugar, em = viva ? som.i : d.onde ? L.findIndex((f) => f.id === d.onde.faixa) : -1, segue = viva || em > 0 || (em === 0 && d.onde.pos > 5), tocavel = () => (fav ? L.filter((f) => ehFavorito('faixa', f.id)) : L);
  parte.innerHTML = `${segue ? `<p class="onde">Música ${em + 1} de ${L.length}, ${esc((viva ? som.faixa : L[em]).nome)}</p>` : ''}<div class="acoes"><button type="button" class="bt forte toca">${ic('play')}<span>${viva ? 'Ver o disco' : segue ? 'Continuar' : 'Tocar'}</span></button><button type="button" class="redondo leve mistura" aria-label="Embaralhar">${ic('mistura')}</button><button type="button" class="redondo leve menu" aria-label="Mais opções">${ic('pontos')}</button></div>
    <div class="acoes arrumar" hidden><button type="button" class="bt forte pronto">Pronto</button><p class="dica">Arraste pela alça para mudar a ordem.</p></div>
    <ol class="lista-faixas soltas">${L.map((f, i) => `<li class="com-mais" data-id="${f.id}"><button type="button" class="tira" aria-label="Tirar ${esc(f.nome)}" hidden>${ic('limpa')}</button><button type="button" class="faixa" data-f="${f.id}">${imgCapa(f.alb, 'p', 'loading="lazy"')}<span><b>${esc(f.nome)}</b><small>${esc(f.artista || f.alb.artista)}, ${esc(f.alb.nome)}</small></span><span class="marcas">${f.vezes ? `<small>${f.vezes}x</small>` : notinha(notaDe('faixa', f.id))}</span></button>${fav ? '' : `<button type="button" class="redondo mais-faixa" aria-label="Opções de ${esc(f.nome)}">${ic('pontos')}</button>`}<button type="button" class="redondo alca" aria-label="Mover ${esc(f.nome)}. Use as setas para cima e para baixo" hidden>${ic('alca')}</button></li>`).join('')}</ol>`;
  $('.mistura', parte).after(botaoBaixar('lista', p.id, p.nome, d, p.cores || p.capas[0]?.cores));
  if (fav) $$('.com-mais', parte).forEach((l, i) => l.append(coracao('faixa', L[i].id, L[i].nome, 'limpo'))); marcarLista(raiz);
  ouvirGosto($('.soltas', parte), (q) => { const l = q.tipo === 'faixa' && q.campo === 'nota' && $(`li[data-id="${q.id}"] .marcas`, parte); if (l && p.id !== 'mais-ouvidas') l.innerHTML = notinha(notaDe('faixa', q.id)); });
  const toca = (l, op) => tocarLista(l, { nome: p.nome, lugar, ...op });
  parte.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.classList.contains('coracao') || raiz.classList.contains('arrumando')) return; const li = b.closest('li'), f = li && L.find((x) => x.id === +li.dataset.id);
    if (b.classList.contains('toca')) { if (som.album && som.album.lugar === lugar) { location.hash = '#/tocando'; return; } const l = tocavel(), i = segue ? l.findIndex((x) => x.id === d.onde.faixa) : 0; if (l.length) toca(l, i > 0 || (i === 0 && segue) ? { i, pos: Math.min(d.onde.pos, l[i].duracao - 1) } : {}); }
    else if (b.classList.contains('mistura')) { const m = [...tocavel()]; for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } if (m.length) tocarLista(m, { nome: `${p.nome}, embaralhada` }); }
    else if (b.classList.contains('menu')) menuLista(parte, d, p, raiz, segue);
    else if (b.classList.contains('mais-faixa')) folhaMusica(f, f.alb, [['Ver o álbum', () => { location.hash = '#/album/' + f.alb.id; }], ['Pôr em outra playlist', () => porEmPlaylist({ faixas: [f.id] }, f.nome)], ...(p.minha ? [['Tirar desta playlist', () => tirar(d, p, raiz, f)]] : [])]);
    else if (f) { const l = tocavel(), i = l.indexOf(f); toca(i < 0 ? [f] : l, { i: Math.max(0, i), de: daCapa($('img', li)) }); }
  };
}
async function tirar(d, p, raiz, f) {
  const ids = d.faixas.map((x) => x.id);
  try { await api('DELETE', `/api/playlists/${p.id}/faixas`, { faixas: [f.id] }); await telaPlaylist(raiz); aviso(`"${f.nome}" saiu da playlist.`, 'Desfazer', async () => { try { await api('POST', `/api/playlists/${p.id}/faixas`, { faixas: [f.id] }); await api('PATCH', '/api/playlists/' + p.id, { ordem: ids }); } catch (q) { aviso(q.message); } if (S.rota === 'playlist') telaPlaylist(raiz); }); } catch (q) { aviso(q.message); }
}
function menuVazio(parte, d, p, raiz) { if (!p.minha) return; const b = el(`<div class="acoes centro"><button type="button" class="bt leve">${ic('pontos')}Opções</button></div>`); $('button', b).onclick = () => menuLista(parte, d, p, raiz, false); parte.append(b); }
function menuLista(parte, d, p, raiz, segue) {
  const L = d.faixas, cor = p.cores || p.capas[0]?.cores, c = el(`<div class="grupo">${segue ? '<button type="button" class="linha comeco"><span>Tocar do começo</span></button>' : ''}${p.minha ? `${L.length > 1 ? '<button type="button" class="linha ordem-l"><span>Arrumar a ordem</span></button>' : ''}<button type="button" class="linha nome"><span>Mudar o nome</span></button><label class="linha foto"><span>${p.foto ? 'Trocar a foto' : 'Pôr uma foto na capa'}</span><input type="file" accept="image/*" class="so-leitor"></label>${p.foto ? '<button type="button" class="linha sem-foto"><span>Voltar para o mosaico</span></button>' : ''}
    <label class="chave"><span>Compartilhar<small>As outras contas podem ouvir, mas não mudar</small></span><input type="checkbox" role="switch" ${p.publica ? 'checked' : ''}></label><button type="button" class="linha perigo apaga"><span>Apagar playlist</span></button>` : L.length ? '<button type="button" class="linha copia"><span>Copiar para as minhas playlists</span></button>' : ''}</div>`), x = folha({ titulo: p.nome, corpo: c, cores: cor });
  const em = (q, fn) => { const b = $(q, c); if (b) b.onclick = () => { x.fechar(); fn(); }; }, muda = async (fn) => { try { await fn(); if (S.rota === 'playlist') telaPlaylist(raiz); } catch (q) { aviso(q.message); } };
  em('.comeco', () => tocarLista(p.id === 'favoritos' ? L.filter((f) => ehFavorito('faixa', f.id)) : L, { nome: p.nome, lugar: String(p.id) })); em('.ordem-l', () => arrumar(parte, d, p, raiz));
  em('.sem-foto', () => muda(() => api('DELETE', `/api/playlists/${p.id}/foto`))); em('.copia', () => muda(async () => { const r = await api('POST', '/api/playlists', { nome: p.nome, faixas: L.map((f) => f.id) }); location.hash = '#/playlist/' + r.id; }));
  em('.nome', () => { const f = el(`<form class="pilha"><label class="campo"><span>Nome</span><input name="nome" maxlength="80" required autocomplete="off" value="${esc(p.nome)}"></label><p class="erro" role="alert"></p><button class="bt forte">Salvar</button></form>`), y = folha({ titulo: 'Mudar o nome', corpo: f, cores: cor }); f.nome.select(); f.onsubmit = async (e) => { e.preventDefault(); try { await api('PATCH', '/api/playlists/' + p.id, { nome: f.nome.value }); y.fechar(); telaPlaylist(raiz); } catch (q) { $('.erro', f).textContent = q.message; } }; });
  em('.apaga', async () => { if (!await confirma({ titulo: `Apagar "${p.nome}"?`, texto: 'A playlist some para sempre. As músicas continuam na biblioteca.', acao: 'Apagar playlist' })) return; try { await api('DELETE', '/api/playlists/' + p.id); if (som.album && som.album.lugar === String(p.id)) som.lugar = som.album.lugar = null; aviso(`"${p.nome}" foi apagada.`); location.replace('#/playlists'); } catch (q) { aviso(q.message); } });
  if (!p.minha) return;
  $('.chave input', c).onchange = async (e) => { try { await api('PATCH', '/api/playlists/' + p.id, { publica: e.target.checked }); p.publica = e.target.checked; telaPlaylist(raiz); } catch (q) { e.target.checked = !e.target.checked; aviso(q.message); } };
  $('.foto input', c).onchange = async (e) => { const a = e.target.files[0]; if (!a) return; x.fechar(); muda(() => mandarFoto(p.id, a)); };
}
/* a foto e diminuida no aparelho antes de subir */
async function mandarFoto(id, arq) {
  let corpo = arq; try { const im = await createImageBitmap(arq, { imageOrientation: 'from-image' }), k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); corpo = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)) || arq; } catch { /* o servidor tenta abrir */ }
  let r; try { r = await fetch(`/api/playlists/${id}/foto`, { method: 'PUT', credentials: 'same-origin', headers: { 'X-WV': '1', 'Content-Type': 'application/octet-stream' }, body: corpo }); } catch { throw new Error('Sem conexão com o Waveviwer. Confira a internet e o Tailscale.'); } if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Não consegui mandar a foto.');
}

/* ---------------- arrumar a ordem: a linha segue o dedo, as outras abrem espaco */
function arrumar(parte, d, p, raiz) {
  const ol = $('.soltas', parte), troca = (sim) => { raiz.classList.toggle('arrumando', sim); $('.acoes:not(.arrumar)', parte).hidden = sim; $('.arrumar', parte).hidden = !sim; $$('.alca,.tira', ol).forEach((b) => { b.hidden = !sim; }); $$('.mais-faixa', ol).forEach((b) => { b.hidden = sim; }); }; troca(true);
  const ids = () => $$('li', ol).map((l) => +l.dataset.id), gravar = async () => { try { await api('PATCH', '/api/playlists/' + p.id, { ordem: ids() }); } catch (q) { aviso(q.message); telaPlaylist(raiz); } };
  $('.pronto', parte).onclick = () => { troca(false); telaPlaylist(raiz); };
  $$('.tira', ol).forEach((b) => { b.onclick = async (e) => { e.stopPropagation(); const li = b.closest('li'); try { await api('DELETE', `/api/playlists/${p.id}/faixas`, { faixas: [+li.dataset.id] }); li.remove(); if (!ol.children.length) { troca(false); telaPlaylist(raiz); } } catch (q) { aviso(q.message); } }; });
  $$('.alca', ol).forEach((a) => {
    a.onkeydown = (e) => { const li = a.closest('li'); if (e.key === 'ArrowUp' && li.previousElementSibling) li.previousElementSibling.before(li); else if (e.key === 'ArrowDown' && li.nextElementSibling) li.nextElementSibling.after(li); else return; e.preventDefault(); a.focus(); gravar(); };
    a.onpointerdown = (e) => {
      e.preventDefault(); a.setPointerCapture(e.pointerId); const li = a.closest('li'), ls = [...ol.children], i0 = ls.indexOf(li), h = li.offsetHeight, y0 = e.clientY, s0 = raiz.scrollTop, r = new Rastro(); let alvo = i0, dedo = y0, anda = 0; li.classList.add('na-mao'); r.poe(y0);
      const poe = () => { const dy = Math.max(-i0 * h - h * 0.4, Math.min((ls.length - 1 - i0) * h + h * 0.4, dedo - y0 + raiz.scrollTop - s0)); m.x = dy; li.style.transform = `translateY(${dy}px)`; alvo = Math.max(0, Math.min(ls.length - 1, Math.round(i0 + dy / h))); ls.forEach((l, k) => { if (l !== li) l.style.transform = k > i0 && k <= alvo ? `translateY(${-h}px)` : k < i0 && k >= alvo ? `translateY(${h}px)` : ''; }); };
      const m = new Mola(0, (y) => { li.style.transform = `translateY(${y}px)`; });
      const rola = () => { const v = dedo < 110 ? dedo - 110 : dedo > innerHeight - 170 ? dedo - innerHeight + 170 : 0; if (v) { raiz.scrollTop += v * 0.12; poe(); } anda = requestAnimationFrame(rola); }; anda = requestAnimationFrame(rola);
      a.onpointermove = (q) => { dedo = q.clientY; r.poe(dedo); poe(); };
      a.onpointerup = a.onpointercancel = async (q) => { a.onpointermove = a.onpointerup = a.onpointercancel = null; cancelAnimationFrame(anda); if (q.type === 'pointercancel') { alvo = i0; ls.forEach((l) => { if (l !== li) l.style.transform = ''; }); } await m.ir((alvo - i0) * h, { v: r.vel(), resposta: 0.28 }); ol.classList.add('seco'); ls.forEach((l) => { l.style.transform = ''; }); if (alvo !== i0) { if (alvo > i0) ls[alvo].after(li); else ls[alvo].before(li); gravar(); } li.classList.remove('na-mao'); void ol.offsetHeight; ol.classList.remove('seco'); };
    };
  });
}
export function marcarLista(raiz) { if (S.rota !== 'playlist') return; $$('.soltas [data-f]', raiz).forEach((b) => { if (som.album && +b.dataset.f === som.faixa.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
som.addEventListener('mudou', () => marcarLista($('#playlist')));
