/* Liga as telas (rotas) e desenha o lobby, a biblioteca e a pagina do album. */
import { $, $$, NIVEL, S, abrirComCor, api, aplicarPrefs, aprenderCores, aviso, cartao, corDaBarra, corDaPagina, daCapa, el, erroNaTela, esc, espera, faltam, folha, formato, guardarPrefs, ic, imgCapa, khz, pinta, plural, relogio, prefs, srcCapa, tempo, tituloParte } from './nucleo.js';
import { abre, escutaViva, fecha, montarTocador, reiniciarTocador, tocarAlbum, tocarSolta, voltarAoDisco } from './tocador.js';
import { som } from './som.js';
import { Vitrine, letraDe } from './vitrine.js';
import { titulosDe } from './lados.js';
import { porEmPlaylist, telaPlaylist, telaPlaylists } from './playlists.js';
import { aprenderAlbum, aprenderBiblioteca, coracao, ehFavorito, estrelas, folhaMusica, notaDe, notinha, numero, ouvirGosto } from './gosto.js';
import { telaAjustes, telaContas, telaEntrar } from './ajustes.js';
import { montarPonte } from './tv.js';
import { abrirBaixados, baixado, chaveDe, conferirDono, conexao, depoisDeAbrir, dizerEmUso, entregar, pendentes } from './baixados.js';
import { botaoBaixar, montarSemRede } from './baixar.js';

S.passos = 0;
const telas = ['entrar', 'lobby', 'albuns', 'album', 'playlists', 'playlist', 'ajustes', 'contas'], onde = {}, rolou = {};
const abrirAlbum = async (id) => { const a = await api('GET', '/api/albuns/' + id); aprenderAlbum(a); aprenderCores('album', [a]); return a; };
async function continuar(id, de, op) { if (escutaViva(id) && !op) { voltarAoDisco(); return; } som.liberar(); try { tocarAlbum(await abrirAlbum(id), { de, ...op }); } catch (e) { aviso(e.message); } }

