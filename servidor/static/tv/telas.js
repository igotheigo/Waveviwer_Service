/* As telas da TV: Ouvindo, Albuns, Playlists, Buscar, Ajustes, pagina do album, do artista e da playlist. Cada funcao devolve uma Tela pronta. */
import { S, api, aviso, el, esc, faltam, formato, guardarPrefs, ic, khz, pinta, plural, prefs, qualidade, relogio, srcCapa, tempo, urlCapa } from '../js/nucleo.js';
import { aprenderAlbum, aprenderBiblioteca, aprenderFaixas, aprenderFavoritos, darNota, ehFavorito, favoritar, notaDe, numero } from '../js/gosto.js';
import { discosDe, titulosDe } from '../js/lados.js';
import { som } from '../js/som.js';
import { escutaViva, tocarAlbum, tocarLista, tocarSolta, voltarAoDisco } from '../js/tocador.js';
import { letraDe } from '../js/vitrine.js';
import { Fileira, Grade, Letras, Lista, Tela, Vitrine } from './foco.js';
import { menu, pedirNota } from './painel.js';

export const vaiPara = (h) => { location.hash = h; };
const rgb = (c) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c || ''); return m ? m.slice(1).map((x) => parseInt(x, 16)).join() : '255,255,255'; };
/* cores do album num pedaco da tela, com os veus ja calculados (sem color-mix: navegador de TV pode ser antigo) */
export function tinge(e, c) { pinta(e, c); e.style.setProperty('--veu', `rgba(${rgb(c.texto)},.13)`); e.style.setProperty('--veu2', `rgba(${rgb(c.texto)},.24)`); return e; }
export async function pegaAlbum(id) { const a = await api('GET', '/api/albuns/' + id); aprenderAlbum(a); return a; }
export async function ouvir(id, op = {}) { if (escutaViva(id) && !op.recomecar) { voltarAoDisco(); return; } som.liberar(); try { tocarAlbum(await pegaAlbum(id), op); } catch (e) { aviso(e.message); } }

/* ---------------- pecas */
const cor = (a) => (a.cores ? a.cores.corpo : '#2a2a2e');
const img = (a, t = 'p', ja = true) => `<img ${ja ? 'src' : 'data-src'}="${esc(srcCapa(a, t))}" alt="" decoding="async" onload="this.classList.add('on')">`;
const selo = (a) => (a.nivel === 'hires' ? '<i class="selo">Hi-Res</i>' : a.nivel === '24bits' ? '<i class="selo">24 bits</i>' : '');
export const cartao = (a, sub, { ja = true, anda = null } = {}) => el(`<div class="cartao" data-id="${a.id}"><div class="capa" style="background:${cor(a)}">${img(a, 'p', ja)}${selo(a)}${anda === null ? '' : `<i class="quanto"><i style="transform:scaleX(${anda.toFixed(3)})"></i></i>`}</div><b>${esc(a.nome)}</b><small>${esc(sub ?? a.artista)}</small></div>`);
const botao = (txt, icone, ok, cls = '') => { const e = el(`<div class="bt ${cls}" role="button">${icone ? ic(icone) : ''}<span>${esc(txt)}</span></div>`); return { el: e, ok, texto: (t, i) => { e.querySelector('span').textContent = t; if (i) e.querySelector('svg').replaceWith(el(ic(i))); } }; };
const prateleira = (titulo, itens, op = {}) => { const e = el(`<section class="prateleira ${op.cls || ''}">${titulo ? `<h2>${esc(titulo)}</h2>` : ''}<div class="trilho"></div></section>`); e.querySelector('.trilho').append(...itens.map((i) => i.el)); return new Fileira(e, itens, { largura: op.largura || 10.9, mostra: op.mostra || 5 }); };
const vazio = (t, s) => el(`<div class="vazio"><h1>${esc(t)}</h1><p>${esc(s || '')}</p></div>`);
export function telaErro(e, denovo) { const t = new Tela(); t.rolo.append(vazio('Não deu para abrir', e.message)); const b = botao('Tentar de novo', '', denovo), c = el('<div class="botoes meio"></div>'); c.append(b.el); t.rolo.append(c); t.poe([new Fileira(c, [b])]); return t; }

