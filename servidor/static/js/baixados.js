/* Baixados: albuns e playlists guardados neste celular, para ouvir sem internet. Aqui fica o motor; os botoes estao em baixar.js.
   - As musicas ficam em pedacos no IndexedDB: se a rede cair no meio, continua do pedaco em que parou. As capas ficam no cache 'wv-capas' (o sw.js entrega).
   - S.local e a porta para o resto do app: som.js pede o arquivo daqui; api() passa por aqui quando falta conexao.
   - O que a pessoa fez sem internet (lugar no album, notas, favoritos, musicas ouvidas) entra numa fila e vai para /api/depois quando a conexao volta.
     O lugar nunca se perde, e o servidor nao deixa um aviso velho passar por cima de um lugar mais novo.
   - Uma colecao e um album ('album:12') ou uma playlist ('lista:5', 'lista:favoritos'). Musica repetida em duas colecoes ocupa um lugar so. */
import { ErroApi, S, api, espera, urlCapa } from './nucleo.js';

const PEDACO = 4 * 1048576, LEVE = 32200, FIXAS = ['favoritos', 'avaliadas', 'mais-ouvidas'], CAPAS = 'wv-capas', NATIVO = ['FLAC', 'MP3', 'AAC', 'Opus', 'Vorbis', 'WAV'];      // LEVE: bytes por segundo do M4A de 256 kbps. NATIVO: o servidor entrega sem converter
export const celular = () => matchMedia('(pointer: coarse)').matches;                            // na TV e no computador nao aparece
export const seguro = () => isSecureContext && 'serviceWorker' in navigator && 'caches' in window && 'indexedDB' in window;
const agora = () => Date.now() / 1000;
const limpa = (d) => JSON.parse(JSON.stringify(d, (k, v) => (k === 'alb' || k === 'viva' ? undefined : v)));      // copia sem o que a tela pendurou

let db = null, cols = new Map(), arqs = new Map(), lugares = {}, fila = [], gostos = {}, conta = null;
const urls = new Map(), leves = new Set(), velhas = new Set(), falhas = new Set();
let semRede = false, cheio = false;
const avisa = (d = {}) => dispatchEvent(new CustomEvent('wv-baixados', { detail: d }));

/* ---------------- banco */
function tx(lojas, modo, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction(lojas, modo); let r; t.oncomplete = () => ok(r && 'result' in r ? r.result : r); t.onabort = t.onerror = () => no(t.error || new DOMException('interrompido', 'AbortError'));
    try { r = fn(...lojas.map((l) => t.objectStore(l))); } catch (e) { t.abort(); no(e); }
  });
}
const guarda = (k, v) => tx(['guarda'], 'readwrite', (g) => g.put(v, k)).catch(() => {});
const doArquivo = (nome) => IDBKeyRange.bound([nome], [nome, []]);
export async function abrirBaixados() {
  if (!celular() || !seguro()) return;
  try {
    db = await new Promise((ok, no) => {
      const r = indexedDB.open('wv-baixados', 1); r.onerror = r.onblocked = () => no(r.error); r.onsuccess = () => ok(r.result);
      r.onupgradeneeded = () => { const b = r.result; b.createObjectStore('colecoes', { keyPath: 'chave' }); b.createObjectStore('arquivos', { keyPath: 'arq' }); b.createObjectStore('pedacos'); b.createObjectStore('guarda'); };
    });
    const [c, a, g, k] = await tx(['colecoes', 'arquivos', 'guarda'], 'readonly', (x, y, z) => [x.getAll(), y.getAll(), z.getAll(), z.getAllKeys()]).then((l) => l.map((r) => r.result));
    cols = new Map(c.map((x) => [x.chave, x])); arqs = new Map(a.map((x) => [x.arq, x])); const m = Object.fromEntries(k.map((x, i) => [x, g[i]]));
    lugares = m.lugares || {}; fila = m.fila || []; gostos = m.gostos || {}; conta = m.conta || null;
  } catch { db = null; return; }
  if (cols.size || fila.length) ligar();
}
function ligar() { if (S.local) return; S.local = local; semRede = !navigator.onLine; if (semRede) procurar(); marca(); }
const marca = () => { document.documentElement.classList.toggle('sem-rede', semRede); avisa({ rede: true }); };

