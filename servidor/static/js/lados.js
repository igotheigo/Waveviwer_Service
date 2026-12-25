/* Como um album se divide, e quando o disco vira.
   Album com disco 1 e disco 2 de verdade: vira so entre um disco e outro, como a biblioteca diz (cada disco inteiro fica de um lado).
   Album de um disco so: lado A e lado B, com o corte entre duas faixas, o mais perto do meio. */
export function discosDe(lista) {
  const l = []; let s = 0;
  lista.forEach((f, i) => { const u = l[l.length - 1]; if (!u || u.disco !== f.disco) l.push({ disco: f.disco, de: i, ate: i + 1, ini: s, dur: f.duracao }); else { u.ate = i + 1; u.dur += f.duracao; } s += f.duracao; });
  return l.map((d, k) => ({ ...d, k, marca: String(d.disco), nome: `Disco ${d.disco}` }));
}
/* as partes entre as quais o disco vira. marca = o que vai escrito no rotulo */
export function ladosDe(lista) {
  const discos = discosDe(lista); if (discos.length > 1) return discos;
  const total = lista.reduce((s, f) => s + f.duracao, 0); let corte = 0, melhor = Infinity, meio = 0, s = 0;
  for (let i = 0; i < lista.length - 1; i++) { s += lista[i].duracao; const longe = Math.abs(s - total / 2); if (longe < melhor) { melhor = longe; corte = i + 1; meio = s; } }
  if (!corte) return discos;
  return [{ k: 0, marca: 'A', nome: 'Lado A', de: 0, ate: corte, ini: 0, dur: meio }, { k: 1, marca: 'B', nome: 'Lado B', de: corte, ate: lista.length, ini: meio, dur: total - meio }];
}
export const temLados = (p) => (p.lados || 'nao') !== 'nao';
/* titulos para a lista de faixas: { indice da primeira faixa: { nome, n, dur } }. Vazio quando o album e um disco so, sem lados. */
export function titulosDe(lista, lados) {
  const partes = lados ? ladosDe(lista) : discosDe(lista); if (partes.length < 2) return {};
  return Object.fromEntries(partes.map((p) => [p.de, { nome: p.nome, n: p.ate - p.de, dur: p.dur }]));
}
