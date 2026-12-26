/* As telas do que fica baixado no celular: botao na pagina do album e da playlist, folha de opcoes, lista nos Ajustes e o aviso de sem conexao.
   O motor e o baixados.js. Na TV e no computador nada disto aparece. */
import { $, $$, S, aviso, confirma, el, esc, folha, ic, imgCapa, plural, qualidade, tamanho } from './nucleo.js';
import { apagar, baixar, celular, chaveDe, conexao, denovo, espaco, pendentes, seguro, situacao, soma, tentar, todos } from './baixados.js';

/* quem mostra o andamento se inscreve aqui; some sozinho quando sai da tela */
function ouvir(e, fn) { let entrou = false; const h = (q) => { if (!e.isConnected) { if (entrou) removeEventListener('wv-baixados', h); return; } entrou = true; fn(q.detail); }; addEventListener('wv-baixados', h); requestAnimationFrame(() => { if (e.isConnected) entrou = true; }); }
const parte = (s) => (s.total ? Math.min(1, s.feito / s.total) : 0), musicas = (n) => plural(n, 'música', 'músicas');
const ANEL = '<svg class="ic anel" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".28"/><circle class="vai" cx="12" cy="12" r="9" pathLength="100" stroke-dasharray="0 100" stroke-linecap="round" transform="rotate(-90 12 12)"/><rect x="9" y="9" width="6" height="6" rx="1.400" fill="currentColor" stroke="none"/></svg>';

/* ---------------- botao redondo */
export function botaoBaixar(tipo, id, nome, dados, cores) {
  if (!celular()) return ''; const chave = chaveDe(tipo, id), b = el('<button type="button" class="redondo leve baixar"></button>');
  const mostra = () => {
    const s = situacao(chave), k = !s ? 'baixar' : s.estado === 'pronto' ? 'baixado' : s.estado === 'falhou' ? 'atencao' : 'anel'; b.hidden = !s && !conexao();
    if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = k === 'anel' ? ANEL : ic(k); } b.classList.toggle('parado', !!s && (s.estado === 'esperando' || s.estado === 'cheio'));
    if (k === 'anel') $('.vai', b).setAttribute('stroke-dasharray', `${Math.max(2, parte(s) * 100).toFixed(1)} 100`);
    b.setAttribute('aria-label', !s ? `Baixar ${nome} para ouvir sem internet` : k === 'baixado' ? `${nome} está baixado. Opções` : k === 'atencao' ? `${nome} não baixou por inteiro. Opções` : `Baixando ${nome}, ${Math.round(parte(s) * 100)}%. Opções`);
  };
  mostra(); ouvir(b, mostra); b.onclick = () => (situacao(chave) ? folhaBaixado(chave, cores) : escolher(tipo, id, nome, dados, cores)); return b;
}

/* ---------------- original ou mais leve */
function escolher(tipo, id, nome, dados, cores) {
  if (!seguro()) { folha({ titulo: 'Baixar para ouvir sem internet', cores, corpo: el('<div class="pilha"><p>O navegador só guarda músicas no celular quando o endereço começa com <b>https</b>. Este começa com http.</p><p class="dica">Abra o Waveviwer pelo endereço https, o mesmo que o instalador mostrou no fim, e o botão funciona.</p></div>') }); return; }
  const fs = dados.lista || dados.faixas, limpas = fs.filter((f) => f.nivel !== 'perda'), vai = (leve) => comecar(tipo, id, nome, dados, leve); if (!limpas.length) { vai(false); return; }
  const tipos = [...new Set(limpas.map(qualidade))], como = limpas.length === fs.length && tipos.length === 1 ? tipos[0] : 'Cada música na qualidade que ela tem';
  const c = el(`<div class="pilha baixar-como"><p class="dica">${musicas(fs.length)} neste celular, para ouvir sem internet.</p><div class="grupo">
    <button type="button" class="linha" data-v="o"><span><b>Original</b><small>${esc(como)}</small></span><small>${tamanho(soma(fs, false))}</small></button>
    <button type="button" class="linha" data-v="l"><span><b>Mais leve</b><small>M4A (AAC) 256 kbps${limpas.length < fs.length ? '; as já comprimidas vão como estão' : ''}</small></span><small>cerca de ${tamanho(soma(fs, true))}</small></button></div></div>`), f = folha({ titulo: 'Baixar', corpo: c, cores });
  $$('[data-v]', c).forEach((b) => { b.onclick = () => { f.fechar(); vai(b.dataset.v === 'l'); }; });
}
async function comecar(tipo, id, nome, dados, leve) {
  try { await baixar(tipo, id, nome, dados, leve); aviso(`Baixando "${nome}". Deixe o Waveviwer aberto até terminar.`, 'Cancelar', () => apagar(chaveDe(tipo, id))); } catch (e) { aviso(e.message); }
}

