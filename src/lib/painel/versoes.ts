/** As versões do quiz que o painel separa (puro: serve ao servidor e ao navegador). */
export type VersaoDoQuiz = 'q2027' | 'a' | 'b' | 'antes';

export const ORDEM_DAS_VERSOES: VersaoDoQuiz[] = ['q2027', 'a', 'b', 'antes'];

export const VERSOES_DO_QUIZ: Record<VersaoDoQuiz, { rotulo: string; curto: string }> = {
  q2027: { rotulo: 'Quiz novo SPIN (desde 08/12)', curto: 'quiz novo' },
  a: { rotulo: 'Versão A: capa com pergunta (05/12 a 08/12)', curto: 'versão A' },
  b: { rotulo: 'Versão B: capa com botão (05/12 a 08/12)', curto: 'versão B' },
  antes: { rotulo: 'Versão até 05/12', curto: 'até 05/12' },
};

export const versaoValida = (v: string | null | undefined): VersaoDoQuiz | null =>
  v && (ORDEM_DAS_VERSOES as string[]).includes(v) ? (v as VersaoDoQuiz) : null;
