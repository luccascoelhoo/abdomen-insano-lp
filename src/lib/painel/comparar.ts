import type { TelaDoFunil } from './funil';

/*
 * Contas puras da curva tela a tela, sem o conteúdo do quiz: o seletor de
 * versões do painel roda no navegador e usa estas mesmas funções.
 */

/**
 * Comparação com o roteiro anterior, tela a tela: quanto do total que abriu o
 * quiz chegou a cada tela antes e agora, em pontos percentuais. Casa a tela pelo
 * id e, se o id mudou (aviso que trocou de posição), pelo nome.
 */
export function comparacaoComAnterior(
  agora: TelaDoFunil[],
  baseAgora: number,
  antes: TelaDoFunil[],
  baseAntes: number,
): Map<string, number | null> {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const porId = new Map(antes.map((t) => [t.id, t.chegaram]));
  const porNome = new Map(antes.map((t) => [norm(t.rotulo), t.chegaram]));
  const out = new Map<string, number | null>();
  for (const t of agora) {
    const velho = porId.get(t.id) ?? porNome.get(norm(t.rotulo));
    out.set(
      t.id,
      velho === undefined || !baseAntes || !baseAgora ? null : Math.round(((t.chegaram / baseAgora - velho / baseAntes) * 1000)) / 10,
    );
  }
  return out;
}

/**
 * A passagem de uma tela para a seguinte onde mais gente sai. Exige um mínimo
 * de gente na origem: com três sessões, uma desistência vira "queda de 33%" e
 * mandaria reescrever uma pergunta por causa de uma pessoa. Sem perda, não há
 * maior queda (e o painel não inventa uma).
 */
export function maiorQueda(telas: TelaDoFunil[], minimoNaOrigem = 10): TelaDoFunil | null {
  const comuns = telas.filter((t) => !t.condicional);
  let pior: TelaDoFunil | null = null;
  for (let i = 1; i < comuns.length; i++) {
    const tela = comuns[i];
    if (comuns[i - 1].chegaram < minimoNaOrigem) continue;
    if (tela.daAnterior === null || tela.daAnterior >= 100 || tela.perderam === 0) continue;
    if (!pior || tela.daAnterior < (pior.daAnterior ?? 100)) pior = tela;
  }
  return pior;
}