/* ---------------- Ouvindo */
export async function telaOuvindo() {
  const d = await api('GET', '/api/lobby'), t = new Tela('ouvindo'), fs = []; for (const a of d.ouvindo) Object.assign(a.escuta, escutaViva(a.id)); const vivo = d.ouvindo.findIndex((a) => a.escuta.viva); if (vivo > 0) d.ouvindo.unshift(...d.ouvindo.splice(vivo, 1));
  const [h, ...outros] = d.ouvindo, x = h || d.sugestao;
  if (!x) { t.rolo.append(vazio(d.lendo ? 'Lendo suas músicas' : 'Nenhum álbum ainda', d.lendo ? 'Na primeira vez isso leva alguns minutos.' : d.aviso || 'Coloque músicas na pasta do servidor e elas aparecem aqui.')); const b = botao('Atualizar', '', () => dispatchEvent(new Event('tv-refaz'))), c = el('<div class="botoes meio"></div>'); c.append(b.el); t.rolo.append(c); t.poe([new Fileira(c, [b])]); return t; }
  const e = h && h.escuta, her = tinge(el(`<section class="heroi"><div class="arte" style="background:${cor(x)}">${img(x, 'g')}</div><div class="conta"><h2>${h ? 'Ouvindo' : 'Que tal este?'}</h2><h1>${esc(x.nome)}</h1><p>${esc(x.artista)}</p>${h ? `<div class="barra"><i style="transform:scaleX(${(e.ouvido / e.total).toFixed(3)})"></i></div><p class="onde">Faixa ${e.indice + 1} de ${h.faixas}, ${esc(e.faixa_nome)}. ${faltam(e.total - e.ouvido)}</p>` : `<p class="onde">${plural(x.faixas, 'faixa', 'faixas')}, ${tempo(x.duracao)}</p>`}<div class="botoes"></div></div></section>`), x.cores);
  const bs = [botao(h ? (e.viva ? 'Ver o disco' : 'Continuar') : 'Ouvir álbum', 'play', () => ouvir(x.id), 'forte'), botao('Ver o álbum', '', () => vaiPara('#/album/' + x.id))]; if (h) bs.push(botao('Mais', 'pontos', () => opcoesAlbum(h, true))); her.querySelector('.botoes').append(...bs.map((b) => b.el)); t.rolo.append(her); fs.push(new Fileira(her, bs)); t.corDoTopo = x.cores;
  const poe = (titulo, l, item) => { if (!l.length) return; const f = prateleira(titulo, l.map(item)); t.rolo.append(f.el); fs.push(f); };
  poe('Também ouvindo', outros, (a) => ({ el: cartao(a, faltam(a.escuta.total - a.escuta.ouvido), { anda: a.escuta.ouvido / a.escuta.total }), ok: () => ouvir(a.id) }));
  poe('Chegaram agora', d.novos, (a) => ({ el: cartao(a), ok: () => vaiPara('#/album/' + a.id) })); poe('Já ouvidos', d.ouvidos, (a) => ({ el: cartao(a, a.vezes > 1 ? `${a.vezes} vezes` : a.artista), ok: () => vaiPara('#/album/' + a.id) }));
  t.poe(fs); return t;
}

