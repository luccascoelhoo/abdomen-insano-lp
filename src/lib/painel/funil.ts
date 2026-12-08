import { telasQuiz, telasQuizInicioAntigo } from '@/content/quiz';
import { telasQuiz2027 } from '@/content/quiz-2027';
import type { Tela } from '@/components/quiz/tipos';

/**
 * Onde o funil do quiz perde gente: a retenção tela a tela.
 *
 * Porte da leitura do painel de captação da casa: conta sessões distintas por
 * tela e deixa a curva cair sozinha. A maior queda entre duas telas seguidas é
 * a pergunta que espanta. É diferente de "onde a pessoa parou", e melhor para
 * decidir o que mudar: parada acumula no fim por construção, a queda relativa
 * aponta a tela específica.
 */

/** Uma linha de `quiz_painel_telas`. */
export type LinhaTela = { tela: string; menor_indice: number; sessoes: number; mediana_s: number | null };

export type TelaDoFunil = {
  indice: number;
  id: string;
  rotulo: string;
  chegaram: number;
  /** % de quem viu a tela comum anterior. `null` na primeira e nas condicionais. */
  daAnterior: number | null;
  perderam: number;
  condicional: boolean;
  medianaS: number | null;
};

/**
 * O id que o quiz grava para uma tela (o mesmo de `components/quiz/Quiz.tsx`).
 * Tela de aviso (`info`) não tem chave: leva a posição dela no roteiro NOVO
 * (`telasQuiz`), e não na lista da variante. Assim o mesmo aviso tem o mesmo id
 * nas duas variantes do teste A/B, cujo começo tem tamanhos diferentes.
 */
export function idDaTelaDe(t: Tela, iNaLista: number): string {
  if ('chave' in t && t.chave) return String(t.chave);
  if (t.k !== 'info') return t.k;
  const i = telasQuiz.indexOf(t);
  return `info-${i >= 0 ? i : iNaLista}`;
}

/** O id da tela `i` do roteiro novo. */
export function idDaTela(i: number): string {
  return idDaTelaDe(telasQuiz[i], i);
}

const semMarcacao = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/** Nome curto e legível da tela, para quem não conhece o código. */
export function rotuloDaTela(id: string): string {
  let t: Tela | undefined = telasQuiz[ORDEM.indexOf(id)];
  if (!t) t = telasQuizInicioAntigo[ORDEM_INICIO_ANTIGO.indexOf(id)];
  if (!t) return id;
  const fixos: Record<string, string> = {
    capa: 'Resultado da capa de gordura',
    carregando: 'Montando o plano',
    email: 'Pede o e-mail',
    diagnostico: 'Diagnóstico',
    projecao: 'Os seus números',
    plano: 'O plano',
    desconto: 'Desconto liberado',
    oferta: 'Oferta',
  };
  if (fixos[t.k]) return fixos[t.k];
  // Título que depende das respostas: o texto padrão (sem respostas), para a
  // tela ter um nome estável e casar com o roteiro anterior na comparação.
  const titulo = 'titulo' in t ? (typeof t.titulo === 'function' ? t.titulo({}) : t.titulo) : undefined;
  const texto = ('pergunta' in t && typeof t.pergunta === 'string' && t.pergunta) || (typeof titulo === 'string' && titulo) || id;
  const curto = semMarcacao(texto);
  return t.k === 'info' ? `Aviso: ${curto}` : curto;
}

/** A ordem atual do quiz, por id de tela (começo novo do teste A/B). */
export const ORDEM: string[] = telasQuiz.map((_, i) => idDaTela(i));

/** A ordem do quiz com o começo antigo (capa com botão) do teste A/B. */
export const ORDEM_INICIO_ANTIGO: string[] = telasQuizInicioAntigo.map((t, i) => idDaTelaDe(t, i));

/* ------------------------------------------- quiz novo (SPIN, 08/12/2026) */

/**
 * O id que o quiz novo grava para cada tela (o mesmo de `components/quiz/Quiz.tsx`):
 * a chave da pergunta; nos vídeos, o id deles; nos avisos, `info-` + a posição no
 * roteiro; no resto, o tipo da tela.
 */
export function idDaTela2027(t: Tela, i: number): string {
  if ('chave' in t && t.chave) return String(t.chave);
  if (t.k === 'video') return t.id;
  if (t.k === 'info') return `info-${i}`;
  return t.k;
}

/** A ordem do quiz novo, por id de tela. */
export const ORDEM_2027: string[] = telasQuiz2027.map((t, i) => idDaTela2027(t, i));

/** Telas do quiz novo que só aparecem conforme a resposta. */
export const CONDICIONAIS_2027 = new Set(ORDEM_2027.filter((_, i) => !!telasQuiz2027[i].quando));

const ROTULOS_FIXOS_2027: Record<string, string> = {
  inicio: 'Capa',
  carregando: 'Calculando o diagnóstico',
  email: 'Pede o e-mail',
  caso: 'Diagnóstico',
  'video-mecanismo': 'Mini VSL 1: por que o abdômen não aparece',
  'video-oferta': 'Mini VSL 2: a oferta (botão do checkout)',
};