/* ---------------- o que ja esta (ou esta vindo) */
const COMO = (s) => (!s.misto ? '' : s.leve ? ', versão mais leve' : ', original');
function frase(s) {
  if (s.estado === 'pronto' || s.estado === 'falhou') return `${s.prontas < s.n ? `${s.prontas} de ${musicas(s.n)}` : s.n > 1 ? `Todas as ${musicas(s.n)}` : '1 música'}, ${tamanho(s.total)}${COMO(s)}.`;
  const q = `${s.prontas} de ${musicas(s.n)}, ${tamanho(s.feito)} de ${tamanho(s.total)}${COMO(s)}`;
  return s.estado === 'cheio' ? `Acabou o espaço do celular. ${q}.` : s.segura ? `Há músicas novas para baixar. ${q}.` : s.estado === 'esperando' ? `Esperando a conexão. ${q}.` : `Baixando: ${q}.`;
}
function folhaBaixado(chave, cores) {
  const era = situacao(chave), c = el('<div class="pilha baixado-aqui"><div class="barra-album" role="progressbar" aria-label="Quanto já baixou"><i></i></div><p class="como"></p><p class="dica"></p><div class="grupo"><button type="button" class="linha vai"><span></span></button><button type="button" class="linha troca"><span></span></button><button type="button" class="linha perigo tira"><span></span></button></div></div>'), f = folha({ titulo: era.nome, corpo: c, cores });
  const mostra = () => {
    const s = situacao(chave); if (!s) { f.fechar(); return; } const acabou = s.estado === 'pronto' || s.estado === 'falhou', p = parte(s); $('.barra-album', c).hidden = acabou; $('.barra-album i', c).style.width = p * 100 + '%'; $('.barra-album', c).setAttribute('aria-valuenow', Math.round(p * 100));
    $('.como', c).textContent = frase(s); $('.dica', c).textContent = s.falhou ? `${s.falhou === 1 ? '1 música não pôde ser baixada' : `${s.falhou} músicas não puderam ser baixadas`}: o servidor não conseguiu entregar.` : acabou ? 'Toca deste celular, com ou sem internet.' : 'Continua de onde parou se a internet cair ou o app fechar.';
    const vai = $('.vai', c), t = s.falhou || s.estado === 'cheio' ? 'Tentar de novo' : s.segura ? 'Baixar as novas agora' : ''; vai.hidden = !t; $('span', vai).textContent = t;
    $('.troca', c).hidden = !s.misto || !conexao(); $('.troca span', c).textContent = s.leve ? 'Trocar pela original' : 'Trocar pela mais leve, que ocupa menos'; $('.tira span', c).textContent = acabou ? 'Apagar deste celular' : 'Parar e apagar o que já veio';
  };
  mostra(); ouvir(c, mostra);
  $('.vai', c).onclick = () => denovo(chave); $('.tira', c).onclick = () => { f.fechar(); apagar(chave); aviso(`"${era.nome}" saiu deste celular. No servidor continua tudo igual.`); };
  $('.troca', c).onclick = () => { const s = situacao(chave), x = todos().find((q) => q.chave === chave), [tipo, id] = [chave.slice(0, chave.indexOf(':')), x.dados.id ?? chave.slice(chave.indexOf(':') + 1)]; f.fechar(); comecar(tipo, id, s.nome, x.dados, !s.leve); };
}

