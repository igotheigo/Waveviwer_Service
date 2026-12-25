/* Liga as telas (rotas) e desenha o lobby, a biblioteca e a pagina do album. */
import { $, $$, NIVEL, S, api, aplicarPrefs, aviso, corDaBarra, el, esc, faltam, folha, formato, ic, imgCapa, khz, pinta, plural, relogio, srcCapa, tempo } from './nucleo.js';
import { abre, escutaViva, fecha, montarTocador, reiniciarTocador, tocarAlbum, tocarLista, tocarSolta, voltarAoDisco } from './tocador.js';
import { som } from './som.js';
import { aprenderAlbum, aprenderBiblioteca, aprenderFavoritos, coracao, ehFavorito, estrelas, folhaMusica, notaDe, notinha, numero, ouvirGosto } from './gosto.js';
import { telaAjustes, telaContas, telaEntrar } from './ajustes.js';

S.passos = 0;
const telas = ['entrar', 'lobby', 'albuns', 'album', 'favoritos', 'ajustes', 'contas'], onde = {}, rolou = {};
const selo = (a) => (a.nivel === 'hires' ? '<i class="selo">Hi-Res</i>' : a.nivel === '24bits' ? '<i class="selo fraco">24 bits</i>' : '');
const cartao = (a, extra = '') => `<a class="cartao" href="#/album/${a.id}"><span class="capa">${imgCapa(a, 'p', 'loading="lazy"')}${selo(a)}</span><b>${esc(a.nome)}</b><small>${esc(extra || a.artista)}</small></a>`;
const daCapa = (e) => { const r = e && e.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.top < innerHeight ? { left: r.left, top: r.top, width: r.width } : null; };
const erroNaTela = (raiz, e, denovo) => { raiz.innerHTML = `<div class="vazio"><h2>Não deu para abrir</h2><p>${esc(e.message)}</p><button type="button" class="bt forte">Tentar de novo</button></div>`; $('button', raiz).onclick = denovo; };
const abrirAlbum = async (id) => { const a = await api('GET', '/api/albuns/' + id); aprenderAlbum(a); return a; };
async function continuar(id, de, op) { if (escutaViva(id) && !op) { voltarAoDisco(); return; } som.liberar(); try { tocarAlbum(await abrirAlbum(id), { de, ...op }); } catch (e) { aviso(e.message); } }