/* ---------------- lobby: o que voce esta ouvindo vem primeiro, grande */
let relendo = 0;
async function telaLobby(raiz) {
  let d; try { d = await api('GET', '/api/lobby'); } catch (e) { if (!raiz.dataset.pronta) erroNaTela(raiz, e, () => telaLobby(raiz)); else aviso(e.message); return; }
  aprenderCores('album', [...d.ouvindo, ...d.novos, ...d.ouvidos, ...(d.baixados || []), d.sugestao]); if (S.rota !== 'lobby') return;
  for (const a of d.ouvindo) Object.assign(a.escuta, escutaViva(a.id)); const vivo = d.ouvindo.findIndex((a) => a.escuta.viva); if (vivo > 0) d.ouvindo.unshift(...d.ouvindo.splice(vivo, 1));
  const [h, ...outros] = d.ouvindo, t = d.sugestao, x = h || t; let html = '';
  const falta = (e) => faltam(e.total - e.ouvido), assin = JSON.stringify([d.ouvindo.map((a) => a.id), !h && t && t.id, d.novos.map((a) => a.id), d.ouvidos.map((a) => [a.id, a.vezes]), (d.baixados || []).map((a) => a.id), d.lendo, d.aviso, d.fora]);
  raiz.dados = d; if (raiz.dataset.assin === assin && raiz.dataset.pronta) { numerosLobby(raiz); return; }       // mesmos albuns: so mudam os numeros, e o disco segue girando
  raiz.dataset.assin = assin;
  if (x) html += `<section class="destaque" data-id="${x.id}"><div class="peca"><a href="#/album/${x.id}" class="capa" aria-label="Ver ${esc(x.nome)}">${imgCapa(x, 'g')}</a><i class="saindo" style="background-image:url(&quot;${esc(srcCapa(x, 'g'))}&quot;);animation-delay:-${((performance.now() / 1000) % 14).toFixed(3)}s"></i></div>
    <div class="conta"><h1>${h ? 'Ouvindo' : 'Que tal este?'}</h1><h2>${esc(x.nome)}</h2><p class="de">${esc(x.artista)}</p>
    ${h ? `<div class="barra-album" role="img" aria-label="${Math.round((h.escuta.ouvido / h.escuta.total) * 100)}% ouvido"><i style="width:${(h.escuta.ouvido / h.escuta.total) * 100}%"></i></div><p class="onde">Faixa ${h.escuta.indice + 1} de ${h.faixas}, ${esc(h.escuta.faixa_nome)}<br>${falta(h.escuta)}</p>` : `<p class="onde">${plural(x.faixas, 'faixa', 'faixas')}, ${tempo(x.duracao)}</p>`}
    <div class="acoes"><button type="button" class="bt forte toca">${ic('play')}<span>${h ? (h.escuta.viva ? 'Ver o disco' : 'Continuar') : 'Ouvir álbum'}</span></button>${h ? `<button type="button" class="redondo leve mais" aria-label="Mais opções de ${esc(h.nome)}">${ic('pontos')}</button>` : ''}</div></div></section>`;
  else html += `<div class="vazio">${d.fora ? `<h2>Sem conexão</h2><p>${esc(d.aviso)}</p>` : d.lendo ? '<h2>Lendo suas músicas</h2><p>Na primeira vez isso leva alguns minutos. Os álbuns vão aparecendo aqui.</p>' : `<h2>Nenhum álbum ainda</h2><p>${d.aviso ? esc(d.aviso) : 'Coloque músicas na pasta e elas aparecem aqui.'}</p>`}</div>`;
  const trilho = (titulo, itens) => (itens.length ? `<section class="trilho"><h2>${titulo}</h2><div class="corre">${itens.join('')}</div></section>` : '');
  html += trilho('Também ouvindo', outros.map((a) => `<div class="cartao andamento" data-id="${a.id}"><button type="button" class="capa toca" aria-label="Continuar ${esc(a.nome)}">${imgCapa(a, 'p')}<i class="aqui">${ic('play')}</i><i class="quanto"><i style="width:${(a.escuta.ouvido / a.escuta.total) * 100}%"></i></i></button><div class="linha2"><span><b>${esc(a.nome)}</b><small>${falta(a.escuta)}</small></span><button type="button" class="redondo mais" aria-label="Mais opções de ${esc(a.nome)}">${ic('pontos')}</button></div></div>`));
  if (d.baixados) html += trilho('Baixados neste celular', d.baixados.map((a) => cartao(a)));
  html += trilho('Chegaram agora', d.novos.map((a) => cartao(a))) + trilho('Já ouvidos', d.ouvidos.map((a) => cartao(a, a.vezes > 1 ? `${a.vezes} vezes` : a.artista)));
  const y = raiz.scrollTop, novo = el(`<div class="rolo-lobby">${html}</div>`), dest = $('.destaque', novo); if (dest) pinta(dest, x.cores);      // pinta antes de entrar na tela: sem piscar
  raiz.replaceChildren(novo); raiz.scrollTop = raiz.dataset.pronta ? y : 0; raiz.dataset.pronta = 1;
  if (dest) { if (S.rota === 'lobby') corDaPagina(x.cores.fundo); } S.corLobby = x && x.cores.fundo;
  raiz.onclick = (e) => {
    const b = e.target.closest('button'), c = e.target.closest('[data-id]'); if (!b || !c) return; const id = +c.dataset.id, a = [...d.ouvindo, t].find((q) => q && q.id === id);
    if (b.classList.contains('toca')) continuar(id, daCapa($('.capa', c))); else if (b.classList.contains('mais')) opcoes(a, () => telaLobby(raiz));
  };
  clearTimeout(relendo); if (d.lendo) relendo = setTimeout(() => { if (S.rota === 'lobby' && !document.hidden) telaLobby(raiz); }, 5000);
}
/* anda com os numeros do lobby sem tocar no resto da tela */
function numerosLobby(raiz) {
  const d = raiz.dados; if (!d || !d.ouvindo.length) return; const [h, ...outros] = d.ouvindo, viva = escutaViva(h.id); if (viva) Object.assign(h.escuta, viva); else h.escuta.viva = false;
  const e = h.escuta, x = $('.destaque', raiz), poe = (q, t) => { if (q && q.textContent !== t) q.textContent = t; }; if (!x || +x.dataset.id !== h.id) return;
  const k = (e.ouvido / e.total) * 100; $('.barra-album i', x).style.width = k + '%'; $('.barra-album', x).setAttribute('aria-label', Math.round(k) + '% ouvido');
  poe($('.onde', x).firstChild, `Faixa ${e.indice + 1} de ${h.faixas}, ${e.faixa_nome}`); poe($('.onde', x).lastChild, faltam(e.total - e.ouvido)); poe($('.toca span', x), viva ? 'Ver o disco' : 'Continuar');
  for (const a of outros) { const c = $(`.andamento[data-id="${a.id}"]`, raiz); if (c) { $('.quanto i', c).style.width = (a.escuta.ouvido / a.escuta.total) * 100 + '%'; poe($('.linha2 small', c), faltam(a.escuta.total - a.escuta.ouvido)); } }
}
function opcoes(a, depois, segue = true, naPagina = false) {
  const c = el(`<div class="grupo">${naPagina ? '' : `<a class="linha" href="#/album/${a.id}"><span>Ver o álbum</span></a>`}<button type="button" class="linha lista"><span>Pôr o álbum em uma playlist</span></button>${segue ? '<button type="button" class="linha zero"><span>Recomeçar do início</span></button><button type="button" class="linha perigo tira"><span>Tirar de Ouvindo</span></button>' : ''}</div>`), f = folha({ titulo: a.nome, corpo: c, cores: a.cores });
  if (!naPagina) $('a', c).onclick = () => f.fechar(); $('.lista', c).onclick = () => { f.fechar(); porEmPlaylist({ album: a.id }, a.nome); }; if (!segue) return;
  $('.zero', c).onclick = () => { f.fechar(); continuar(a.id, null, { recomecar: true }); };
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
    raiz.innerHTML = `<div class="miolo"><header class="cabeca"><h1>Álbuns</h1><span class="do-artista"></span><button type="button" class="redondo vista"></button><label class="ordem"><span class="so-leitor">Ordem</span><select><option value="artista">Por artista</option><option value="chegou">Mais novos aqui</option><option value="ano">Por ano</option><option value="nome">Por nome</option><option value="nota">Pela sua nota</option></select></label></header>
      <div class="procura vidro"><label>${ic('busca')}<input type="search" placeholder="Álbum, artista ou música" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"></label></div>
      <div class="filtros" role="group" aria-label="Qualidade"></div><div class="achadas"></div><div class="grade"></div><div class="vt" hidden></div></div>`; raiz.vitrine = new Vitrine($('.vt', raiz), raiz);
    raiz.dataset.pronta = 1; let t = 0; const i = $('input', raiz);
    i.oninput = () => { F.texto = i.value; if (F.artista) location.replace('#/albuns'); mostrar(); clearTimeout(t); t = setTimeout(musicas, 180); }; i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
    $('.vista', raiz).onclick = () => { guardarPrefs({ vista: prefs().vista === 'grade' ? 'vitrine' : 'grade' }); raiz.scrollTop = 0; mostrar(); };
    $('select', raiz).onchange = (e) => { F.ordem = e.target.value; mostrar(); };
    $('.filtros', raiz).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; F.nivel = b.dataset.n; mostrar(); };
  }
  const plano = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function mostrar() {
    if (!todos) return; const ps = plano(F.texto).split(/\s+/).filter(Boolean), base = todos.filter((a) => (!F.artista || a.artista === F.artista) && ps.every((p) => a.busca.includes(p))), n = {}, aqui = (a) => baixado(chaveDe('album', a.id)); for (const a of base) n[a.nivel] = (n[a.nivel] || 0) + 1; if (S.local && conexao()) n.aqui = base.filter(aqui).length;
    if (F.nivel && !n[F.nivel] && !ps.length) F.nivel = '';
    $('h1', raiz).textContent = F.artista || 'Álbuns'; const cx = $('.do-artista', raiz), dono = F.artista && todos.find((a) => a.artista === F.artista); raiz.classList.toggle('de-artista', !!dono);
    if (cx.dataset.a !== (dono ? dono.ordem : '')) { cx.dataset.a = dono ? dono.ordem : ''; cx.replaceChildren(...(dono ? [coracao('artista', dono.ordem, dono.artista)] : [])); }
    $('.filtros', raiz).innerHTML = [['', 'Todos', base.length], ['aqui', 'Baixados', n.aqui || 0], ...['hires', '24bits', 'cd', 'perda'].map((k) => [k, NIVEL[k], n[k] || 0])].filter((x) => x[2] || !x[0]).map(([k, t, q]) => `<button type="button" data-n="${k}" aria-pressed="${F.nivel === k}">${t}<small>${q.toLocaleString('pt-BR')}</small></button>`).join('');
    const l = base.filter((a) => !F.nivel || (F.nivel === 'aqui' ? aqui(a) : a.nivel === F.nivel)), o = { chegou: (a, b) => b.chegou - a.chegou || b.id - a.id, ano: (a, b) => b.ano - a.ano || a.ordem.localeCompare(b.ordem), nome: (a, b) => a.busca.localeCompare(b.busca), nota: (a, b) => notaDe('album', b.id) - notaDe('album', a.id) }[F.ordem]; if (o) l.sort(o);
    const sub = (a) => (F.ordem === 'nota' ? (notaDe('album', a.id) ? `★ ${numero(notaDe('album', a.id))} · ${a.artista}` : a.artista) : F.artista ? String(a.ano || '') : a.artista + (F.ordem === 'ano' && a.ano ? `, ${a.ano}` : ''));
    // vitrine ou grade, a escolha da pessoa. Procurando algo, na pagina de um artista ou com poucos albuns (filtro, so os baixados): sempre grade
    const quer = prefs().vista !== 'grade', vit = quer && !ps.length && !F.artista && l.length > 5, bv = $('.vista', raiz), vt = $('.vt', raiz); bv.hidden = !!F.artista || !todos.length || (l.length < 6 && !ps.length); bv.innerHTML = ic(quer ? 'grade' : 'vitrine'); bv.setAttribute('aria-label', quer ? 'Ver em grade' : 'Ver em vitrine'); bv.title = quer ? 'Grade' : 'Vitrine';
    raiz.classList.toggle('com-vitrine', vit); vt.hidden = !vit; $('.grade', raiz).hidden = vit; if (vit) { $('.grade', raiz).innerHTML = ''; raiz.vitrine.por(l, { sub, chave: `${F.ordem}|${F.nivel}|`, letra: F.ordem === 'artista' ? (a) => letraDe(a.ordem) : F.ordem === 'nome' ? (a) => letraDe(a.busca) : null }); return; }
    $('.grade', raiz).innerHTML = l.map((a) => cartao(a, sub(a))).join('') || `<p class="dica nada">${todos.length ? 'Nenhum álbum com isso.' : 'Nenhum álbum ainda.'}</p>`;
  }
  let pedido = 0;
  async function musicas() {
    const q = F.texto.trim(), cx = $('.achadas', raiz), p = ++pedido; if (q.length < 2) { cx.innerHTML = ''; return; }
    try { const r = await api('GET', '/api/busca?q=' + encodeURIComponent(q)); if (p !== pedido) return;
      cx.innerHTML = r.faixas.length ? `<h2>Músicas</h2><div class="grupo">${r.faixas.slice(0, 8).map((f) => `<button type="button" class="linha musica" data-a="${f.album_id}" data-f="${f.id}">${imgCapa({ ...f, nome: f.album }, 'p')}<span><b>${esc(f.nome)}</b><small>${esc(f.artista)}, ${esc(f.album)}</small></span><small>${relogio(f.duracao)}</small></button>`).join('')}</div><h2>Álbuns</h2>` : ''; } catch { /* a grade continua valendo */ }
    cx.onclick = async (e) => { const b = e.target.closest('.musica'); if (!b) return; som.liberar(); try { const a = await abrirAlbum(b.dataset.a); tocarSolta(a, Math.max(0, a.lista.findIndex((f) => f.id === +b.dataset.f)), daCapa($('img', b))); } catch (q2) { aviso(q2.message); } };
  }
  F.artista = S.arg ? decodeURIComponent(S.arg) : ''; if (F.artista && F.texto) { F.texto = ''; $('input', raiz).value = ''; $('.achadas', raiz).innerHTML = ''; }
  mostrar(); try { const d = await api('GET', '/api/albuns'); aprenderBiblioteca(d); aprenderCores('album', d.albuns); todos = d.albuns; mostrar(); } catch (e) { if (!todos) { delete raiz.dataset.pronta; erroNaTela(raiz, e, () => telaAlbuns(raiz)); } }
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
  const id = +S.arg, outro = raiz.dataset.id !== String(id); if (outro) { raiz.innerHTML = ''; raiz.dataset.id = id; raiz.scrollTop = 0; } abrirComCor(raiz, 'album:' + id, outro);
  let a; try { a = await abrirAlbum(id); } catch (e) { erroNaTela(raiz, e, () => telaAlbum(raiz)); return; } if (S.rota !== 'album' || +S.arg !== id) return;
  const viva = escutaViva(id); if (viva) a.escuta = { vezes: 0, ...a.escuta, ...viva }; const e = a.escuta, segue = !!viva || e && e.no_lobby && e.longe > 0, misto = a.qualidade.length > 1; pinta(raiz, a.cores); corDaPagina(a.cores.fundo); const tits = titulosDe(a.lista);
  const y = raiz.scrollTop;
  raiz.innerHTML = `<div class="pag-album"><div class="lado"><div class="capa grande">${imgCapa(a, 'g')}</div></div><div class="conteudo">
    <header><h1>${esc(a.nome)}</h1><p class="de"><a href="#/artista/${encodeURIComponent(a.artista)}">${esc(a.artista)}</a></p><p class="meta">${[a.ano || '', a.discos > 1 ? plural(a.discos, 'disco', 'discos') : '', plural(a.faixas, 'faixa', 'faixas'), tempo(a.duracao), e && e.vezes ? `ouvido inteiro ${plural(e.vezes, 'vez', 'vezes')}` : ''].filter(Boolean).join(' · ')}</p></header>
    ${segue ? `<div class="barra-album" role="img" aria-label="${Math.round((e.ouvido / e.total) * 100)}% ouvido"><i style="width:${(e.ouvido / e.total) * 100}%"></i></div><p class="onde">Faixa ${e.indice + 1} de ${a.faixas}, ${esc(e.faixa_nome)}<br>${faltam(e.total - e.ouvido)}</p>` : ''}
    <div class="acoes"><button type="button" class="bt forte toca">${ic('play')}<span>${viva ? 'Ver o disco' : segue ? 'Continuar' : 'Ouvir álbum'}</span></button><button type="button" class="redondo leve mais" aria-label="Mais opções">${ic('pontos')}</button></div>
    ${segue ? '' : '<p class="dica">Do começo ao fim, sem pular. Se parar, fica guardado em Ouvindo.</p>'}
    <section class="nota-album" aria-label="Sua nota"><h2>Sua nota</h2><div class="aqui"></div><p class="dica media"></p></section>
    ${blocoQualidade(a)}
    <h2>Faixas</h2><ol class="lista-faixas">${a.lista.map((f, i) => `${tituloParte(tits[i])}<li class="com-mais"><button type="button" data-i="${i}" data-f="${f.id}"><i>${f.n || i + 1}</i><span><b>${esc(f.nome)}</b>${(f.artista && f.artista !== a.artista) || misto ? `<small>${[f.artista !== a.artista ? esc(f.artista) : '', misto ? (f.bits ? `${formato(f)} ${f.bits}/${khz(f.hz)}` : `${formato(f)} ${f.kbps}`) : ''].filter(Boolean).join(' · ')}</small>` : ''}</span><span class="marcas" data-m="${i}">${marcasDe(f)}</span><small>${relogio(f.duracao)}</small></button><button type="button" class="redondo mais-faixa" data-mais="${i}" aria-label="Nota e favorito de ${esc(f.nome)}">${ic('pontos')}</button></li>`).join('')}</ol></div></div>`;
  $('.acoes .toca', raiz).after(coracao('album', a.id, a.nome), botaoBaixar('album', a.id, a.nome, a, a.cores)); $('.nota-album .aqui', raiz).append(estrelas('album', a.id, `Nota de ${a.nome}`)); $('.media', raiz).innerHTML = mediaDe(a);
  ouvirGosto($('.pag-album', raiz), (d) => { if (d.tipo !== 'faixa') return; const i = a.lista.findIndex((f) => f.id === d.id); if (i < 0) return; $(`[data-m="${i}"]`, raiz).innerHTML = marcasDe(a.lista[i]); $('.media', raiz).innerHTML = mediaDe(a); });
  raiz.scrollTop = y; marcar(raiz);
  $('.toca', raiz).onclick = async () => { if (escutaViva(id)) { voltarAoDisco(); return; } som.liberar(); let b = a; try { b = await abrirAlbum(id); } catch { /* usa o que ja tem */ } tocarAlbum(b, { de: daCapa($('.capa', raiz)) }); };
  $('.mais', raiz).onclick = () => opcoes(a, () => telaAlbum(raiz), segue, true);
  raiz.viva = viva && { a };
  $('.lista-faixas', raiz).onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.mais) { const i = +b.dataset.mais; folhaMusica(a.lista[i], a, [['Tocar só esta agora', () => tocarSolta(a, i, daCapa($('.capa', raiz)))], ['Pôr em uma playlist', () => porEmPlaylist({ faixas: [a.lista[i].id] }, a.lista[i].nome)]]); return; } tocarSolta(a, +b.dataset.i, daCapa($('.capa', raiz))); };
}
function numerosAlbum(raiz) {
  const v = escutaViva(+S.arg); if (!v || !raiz.viva) return false; const b = $('.conteudo > .barra-album i', raiz), o = $('.conteudo > .onde', raiz); if (!b || !o) return false;
  b.style.width = (v.ouvido / v.total) * 100 + '%'; o.firstChild.textContent = `Faixa ${v.indice + 1} de ${raiz.viva.a.faixas}, ${v.faixa_nome}`; o.lastChild.textContent = faltam(v.total - v.ouvido); return true;
}
function marcar(raiz = onde.album) { const f = som.album && som.faixa; $$('.lista-faixas [data-f]', raiz).forEach((b) => { const eu = !!f && +b.dataset.f === f.id; if (eu !== b.hasAttribute('aria-current')) { if (eu) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); $('i', b).innerHTML = eu ? ic('ouvindo') : som.album && f ? b.dataset.n || $('i', b).textContent : $('i', b).textContent; } if (!b.dataset.n && !eu) b.dataset.n = $('i', b).textContent; }); }