/* ---------------- nos Ajustes */
const resumo = () => { const l = todos(), a = l.filter((x) => x.dados.lista).length, p = l.length - a; return l.length ? `${[a ? plural(a, 'álbum', 'álbuns') : '', p ? plural(p, 'playlist', 'playlists') : ''].filter(Boolean).join(' e ')}, ${tamanho(espaco())}` : 'Nada ainda. O botão fica na página de cada álbum e playlist.'; };
export function linhaBaixados() {
  if (!celular()) return ''; const b = el(`<button type="button" class="linha baixados"><span>Baixados neste celular<small></small></span>${ic('dir')}</button>`), mostra = () => { $('small', b).textContent = seguro() ? resumo() : 'Só funciona pelo endereço https'; b.disabled = !seguro() || !todos().length; };
  mostra(); ouvir(b, mostra); b.onclick = () => folhaTodos(); return b;
}
function folhaTodos() {
  const c = el('<div class="pilha"><p class="dica"></p><div class="grupo lista-baixados"></div><button type="button" class="bt perigo">Apagar tudo deste celular</button></div>'), f = folha({ titulo: 'Baixados neste celular', corpo: c }); let assin = '';
  const mostra = () => {
    const l = todos(); if (!l.length) { f.fechar(); return; } $('.dica', c).textContent = resumo() + '.'; const a = l.map((x) => x.chave).join();
    if (a !== assin) { assin = a; $('.grupo', c).innerHTML = l.map((x) => { const d = x.dados.lista ? x.dados : Object.values(x.dados.discos || {})[0]; return `<button type="button" class="linha musica" data-c="${esc(x.chave)}">${d ? imgCapa(d, 'p') : ''}<span><b>${esc(x.nome)}</b><small></small></span>${ic('dir')}</button>`; }).join(''); }
    for (const x of l) { const t = $(`[data-c="${x.chave}"] span small`, c); if (t) t.textContent = x.estado === 'falhou' ? 'Faltaram músicas' : x.estado === 'pronto' ? `${x.dados.lista ? 'Álbum' : 'Playlist'}, ${tamanho(x.total)}` : `${Math.round(parte(x) * 100)}% de ${tamanho(x.total)}`; }
  };
  mostra(); ouvir(c, mostra); $('.grupo', c).onclick = async (e) => { const b = e.target.closest('button'); if (b) folhaBaixado(b.dataset.c); };
  $('.bt', c).onclick = async () => { if (!await confirma({ titulo: 'Apagar tudo deste celular?', texto: `Libera ${tamanho(espaco())}. No servidor continua tudo igual.`, acao: 'Apagar tudo' })) return; for (const x of todos()) await apagar(x.chave); aviso('Nada mais está baixado neste celular.'); };
}
/* antes de sair da conta: diz o que se perde. Devolve false se a pessoa desistiu */
export async function podeSair() {
  const l = S.local ? todos() : [], q = S.local ? pendentes() : 0; if (!l.length && !q) return true;
  return confirma({ titulo: 'Sair da conta?', texto: [l.length ? `O que está baixado neste celular será apagado: ${resumo()}.` : '', q && !conexao() ? 'E o que você ouviu sem internet ainda não chegou ao servidor: espere a conexão voltar para não perder.' : ''].filter(Boolean).join(' '), acao: 'Sair' });
}

/* ---------------- aviso de sem conexao, em cima da barra */
export function montarSemRede(pe) {
  const b = el(`<button type="button" id="fora" class="vidro" hidden>${ic('nuvem')}<span>Sem conexão: só o que está baixado</span></button>`); pe.prepend(b);
  const mostra = () => { b.hidden = conexao() || !S.user; }; addEventListener('wv-baixados', (e) => { if (e.detail.rede) mostra(); if (e.detail.acabou) { const s = situacao(e.detail.acabou); if (s) aviso(s.falhou ? `"${s.nome}": ${s.falhou === 1 ? '1 música não pôde ser baixada' : `${s.falhou} músicas não puderam ser baixadas`}.` : `"${s.nome}" está baixado neste celular.`); } if (e.detail.cheio) aviso('Acabou o espaço do celular. O que já veio continua guardado.', null, null, 7000); });
  mostra(); b.onclick = async () => { b.disabled = true; const ok = await tentar(); b.disabled = false; if (!ok) aviso('Ainda sem conexão. Confira a internet e o Tailscale.'); };
}