/* ---------------- lobby: o que voce esta ouvindo vem primeiro, grande */
let relendo = 0;
async function telaLobby(raiz) {
  let d; try { d = await api('GET', '/api/lobby'); } catch (e) { if (!raiz.dataset.pronta) erroNaTela(raiz, e, () => telaLobby(raiz)); else aviso(e.message); return; }
  if (S.rota !== 'lobby') return;
  for (const a of d.ouvindo) Object.assign(a.escuta, escutaViva(a.id)); const vivo = d.ouvindo.findIndex((a) => a.escuta.viva); if (vivo > 0) d.ouvindo.unshift(...d.ouvindo.splice(vivo, 1));
  const [h, ...outros] = d.ouvindo, t = d.sugestao, x = h || t; let html = '';
  const falta = (e) => faltam(e.total - e.ouvido);
  if (x) html += `<section class="destaque" data-id="${x.id}"><div class="peca"><a href="#/album/${x.id}" class="capa" aria-label="Ver ${esc(x.nome)}">${imgCapa(x, 'g')}</a><i class="saindo" style="background-image:url(&quot;${esc(srcCapa(x, 'g'))}&quot;)"></i></div>
    <div class="conta"><h1>${h ? 'Ouvindo' : 'Que tal este?'}</h1><h2>${esc(x.nome)}</h2><p class="de">${esc(x.artista)}</p>
    ${h ? `<div class="barra-album" role="img" aria-label="${Math.round((h.escuta.ouvido / h.escuta.total) * 100)}% ouvido"><i style="width:${(h.escuta.ouvido / h.escuta.total) * 100}%"></i></div><p class="onde">Faixa ${h.escuta.indice + 1} de ${h.faixas}, ${esc(h.escuta.faixa_nome)}<br>${falta(h.escuta)}</p>` : `<p class="onde">${plural(x.faixas, 'faixa', 'faixas')}, ${tempo(x.duracao)}</p>`}
    <div class="acoes"><button type="button" class="bt forte toca">${ic('play')}${h ? (h.escuta.viva ? 'Ver o disco' : 'Continuar') : 'Ouvir álbum'}</button>${h ? `<button type="button" class="redondo leve mais" aria-label="Mais opções de ${esc(h.nome)}">${ic('pontos')}</button>` : ''}</div></div></section>`;
  else html += `<div class="vazio">${d.lendo ? '<h2>Lendo suas músicas</h2><p>Na primeira vez isso leva alguns minutos. Os álbuns vão aparecendo aqui.</p>' : `<h2>Nenhum álbum ainda</h2><p>${d.aviso ? esc(d.aviso) : 'Coloque músicas na pasta e elas aparecem aqui.'}</p>`}</div>`;
  const trilho = (titulo, itens) => (itens.length ? `<section class="trilho"><h2>${titulo}</h2><div class="corre">${itens.join('')}</div></section>` : '');
  html += trilho('Também ouvindo', outros.map((a) => `<div class="cartao andamento" data-id="${a.id}"><button type="button" class="capa toca" aria-label="Continuar ${esc(a.nome)}">${imgCapa(a, 'p')}<i class="aqui">${ic('play')}</i><i class="quanto"><i style="width:${(a.escuta.ouvido / a.escuta.total) * 100}%"></i></i></button><div class="linha2"><span><b>${esc(a.nome)}</b><small>${falta(a.escuta)}</small></span><button type="button" class="redondo mais" aria-label="Mais opções de ${esc(a.nome)}">${ic('pontos')}</button></div></div>`));
  html += trilho('Chegaram agora', d.novos.map((a) => cartao(a))) + trilho('Já ouvidos', d.ouvidos.map((a) => cartao(a, a.vezes > 1 ? `${a.vezes} vezes` : a.artista)));
  const y = raiz.scrollTop, novo = el(`<div class="rolo-lobby">${html}</div>`), dest = $('.destaque', novo); if (dest) pinta(dest, x.cores);      // pinta antes de entrar na tela: sem piscar
  raiz.replaceChildren(novo); raiz.scrollTop = raiz.dataset.pronta ? y : 0; raiz.dataset.pronta = 1;
  if (dest) { if (S.rota === 'lobby' && !document.body.classList.contains('com-tocador')) corDaBarra(x.cores.fundo); } S.corLobby = x && x.cores.fundo;
  raiz.onclick = (e) => {
    const b = e.target.closest('button'), c = e.target.closest('[data-id]'); if (!b || !c) return; const id = +c.dataset.id, a = [...d.ouvindo, t].find((q) => q && q.id === id);
    if (b.classList.contains('toca')) continuar(id, daCapa($('.capa', c))); else if (b.classList.contains('mais')) opcoes(a, () => telaLobby(raiz));
  };
  clearTimeout(relendo); if (d.lendo) relendo = setTimeout(() => { if (S.rota === 'lobby' && !document.hidden) telaLobby(raiz); }, 5000);
}
function opcoes(a, depois) {
  const c = el(`<div class="grupo"><a class="linha" href="#/album/${a.id}"><span>Ver o álbum</span></a><button type="button" class="linha zero"><span>Recomeçar do início</span></button><button type="button" class="linha perigo tira"><span>Tirar de Ouvindo</span></button></div>`), f = folha({ titulo: a.nome, corpo: c, cores: a.cores });
  $('a', c).onclick = () => f.fechar(); $('.zero', c).onclick = () => { f.fechar(); continuar(a.id, null, { recomecar: true }); };
  $('.tira', c).onclick = async () => {
    const e = a.escuta; f.fechar(); if (som.album && som.album.id === a.id && som.modo === 'album') reiniciarTocador();
    try { await api('DELETE', '/api/escutas/' + a.id); depois(); const l = (await abrirAlbum(a.id)).lista; aviso(`"${a.nome}" saiu de Ouvindo.`, 'Desfazer', async () => { try { await api('PUT', '/api/escutas/' + a.id, { faixa: l[e.indice].id, pos: e.pos, longe: e.longe, recomeca: true }); } catch (q) { aviso(q.message); } depois(); }); } catch (q) { aviso(q.message); }
  };
}