/* ---------------- Albuns */
const ORDENS = [['artista', 'Por artista'], ['chegou', 'Mais novos'], ['ano', 'Por ano'], ['nome', 'Por nome'], ['nota', 'Sua nota']], A = { ordem: 'artista', hires: false, em: {} };
export const biblioteca = async () => { const d = await api('GET', '/api/albuns'); aprenderBiblioteca(d); return d.albuns; };
const grade = (l, op = {}) => new Grade(el('<div class="grade"></div>'), l, { colunas: 6, altura: 12.6, desenha: (a) => cartao(a, op.sub ? op.sub(a) : undefined, { ja: false }), ok: (a) => vaiPara('#/album/' + a.id), ...op });
/* a vitrine com o nome embaixo e as letras: devolve o elemento e as fileiras de foco */
function vitrine(l, sub, letra) {
  const e = el('<div class="vitrine-tv"><div class="vtr-palco"></div><div class="vtr-nome"><b></b><p><small></small></p></div><div class="vtr-letras"></div></div>'), nome = e.querySelector('.vtr-nome'), caixa = e.querySelector('.vtr-letras'); let barra = null;
  const primeiro = new Map(); if (letra) l.forEach((a, i) => { const c = letra(a); if (!primeiro.has(c)) primeiro.set(c, i); });
  const v = new Vitrine(e.querySelector('.vtr-palco'), l, { ok: (a) => vaiPara('#/album/' + a.id), desenha: (a) => el(`<div class="vtr-capa" style="background:${cor(a)}">${img(a, 'p', false)}</div>`) });
  v.aoMudar = (a) => { nome.querySelector('b').textContent = a.nome; nome.querySelector('small').textContent = sub ? sub(a) : a.artista; const s = nome.querySelector('.selo'), h = selo(a); if (s) s.remove(); if (h) nome.querySelector('p').append(el(h)); const x = v.inicio() + 5.8, w = Math.min(24, 2 * Math.min(x, 60 - x)), m = x - w / 2; nome.style.width = w.toFixed(2) + 'rem'; nome.style.transform = `translate3d(${m.toFixed(2)}rem,0,0)`; if (barra) barra.marca(letra(a)); };
  if (primeiro.size > 1) {
    const abc = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']; if (primeiro.has('#')) abc[primeiro.get('#') ? 'push' : 'unshift']('#'); const itens = []; for (const c of abc) { const s = el(`<span class="${primeiro.has(c) ? '' : 'sem'}">${c}</span>`); caixa.append(s); if (primeiro.has(c)) itens.push({ el: s, letra: c, ok: () => t.volta() }); }
    barra = new Letras(caixa, itens, (i) => v.vai(primeiro.get(i.letra), false, Math.abs(primeiro.get(i.letra) - v.c) > 12)); barra.marca(letra(l[v.c]));
  }
  const t = { el: e, v, barra, volta: () => {} }; v.aoMudar(l[v.c]); return t;
}
export async function telaAlbuns() {
  const todos = await biblioteca(), t = new Tela('albuns'), cab = el('<div class="botoes filtros"></div>'); let g = null; t.rolo.append(cab);
  const ord = { chegou: (a, b) => b.chegou - a.chegou || b.id - a.id, ano: (a, b) => b.ano - a.ano || a.ordem.localeCompare(b.ordem), nome: (a, b) => a.busca.localeCompare(b.busca), nota: (a, b) => notaDe('album', b.id) - notaDe('album', a.id) };
  const monta = () => {
    const l = todos.filter((a) => !A.hires || a.nivel === 'hires'); if (ord[A.ordem]) l.sort(ord[A.ordem]); if (g) (g.caixa || g.el).remove(); const vit = prefs().vista !== 'grade' && l.length > 0; t.el.classList.toggle('na-vitrine', vit); vista.texto(vit ? 'Grade' : 'Vitrine'); const sub = A.ordem === 'nota' ? (a) => (notaDe('album', a.id) ? `★ ${numero(notaDe('album', a.id))} · ${a.artista}` : a.artista) : A.ordem === 'ano' ? (a) => `${a.ano || ''} ${a.artista}`.trim() : undefined; let barra = null;
    if (vit) { const x = vitrine(l, sub, A.ordem === 'artista' ? (a) => letraDe(a.ordem) : A.ordem === 'nome' ? (a) => letraDe(a.busca) : null); g = x.v; g.caixa = x.el; barra = x.barra; x.volta = () => t.tecla('cima'); t.rolo.append(x.el); } else { g = grade(l, { sub }); t.rolo.append(g.el); }
    bs.forEach((b, i) => b.el.classList.toggle('marcado', i < ORDENS.length ? ORDENS[i][0] === A.ordem : b !== vista && A.hires)); t.poe(barra ? [filtros, g, barra] : [filtros, g]); t.grade = g;
  };
  const vista = botao('', '', () => { guardarPrefs({ vista: prefs().vista === 'grade' ? 'vitrine' : 'grade' }); monta(); });
  const bs = [...ORDENS.map(([k, n]) => botao(n, '', () => { A.ordem = k; monta(); })), ...(todos.some((a) => a.nivel === 'hires') ? [botao('Só Hi-Res', '', () => { A.hires = !A.hires; monta(); })] : []), vista]; cab.append(...bs.map((b) => b.el)); const filtros = new Fileira(cab, bs, { c: ORDENS.findIndex(([k]) => k === A.ordem) });
  if (!todos.length) { t.rolo.replaceChildren(vazio('Nenhum álbum ainda', '')); return t; } monta(); t.r = 1; t.rola(false); return t;
}
export async function telaArtista(nome) {
  const l = (await biblioteca()).filter((a) => a.artista === nome), t = new Tela('albuns'), chave = l[0] && l[0].ordem, cab = el(`<div class="cabeca"><h1>${esc(nome)}</h1><div class="botoes"></div></div>`), fav = botao('', 'coracao', () => { favoritar('artista', chave, !ehFavorito('artista', chave)); pintaFav(); }), pintaFav = () => { const s = ehFavorito('artista', chave); fav.texto(s ? 'Nos favoritos' : 'Favoritar'); fav.el.classList.toggle('amado', !!s); };
  if (!l.length) { t.rolo.append(vazio('Nada desse artista', '')); return t; } pintaFav(); cab.querySelector('.botoes').append(fav.el); const g = grade(l, { sub: (a) => String(a.ano || '') }); t.rolo.append(cab, g.el); t.poe([new Fileira(cab.querySelector('.botoes'), [fav]), g], 1); return t;
}

