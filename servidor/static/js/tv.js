/* A interface da TV mora em static/tv/, numa pagina a parte (/tv/). Quem manda a TV para la e o comeco do index.html, antes de carregar o resto.
   Aqui fica so a escolha "Modo TV" dos Ajustes e o que o app Android chama quando ele roda num celular. */
import { $, $$, S } from './nucleo.js';
import { alternar } from './tocador.js';
import { som } from './som.js';

export const escolhaTV = () => { try { return localStorage.getItem('wv-tv') || 'auto'; } catch { return 'auto'; } };
export function escolherTV(v) { try { localStorage.setItem('wv-tv', v); } catch { /* sem memoria */ } if (v === 'sim') location.replace('/tv/'); }

/* Voltar do aparelho: fecha o que estiver aberto; na tela inicial devolve false e o app sai */
function voltar() {
  const d = $$('dialog[open]').pop(); if (d) { d.dispatchEvent(new Event('cancel', { cancelable: true })); return true; }
  if (document.body.classList.contains('com-tocador')) { $('#tocador .fechar').click(); return true; }
  if (!S.user || S.rota === 'lobby') return false; if (S.passos > 0 && S.arg) history.back(); else location.hash = '#/'; return true;
}
export function montarPonte() {
  Object.assign(window, { __wvVoltar: voltar, __wvPausar: () => { if (som.querTocar) alternar(false); }, __wvTecla: (key) => dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true })) });
}