/* ---------------- biblioteca */
const F = { texto: '', nivel: '', ordem: 'artista', artista: '' };
let todos = null;
async function telaAlbuns(raiz) {
  if (!raiz.dataset.pronta) {
    raiz.innerHTML = `<div class="miolo"><header class="cabeca"><h1>Álbuns</h1><span class="do-artista"></span><label class="ordem"><span class="so-leitor">Ordem</span><select><option value="artista">Por artista</option><option value="chegou">Mais novos aqui</option><option value="ano">Por ano</option><option value="nome">Por nome</option><option value="nota">Pela sua nota</option></select></label></header>
      <div class="procura vidro"><label>${ic('busca')}<input type="search" placeholder="Álbum, artista ou música" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"></label></div>
      <div class="filtros" role="group" aria-label="Qualidade"></div><div class="achadas"></div><div class="grade"></div></div>`;
    raiz.dataset.pronta = 1; let t = 0; const i = $('input', raiz);
    i.oninput = () => { F.texto = i.value; if (F.artista) location.replace('#/albuns'); mostrar(); clearTimeout(t); t = setTimeout(musicas, 180); }; i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
    $('select', raiz).onchange = (e) => { F.ordem = e.target.value; mostrar(); };
    $('.filtros', raiz).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; F.nivel = b.dataset.n; mostrar(); };
  }
  const plano = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function mostrar() {
    if (!todos) return; const ps = plano(F.texto).split(/\s+/).filter(Boolean), base = todos.filter((a) => (!F.artista || a.artista === F.artista) && ps.every((p) => a.busca.includes(p))), n = {}; for (const a of base) n[a.nivel] = (n[a.nivel] || 0) + 1;
    if (F.nivel && !n[F.nivel] && !ps.length) F.nivel = '';
    $('h1', raiz).textContent = F.artista || 'Álbuns'; const cx = $('.do-artista', raiz), dono = F.artista && todos.find((a) => a.artista === F.artista); raiz.classList.toggle('de-artista', !!dono);
    if (cx.dataset.a !== (dono ? dono.ordem : '')) { cx.dataset.a = dono ? dono.ordem : ''; cx.replaceChildren(...(dono ? [coracao('artista', dono.ordem, dono.artista)] : [])); }
    $('.filtros', raiz).innerHTML = [['', 'Todos', base.length], ...['hires', '24bits', 'cd', 'perda'].map((k) => [k, NIVEL[k], n[k] || 0])].filter((x) => x[2] || !x[0]).map(([k, t, q]) => `<button type="button" data-n="${k}" aria-pressed="${F.nivel === k}">${t}<small>${q.toLocaleString('pt-BR')}</small></button>`).join('');
    const l = base.filter((a) => !F.nivel || a.nivel === F.nivel), o = { chegou: (a, b) => b.chegou - a.chegou || b.id - a.id, ano: (a, b) => b.ano - a.ano || a.ordem.localeCompare(b.ordem), nome: (a, b) => a.busca.localeCompare(b.busca), nota: (a, b) => notaDe('album', b.id) - notaDe('album', a.id) }[F.ordem]; if (o) l.sort(o);
    $('.grade', raiz).innerHTML = l.map((a) => cartao(a, F.ordem === 'nota' ? (notaDe('album', a.id) ? `★ ${numero(notaDe('album', a.id))} · ${a.artista}` : a.artista) : F.artista ? String(a.ano || '') : a.artista + (F.ordem === 'ano' && a.ano ? `, ${a.ano}` : ''))).join('') || `<p class="dica nada">${todos.length ? 'Nenhum álbum com isso.' : 'Nenhum álbum ainda.'}</p>`;
  }
  let pedido = 0;
  async function musicas() {
    const q = F.texto.trim(), cx = $('.achadas', raiz), p = ++pedido; if (q.length < 2) { cx.innerHTML = ''; return; }
    try { const r = await api('GET', '/api/busca?q=' + encodeURIComponent(q)); if (p !== pedido) return;
      cx.innerHTML = r.faixas.length ? `<h2>Músicas</h2><div class="grupo">${r.faixas.slice(0, 8).map((f) => `<button type="button" class="linha musica" data-a="${f.album_id}" data-f="${f.id}">${imgCapa({ ...f, nome: f.album }, 'p')}<span><b>${esc(f.nome)}</b><small>${esc(f.artista)}, ${esc(f.album)}</small></span><small>${relogio(f.duracao)}</small></button>`).join('')}</div><h2>Álbuns</h2>` : ''; } catch { /* a grade continua valendo */ }
    cx.onclick = async (e) => { const b = e.target.closest('.musica'); if (!b) return; som.liberar(); try { const a = await abrirAlbum(b.dataset.a); tocarSolta(a, Math.max(0, a.lista.findIndex((f) => f.id === +b.dataset.f)), daCapa($('img', b))); } catch (q2) { aviso(q2.message); } };
  }
  F.artista = S.arg ? decodeURIComponent(S.arg) : ''; if (F.artista && F.texto) { F.texto = ''; $('input', raiz).value = ''; $('.achadas', raiz).innerHTML = ''; }
  mostrar(); try { const d = await api('GET', '/api/albuns'); aprenderBiblioteca(d); todos = d.albuns; mostrar(); } catch (e) { if (!todos) { delete raiz.dataset.pronta; erroNaTela(raiz, e, () => telaAlbuns(raiz)); } }
}

