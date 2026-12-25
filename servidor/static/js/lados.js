/* Os discos de um album, como a biblioteca diz. O toca-discos so vira entre o disco 1 e o disco 2 de verdade:
   album de um disco so nunca vira, e disco nenhum e partido ao meio. marca = o que vai escrito no rotulo */
export function discosDe(lista) {
  const l = []; let s = 0;
  lista.forEach((f, i) => { const u = l[l.length - 1]; if (!u || u.disco !== f.disco) l.push({ disco: f.disco, de: i, ate: i + 1, ini: s, dur: f.duracao }); else { u.ate = i + 1; u.dur += f.duracao; } s += f.duracao; });
  return l.map((d, k) => ({ ...d, k, marca: String(d.disco), nome: `Disco ${d.disco}` }));
}
export const temLados = (p) => (p.lados || 'nao') !== 'nao';      // ajuste "Virar o disco"
/* titulos para a lista de faixas: { indice da primeira faixa: { nome, n, dur } }. Vazio quando o album e um disco so. */
export function titulosDe(lista) {
  const partes = discosDe(lista); if (partes.length < 2) return {};
  return Object.fromEntries(partes.map((p) => [p.de, { nome: p.nome, n: p.ate - p.de, dur: p.dur }]));
}