/* ---------------- pagina com capa parada a esquerda e o resto rolando a direita */
function telaComCapa(capa, dados, cores) {
  const t = new Tela('com-capa'); if (cores) { tinge(t.el, cores); t.cores = cores; } const lado = el(`<div class="lado">${capa}<h1>${esc(dados.nome)}</h1>${dados.linhas.filter(Boolean).map((l) => `<p>${l}</p>`).join('')}</div>`), jan = el('<div class="janela"></div>'); jan.append(t.rolo); t.el.append(lado, jan); t.janelaEl = jan; t.lado = lado; return t;
}
const linhaFaixa = (f, num, sub, extra = '') => el(`<div class="faixa ${som.album && som.faixa && som.faixa.id === f.id ? 'atual' : ''}"><i>${num}</i><span><b>${esc(f.nome)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${ehFavorito('faixa', f.id) ? `<em>${ic('coracao')}</em>` : ''}${notaDe('faixa', f.id) ? `<em class="n">${ic('estrela')}${numero(notaDe('faixa', f.id))}</em>` : ''}${extra}<u>${relogio(f.duracao)}</u><s>${ic('dir')}</s></div>`);
const tituloEl = (x) => el(`<div class="titulo-parte"><b>${x.nome}</b><small>${plural(x.n, 'faixa', 'faixas')}, ${tempo(x.dur)}</small></div>`);
const titulosEl = (l) => Object.fromEntries(Object.entries(titulosDe(l)).map(([i, x]) => [i, tituloEl(x)]));