/* ---------------- pagina do album */
function blocoQualidade(a) {
  const q = a.qualidade, u = q[0], varios = q.length > 1;
  const num = (v, r) => `<div><b>${v}</b><span>${r}</span></div>`;
  const cifras = (g) => num(formato(g), g.codec === 'ALAC' ? 'ALAC, sem perda' : g.codec === 'AAC' ? 'AAC' : g.nivel === 'perda' ? 'comprimido' : 'sem perda') + (g.bits ? num(g.bits, 'bits') : num(`${g.vbr ? '~' : ''}${g.kbps}`, 'kbps')) + num(khz(g.hz), 'kHz');
  const hi = q.filter((g) => g.nivel === 'hires').reduce((s, g) => s + g.n, 0);
  const frase = a.nivel === 'hires' ? 'Entra no padrão Hi-Res Audio: 24 bits e 96 kHz ou mais.' : hi ? `Hi-Res em ${plural(hi, 'faixa', 'faixas')} de ${a.faixas}.` : a.nivel === '24bits' ? 'Acima do CD, mas abaixo do Hi-Res, que pede 24 bits e 96 kHz.' : a.nivel === 'cd' ? 'Qualidade de CD. Não entra no padrão Hi-Res.' : u.nivel === 'perda' ? 'Arquivo comprimido. Não entra no padrão Hi-Res.' : 'Não entra no padrão Hi-Res.';
  return `<section class="qual ${a.nivel}" aria-label="Qualidade do áudio">${varios ? `<div class="varias">${q.map((g) => `<div class="cifras">${cifras(g)}${num(g.n, g.n === 1 ? 'faixa' : 'faixas')}</div>`).join('')}</div>` : `<div class="cifras">${cifras(u)}</div>`}<p>${a.nivel === 'hires' ? '<b class="selo">Hi-Res</b>' : a.nivel === '24bits' ? '<b class="selo fraco">24 bits</b>' : ''}<span>${frase}</span></p></section>`;
}
const marcasDe = (f) => `${ehFavorito('faixa', f.id) ? `<em class="amada" aria-label="Favorita">${ic('coracao')}</em>` : ''}${notinha(notaDe('faixa', f.id))}`;
function mediaDe(a) { const n = a.lista.map((f) => notaDe('faixa', f.id)).filter(Boolean); return n.length ? `Média das músicas: <b>${numero(n.reduce((x, y) => x + y, 0) / n.length)}</b>, com ${n.length === a.lista.length ? 'todas' : `${n.length} de ${a.lista.length}`} avaliadas` : ''; }
async function telaAlbum(raiz) {
  const id = +S.arg; if (raiz.dataset.id !== String(id)) { raiz.innerHTML = ''; raiz.dataset.id = id; raiz.scrollTop = 0; raiz.classList.remove('pintado'); }
  let a; try { a = await abrirAlbum(id); } catch (e) { erroNaTela(raiz, e, () => telaAlbum(raiz)); return; } if (S.rota !== 'album' || +S.arg !== id) return;
  const viva = escutaViva(id); if (viva) a.escuta = { vezes: 0, ...a.escuta, ...viva }; const e = a.escuta, segue = !!viva || e && e.no_lobby && e.longe > 0, misto = a.qualidade.length > 1; pinta(raiz, a.cores); corDaBarra(a.cores.fundo); let disco = 0;
  const y = raiz.scrollTop;
  raiz.innerHTML = `<div class="pag-album"><div class="lado"><div class="capa grande">${imgCapa(a, 'g')}</div></div><div class="conteudo">
    <header><h1>${esc(a.nome)}</h1><p class="de"><a href="#/artista/${encodeURIComponent(a.artista)}">${esc(a.artista)}</a></p><p class="meta">${[a.ano || '', plural(a.faixas, 'faixa', 'faixas'), tempo(a.duracao), e && e.vezes ? `ouvido inteiro ${plural(e.vezes, 'vez', 'vezes')}` : ''].filter(Boolean).join(' · ')}</p></header>
    ${segue ? `<div class="barra-album" role="img" aria-label="${Math.round((e.ouvido / e.total) * 100)}% ouvido"><i style="width:${(e.ouvido / e.total) * 100}%"></i></div><p class="onde">Faixa ${e.indice + 1} de ${a.faixas}, ${esc(e.faixa_nome)}<br>${faltam(e.total - e.ouvido)}</p>` : ''}
    <div class="acoes"><button type="button" class="bt forte toca">${ic('play')}${viva ? 'Ver o disco' : segue ? 'Continuar' : 'Ouvir álbum'}</button>${segue ? `<button type="button" class="redondo leve mais" aria-label="Mais opções">${ic('pontos')}</button>` : ''}</div>
    ${segue ? '' : '<p class="dica">Do começo ao fim, sem pular. Se parar, fica guardado em Ouvindo.</p>'}
    <section class="nota-album" aria-label="Sua nota"><h2>Sua nota</h2><div class="aqui"></div><p class="dica media"></p></section>
    ${blocoQualidade(a)}
    <h2>Faixas</h2><ol class="lista-faixas">${a.lista.map((f, i) => { const novo = a.discos > 1 && f.disco !== disco; disco = f.disco; return `${novo ? `<li class="qual-disco">Disco ${f.disco}</li>` : ''}<li class="com-mais"><button type="button" data-i="${i}" data-f="${f.id}"><i>${f.n || i + 1}</i><span><b>${esc(f.nome)}</b>${(f.artista && f.artista !== a.artista) || misto ? `<small>${[f.artista !== a.artista ? esc(f.artista) : '', misto ? (f.bits ? `${formato(f)} ${f.bits}/${khz(f.hz)}` : `${formato(f)} ${f.kbps}`) : ''].filter(Boolean).join(' · ')}</small>` : ''}</span><span class="marcas" data-m="${i}">${marcasDe(f)}</span><small>${relogio(f.duracao)}</small></button><button type="button" class="redondo mais-faixa" data-mais="${i}" aria-label="Nota e favorito de ${esc(f.nome)}">${ic('pontos')}</button></li>`; }).join('')}</ol></div></div>`;
  $('.acoes .toca', raiz).after(coracao('album', a.id, a.nome)); $('.nota-album .aqui', raiz).append(estrelas('album', a.id, `Nota de ${a.nome}`)); $('.media', raiz).innerHTML = mediaDe(a);
  ouvirGosto($('.pag-album', raiz), (d) => { if (d.tipo !== 'faixa') return; const i = a.lista.findIndex((f) => f.id === d.id); if (i < 0) return; $(`[data-m="${i}"]`, raiz).innerHTML = marcasDe(a.lista[i]); $('.media', raiz).innerHTML = mediaDe(a); });
  raiz.scrollTop = y; marcar(raiz);
  $('.toca', raiz).onclick = async () => { if (escutaViva(id)) { voltarAoDisco(); return; } som.liberar(); let b = a; try { b = await abrirAlbum(id); } catch { /* usa o que ja tem */ } tocarAlbum(b, { de: daCapa($('.capa', raiz)) }); };
  if (segue) $('.mais', raiz).onclick = () => opcoes(a, () => telaAlbum(raiz));
  $('.lista-faixas', raiz).onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.mais) { const i = +b.dataset.mais; folhaMusica(a.lista[i], a, [['Tocar só esta agora', () => tocarSolta(a, i, daCapa($('.capa', raiz)))]]); return; } tocarSolta(a, +b.dataset.i, daCapa($('.capa', raiz))); };
}
function marcar(raiz = onde.album) { const f = som.album && som.faixa; $$('.lista-faixas [data-f]', raiz).forEach((b) => { const eu = !!f && +b.dataset.f === f.id; if (eu !== b.hasAttribute('aria-current')) { if (eu) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); $('i', b).innerHTML = eu ? ic('ouvindo') : som.album && f ? b.dataset.n || $('i', b).textContent : $('i', b).textContent; } if (!b.dataset.n && !eu) b.dataset.n = $('i', b).textContent; }); }