/* ---------------- o que cada colecao precisa */
const faixasDe = (c) => c.dados.lista || c.dados.faixas, semPerda = (f) => f.nivel !== 'perda';
const nomeArq = (id, leve) => id + (leve ? 'l' : 'o');
/* id -> { f, leve }: a original, se alguma colecao pedir; senao a mais leve */
function precisa() { const m = new Map(); for (const c of cols.values()) for (const f of faixasDe(c)) { const leve = c.leve && semPerda(f), j = m.get(f.id); if (!j) m.set(f.id, { f, leve, c: [c] }); else { j.leve &&= leve; j.c.push(c); } } return m; }
const pronto = (nome) => arqs.get(nome)?.pronta === true;
const tocavel = (id) => pronto(nomeArq(id, false)) || pronto(nomeArq(id, true));
export const previsto = (f, leve) => (leve && semPerda(f) ? Math.round(f.duracao * LEVE) : f.tam || 0);
export const soma = (fs, leve) => fs.reduce((s, f) => s + previsto(f, leve), 0);
export const chaveDe = (tipo, id) => `${tipo}:${id}`;
/* como esta uma colecao: null (nao baixada) ou { estado: pronto | falhou | baixando | esperando | cheio, feito, total, prontas, n, falhou, leve } */
export function situacao(chave, mapa = null) {
  const c = cols.get(chave); if (!c) return null; const m = mapa || precisa(), fs = faixasDe(c); let feito = 0, total = 0, prontas = 0, falhou = 0;
  for (const f of fs) {
    const { leve } = m.get(f.id), a = arqs.get(nomeArq(f.id, leve)), t = a?.tam || previsto(f, leve);
    if (falhas.has(f.id)) { falhou++; continue; } total += t; if (a?.pronta) { feito += t; prontas++; } else feito += Math.min(t, (a?.feitos || 0) + (a?.vivo || 0));
  }
  const acabou = prontas + falhou === fs.length;
  return { estado: acabou ? (falhou ? 'falhou' : 'pronto') : cheio ? 'cheio' : semRede || c.segura || !trabalhando ? 'esperando' : 'baixando', feito, total, prontas, n: fs.length, falhou, leve: c.leve, nome: c.nome, segura: !!c.segura, misto: fs.some(semPerda) };
}
export const baixado = (chave) => { const c = cols.get(chave); return !!c && faixasDe(c).every((f) => tocavel(f.id)); };
export const todos = () => { const m = precisa(); return [...cols.values()].sort((a, b) => b.quando - a.quando).map((c) => ({ chave: c.chave, dados: c.dados, ...situacao(c.chave, m) })); };
export const espaco = () => [...arqs.values()].reduce((s, a) => s + a.feitos, 0);
export const pendentes = () => fila.length;
export const dizerEmUso = (fn) => { local.emUso = fn; };                   // quem toca diz que enderecos estao em uso
export const conexao = () => !semRede;

/* ---------------- pedir, trocar e apagar */
export async function baixar(tipo, id, nome, dados, leve) {
  if (!db) throw new Error('Este navegador não deixou guardar músicas aqui.');
  navigator.storage?.persist?.().catch(() => {}); if (S.user) { conta = { ...conta, user: S.user }; await guarda('conta', conta); }
  dados = limpa(dados); const chave = chaveDe(tipo, id), era = cols.get(chave), c = { chave, tipo, id, nome, leve: !!leve, quando: era?.quando || agora(), em: Date.now(), dados }; if (dados.escuta) { lugares[chave] = dados.escuta; guarda('lugares', lugares); }
  try { await tx(['colecoes'], 'readwrite', (l) => l.put(c)); } catch { throw new Error('Não deu para guardar neste celular. Pode ser falta de espaço.'); }
  cols.set(chave, c); for (const f of faixasDe(c)) falhas.delete(f.id); cheio = false; ligar(); avisa(); arrumar().then(trabalhar);
}
export async function apagar(chave) { if (!cols.delete(chave)) return; await tx(['colecoes'], 'readwrite', (l) => l.delete(chave)); delete lugares[chave]; guarda('lugares', lugares); await arrumar(); avisa(); trabalhar(); }
export async function denovo(chave) { const c = cols.get(chave); if (!c) return; for (const f of faixasDe(c)) falhas.delete(f.id); cheio = false; if (c.segura) { c.segura = false; await tx(['colecoes'], 'readwrite', (l) => l.put(c)).catch(() => {}); } avisa(); trabalhar(); }
/* sai da conta: tudo o que esta aqui e daquela pessoa */
export async function apagarTudo() {
  if (!db) return; controle?.abort(); cols.clear(); arqs.clear(); lugares = {}; fila = []; gostos = {}; conta = null; falhas.clear();
  await tx(['colecoes', 'arquivos', 'pedacos', 'guarda'], 'readwrite', (...l) => { l.forEach((x) => x.clear()); }).catch(() => {}); await caches.delete(CAPAS).catch(() => {}); soltar(true); S.local = null; semRede = false; marca();
}
export async function conferirDono(u) { if (!db) return; if (conta?.user && conta.user.id !== u.id) await apagarTudo(); else if (cols.size) { conta = { ...conta, user: u }; guarda('conta', conta); } }