/* ---------------- rotas */
const FAZ = { lobby: telaLobby, albuns: telaAlbuns, album: telaAlbum, playlists: telaPlaylists, playlist: telaPlaylist, ajustes: telaAjustes, contas: telaContas };
function ir() {
  if (!S.user) return; let [, r = '', arg = ''] = location.hash.match(/^#\/([a-z]*)\/?(.*)$/) || []; if (r === 'tocando') { abre(); return; }
  if (r === 'favoritos') { location.replace('#/playlist/favoritos'); return; }
  fecha(); if (r === 'artista') r = 'albuns'; else arg = r === 'album' || r === 'playlist' ? arg : ''; if (!FAZ[r] || (r === 'contas' && !S.user.is_admin)) r = 'lobby';
  const mudou = S.rota !== r || S.arg !== arg; if (S.rota) rolou[S.rota] = onde[S.rota].scrollTop; S.rota = r; S.arg = arg;
  for (const t of telas) onde[t].hidden = t !== r; $$('#barra [data-r]').forEach((a) => { if (a.dataset.r === r || (r === 'album' && a.dataset.r === 'albuns') || (r === 'playlist' && a.dataset.r === 'playlists') || (r === 'contas' && a.dataset.r === 'ajustes')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  corDaBarra(r === 'lobby' ? S.corLobby : ''); if (mudou && r !== 'album' && r !== 'playlist') onde[r].scrollTop = rolou[r] || 0; FAZ[r](onde[r]);
}
async function entrou() { await conferirDono(S.user); if (pendentes() && conexao()) await Promise.race([entregar(), espera(4000)]); $('#barra').hidden = false; aplicarPrefs(); ir(); depoisDeAbrir(); }
async function comecar() {
  for (const t of telas) onde[t] = $('#' + t); aplicarPrefs(); await abrirBaixados();
  let s; try { s = await api('GET', '/api/state', undefined, S.local ? { limite: 5000 } : {}); } catch (e) { onde.lobby.hidden = false; erroNaTela(onde.lobby, e, () => location.reload()); return; } finally { $('#carregando').remove(); }
  S.user = s.user; aplicarPrefs(); montarTocador($('#tocador'), $('#mini')); montarPonte(); montarSemRede($('#pe')); dizerEmUso((u) => som.els.some((a) => a.dataset.u === u));
  addEventListener('hashchange', () => { S.passos++; ir(); }); addEventListener('wv-tema', () => corDaBarra(S.rota === 'lobby' ? S.corLobby : ''));
  addEventListener('wv-rede', () => { if (S.user && S.rota && S.rota !== 'ajustes' && S.rota !== 'contas') FAZ[S.rota](onde[S.rota]); });
  addEventListener('wv-saiu', () => { som.parar(); location.reload(); });
  let t = 0; som.addEventListener('salvou', () => { clearTimeout(t); t = setTimeout(() => { if (S.rota === 'lobby') telaLobby(onde.lobby); else if (S.rota === 'album' && som.modo === 'album' && !numerosAlbum(onde.album)) telaAlbum(onde.album); }, 400); });
  let seg = 0; som.addEventListener('tempo', () => { const s = Math.floor(som.noAlbum); if (s === seg || som.modo !== 'album') return; seg = s; if (S.rota === 'lobby') numerosLobby(onde.lobby); else if (S.rota === 'album') numerosAlbum(onde.album); }); som.addEventListener('mudou', () => { if (S.rota === 'album') marcar(); });
  if (!S.user) { onde.entrar.hidden = false; telaEntrar(onde.entrar, s.setup_needed, () => { onde.entrar.hidden = true; onde.entrar.innerHTML = ''; entrou(); }); } else entrou();
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
comecar();