/** Nome legível de uma tela do quiz novo. */
export function rotuloDaTela2027(id: string): string {
  if (ROTULOS_FIXOS_2027[id]) return ROTULOS_FIXOS_2027[id];
  const t = telasQuiz2027[ORDEM_2027.indexOf(id)];
  if (!t) return id;
  const titulo = 'titulo' in t ? (typeof t.titulo === 'function' ? t.titulo({}) : t.titulo) : undefined;
  const curto = semMarcacao(typeof titulo === 'string' && titulo ? titulo : id);
  return t.k === 'info' ? `Aviso: ${curto}` : curto;
}

/**
 * Nomes das telas do roteiro anterior (até 05/12/2026), que não existem mais
 * no código: sem isto a curva de "antes" mostraria "info-12" no lugar do texto.
 */
const ROTULOS_DO_ROTEIRO_ANTERIOR: Record<string, string> = {
  'info-2': 'Aviso: homens já entraram no Desafio Abdômen Insano',
  objetivo: 'Qual abdômen você quer?',
  tipoBarriga: 'Como é a sua barriga hoje?',
  'info-12': 'Aviso: Por que a barriga é a última a sair',
  'info-16': 'Aviso: O que importa é a constância',
  'info-26': 'Aviso: Sem dieta de sofrimento',
  'info-28': 'Aviso: Dessa vez vai ser diferente',
  'info-29': 'Aviso: Quem vai conduzir os seus 42 dias',
  'info-38': 'Aviso: É normal ter dúvida',
  projecao: 'Os seus números',
  plano: 'O plano',
};
export const rotuloDoRoteiroAnterior = (id: string): string => ROTULOS_DO_ROTEIRO_ANTERIOR[id] ?? rotuloDaTela(id);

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

/** Telas que só aparecem conforme a resposta: menos gente nelas não é abandono. */
export const CONDICIONAIS = new Set(ORDEM.filter((_, i) => 'quando' in telasQuiz[i] && telasQuiz[i].quando));

const pct = (parte: number, base: number) => (base > 0 ? Math.round((1000 * parte) / base) / 10 : 0);

export function retencaoPorTela(
  linhas: LinhaTela[],
  condicionais: Set<string> = CONDICIONAIS,
  ordemAtual: string[] = ORDEM,
): TelaDoFunil[] {
  const posicao = new Map(ordemAtual.map((id, i) => [id, i]));

  // Tela que saiu do quiz fica fora da curva: no meio da sequência atual ela
  // só distorceria a comparação com a anterior.
  const ordenadas = linhas
    .filter((l) => posicao.size === 0 || posicao.has(l.tela))
    .map((l) => ({ ...l, pos: posicao.get(l.tela) ?? l.menor_indice }))
    .sort((a, b) => a.pos - b.pos);

  // A comparação anda pelo caminho comum, pulando as condicionais. Comparando
  // com a imediatamente anterior, a tela depois de uma condicional volta ao
  // volume cheio e marca "246% da anterior", número que não quer dizer nada.
  let anteriorComum: number | null = null;
  return ordenadas.map((l) => {
    const condicional = condicionais.has(l.tela);
    const chegaram = Number(l.sessoes);
    const daAnterior = condicional || anteriorComum === null ? null : pct(chegaram, anteriorComum);
    // Nunca negativo: alguém pode voltar e passar de novo por uma tela.
    const perderam = condicional || anteriorComum === null ? 0 : Math.max(0, anteriorComum - chegaram);
    if (!condicional) anteriorComum = chegaram;
    return {
      indice: l.pos,
      id: l.tela,
      rotulo: rotuloDaTela(l.tela),
      chegaram,
      daAnterior,
      perderam,
      condicional,
      medianaS: l.mediana_s === null ? null : Number(l.mediana_s),
    };
  });
}

/**
 * O 100% da curva começa no pico do caminho comum, não na primeira tela.
 * Telas antes do pico com contagem menor não são retenção: são rastro que
 * ainda não existia quando a medição entrou (ou foi renomeado).
 */
export function trechoMedido(telas: TelaDoFunil[]): { curva: TelaDoFunil[]; base: number; omitidas: TelaDoFunil[] } {
  const comuns = telas.filter((t) => !t.condicional);
  if (comuns.length === 0) return { curva: [], base: 0, omitidas: [] };
  const base = Math.max(...comuns.map((t) => t.chegaram));
  const pico = comuns.findIndex((t) => t.chegaram === base);
  return {
    curva: comuns.slice(pico).map((t, i) => (i === 0 ? { ...t, daAnterior: null, perderam: 0 } : t)),
    base,
    omitidas: comuns.slice(0, pico),
  };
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

/** Os degraus da jornada, na ordem. Uma linha de `quiz_painel_degraus`. */
export type Degraus = {
  abriram: number;
  viram_email: number;
  leads: number;
  viram_oferta: number;
  clicaram: number;
  compraram: number;
};

export const DEGRAUS: { chave: keyof Degraus; rotulo: string }[] = [
  { chave: 'abriram', rotulo: 'Abriram o quiz' },
  { chave: 'viram_email', rotulo: 'Chegaram ao e-mail' },
  { chave: 'leads', rotulo: 'Deixaram o e-mail' },
  { chave: 'viram_oferta', rotulo: 'Viram a oferta' },
  { chave: 'clicaram', rotulo: 'Clicaram em comprar' },
  { chave: 'compraram', rotulo: 'Compraram' },
];