/* joga fora o que ninguem pede mais, e busca as capas que faltam */
async function arrumar() {
  const m = precisa(), fora = [...arqs.values()].filter((a) => { const j = m.get(a.id); return !j || (a.leve !== j.leve && (!a.pronta || pronto(nomeArq(a.id, j.leve)))); });
  for (const a of fora) { arqs.delete(a.arq); if (urls.get(a.id)?.arq === a.arq) { velhas.add(urls.get(a.id).u); urls.delete(a.id); } }
  if (atual && !vale(atual)) controle.abort();
  if (fora.length) await tx(['arquivos', 'pedacos'], 'readwrite', (x, p) => { for (const a of fora) { x.delete(a.arq); p.delete(doArquivo(a.arq)); } }).catch(() => {});
  soltar(); await prepara([...m.keys()].filter((i) => fora.some((a) => a.id === i))).catch(() => {});
}
/* endereco de arquivo antigo: so solta quando nao esta tocando */
function soltar(tudo) { if (tudo) { for (const x of urls.values()) velhas.add(x.u); urls.clear(); } for (const u of velhas) if (!local.emUso(u)) { URL.revokeObjectURL(u); velhas.delete(u); leves.delete(u); } }
function capasDe(c) { const s = new Set(), d = c.dados; if (d.lista) s.add(d.capa); else { for (const x of Object.values(d.discos || {})) s.add(x.capa); for (const x of d.capas || []) s.add(x.capa); s.add(d.foto); } return s; }
async function capas() {
  const quer = new Set(); for (const c of cols.values()) for (const h of capasDe(c)) if (h) { quer.add(urlCapa(h, 'p')); quer.add(urlCapa(h, 'g')); }
  const k = await caches.open(CAPAS), tem = new Set((await k.keys()).map((r) => new URL(r.url).pathname)); for (const u of tem) if (!quer.has(u)) await k.delete(u);
  const falta = [...quer].filter((u) => !tem.has(u)); let ok = true;
  await Promise.all([0, 1, 2, 3].map(async () => { for (let u; (u = falta.pop());) { try { const r = await fetch(u, { credentials: 'same-origin' }); if (r.ok) await k.put(u, new Response(await r.blob(), { headers: { 'Content-Type': 'image/jpeg' } })); } catch { ok = false; } } })); return ok;
}