export async function telaAlbum(id) {
  const a = await pegaAlbum(id), viva = escutaViva(id), e = { vezes: 0, ...a.escuta, ...(viva || {}) }, segue = !!viva || a.escuta && a.escuta.no_lobby && a.escuta.longe > 0, q = a.qualidade[0], misto = a.qualidade.length > 1;
  const t = telaComCapa(`<div class="arte" style="background:${cor(a)}">${img(a, 'g')}</div>`, { nome: a.nome, linhas: [esc(a.artista), [a.ano || '', a.discos > 1 ? plural(a.discos, 'disco', 'discos') : '', plural(a.faixas, 'faixa', 'faixas'), tempo(a.duracao)].filter(Boolean).join(' · '), `${esc(misto ? 'Qualidade mista' : qualidade(q))}${a.nivel === 'hires' ? '<i class="selo">Hi-Res</i>' : a.nivel === '24bits' ? '<i class="selo">24 bits</i>' : ''}`, e.vezes ? `Ouvido inteiro ${plural(e.vezes, 'vez', 'vezes')}` : ''] }, a.cores);
  const cab = el(`<div class="cab-album">${segue ? `<div class="barra"><i style="transform:scaleX(${(e.ouvido / e.total).toFixed(3)})"></i></div><p class="onde">Faixa ${e.indice + 1} de ${a.faixas}, ${esc(e.faixa_nome)}. ${faltam(e.total - e.ouvido)}</p>` : '<p class="onde">Do começo ao fim, sem pular. Se parar, fica guardado em Ouvindo.</p>'}<div class="botoes"></div></div>`);
  const fav = botao('', 'coracao', () => { favoritar('album', a.id, !ehFavorito('album', a.id)); pinta2(); }), nota = botao('', 'estrela', () => pedirNota('album', a.id, a.nome, a.cores, pinta2)), pinta2 = () => { const s = !!ehFavorito('album', a.id), n = notaDe('album', a.id); fav.texto(s ? 'Favorito' : 'Favoritar'); fav.el.classList.toggle('amado', s); nota.texto(n ? numero(n) : 'Nota'); }; pinta2();
  const bs = [botao(viva ? 'Ver o disco' : segue ? 'Continuar' : 'Ouvir álbum', 'play', () => ouvir(id), 'forte'), fav, nota, botao('Mais', 'pontos', () => opcoesAlbum(a, segue))]; cab.querySelector('.botoes').append(...bs.map((b) => b.el)); t.rolo.append(cab);
  const varios = discosDe(a.lista).length > 1, lista = new Lista(el('<div class="lista"></div>'), a.lista, { titulos: titulosEl(a.lista), desenha: (f, i) => linhaFaixa(f, f.n || i + 1, [f.artista !== a.artista ? f.artista : '', misto ? (f.bits ? `${formato(f)} ${f.bits}/${khz(f.hz)}` : `${formato(f)} ${f.kbps}`) : ''].filter(Boolean).join(' · ')), ok: (f, i) => tocarSolta(a, i), opcoes: (f, i) => opcoesFaixa(f, a, [['Tocar a partir desta', () => tocarSolta(a, i)]], () => lista.refaz(i)) });
  void varios; t.rolo.append(lista.el); t.poe([new Fileira(cab.querySelector('.botoes'), bs), lista]); t.lista = lista; t.album = a; return t;
}
function opcoesAlbum(a, segue) {
  const l = [['Ver tudo de ' + a.artista, () => vaiPara('#/artista/' + encodeURIComponent(a.artista))], ['Pôr em uma playlist', () => porEm({ album: a.id }, a.nome, a.cores)]];
  if (segue) l.unshift(['Recomeçar do início', () => ouvir(a.id, { recomecar: true })]); if (segue) l.push(['Tirar de Ouvindo', async () => { if (som.album && som.album.id === a.id && som.modo === 'album') (await import('../js/tocador.js')).reiniciarTocador(); try { await api('DELETE', '/api/escutas/' + a.id); aviso(`"${a.nome}" saiu de Ouvindo.`); dispatchEvent(new Event('tv-refaz')); } catch (e) { aviso(e.message); } }]); menu(a.nome, l, a.cores);
}
export function opcoesFaixa(f, disco, extras = [], depois = () => {}) {
  menu(f.nome, [...extras, [ehFavorito('faixa', f.id) ? 'Tirar dos favoritos' : 'Pôr nos favoritos', () => { favoritar('faixa', f.id, !ehFavorito('faixa', f.id)); depois(); }], [notaDe('faixa', f.id) ? `Nota: ${numero(notaDe('faixa', f.id))}. Mudar` : 'Dar nota', () => pedirNota('faixa', f.id, f.nome, disco.cores, depois)], ['Pôr em uma playlist', () => porEm({ faixas: [f.id] }, f.nome, disco.cores)]], disco.cores);
}
export async function porEm(oque, nome, cores) {
  let d; try { d = await api('GET', '/api/playlists'); } catch (e) { aviso(e.message); return; } if (!d.minhas.length) { aviso('Você ainda não tem playlists. Crie a primeira pelo celular.'); return; }
  menu('Pôr em uma playlist', d.minhas.map((p) => [p.nome, async () => { try { const r = await api('POST', `/api/playlists/${p.id}/faixas`, oque); aviso(r.novas.length ? `"${nome}" está em "${p.nome}".` : `Já estava em "${p.nome}".`); } catch (e) { aviso(e.message); } }]), cores);
}

