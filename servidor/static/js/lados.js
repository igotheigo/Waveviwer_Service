/* Como um album se divide: em discos (o que a biblioteca diz) e em lados (cada disco cortado entre duas faixas, o mais perto do meio).
   Os lados seguem a ordem do vinil de verdade: disco 1 tem A e B, disco 2 tem C e D. */
const letra = (i) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));
export function discosDe(lista) {
  const l = []; let s = 0;
  lista.forEach((f, i) => { const u = l[l.length - 1]; if (!u || u.disco !== f.disco) l.push({ disco: f.disco, de: i, ate: i + 1, ini: s, dur: f.duracao }); else { u.ate = i + 1; u.dur += f.duracao; } s += f.duracao; });
  return l;
}
export function ladosDe(lista) {
  const l = [];
  for (const d of discosDe(lista)) {
    let corte = 0, melhor = Infinity, meio = 0, s = 0;
    for (let i = d.de; i < d.ate - 1; i++) { s += lista[i].duracao; const longe = Math.abs(s - d.dur / 2); if (longe < melhor) { melhor = longe; corte = i + 1; meio = s; } }
    const partes = corte ? [{ de: d.de, ate: corte, ini: d.ini, dur: meio }, { de: corte, ate: d.ate, ini: d.ini + meio, dur: d.dur - meio }] : [{ de: d.de, ate: d.ate, ini: d.ini, dur: d.dur }];
    for (const p of partes) l.push({ ...p, disco: d.disco, k: l.length, letra: letra(l.length) });
  }
  return l;
}
export const temLados = (p) => (p.lados || 'nao') !== 'nao';
/* titulos para a lista de faixas: { indice da primeira faixa: { nome, n, dur } }. Vazio quando o album e um disco so, sem lados. */
export function titulosDe(lista, lados) {
  const varios = discosDe(lista).length > 1, partes = lados ? ladosDe(lista) : discosDe(lista); if (partes.length < 2) return {};
  return Object.fromEntries(partes.map((p) => [p.de, { nome: !lados ? `Disco ${p.disco}` : varios ? `Disco ${p.disco}, lado ${p.letra}` : `Lado ${p.letra}`, n: p.ate - p.de, dur: p.dur }]));
}