/* ---------------- baixar: uma musica de cada vez, em pedacos */
let trabalhando = false, atual = null, controle = null, tela = null, ultimo = 0;
const vale = (a) => { const j = precisa().get(a.id); return !!j && j.leve === a.leve; };
function proximas() { const l = []; for (const [id, j] of precisa()) if (!falhas.has(id) && !pronto(nomeArq(id, j.leve)) && j.c.some((c) => !c.segura)) l.push({ id, leve: j.leve, f: j.f }); return l; }
async function acende() { try { if (!tela && trabalhando && !document.hidden && navigator.wakeLock) { tela = await navigator.wakeLock.request('screen'); tela.addEventListener('release', () => { tela = null; }); if (!trabalhando) tela.release(); } } catch { /* sem permissao: a tela apaga, e o download continua quando ela acender */ } }
export async function trabalhar() {
  if (trabalhando || !db || semRede || cheio || !S.user || !proximas().length) { if (!trabalhando && db && cols.size && !semRede) capas().catch(() => {}); return; }
  trabalhando = true; acende(); avisa(); let erros = 0; const comeco = new Set([...cols.keys()].filter((k) => !baixado(k)));
  try {
    await capas().catch(() => {});
    for (let l; (l = proximas()).length && !semRede && !cheio && S.user;) {
      try { await umaMusica(l[0], l[1]); erros = 0; }
      catch (e) {
        if (e.name === 'AbortError' && atual && !vale(atual)) continue; if (e instanceof DOMException && e.name !== 'AbortError') { cheio = true; avisa({ cheio: true }); break; }
        if (e.status === 401) break; if (e.status >= 400 && (e.status < 500 || ++erros > 3)) { falhas.add(l[0].id); erros = 0; avisa(); continue; }
        if (!e.status && ++erros > 5) { local.caiu(); break; } await espera(Math.min(15000, 1500 * erros));
      } finally { atual = null; }
      for (const k of comeco) if (!cols.has(k)) comeco.delete(k); else if (situacao(k).prontas + situacao(k).falhou === situacao(k).n) { comeco.delete(k); avisa({ acabou: k }); }
    }
  } finally { trabalhando = false; tela?.release().catch(() => {}); avisa(); }
}
const endereco = (id, leve) => `/api/som/${id}${leve ? '?leve=1' : ''}`;
async function umaMusica({ id, leve, f }, depois) {
  const nome = nomeArq(id, leve); let a = arqs.get(nome) || { arq: nome, id, leve, n: 0, feitos: 0, tam: 0, etag: '', tipo: '', pronta: false }; atual = a; controle = new AbortController(); const { signal } = controle;
  const zera = async () => { await tx(['arquivos', 'pedacos'], 'readwrite', (x, p) => { x.delete(nome); p.delete(doArquivo(nome)); }); a = { ...a, n: 0, feitos: 0, tam: 0, etag: '', tipo: '', vivo: 0 }; arqs.delete(nome); atual = a; };
  if (depois && (depois.leve || !NATIVO.includes(depois.f.codec))) fetch(endereco(depois.id, depois.leve), { headers: { Range: 'bytes=0-0' }, cache: 'no-store', signal }).catch(() => {});      // o servidor ja vai preparando a proxima
  for (let voltas = 0; !a.pronta;) {
    let vez = 0; const vigia = (ms) => { clearTimeout(vez); vez = setTimeout(() => controle.abort(new DOMException('parou', 'TimeoutError')), ms); };
    try {
      vigia(a.n || (!leve && NATIVO.includes(f.codec)) ? 30000 : 240000);      // convertida na hora, a primeira parte demora
      const r = await fetch(endereco(id, leve), { headers: { Range: `bytes=${a.feitos}-${a.feitos + PEDACO - 1}` }, credentials: 'same-origin', cache: 'no-store', signal });
      if (r.status === 416 && a.n && voltas++ < 3) { await zera(); continue; } if (r.status !== 206) throw new ErroApi('Não consegui baixar.', r.ok ? 500 : r.status);
      const total = +r.headers.get('Content-Range').split('/')[1], etag = r.headers.get('ETag') || ''; if (a.n && (etag !== a.etag || total !== a.tam)) { if (voltas++ > 3) throw new ErroApi('O arquivo está mudando.', 500); r.body.cancel(); await zera(); continue; }
      const partes = [], quanto = Math.min(PEDACO, total - a.feitos), rd = r.body.getReader(); let veio = 0; a.tam = total;
      for (;;) { vigia(45000); const { done, value } = await rd.read(); if (done) break; partes.push(value); veio += value.length; a.vivo = veio; if (performance.now() - ultimo > 220) { ultimo = performance.now(); arqs.set(nome, a); avisa({ andou: true }); } }
      if (veio !== quanto || !quanto) throw new ErroApi('Veio pela metade.', 0);
      const b = new Blob(partes), novo = { ...a, vivo: 0, etag, tipo: r.headers.get('Content-Type') || 'audio/flac', n: a.n + 1, feitos: a.feitos + quanto, pronta: a.feitos + quanto >= total };
      await tx(['arquivos', 'pedacos'], 'readwrite', (x, p) => { p.put(b, [nome, a.n]); x.put(novo); }); if (!vale(novo)) { arqs.set(nome, novo); await arrumar(); return; } a = novo; atual = a; arqs.set(nome, a);
    } catch (e) { a.vivo = 0; throw signal.aborted && signal.reason?.name === 'TimeoutError' ? new ErroApi('A conexão parou.', 0) : e; } finally { clearTimeout(vez); }
  }
  await arrumar(); await prepara([f.id]); avisa({ andou: true });
}