/* ---------------- Playlists */
const FIXAS = { favoritos: ['Favoritos', 'coracao', '/api/favoritos'], avaliadas: ['Avaliadas', 'estrela', '/api/avaliadas'], 'mais-ouvidas': ['Mais ouvidas', 'barras', '/api/mais-ouvidas'] };
function capaLista(p, t = 'p') {
  if (FIXAS[p.id]) { const c = p.capas[0]?.cores; return `<div class="capa fixa" style="background:${c ? c.corpo : '#2a2a2e'};color:${c ? c.na_corpo : '#fff'}">${ic(FIXAS[p.id][1])}</div>`; } if (p.foto) return `<div class="capa"><img class="on" src="${urlCapa(p.foto, t)}" alt=""></div>`;
  return p.capas.length === 4 ? `<div class="capa mosaico">${p.capas.map((a) => img(a)).join('')}</div>` : `<div class="capa ${p.capas.length ? '' : 'fixa'}">${p.capas.length ? img(p.capas[0], t) : ic('musicas')}</div>`;
}
const musicas = (n) => plural(n, 'música', 'músicas');
export async function telaPlaylists() {
  const d = await api('GET', '/api/playlists'), t = new Tela('playlists'), fs = [], c = (p, s) => ({ el: el(`<div class="cartao">${capaLista(p)}<b>${esc(p.nome)}</b><small>${esc(s)}</small></div>`), ok: () => vaiPara('#/playlist/' + p.id) }), poe = (n, l) => { if (l.length) { const f = prateleira(n, l); t.rolo.append(f.el); fs.push(f); } };
  poe('Sempre aqui', d.fixas.map((p) => c(p, p.id === 'mais-ouvidas' ? musicas(p.n) : plural(p.n, 'item', 'itens')))); poe('Suas playlists', d.minhas.map((p) => c(p, musicas(p.n)))); poe('De outras pessoas', d.outras.map((p) => c(p, `${musicas(p.n)}, de ${p.dono}`))); if (!d.minhas.length) t.rolo.append(el('<p class="recado">Para criar uma playlist, use o Waveviwer no celular ou no computador.</p>')); t.poe(fs); return t;
}
export async function telaPlaylist(id) {
  const fixa = FIXAS[id], d = await api('GET', fixa ? fixa[2] : '/api/playlists/' + id); if (id === 'favoritos') aprenderFavoritos(d); else aprenderFaixas(d.faixas); for (const f of d.faixas) f.alb = d.discos[f.album];
  const L = d.faixas, p = fixa ? { id, nome: fixa[0], capas: L.length ? [L[0].alb] : d.albuns?.length ? [d.albuns[0]] : [] } : d, cores = p.cores || p.capas[0]?.cores, seg = L.reduce((s, f) => s + f.duracao, 0), lugar = String(id), viva = som.album && som.album.lugar === lugar, em = viva ? som.i : d.onde ? L.findIndex((f) => f.id === d.onde.faixa) : -1, segue = viva || em > 0 || em === 0 && d.onde.pos > 5;
  const t = telaComCapa(capaLista(p, 'g').replace('class="capa', 'class="arte capa'), { nome: p.nome, linhas: [L.length ? `${musicas(L.length)}, ${tempo(seg)}` : '', !fixa && !p.minha ? `de ${esc(p.dono)}` : ''] }, cores), fs = [];
  if (L.length) {
    const toca = (i, op = {}) => tocarLista(L, { i, nome: p.nome, lugar, ...op }), cab = el(`<div class="cab-album">${segue ? `<p class="onde">Música ${em + 1} de ${L.length}, ${esc((viva ? som.faixa : L[em]).nome)}</p>` : ''}<div class="botoes"></div></div>`);
    const bs = [botao(viva ? 'Ver o disco' : segue ? 'Continuar' : 'Tocar', 'play', () => { if (viva) vaiPara('#/tocando'); else if (segue) toca(em, { pos: Math.min(d.onde.pos, L[em].duracao - 1) }); else toca(0); }, 'forte'), botao('Embaralhar', 'mistura', () => { const m = [...L]; for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } tocarLista(m, { nome: `${p.nome}, embaralhada` }); })]; if (segue) bs.push(botao('Do começo', '', () => toca(0))); cab.querySelector('.botoes').append(...bs.map((b) => b.el)); t.rolo.append(cab); fs.push(new Fileira(cab.querySelector('.botoes'), bs));
    const lista = new Lista(el('<div class="lista"></div>'), L, { altura: 3.6, desenha: (f) => linhaFaixa(f, `<img src="${esc(srcCapa(f.alb))}" alt="" decoding="async">`, `${f.artista || f.alb.artista}, ${f.alb.nome}`, f.vezes ? `<em>${f.vezes}x</em>` : ''), ok: (f, i) => toca(i), opcoes: (f, i) => opcoesFaixa(f, f.alb, [['Ver o álbum', () => vaiPara('#/album/' + f.alb.id)]], () => lista.refaz(i)) }); lista.el.classList.add('com-imagem'); t.rolo.append(lista.el); fs.push(lista); t.lista = lista;
  }
  const mais = (n, l) => { if (l && l.length) { const f = prateleira(n, l, { mostra: 3, cls: 'dentro' }); t.rolo.append(f.el); fs.push(f); } }; mais(id === 'avaliadas' ? 'Álbuns' : 'Álbuns favoritos', d.albuns && d.albuns.map((a) => ({ el: cartao(a, a.nota ? `★ ${numero(a.nota)}` : a.artista), ok: () => vaiPara('#/album/' + a.id) }))); mais('Artistas favoritos', d.artistas && d.artistas.map((a) => ({ el: cartao({ ...a.disco, nome: a.nome }, plural(a.albuns, 'álbum', 'álbuns')), ok: () => vaiPara('#/artista/' + encodeURIComponent(a.nome)) })));
  if (!fs.length) t.rolo.append(vazio('Nada aqui ainda', fixa ? 'Favoritos e notas aparecem aqui conforme você usa.' : 'Ponha músicas nela pelo celular ou pela página de um álbum.')); t.poe(fs); return t;
}

