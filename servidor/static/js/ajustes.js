/* Entrar, ajustes da conta, contas e biblioteca (os dois ultimos so para o ADM). */
import { $, $$, NIVEL, S, api, aplicarPrefs, aviso, confirma, el, esc, folha, guardarPrefs, ic, pinta, plural, prefs, tamanho } from './nucleo.js';
import { som } from './som.js';
import { Vitrola } from './vitrola.js';
import { escolhaTV, escolherTV } from './tv.js';
import { linhaBaixados, podeSair } from './baixar.js';
import { apagarTudo, entregar, pendentes } from './baixados.js';

const campo = (nome, id, extra = '') => `<label class="campo"><span>${nome}</span><input id="${id}" name="${id}" autocapitalize="none" spellcheck="false" required ${extra}></label>`;
async function enviarForm(f, fn) {             // erro aparece junto do formulario, e o botao trava enquanto envia
  const b = $('button:not([type=button])', f), e = $('.erro', f); e.textContent = ''; b.disabled = true;
  try { await fn(); } catch (x) { e.textContent = x.message; } finally { b.disabled = false; }
}
const COR = { fundo: '#17324d', texto: '#f3f6fb', texto2: '#b4c3d4', forte: '#ff8e5e', no_forte: '#2a0f04', corpo: '#23486b', corpo2: '#10263c', na_corpo: '#f3f6fb', claro: false };

export function telaEntrar(raiz, primeira, pronto) {
  pinta(raiz, COR);
  raiz.innerHTML = `<div class="porta"><div class="porta-disco" inert aria-hidden="true"><div class="vit"></div></div><form class="pilha"><h1>Waveviwer</h1><p>${primeira ? 'Primeiro acesso: crie a conta de administrador. As outras contas você cria depois, nos ajustes.' : 'Entre para continuar seus álbuns.'}</p>
    ${campo('Usuário', 'username', 'autocomplete="username" maxlength="32"')}${campo('Senha', 'password', `type="password" autocomplete="${primeira ? 'new-password' : 'current-password'}" ${primeira ? 'minlength="6"' : ''}`)}
    ${primeira ? campo('Repita a senha', 'de-novo', 'type="password" autocomplete="new-password"') : ''}<p class="erro" role="alert"></p><button class="bt forte">${primeira ? 'Criar conta' : 'Entrar'}</button></form></div>`;
  const v = new Vitrola($('.vit', raiz), { disco: 'preto' }), i = new Image();
  i.onload = () => v.direto({ imagem: i, marcas: [0.2, 0.36, 0.55, 0.78], f: 0.3, tocando: true });
  i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#ff8e5e"/><path d="M0 150q37-60 75 0t75 0 75 0 75 0V300H0z" fill="#f3f6fb"/></svg>');
  const f = $('form', raiz);
  f.onsubmit = (e) => { e.preventDefault(); enviarForm(f, async () => {
    if (primeira && f.password.value !== f['de-novo'].value) throw new Error('As duas senhas estão diferentes.');
    S.user = (await api('POST', primeira ? '/api/setup' : '/api/login', { username: f.username.value, password: f.password.value })).user; v.destruir(); aplicarPrefs(); pronto();
  }); };
}