/* ---------------- tocar daqui: deixa pronto um endereco para cada arquivo (sem carregar a musica na memoria) */
async function prepara(ids) {
  const l = []; for (const i of ids) if (!urls.has(i) && tocavel(i)) { const nome = pronto(nomeArq(i, false)) ? nomeArq(i, false) : nomeArq(i, true); l.push(arqs.get(nome)); } if (!l.length) return;
  const rs = await tx(['pedacos'], 'readonly', (p) => l.map((a) => p.getAll(doArquivo(a.arq))));
  l.forEach((a, i) => { const ps = rs[i].result; if (ps.length !== a.n || urls.has(a.id)) return; const u = URL.createObjectURL(new Blob(ps, { type: a.tipo })); urls.set(a.id, { u, arq: a.arq }); if (a.leve) leves.add(u); });
}

/* ---------------- sem internet */
const SEM = 'Sem conexão com o Waveviwer.', albunsProntos = () => [...cols.values()].filter((c) => c.tipo === 'album' && baixado(c.chave)).sort((a, b) => b.quando - a.quando);
const comGosto = (tipo, x, em) => { const g = gostos[`${tipo}:${x.id}`]; return g && g.t > em ? { ...x, ...g.v } : x; };
const cartaoDe = (c) => { const { id, nome, artista, ano, duracao, faixas, nivel, capa, cores, chegou, busca, ordem, favorito, nota } = c.dados; return comGosto('album', { id, nome, artista, ano, duracao, faixas, nivel, capa, cores, chegou, busca, ordem, favorito, nota }, c.em); };
const plano = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function umAlbum(c) { const d = c.dados; return { ...comGosto('album', d, c.em), lista: d.lista.map((f) => ({ ...comGosto('faixa', f, c.em) })), escuta: lugares[c.chave] ? { ...lugares[c.chave] } : null }; }
function umaLista(c) { const d = c.dados, ok = new Set(albunsProntos().map((x) => x.id)); return { ...d, faixas: d.faixas.filter((f) => tocavel(f.id)).map((f) => ({ ...comGosto('faixa', f, c.em) })), onde: lugares[c.chave] || null, ...(d.albuns ? { albuns: d.albuns.filter((a) => ok.has(a.id)) } : {}), ...(d.artistas ? { artistas: [] } : {}) }; }
const rotaDe = (url) => { const [, rota, arg = ''] = url.match(/^\/api\/([a-z-]+)\/?([^?]*)/) || []; return [rota, arg]; };
const colecaoDe = (rota, arg) => (rota === 'albuns' && arg ? cols.get('album:' + arg) : rota === 'playlists' && arg && !arg.includes('/') ? cols.get('lista:' + arg) : FIXAS.includes(rota) && !arg ? cols.get('lista:' + rota) : null);
/* responde no lugar do servidor. undefined = isto nao esta aqui */
async function ler(url) {
  const [rota, arg] = rotaDe(url), c = colecaoDe(rota, arg);
  if (rota === 'state') return conta?.user && { setup_needed: false, user: conta.user };
  if (c) { if (c.tipo === 'album' && !baixado(c.chave)) return undefined; await prepara(faixasDe(c).map((f) => f.id)).catch(() => {}); return c.tipo === 'album' ? umAlbum(c) : umaLista(c); }
  if (rota === 'lobby') {
    const l = albunsProntos(), ouvindo = l.map((x) => ({ ...cartaoDe(x), escuta: { ...lugares[x.chave] } })).filter((a) => a.escuta?.no_lobby).sort((a, b) => b.escuta.mexeu - a.escuta.mexeu), resto = l.map(cartaoDe).filter((a) => !ouvindo.some((o) => o.id === a.id));
    return { ouvindo, novos: [], ouvidos: [], sugestao: ouvindo.length ? null : resto[0] || null, baixados: ouvindo.length ? resto : resto.slice(1), lendo: false, fora: true, aviso: l.length ? '' : 'Nenhum álbum inteiro baixado neste celular. As playlists baixadas estão na aba Playlists.' };
  }
  if (rota === 'albuns' && !arg) return { albuns: albunsProntos().map(cartaoDe).sort((a, b) => a.ordem.localeCompare(b.ordem) || a.ano - b.ano), artistas: [] };
  if (rota === 'playlists' && !arg) {
    const l = [...cols.values()].filter((x) => x.tipo === 'lista' && x.dados.faixas.some((f) => tocavel(f.id))).map((x) => { const d = x.dados, n = d.faixas.filter((f) => tocavel(f.id)).length; return FIXAS.includes(x.id) ? { id: x.id, nome: x.nome, n, capas: Object.values(d.discos).slice(0, 1) } : { id: d.id, nome: d.nome, foto: d.foto, cores: d.cores, publica: d.publica, minha: d.minha, dono: d.dono, n, capas: d.capas }; });
    return { fora: true, fixas: FIXAS.map((i) => l.find((x) => x.id === i)).filter(Boolean), minhas: l.filter((x) => x.minha), outras: l.filter((x) => x.minha === false) };
  }
  if (rota === 'busca') { const ps = plano(new URL(url, location).searchParams.get('q') || '').split(/\s+/).filter(Boolean); return { faixas: ps.length ? albunsProntos().flatMap((x) => x.dados.lista.filter((f) => { const t = plano(`${f.nome} ${f.artista || x.dados.artista} ${x.dados.nome}`); return ps.every((p) => t.includes(p)); }).map((f) => ({ id: f.id, nome: f.nome, artista: f.artista || x.dados.artista, duracao: f.duracao, album_id: x.id, album: x.dados.nome, capa: x.dados.capa, cores: x.dados.cores }))).slice(0, 50) : [] }; }
  return undefined;
}
/* as mesmas contas do servidor: onde a pessoa esta no album */
function conta1(lista, j, era) {
  const achou = lista.findIndex((f) => f.id === j.faixa), i = Math.max(0, achou), antes = lista.slice(0, i).reduce((s, f) => s + f.duracao, 0), total = lista.reduce((s, f) => s + f.duracao, 0), pos = achou < 0 ? 0 : Math.min(j.pos || 0, lista[i].duracao);
  return { faixa: lista[i].id, indice: i, faixa_nome: lista[i].nome, pos, longe: Math.min(total, Math.max(j.longe || 0, antes + pos)), ouvido: antes + pos, total, no_lobby: true, vezes: era?.vezes || 0, terminou: era?.terminou || 0, mexeu: agora() };
}
/* o que da para fazer sem internet: entra na fila (juntando o que se repete) e vale na hora neste celular */
const naFila = (metodo, url) => { const [r, a] = rotaDe(url); return (metodo === 'PUT' && ['escutas', 'onde', 'favoritos', 'notas'].includes(r)) || (metodo === 'DELETE' && r === 'escutas') || (metodo === 'PATCH' && r === 'me') || (metodo === 'POST' && r === 'tocadas') ? [r, a] : null; };
function porNaFila(metodo, [rota, arg], j = {}) {
  const t = Date.now(), poe = (x, igual) => { const i = igual ? fila.findIndex(igual) : -1; if (i >= 0) fila.splice(i, 1); fila.push({ ...x, t }); };
  if (rota === 'escutas') {
    const album = +arg, aberto = fila.findLast((x) => x.album === album && (x.tipo === 'escuta' || x.tipo === 'tirar')), junta = aberto?.tipo === 'escuta' && !aberto.terminou ? aberto : null;
    if (metodo === 'DELETE') { fila = fila.filter((x) => x !== junta); poe({ tipo: 'tirar', album }); } else { fila = fila.filter((x) => x !== junta); poe({ ...j, tipo: 'escuta', album, desde: junta?.desde || t, ...(j.recomeca || junta?.recomeca ? { recomeca: true } : {}), longe: junta && !j.recomeca ? Math.max(junta.longe, j.longe || 0) : j.longe }); }
  } else if (rota === 'me') { const era = fila.find((x) => x.tipo === 'prefs'); poe({ tipo: 'prefs', prefs: { ...era?.prefs, ...j } }, (x) => x === era); }
  else if (rota === 'onde') poe({ ...j, tipo: 'onde', chave: arg }, (x) => x.tipo === 'onde' && x.chave === arg);
  else if (rota === 'tocadas') { poe({ tipo: 'tocada', faixa: j.faixa }); if (fila.length > 4000) fila.splice(fila.findIndex((x) => x.tipo === 'tocada'), 1); }
  else { const tipo = rota === 'notas' ? 'nota' : 'favorito'; poe({ tipo, de: j.tipo, alvo: j.alvo, ...(tipo === 'nota' ? { nota: j.nota } : { sim: j.sim }) }, (x) => x.tipo === tipo && x.de === j.tipo && x.alvo === j.alvo); }
  guarda('fila', fila); return aplicar(metodo, rota, arg, j);
}
/* o mesmo que foi para o servidor (ou para a fila), nas copias deste celular */
function aplicar(metodo, rota, arg, j, veio) {
  if (rota === 'escutas') {
    const k = 'album:' + arg, c = cols.get(k), era = lugares[k]; if (!c && !veio) return { ok: true }; if (!c) return veio;
    if (metodo === 'DELETE') { if (era?.vezes) lugares[k] = { ...era, no_lobby: false }; else delete lugares[k]; }
    else if (veio) lugares[k] = veio; else { const l = c.dados.lista, novo = conta1(l, { ...j, longe: era?.no_lobby && !j.recomeca ? Math.max(era.longe, j.longe || 0) : j.longe }, era); lugares[k] = j.terminou ? { ...conta1(l, { faixa: l[0].id }, era), no_lobby: false, vezes: (era?.vezes || 0) + 1, terminou: agora() } : novo; }
    guarda('lugares', lugares); return lugares[k] || { ok: true };
  }
  if (rota === 'onde') { const k = 'lista:' + arg; if (cols.has(k)) { if (j.faixa) lugares[k] = { faixa: j.faixa, pos: j.pos || 0 }; else delete lugares[k]; guarda('lugares', lugares); } }
  if (rota === 'favoritos' || rota === 'notas') { const k = `${j.tipo}:${j.alvo}`, v = rota === 'notas' ? { nota: j.nota } : { favorito: j.sim }; gostos[k] = { t: Date.now(), v: { ...gostos[k]?.v, ...v } }; guarda('gostos', gostos); return v; }
  if (rota === 'me' && conta?.user) { conta.user = { ...conta.user, prefs: { ...conta.user.prefs, ...j } }; guarda('conta', conta); }
  return { ok: true };
}
const comPrefs = (u) => { const x = fila.find((q) => q.tipo === 'prefs'); if (x) u.prefs = { ...u.prefs, ...x.prefs }; };      // ajuste mudado sem internet, que o servidor ainda nao sabe
let entregando = null;
export function entregar() {
  return entregando ||= (async () => {
    try {
      while (fila.length && !semRede && S.user) {
        const lote = fila.slice(0, 150), t = Date.now(), ha = (x) => Math.max(0, (t - x) / 1000);
        const r = await api('POST', '/api/depois', { itens: lote.map(({ t: q, desde, ...x }) => ({ ...x, ha: ha(q), ...(desde ? { desde: ha(desde) } : {}) })) }, { direto: true, limite: 20000 });
        fila = fila.filter((x) => !lote.includes(x)); guarda('fila', fila);                     // o que chegou enquanto isso fica para a proxima volta
        for (const [i, e] of Object.entries(r.escutas || {})) if (cols.has('album:' + i) && !fila.some((x) => x.album === +i)) { if (e) lugares['album:' + i] = e; else delete lugares['album:' + i]; } guarda('lugares', lugares);
      }
      return !fila.length;
    } catch (e) { if (!e.status) local.caiu(); return false; } finally { entregando = null; }
  })();
}