/* ---------------- Buscar: teclado na tela, resultado na hora */
let buscado = '';
export async function telaBuscar() {
  const todos = await biblioteca(), t = new Tela('buscar'), campo = el('<p class="campo-busca"></p>'), plano = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), resto = el('<div></div>'), teclas = [];
  const tecla = (txt, faz, cls = '') => { const e = el(`<div class="tecla ${cls}">${txt}</div>`); return { el: e, ok: faz }; }, poe = (c) => () => { if (buscado.length < 40) { buscado += c; busca(); } };
  for (const l of ['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', '0123456789']) { const it = [...l].map((c) => tecla(c, poe(c.toLowerCase()))); if (l[0] === '0') it.push(tecla('Espaço', poe(' '), 'larga'), tecla('Apagar', () => { buscado = buscado.slice(0, -1); busca(); }, 'larga'), tecla('Limpar', () => { buscado = ''; busca(); }, 'larga')); const e = el('<div class="teclas"></div>'); e.append(...it.map((i) => i.el)); teclas.push(new Fileira(e, it)); }
  let pedido = 0, espera = 0; const mostra = (faixas) => {
    const ps = plano(buscado).split(/\s+/).filter(Boolean), l = ps.length ? todos.filter((a) => ps.every((p) => a.busca.includes(p))).slice(0, 30) : [], fs = [...teclas]; resto.replaceChildren(); if (l.length) { const f = prateleira('Álbuns', l.map((a) => ({ el: cartao(a), ok: () => vaiPara('#/album/' + a.id) }))); resto.append(f.el); fs.push(f); }
    if (faixas.length) { resto.append(el('<h2 class="tit">Músicas</h2>')); const x = new Lista(el('<div class="lista solta com-imagem"></div>'), faixas, { altura: 3.6, desenha: (f) => linhaFaixa(f, `<img src="${esc(srcCapa({ ...f, nome: f.album }))}" alt="" decoding="async">`, `${f.artista}, ${f.album}`), ok: async (f) => { try { const a = await pegaAlbum(f.album_id); tocarSolta(a, Math.max(0, a.lista.findIndex((y) => y.id === f.id))); } catch (e) { aviso(e.message); } } }); resto.append(x.el); fs.push(x); }
    if (ps.length && !l.length && !faixas.length) resto.append(el('<p class="recado">Nada com isso.</p>')); t.poe(fs);
  };
  function busca() { campo.textContent = buscado || 'Álbum, artista ou música'; campo.classList.toggle('vazia', !buscado); mostra([]); clearTimeout(espera); const p = ++pedido; if (buscado.trim().length < 2) return; espera = setTimeout(async () => { try { const r = await api('GET', '/api/busca?q=' + encodeURIComponent(buscado.trim())); if (p === pedido) mostra(r.faixas.slice(0, 40)); } catch { /* fica so com os albuns */ } }, 260); }
  t.rolo.append(campo, ...teclas.map((f) => f.el), resto); busca(); t.digita = (c) => { if (c === 'Backspace') buscado = buscado.slice(0, -1); else if (buscado.length < 40) buscado += c.toLowerCase(); busca(); }; return t;
}