/* ---------------- favoritos */
const V = { aba: '' };
async function telaFavoritos(raiz) {
  let d; try { d = await api('GET', '/api/favoritos'); } catch (e) { if (!raiz.dataset.pronta) erroNaTela(raiz, e, () => telaFavoritos(raiz)); else aviso(e.message); return; } if (S.rota !== 'favoritos') return;
  aprenderFavoritos(d); const n = { albuns: d.albuns.length, faixas: d.faixas.length, artistas: d.artistas.length }; for (const f of d.faixas) f.alb = d.discos[f.album];
  try { V.aba ||= localStorage.getItem('wv-aba-fav') || ''; } catch { /* sem memoria */ } if (!V.aba || !n[V.aba]) V.aba = ['albuns', 'faixas', 'artistas'].find((k) => n[k]) || 'albuns';
  const y = raiz.dataset.pronta ? raiz.scrollTop : 0;
  raiz.innerHTML = `<div class="miolo"><header class="cabeca"><h1>Favoritos</h1></header><div class="filtros abas" role="tablist">${[['albuns', 'Álbuns'], ['faixas', 'Músicas'], ['artistas', 'Artistas']].map(([k, t]) => `<button type="button" role="tab" data-a="${k}">${t}<small>${n[k].toLocaleString('pt-BR')}</small></button>`).join('')}</div><div class="parte"></div></div>`; raiz.dataset.pronta = 1;
  const parte = $('.parte', raiz), vazio = (t) => `<div class="vazio curto"><h2>Nada aqui ainda</h2><p>${t}</p></div>`;
  function mostrar() {
    $$('.abas button', raiz).forEach((b) => { b.setAttribute('aria-selected', b.dataset.a === V.aba); b.setAttribute('aria-pressed', b.dataset.a === V.aba); });
    if (V.aba === 'albuns') parte.innerHTML = n.albuns ? `<div class="grade">${d.albuns.map((a) => cartao(a, notaDe('album', a.id) ? `★ ${numero(notaDe('album', a.id))} · ${a.artista}` : a.artista)).join('')}</div>` : vazio('Toque no coração na página de um álbum e ele fica guardado aqui.');
    else if (V.aba === 'artistas') {
      parte.innerHTML = n.artistas ? `<div class="grupo">${d.artistas.map((a, i) => `<div class="linha artista" data-i="${i}"><a href="#/artista/${encodeURIComponent(a.nome)}">${imgCapa(a.disco, 'p', 'loading="lazy"')}<span><b>${esc(a.nome)}</b><small>${plural(a.albuns, 'álbum', 'álbuns')}</small></span></a></div>`).join('')}</div>` : vazio('Abra um artista pelo nome dele na página do álbum e toque no coração.');
      $$('.artista', parte).forEach((l) => { const a = d.artistas[+l.dataset.i]; l.append(coracao('artista', a.chave, a.nome, 'limpo')); });
    } else {
      const seg = d.faixas.reduce((s, f) => s + f.duracao, 0);
      parte.innerHTML = n.faixas ? `<div class="acoes"><button type="button" class="bt forte toca">${ic('play')}Tocar</button><button type="button" class="bt leve mistura">${ic('mistura')}Embaralhar</button></div><p class="dica resumo">${plural(n.faixas, 'música', 'músicas')}, ${tempo(seg)}. Da favoritada mais nova para a mais antiga.</p>
        <ol class="lista-faixas soltas">${d.faixas.map((f, i) => `<li class="com-mais"><button type="button" data-i="${i}" data-f="${f.id}">${imgCapa(f.alb, 'p', 'loading="lazy"')}<span><b>${esc(f.nome)}</b><small>${esc(f.artista || f.alb.artista)}, ${esc(f.alb.nome)}</small></span><span class="marcas" data-m="${i}">${notinha(notaDe('faixa', f.id))}</span></button></li>`).join('')}</ol>` : vazio('Toque no coração do toca-discos, ou nos três pontos de uma faixa, e a música fica guardada aqui.');
      $$('.com-mais', parte).forEach((l, i) => l.append(coracao('faixa', d.faixas[i].id, d.faixas[i].nome, 'limpo')));
      if (n.faixas) ouvirGosto($('.soltas', parte), (q) => { const i = d.faixas.findIndex((f) => f.id === q.id); if (q.tipo === 'faixa' && q.campo === 'nota' && i >= 0) $(`[data-m="${i}"]`, parte).innerHTML = notinha(notaDe('faixa', q.id)); });
    }
  }
  mostrar(); raiz.scrollTop = y;
  $('.abas', raiz).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; V.aba = b.dataset.a; try { localStorage.setItem('wv-aba-fav', V.aba); } catch { /* sem memoria */ } mostrar(); raiz.scrollTop = 0; };
  parte.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.classList.contains('coracao') || V.aba !== 'faixas') return; const l = d.faixas.filter((f) => ehFavorito('faixa', f.id));
    if (b.classList.contains('mistura')) { const m = [...l]; for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } tocarLista(m, 0, null, 'Favoritas embaralhadas'); } else if (b.classList.contains('toca')) tocarLista(l);
    else { const f = d.faixas[+b.dataset.i], i = l.indexOf(f); tocarLista(i < 0 ? [f] : l, Math.max(0, i), daCapa($('img', b))); }
  };
}