/* fora do ar: de tempos em tempos, e sempre que o celular avisa que a rede voltou, tenta de novo */
let vez = 0;
function procurar(ms = 12000) { clearTimeout(vez); vez = setTimeout(async () => { if (semRede && !document.hidden) await tentar(); if (semRede) procurar(); }, ms); }
export async function tentar() { if (!semRede) return true; try { const r = await api('GET', '/api/state', undefined, { direto: true, limite: 6000 }); if (!r.user) { dispatchEvent(new Event('wv-saiu')); return false; } comPrefs(r.user); S.user && Object.assign(S.user, r.user); await local.voltou(); return true; } catch { return false; } }

const local = {
  emUso: () => false, entregar,
  get semRede() { return semRede; },
  url: (id) => urls.get(id)?.u,
  /* qualidade do que esta tocando de verdade: a versao mais leve nao se passa pela original */
  qual: (f, u) => (leves.has(u) ? { ...f, codec: 'AAC', bits: 0, kbps: 256, vbr: false, hz: f.hz % 44100 ? 48000 : 44100, nivel: 'perda' } : f),
  ruim(id) { const x = urls.get(id); if (x && !semRede) { velhas.add(x.u); urls.delete(id); } },      // o arquivo daqui nao tocou: usa o do servidor
  fila: (metodo, url) => fila.length > 0 && !!naFila(metodo, url),
  async fora(metodo, url, j) { const q = naFila(metodo, url); if (q) return porNaFila(metodo, q, j); return metodo === 'GET' ? ler(url) : undefined; },
  motivo(url) { const [r, a] = rotaDe(url); return !semRede ? '' : r === 'albuns' && a ? `${SEM} Este álbum não está baixado neste celular.` : (r === 'playlists' && a) || FIXAS.includes(r) ? `${SEM} Esta playlist não está baixada neste celular.` : `${SEM} Isto precisa do servidor.`; },
  caiu() { if (semRede) return; semRede = true; marca(); procurar(); },
  async voltou() { if (!semRede) return; semRede = false; clearTimeout(vez); await entregar(); if (semRede) return; marca(); dispatchEvent(new Event('wv-rede')); trabalhar(); },
  /* resposta do servidor: atualiza as copias daqui */
  async chegou(metodo, url, j, d) {
    const [rota, arg] = rotaDe(url), c = metodo === 'GET' && colecaoDe(rota, arg);
    if (rota === 'state' && d.user) { comPrefs(d.user); conta = { ...conta, user: d.user }; guarda('conta', conta); }
    if (metodo === 'GET' && rota === 'lobby') { for (const a of d.ouvindo) if (cols.has('album:' + a.id)) lugares['album:' + a.id] = { ...a.escuta }; if (d.ouvindo.length < 60) for (const k of Object.keys(lugares)) if (k.startsWith('album:') && lugares[k].no_lobby && !d.ouvindo.some((a) => 'album:' + a.id === k)) lugares[k] = { ...lugares[k], no_lobby: false }; guarda('lugares', lugares); }
    if (naFila(metodo, url)) aplicar(metodo, rota, arg, j || {}, metodo === 'PUT' && rota === 'escutas' ? d : null);
    if (!c) return; const antes = new Set(faixasDe(c).map((f) => f.id)), k = c.chave, e = c.tipo === 'album' ? d.escuta : d.onde; if (e) lugares[k] = { ...e }; else delete lugares[k]; guarda('lugares', lugares);
    c.dados = limpa(d); c.em = Date.now(); if (d.nome) c.nome = d.nome; const fs = faixasDe(c), novas = fs.filter((f) => !antes.has(f.id));
    if (novas.length && navigator.connection?.type === 'cellular') c.segura = true;             // musica nova na playlist: fora do Wi-Fi, espera a pessoa mandar
    await tx(['colecoes'], 'readwrite', (l) => l.put(c)).catch(() => {}); if (novas.length || fs.length !== antes.size) await arrumar(); await prepara(fs.map((f) => f.id)).catch(() => {}); if (novas.length || fs.length !== antes.size) { avisa(); trabalhar(); }
  },
};
if (celular() && seguro()) {
  addEventListener('online', () => { if (S.local) tentar(); }); addEventListener('offline', () => { if (S.local) local.caiu(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden || !S.local) return; if (semRede) tentar(); else { trabalhar(); if (trabalhando) acende(); } });
}
/* ao abrir com internet: entrega o que ficou guardado, continua downloads e ve se as playlists baixadas mudaram */
export async function depoisDeAbrir() {
  if (!S.local || semRede) return; trabalhar(); await espera(3000);
  for (const c of [...cols.values()]) if (c.tipo === 'lista' && !semRede) { try { await api('GET', FIXAS.includes(c.id) ? '/api/' + c.id : '/api/playlists/' + c.id); } catch (e) { if (e.status === 404) await apagar(c.chave); } }      // apagada, ou o dono deixou de compartilhar
}
