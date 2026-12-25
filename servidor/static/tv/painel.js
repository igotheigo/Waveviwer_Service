/* Painel que entra pela direita, por cima de tudo: opcoes de uma musica ou album, lista de faixas, nota. Esquerda ou Voltar fecha. */
import { aviso, el, esc, ic } from '../js/nucleo.js';
import { darNota, notaDe, numero } from '../js/gosto.js';
import { Fileira, Tela } from './foco.js';
import { tinge } from './telas.js';

export const pilha = [];
const caixa = () => document.getElementById('paineis');
export function abrirPainel(titulo, cores, monta, cls = '') {
  const t = new Tela('painel ' + cls); if (cores) tinge(t.el, cores); const cab = el(`<h2>${esc(titulo)}</h2>`), jan = el('<div class="janela"></div>'); jan.append(t.rolo); t.el.append(cab, jan); t.janelaEl = jan; monta(t); caixa().append(t.el); caixa().classList.add('aberto'); if (pilha.length) pilha[pilha.length - 1].foca(false); pilha.push(t); void t.el.offsetWidth; t.el.classList.add('on'); t.foca(true); return t;
}
export function fecharPainel(t = pilha[pilha.length - 1]) {
  if (!t) return; pilha.splice(pilha.indexOf(t), 1); t.el.classList.remove('on'); setTimeout(() => t.el.remove(), 260); if (!pilha.length) caixa().classList.remove('aberto'); else pilha[pilha.length - 1].foca(true); if (t.aoFechar) t.aoFechar();
}
/* opcoes: [texto, funcao] */
export const menu = (titulo, opcoes, cores) => abrirPainel(titulo, cores, (t) => {
  const fs = opcoes.map(([txt, fn]) => { const e = el(`<div class="opcao">${esc(txt)}</div>`); t.rolo.append(e); return new Fileira(e, [{ el: e, ok: () => { fecharPainel(t); fn(); } }]); }); t.poe(fs);
});
export function pedirNota(tipo, id, nome, cores, depois = () => {}) {
  abrirPainel(nome, cores, (t) => {
    let n = notaDe(tipo, id); const E = ic('estrela').repeat(5), e = el(`<div class="nota-tv"><p>${notaDe(tipo, id) ? 'Sua nota' : 'Que nota você dá?'}</p><div class="estrelas-tv"><span>${E}</span><span class="cheias">${E}</span></div><b></b><small>Esquerda e direita mudam. OK guarda.</small></div>`), mostra = () => { e.querySelector('.cheias').style.width = n * 20 + '%'; e.querySelector('b').textContent = n ? numero(n) : 'Sem nota'; }; mostra(); t.rolo.append(e);
    t.poe([new Fileira(e, [{ el: e, lados: (d) => { n = Math.max(0, Math.min(5, n + (d === 'dir' ? 0.5 : -0.5))); mostra(); return true; }, ok: () => { darNota(tipo, id, n); fecharPainel(t); depois(); aviso(n ? `Nota ${numero(n)} em "${nome}".` : `"${nome}" ficou sem nota.`); } }])]);
  }, 'baixo');
}