/* ---------------- rotas */
const FAZ = { lobby: telaLobby, albuns: telaAlbuns, album: telaAlbum, favoritos: telaFavoritos, ajustes: telaAjustes, contas: telaContas };
function ir() {
  if (!S.user) return; let [, r = '', arg = ''] = location.hash.match(/^#\/([a-z]*)\/?(.*)$/) || []; if (r === 'tocando') { abre(); return; }
  fecha(); if (r === 'artista') r = 'albuns'; else arg = r === 'album' ? arg : ''; if (!FAZ[r] || (r === 'contas' && !S.user.is_admin)) r = 'lobby';
  const mudou = S.rota !== r || S.arg !== arg; if (S.rota) rolou[S.rota] = onde[S.rota].scrollTop; S.rota = r; S.arg = arg;
  for (const t of telas) onde[t].hidden = t !== r; $$('#barra [data-r]').forEach((a) => { if (a.dataset.r === r || (r === 'album' && a.dataset.r === 'albuns') || (r === 'contas' && a.dataset.r === 'ajustes')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  corDaBarra(r === 'lobby' ? S.corLobby : ''); if (mudou && r !== 'album') onde[r].scrollTop = rolou[r] || 0; FAZ[r](onde[r]);
}
function entrou() { $('#barra').hidden = false; aplicarPrefs(); ir(); }
async function comecar() {
  for (const t of telas) onde[t] = $('#' + t); aplicarPrefs();
  let s; try { s = await api('GET', '/api/state'); } catch (e) { onde.lobby.hidden = false; erroNaTela(onde.lobby, e, () => location.reload()); return; } finally { $('#carregando').remove(); }
  S.user = s.user; aplicarPrefs(); montarTocador($('#tocador'), $('#mini'));
  addEventListener('hashchange', () => { S.passos++; ir(); }); addEventListener('wv-tema', () => corDaBarra(S.rota === 'lobby' ? S.corLobby : ''));
  addEventListener('wv-saiu', () => { som.parar(); location.reload(); });
  let t = 0; som.addEventListener('salvou', () => { clearTimeout(t); t = setTimeout(() => { if (S.rota === 'lobby') telaLobby(onde.lobby); else if (S.rota === 'album' && som.modo === 'album') telaAlbum(onde.album); }, 400); }); som.addEventListener('mudou', () => { if (S.rota === 'album') marcar(); else if (S.rota === 'favoritos') $$('.soltas [data-f]', onde.favoritos).forEach((b) => { if (som.album && +b.dataset.f === som.faixa.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); });
  if (!S.user) { onde.entrar.hidden = false; telaEntrar(onde.entrar, s.setup_needed, () => { onde.entrar.hidden = true; onde.entrar.innerHTML = ''; entrou(); }); } else entrou();
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
comecar();