/* ---------------- Ajustes */
export async function telaAjustes(sobre) {
  const t = new Tela('ajustes'), g = el('<div class="grupo-tv"></div>'), itens = [], avisaDisco = () => dispatchEvent(new Event('wv-prefs-vitrola'));
  const linha = (nome, valor, ok, lados) => { const e = el(`<div class="linha-tv"><span>${esc(nome)}</span><b>${esc(valor)}</b></div>`), i = { el: e, ok, lados }; itens.push(i); return e.querySelector('b'); };
  const escolha = (k, nome, ops, padrao) => { const em = () => Math.max(0, ops.findIndex(([v]) => v === (prefs()[k] ?? padrao))), muda = (d) => { const v = ops[(em() + d + ops.length) % ops.length][0]; guardarPrefs({ [k]: v }); b.textContent = ops[em()][1]; avisaDisco(); return true; }, b = linha(nome, ops[em()][1], () => muda(1), (dir) => muda(dir === 'dir' ? 1 : -1)); };
  escolha('visao', 'Visão do toca-discos', [['deitada', '45 graus'], ['topo', 'De cima']], 'deitada'); escolha('disco', 'Disco', [['capa', 'Capa inteira'], ['preto', 'Vinil preto']], 'capa'); escolha('braco', 'Braço', [['curvo', 'Curvo'], ['reto', 'Reto']], 'curvo'); escolha('giro', 'Giro', [['calmo', 'Calmo'], ['real', '33 rpm']], 'calmo');
  escolha('lados', 'Virar o disco (álbuns de 2 discos)', [['nao', 'Não'], ['sozinho', 'Sozinho'], ['eu', 'Eu viro']], 'nao'); escolha('som_agulha', 'Som da agulha', [[true, 'Ligado'], [false, 'Desligado']], true); escolha('reduz_movimento', 'Reduzir movimento', [[false, 'Não'], [true, 'Sim']], false);
  if (window.WaveApp) linha('Endereço do servidor', window.WaveApp.endereco().replace(/^https?:\/\/|\/$/g, ''), () => window.WaveApp.trocar()); if (!(window.WaveApp && window.WaveApp.tv && window.WaveApp.tv())) linha('Sair do modo TV', '', () => { try { localStorage.setItem('wv-tv', 'nao'); } catch { /* sem memoria */ } location.replace('/'); });
  linha('Sair da conta', S.user.username, async () => { som.parar(); try { await api('POST', '/api/logout'); } catch { /* sai mesmo assim */ } location.replace('/tv/'); }); const s = linha('Sobre esta TV', 'Ver', () => { menu('Sobre esta TV', sobre().map(([a, b]) => [`${a}: ${b}`, () => {}])); }); void s;
  g.append(...itens.map((i) => i.el)); t.rolo.append(el('<h1>Ajustes</h1>'), g); t.poe(itens.map((i) => new Fileira(i.el, [i]))); return t;
}