export function telaAjustes(raiz) {
  const u = S.user, p = prefs();
  const chave = (k, nome, on, dica = '') => `<label class="chave"><span>${nome}${dica ? `<small>${dica}</small>` : ''}</span><input type="checkbox" role="switch" data-k="${k}" ${on ? 'checked' : ''}></label>`;
  const seg = (k, nome, ops, atual, dica = '') => `<div class="escolha"><span id="r-${k}"${dica ? ' class="com-dica"' : ''}>${nome}${dica ? `<small>${dica}</small>` : ''}</span><div class="seg" role="radiogroup" aria-labelledby="r-${k}" data-s="${k}">${ops.map(([v, t]) => `<button type="button" role="radio" data-v="${v}" aria-checked="${v === atual}">${t}</button>`).join('')}</div></div>`;
  raiz.innerHTML = `<div class="miolo estreito"><header class="cabeca"><h1>Ajustes</h1></header>
    <h2>Toca-discos</h2><section class="grupo">${seg('visao', 'Visão', [['deitada', '45 graus'], ['topo', 'De cima']], p.visao || 'deitada')}${seg('disco', 'Disco', [['capa', 'Capa inteira'], ['preto', 'Vinil preto']], p.disco || 'capa')}${seg('giro', 'Giro', [['calmo', 'Calmo'], ['real', '33 rpm']], p.giro || 'calmo')}${seg('braco', 'Braço', [['curvo', 'Curvo'], ['reto', 'Reto']], p.braco || 'curvo')}${seg('lados', 'Virar o disco', [['nao', 'Não'], ['sozinho', 'Sozinho'], ['eu', 'Eu viro']], p.lados || 'nao', 'Só nos álbuns que têm disco 1 e disco 2: no fim de um, o disco vira para o outro. Com "Eu viro", o toca-discos espera você; fechado, vira sozinho.')}${chave('som_agulha', 'Som da agulha', p.som_agulha !== false)}</section>
    <h2>Aparência</h2><section class="grupo">${seg('tema', 'Tema', [['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']], p.tema || 'auto')}${chave('reduz_movimento', 'Reduzir movimento', p.reduz_movimento, 'O disco aparece no prato, sem a animação')}${chave('reduz_transparencia', 'Reduzir transparência', p.reduz_transparencia)}</section>
    <h2>Neste aparelho</h2><section class="grupo aparelho">${seg('tv', 'Modo TV', [['auto', 'Automático'], ['sim', 'Ligado'], ['nao', 'Desligado']], escolhaTV(), 'Outra tela, feita para o controle remoto: setas, OK e Voltar. No automático, abre sozinha na TV.')}${window.WaveApp ? `<button type="button" class="linha servidor"><span>Trocar o endereço do servidor<small>${esc(window.WaveApp.endereco())}</small></span>${ic('dir')}</button>` : ''}</section>
    ${u.is_admin ? `<h2>Biblioteca</h2><section class="grupo bib"><p class="dica">Carregando</p></section>` : ''}
    <h2>${esc(u.username)}</h2><section class="grupo">${u.is_admin ? `<a class="linha" href="#/contas"><span>Contas de quem usa</span>${ic('dir')}</a>` : ''}<button type="button" class="linha senha"><span>Trocar minha senha</span>${ic('dir')}</button><button type="button" class="linha perigo sair"><span>Sair</span></button></section></div>`;
  $$('.seg', raiz).forEach((s) => { s.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', s).forEach((q) => q.setAttribute('aria-checked', q === b)); if (s.dataset.s === 'tv') { escolherTV(b.dataset.v); return; } guardarPrefs({ [s.dataset.s]: b.dataset.v }); dispatchEvent(new Event('wv-prefs-vitrola')); }; });
  $$('[data-k]', raiz).forEach((i) => { i.onchange = () => guardarPrefs({ [i.dataset.k]: i.checked }); });
  if (u.is_admin) biblioteca($('.bib', raiz));
  $('.aparelho', raiz).prepend(linhaBaixados());
  const sv = $('.servidor', raiz); if (sv) sv.onclick = () => window.WaveApp.trocar();
  $('.senha', raiz).onclick = () => {
    const f = el(`<form class="pilha"><input hidden autocomplete="username" value="${esc(u.username)}">${campo('Senha atual', 'old', 'type="password" autocomplete="current-password"')}${campo('Senha nova', 'new', 'type="password" autocomplete="new-password" minlength="6"')}<p class="erro" role="alert"></p><button class="bt forte">Trocar senha</button></form>`), x = folha({ titulo: 'Trocar minha senha', corpo: f });
    f.onsubmit = (e) => { e.preventDefault(); enviarForm(f, async () => { await api('POST', '/api/me/password', { old: f.old.value, new: f.new.value }); x.fechar(); aviso('Senha trocada. Os outros aparelhos vão pedir a senha nova.'); }); };
  };
  $('.sair', raiz).onclick = async () => { if (!await podeSair()) return; som.parar(); if (pendentes()) await entregar(); await apagarTudo(); try { await api('POST', '/api/logout'); } catch { /* sai mesmo assim */ } location.hash = '#/'; location.reload(); };
}
async function biblioteca(cx) {
  let b; try { b = await api('GET', '/api/admin/biblioteca'); } catch (e) { cx.innerHTML = `<p class="dica">${esc(e.message)}</p>`; return; } if (!cx.isConnected) return;
  const l = b.leitura, h = Math.round(b.duracao / 3600), fase = { procurando: 'Procurando arquivos', lendo: `Lendo ${l.feitas.toLocaleString('pt-BR')} de ${l.total.toLocaleString('pt-BR')}`, capas: `Preparando capas, ${l.feitas.toLocaleString('pt-BR')} de ${l.total.toLocaleString('pt-BR')}` }[l.fase] || 'Lendo';
  cx.innerHTML = `<div class="numeros"><div><b>${b.albuns.toLocaleString('pt-BR')}</b><span>álbuns</span></div><div><b>${b.faixas.toLocaleString('pt-BR')}</b><span>músicas</span></div><div><b>${h.toLocaleString('pt-BR')}</b><span>horas</span></div><div><b>${tamanho(b.tamanho)}</b><span>no disco</span></div></div>
    <p class="dica">${['hires', '24bits', 'cd', 'perda'].filter((k) => b.niveis[k]).map((k) => `${NIVEL[k]}: ${b.niveis[k].toLocaleString('pt-BR')}`).join(' · ')}</p>${l.erro ? `<p class="erro">${esc(l.erro)}</p>` : ''}
    ${l.problemas.length ? `<button type="button" class="linha prob"><span>${plural(l.problemas.length, 'arquivo com problema', 'arquivos com problema')}</span>${ic('dir')}</button>` : ''}
    <button type="button" class="linha ler" ${l.rodando ? 'disabled' : ''}><span>${l.rodando ? fase : 'Procurar músicas novas agora'}</span>${l.rodando ? '' : ic('gira')}</button><p class="dica">A pasta também é conferida sozinha a cada 15 minutos.</p>`;
  $('.ler', cx).onclick = async () => { try { await api('POST', '/api/admin/varrer', {}); } catch (e) { aviso(e.message); } biblioteca(cx); };
  if (l.problemas.length) $('.prob', cx).onclick = () => folha({ titulo: 'Arquivos com problema', corpo: el(`<ul class="problemas">${l.problemas.map((p) => `<li><b>${esc(p.arquivo)}</b><small>${esc(p.motivo)}</small></li>`).join('')}</ul>`) });
  if (l.rodando) setTimeout(() => { if (cx.isConnected && !cx.closest('[hidden]')) biblioteca(cx); }, 1500);
}

const visto = (t) => { if (!t) return 'Nunca entrou'; const d = Math.floor((Date.now() / 1000 - t) / 86400); return d < 1 ? 'Usou hoje' : d === 1 ? 'Usou ontem' : `Usou há ${d} dias`; };
const senhaBoa = () => [...crypto.getRandomValues(new Uint8Array(10))].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const copiar = (t) => { if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => {}); };
const campoSenha = (n) => `<label class="campo"><span>${n}</span><span class="junto"><input name="password" autocomplete="off" autocapitalize="none" spellcheck="false" required minlength="6"><button type="button" class="bt leve sorteia">Sortear</button></span></label>`;

export async function telaContas(raiz) {
  raiz.innerHTML = `<div class="miolo estreito"><header class="cabeca"><a class="redondo leve" href="#/ajustes" aria-label="Voltar para os ajustes">${ic('volta')}</a><h1>Contas</h1><button type="button" class="redondo leve nova" aria-label="Criar conta">${ic('mais')}</button></header><section class="grupo lista"></section><p class="dica">Cada pessoa tem os próprios álbuns em andamento. Você cuida das contas, mas não vê o que os outros ouvem.</p></div>`;
  const lista = $('.lista', raiz);
  async function ver() {
    let r; try { r = await api('GET', '/api/admin/users'); } catch (e) { lista.innerHTML = `<p class="dica">${esc(e.message)}</p>`; return; }
    lista.replaceChildren(...r.users.map((u) => { const l = el(`<button type="button" class="linha pessoa ${u.active ? '' : 'parada'}"><i class="letra">${esc(u.username[0].toUpperCase())}</i><span><b>${esc(u.username)}</b><small>${[u.is_admin ? 'Administrador' : '', u.active ? visto(u.last_seen) : 'Desativada'].filter(Boolean).join(' · ')}</small></span>${ic('dir')}</button>`); l.onclick = () => editar(u); return l; }));
  }
  $('.nova', raiz).onclick = () => {
    const f = el(`<form class="pilha">${campo('Usuário', 'username', 'autocomplete="off" maxlength="32"')}${campoSenha('Senha')}<label class="chave"><span>Administrador<small>Também cria e apaga contas</small></span><input type="checkbox" role="switch" name="adm"></label><p class="erro" role="alert"></p><button class="bt forte">Criar conta</button></form>`), x = folha({ titulo: 'Nova conta', corpo: f });
    $('.sorteia', f).onclick = () => { f.password.value = senhaBoa(); };
    f.onsubmit = (e) => { e.preventDefault(); enviarForm(f, async () => { const s = f.password.value, u = await api('POST', '/api/admin/users', { username: f.username.value, password: s, is_admin: f.adm.checked }); x.fechar(); ver(); aviso(`Conta ${u.username} criada. Senha: ${s}`, 'Copiar', () => copiar(`${location.origin}\nUsuário: ${u.username}\nSenha: ${s}`), 20000); }); };
  };
  function editar(u) {
    const eu = u.id === S.user.id; if (eu) { aviso('Esta é a sua conta. A senha você troca nos ajustes.'); return; }
    const f = el(`<div class="pilha"><form class="pilha sen">${campoSenha('Senha nova')}<p class="erro" role="alert"></p><button class="bt">Trocar senha</button></form>
      <label class="chave"><span>Conta ativa<small>Desativada não entra, mas nada é apagado</small></span><input type="checkbox" role="switch" name="ativa" ${u.active ? 'checked' : ''}></label>
      <label class="chave"><span>Administrador<small>Também cria e apaga contas</small></span><input type="checkbox" role="switch" name="adm" ${u.is_admin ? 'checked' : ''}></label><button type="button" class="bt perigo apagar">Apagar conta</button></div>`);
    const x = folha({ titulo: u.username, corpo: f }), sen = $('.sen', f), muda = (d) => api('PATCH', '/api/admin/users/' + u.id, d).then((r) => { ver(); return r; });
    $('.sorteia', f).onclick = () => { sen.password.value = senhaBoa(); };
    sen.onsubmit = (e) => { e.preventDefault(); enviarForm(sen, async () => { const s = sen.password.value; await muda({ password: s }); x.fechar(); aviso(`Senha nova de ${u.username}: ${s}`, 'Copiar', () => copiar(s), 20000); }); };
    for (const [n, k] of [['ativa', 'active'], ['adm', 'is_admin']]) $(`[name=${n}]`, f).onchange = async (e) => { try { await muda({ [k]: e.target.checked }); } catch (q) { e.target.checked = !e.target.checked; aviso(q.message); } };
    $('.apagar', f).onclick = async () => { await x.fechar(); if (!await confirma({ titulo: `Apagar ${u.username}?`, texto: 'Somem a conta e os álbuns em andamento dela. As músicas ficam. Não tem como desfazer.', acao: 'Apagar conta', digitar: u.username })) return; try { await api('DELETE', '/api/admin/users/' + u.id, { confirm: u.username }); aviso(`Conta ${u.username} apagada.`); ver(); } catch (e) { aviso(e.message); } };
  }
  await ver();
}
