import { telasQuiz } from '@/content/quiz';
import { telasQuiz2027 } from '@/content/quiz-2027';
import type { Tela } from '@/components/quiz/tipos';

/**
 * As respostas do quiz como a pessoa deu, a partir da linha gravada.
 *
 * O envio separa as respostas em dois lugares (`components/quiz/calculos.ts`):
 * o que vira campo do app vai em `app`, com outro nome, e o resto em `extras`.
 * O painel junta de volta pela chave do quiz, que é a mesma das telas: assim
 * o rótulo de cada opção sai de `content/quiz.ts`, e mudar o texto de uma
 * opção lá muda aqui sem ninguém lembrar.
 */
const DO_APP: [string, string][] = [
  ['experiencia', 'training_experience'],
  ['frequencia', 'training_frequency'],
  ['local', 'workout_place'],
  ['tempoTreino', 'session_time'],
  ['cardio', 'cardio_preference'],
  ['rotina', 'daily_routine'],
  ['refeicoes', 'meals_count'],
  ['obstaculo', 'biggest_obstacle'],
];

export type Resposta = string | string[];
export type RespostasDoQuiz = Record<string, Resposta>;

export function respostasDaLinha(l: { app: Record<string, unknown> | null; extras: Record<string, unknown> | null }): RespostasDoQuiz {
  const r: RespostasDoQuiz = {};
  for (const [k, v] of Object.entries(l.extras ?? {})) {
    if (Array.isArray(v)) r[k] = v.map(String);
    else if (typeof v === 'string' || typeof v === 'number') r[k] = String(v);
  }
  for (const [quiz, campo] of DO_APP) {
    const v = (l.app ?? {})[campo];
    if (r[quiz] === undefined && (typeof v === 'string' || typeof v === 'number')) r[quiz] = String(v);
  }
  return r;
}

export type Pergunta = {
  chave: string;
  /** Título da tela, sem a marcação de negrito. */
  titulo: string;
  multipla: boolean;
  /** Id da opção → texto que a pessoa viu. */
  opcoes: Record<string, string>;
};

const semMarcacao = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/** As perguntas de opção de um roteiro, na ordem em que aparecem. */
function perguntasDe(telas: Tela[]): Pergunta[] {
  return telas.flatMap((t) => {
    // A capa pode trazer a primeira pergunta ("Qual abdômen você quer?") dentro dela.
    if (t.k === 'inicio' && t.pergunta) {
      const p = t.pergunta;
      return [
        {
          chave: p.chave,
          titulo: semMarcacao(p.chamada.replace(/\?.*$/, '?')),
          multipla: false,
          opcoes: Object.fromEntries(p.opcoes.map((o) => [o.v, semMarcacao(o.rotulo)])),
        },
      ];
    }
    if (!('chave' in t) || !t.chave || !('opcoes' in t) || !Array.isArray(t.opcoes)) return [];
    const chave = String(t.chave);
    const tituloBruto = 'titulo' in t ? t.titulo : chave;
    const titulo = typeof tituloBruto === 'function' ? tituloBruto({}) : String(tituloBruto);
    return [
      {
        chave,
        titulo: semMarcacao(titulo),
        multipla: t.k === 'multi',
        opcoes: Object.fromEntries(t.opcoes.map((o) => [o.v, semMarcacao(o.rotulo)])),
      },
    ];
  });
}

/**
 * As perguntas do quiz novo (dez/2026) primeiro e, depois, as do roteiro
 * anterior que não existem no novo (leads antigos continuam legíveis). Quando a
 * mesma chave existe nos dois, os rótulos das opções se juntam (o novo vence).
 * No fim, o texto livre do "Falta alguma coisa" (sem opções: não entra na nota).
 */
/** As opções que existem no quiz novo, por pergunta (a aba Respostas mostra só elas nessa versão). */
export const OPCOES_DO_QUIZ_NOVO: Record<string, string[]> = Object.fromEntries(
  perguntasDe(telasQuiz2027).map((p) => [p.chave, Object.keys(p.opcoes)]),
);

export const PERGUNTAS: Pergunta[] = (() => {
  const novas = perguntasDe(telasQuiz2027);
  const porChave = new Map(novas.map((p) => [p.chave, p]));
  const antigas: Pergunta[] = [];
  for (const p of perguntasDe(telasQuiz)) {
    const nova = porChave.get(p.chave);
    if (nova) nova.opcoes = { ...p.opcoes, ...nova.opcoes };
    else antigas.push(p);
  }
  return [...novas, ...antigas, { chave: 'faltaTexto', titulo: 'O que faltou (texto livre)', multipla: false, opcoes: {} }];
})();

const POR_CHAVE = new Map(PERGUNTAS.map((p) => [p.chave, p]));

export const rotuloDaOpcao = (chave: string, v: string): string => POR_CHAVE.get(chave)?.opcoes[v] ?? v;
export const tituloDaPergunta = (chave: string): string => POR_CHAVE.get(chave)?.titulo ?? chave;
