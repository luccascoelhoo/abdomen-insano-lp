import type { Opcao, Respostas, Tela } from '@/components/quiz/tipos';
import { imc, primeiroNome } from '@/components/quiz/calculos';

/**
 * Quiz novo (dez/2026), do PDF "Quiz Novo - Desafio Abdômen Insano - 2027"
 * revisado na reunião de 08/12/2026. Ordem SPIN: situação, problema,
 * implicação, necessidade (com a mini VSL do mecanismo), dados, diagnóstico e
 * a mini VSL dos entregáveis, que termina no checkout.
 *
 * O roteiro anterior (com o teste A/B da capa) continua em `content/quiz.ts`:
 * o painel ainda lê as versões antigas por ele.
 *
 * Só a última leva de perguntas vira campo do app (`cadastroDoApp`):
 * `experiencia` (valor exato do app), `tempoDia` → session_time e `onde` →
 * workout_place. O resto vai nos extras do lead.
 */

export const ROTEIRO_2027 = '2027';

/** Variação máxima de peso em 42 dias no ritmo seguro do app (0,5 kg × 6 semanas). */
const VARIACAO_MAXIMA_42_DIAS = 3;
/** Acima disto em 42 dias o aviso fica forte: rápido demais para a saúde. */
const VARIACAO_PERIGOSA_42_DIAS = 6;
const kg = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

const img = (n: string) => `/img/quiz/${n}-cinza.webp`;
/** Ícone 3D (Fluent Emoji da Microsoft, licença MIT: `public/img/quiz/icones/`). */
const ic = (nome: string) => `/img/quiz/icones/${nome}.webp`;
/** Opções a partir de [valor, rótulo, ícone?]. */
const opcoes = (pares: ([string, string] | [string, string, string])[]): Opcao[] =>
  pares.map(([v, rotulo, icone]) => (icone ? { v, rotulo, icone: ic(icone) } : { v, rotulo }));
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const rotulo = (ops: Opcao[], v: unknown) => ops.find((o) => o.v === v)?.rotulo ?? '';
const minuscula = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/** "a, b e c". */
function juntar(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? '';
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/* ------------------------------------------------------------- opções */

const OPCOES_IDADE = opcoes([
  ['ate18', '18 ou menos'],
  ['19-24', '19 a 24'],
  ['25-29', '25 a 29'],
  ['30-34', '30 a 34'],
  ['35+', '35 ou mais'],
]);

// Fotos geradas para o quiz novo (08/12/2026), em fundo cinza, sem rosto.
const novo = (n: string) => `/img/quiz/novo/${n}.webp`;
const OPCOES_CORPO: Opcao[] = [
  { v: 'magro', rotulo: 'Magro, mas tenho barriga embaixo do umbigo', img: novo('corpo-magro') },
  { v: 'normal', rotulo: 'Peso normal, com barriga', img: novo('corpo-normal') },
  { v: 'forte', rotulo: 'Forte, mas com a barriga por cima (gordo definido)', img: novo('corpo-forte') },
  { v: 'acima', rotulo: 'Acima do peso', img: novo('corpo-acima') },
];

const OPCOES_TENTOU: Opcao[] = [
  { v: 'musculacao', rotulo: 'Musculação sem controlar a alimentação', icone: ic('person-lifting-weights') },
  { v: 'dieta', rotulo: 'Dieta extrema', icone: ic('green-salad') },
  { v: 'abc', rotulo: 'Treino ABC genérico', icone: ic('clipboard') },
  { v: 'cardio', rotulo: 'Muito cárdio', icone: ic('person-running') },
  { v: 'desafios', rotulo: 'Desafios que larguei no meio', icone: ic('stop-sign') },
  { v: 'nada', rotulo: 'Nada muito estruturado', icone: ic('person-shrugging'), exclusiva: true },
];

const OPCOES_DIFICULDADE = opcoes([
  ['sem-resultado', 'Treino e não vejo resultado', 'weary-face'],
  ['para', 'Começo e paro quando vem a má fase', 'pause-button'],
  ['barriga-fica', 'Perco peso, mas a barriga fica', 'balance-scale'],
  ['nao-sabe', 'Não sei o que estou fazendo de errado', 'thinking-face'],
  ['pouco-peso', 'Tenho pouco peso e a barriga aparece mesmo assim', 'feather'],
]);

const OPCOES_MOTIVO = opcoes([
  ['genetica', 'Minha genética não ajuda', 'dna'],
  ['disciplina', 'Falta de disciplina', 'spiral-calendar'],
  ['treino', 'Meu treino está errado', 'red-question-mark'],
  ['alimentacao', 'Minha alimentação', 'hamburger'],
  ['nao-sei', 'Não sei', 'thinking-face'],
]);

/* ------------------------------------------------------------- roteiro */

export const telasQuiz2027: Tela[] = [
  /* TELA 1 · ENTRADA */
  {
    k: 'inicio',
    bloco: 1,
    titulo: 'Conquiste um **abdômen trincado, estético e seco** com o Desafio Abdômen Insano!',
    sub: 'Em 42 dias seus amigos não vão entender nada! Você vai eliminar essa gordura chata do abdômen e conquistar os gomos definidos. **Aceita o desafio?**',
    img: '/img/hero-quiz-2.webp',
    botao: 'INICIAR QUIZ!',
  },

  /* BLOCO 1 · SITUAÇÃO */
  {
    k: 'lista',
    bloco: 1,
    chave: 'faixaIdade',
    titulo: 'Qual a sua idade?',
    opcoes: OPCOES_IDADE,
  },
  {
    k: 'cards',
    bloco: 1,
    chave: 'corpo', // define a variação do diagnóstico (`casoDoQuiz`)
    titulo: 'Como está o seu corpo hoje?',
    opcoes: OPCOES_CORPO,
  },
  {
    k: 'lista',
    bloco: 1,
    chave: 'gorduraLocal',
    titulo: 'Onde o percentual de gordura alto mais te incomoda?',
    img: novo('gordura-locais'), // o corpo com as setas em cada local
    opcoes: opcoes([
      ['umbigo', 'Embaixo do umbigo'],
      ['laterais', 'Nas laterais'],
      ['toda', 'Barriga toda'],
      ['peito', 'Peito e barriga'],
    ]),
  },
  {
    k: 'cards', // → app: training_experience (valores exatos do app); 4 fotos, 2 por linha
    bloco: 1,
    chave: 'experiencia',
    titulo: 'Atualmente, você já treina?',
    opcoes: [
      { v: 'none', rotulo: 'Não treino', img: novo('treino-nao') },
      { v: 'lt6m', rotulo: 'Treino há menos de 1 ano', img: novo('treino-1') },
      { v: '6m2y', rotulo: 'Treino entre 1 a 3 anos', img: novo('treino-2') },
      { v: 'gt2y', rotulo: 'Treino há mais de 3 anos', img: novo('treino-3') },
    ],
  },
  {
    k: 'lista',
    bloco: 1,
    chave: 'objetivo',
    titulo: 'Qual é o seu principal objetivo?',
    opcoes: opcoes([
      ['trincado', 'Ter o abdômen trincado e seco', 'fire'],
      ['perder', 'Perder a barriga', 'chart-decreasing'],
      ['secar', 'Secar sem perder massa', 'droplet'],
      ['massa', 'Ficar definido e ganhar massa', 'mechanical-arm'],
    ]),
  },

  /* BLOCO 2 · PROBLEMA */
  {
    // Tela de autoridade: o mesmo texto da página de vendas.
    k: 'info',
    bloco: 2,
    titulo: 'Muito prazer, me chamo **Igor Correa**!',
    comparador: {
      src: '/img/igor-antes-depois.webp',
      alt: 'Igor Correa antes, magro, e hoje, com o shape definido',
      rotuloAntes: 'ANTES',
      rotuloDepois: 'HOJE',
      proporcao: '3 / 2',
      divisoria: true,
    },
    colunas: {
      antes: {
        titulo: 'De um lado:',
        itens: ['Zuado pela magreza', 'Fraco mentalmente', 'Preguiçoso'],
      },
      depois: {
        titulo: 'Do outro:',
        itens: ['Corpo forte e estético', 'Referência de shape', 'Produtivo e focado'],
      },
    },
    linhas: [
      'Eu sempre fui sacaneado por colegas de clube, escola e até mesmo no trabalho por ser magro demais, preguiçoso e até sem comprometimento.',
      'Eu nunca gostei de ouvir essas palavras, e mesmo com todas as minhas dificuldades eu sempre soube que isso não fazia parte da minha identidade. Isso não era quem eu sempre soube que seria.',
      'Essas críticas me levaram a tomar ações que mudariam a minha vida para sempre: entrei na academia, comecei a levar meus estudos na área da **nutrição e educação física** a sério e desenvolvi uma mentalidade mais organizada e blindada.',
      'Hoje, eu crio conteúdo nas minhas redes sociais exatamente sobre o que eu mais estudei e impacto todos os meses **mais de 1 milhão de pessoas** a saírem da inércia, buscarem o seu melhor físico e a vida que elas merecem viver.',
      'O **Desafio Abdômen Insano de 42 dias** foi idealizado para que você dê o primeiro passo e sinta os primeiros resultados de uma vida incrível que você pode viver através da mudança de pequenas ações no seu dia a dia.',
      'Eu acredito, de verdade, que você pode ser mais forte, mais focado e viver a vida dos seus sonhos.',
    ],
  },
  {
    k: 'multi',
    bloco: 2,
    chave: 'tentou',
    titulo: 'O que você já tentou pra definir o abdômen antes?',
    sub: 'Marque tudo que se aplica',
    opcoes: OPCOES_TENTOU,
  },
  {
    k: 'lista',
    bloco: 2,
    chave: 'dificuldade',
    titulo: 'Hoje, qual é a sua maior dificuldade pra conseguir definir o abdômen?',
    opcoes: OPCOES_DIFICULDADE,
  },
  {
    k: 'lista',
    bloco: 2,
    chave: 'motivo', // traz a objeção da genética; o diagnóstico responde
    titulo: 'Por que você acha que ainda não conseguiu?',
    opcoes: OPCOES_MOTIVO,
  },
  {
    k: 'lista',
    bloco: 2,
    chave: 'porqueAgora',
    titulo: 'O que te fez buscar uma solução agora?',
    opcoes: opcoes([
      ['cansei', 'Cansei de treinar e não ver resultado', 'tired-face'],
      ['evento', 'Tenho um evento ou viagem chegando', 'airplane'],
      ['vi-alguem', 'Vi alguém conseguir e quero o mesmo', 'eyes'],
      ['camisa', 'Não me sinto bem sem camisa', 't-shirt'],
      ['saude', 'Quero cuidar da saúde', 'red-heart'],
    ]),
  },
  {
    k: 'confirmacao',
    bloco: 2,
    chave: 'confirmacao',
    chaveTexto: 'faltaTexto',
    titulo: 'Pelo que entendi, hoje seus principais desafios são:',
    itens: [
      (r) => rotulo(OPCOES_DIFICULDADE, r.dificuldade),
      (r) => {
        const t = lista(r.tentou).filter((v) => v !== 'nada');
        return t.length
          ? `${juntar(t.map((v) => rotulo(OPCOES_TENTOU, v)))}, sem o resultado esperado`
          : 'Nada muito estruturado até hoje';
      },
      (r) => (r.motivo ? `Você acha que o motivo é: ${minuscula(rotulo(OPCOES_MOTIVO, r.motivo))}` : ''),
    ],
    pergunta: 'Isso mesmo?',
    sim: 'Isso mesmo',
    falta: 'Falta alguma coisa',
    campo: 'O que faltou? Conta em poucas palavras',
  },
  {
    k: 'multi',
    bloco: 2,
    chave: 'outrosDesafios',
    titulo: 'Além disso, tem mais algum desafio que você enfrenta hoje?',
    sub: 'Marque tudo que se aplica',
    opcoes: [
      { v: 'vergonha', rotulo: 'Tenho vergonha de tirar a camisa', icone: ic('flushed-face') },
      { v: 'fome', rotulo: 'Acho que vou ter que passar fome', icone: ic('fork-and-knife-with-plate') },
      { v: 'treino-certo', rotulo: 'Não sei se meu treino está certo', icone: ic('red-question-mark') },
      { v: 'desisti', rotulo: 'Já desisti de projetos antes', icone: ic('broken-heart') },
      { v: 'nenhum', rotulo: 'Nenhum além desses', icone: ic('check-mark-button'), exclusiva: true },
    ],
  },

  /* BLOCO 3 · IMPLICAÇÃO */
  {
    k: 'lista',
    bloco: 3,
    chave: 'tempoTentando',
    titulo: 'Há quanto tempo você tenta definir o abdômen?',
    opcoes: opcoes([
      ['lt6m', 'Menos de 6 meses', 'stopwatch'],
      ['1a', 'Cerca de 1 ano', 'calendar'],
      ['2-3a', 'De 2 a 3 anos', 'spiral-calendar'],
      ['gt3a', 'Mais de 3 anos', 'hourglass-not-done'],
      ['nunca', 'Nunca tentei antes', 'sparkles'],
    ]),
  },
  {
    k: 'multi',
    bloco: 3,
    chave: 'evitou',
    titulo: 'O que a sua barriga, como está hoje, já te fez evitar?',
    sub: 'Marque tudo que se aplica',
    opcoes: [
      { v: 'praia', rotulo: 'Tirar a camisa na praia ou piscina', icone: ic('beach-with-umbrella') },
      { v: 'fotos', rotulo: 'Tirar fotos', icone: ic('camera-with-flash') },
      { v: 'roupa', rotulo: 'Usar roupa justa', icone: ic('necktie') },
      { v: 'treinar', rotulo: 'Treinar na frente dos outros', icone: ic('person-lifting-weights') },
      { v: 'sair', rotulo: 'Sair com alguém', icone: ic('wine-glass') },
      { v: 'nada', rotulo: 'Nada disso', icone: ic('check-mark-button'), exclusiva: true },
    ],
  },
  {
    k: 'lista',
    bloco: 3,
    chave: 'seNaoResolver',
    titulo: 'E o que vai acontecer se você não resolver isso nos próximos meses?',
    opcoes: opcoes([
      ['igual', 'Continuo igual, treinando à toa', 'repeat-button'],
      ['desisto', 'Desisto de vez', 'white-flag'],
      ['genetica', 'Aceito que minha genética não ajuda', 'dna'],
      ['idade', 'Piorar com a idade', 'older-person'],
      ['nem-pensar', 'Prefiro nem pensar nisso', 'see-no-evil-monkey'],
    ]),
  },

  /* BLOCO 4 · NECESSIDADE */
  {
    k: 'info',
    bloco: 4,
    titulo:
      'Nos próximos 60 segundos, eu vou te explicar por que você está **mais próximo do que imagina** de trincar e definir seu abdômen.',
    linhas: ['🔊 **Certifique-se de que o seu som esteja ligado!**'],
    botao: 'ASSISTIR AO VÍDEO!',
  },
  {
    // Mini VSL 1: por que o abdômen não aparece (mecanismo do problema e da solução).
    k: 'video',
    bloco: 4,
    id: 'video-mecanismo',
    flameer: '', // id do vídeo no painel do Flameer Player, quando subir
    delaySegundos: 50, // provisório: acertar com o vídeo editado
    botao: 'Agora eu entendi!',
  },
  {
    k: 'lista',
    bloco: 4,
    chave: 'mudaria',
    titulo:
      'Se você soubesse exatamente o que fazer pra baixar a gordura e revelar o abdômen em 42 dias, o que isso mudaria pra você?',
    opcoes: opcoes([
      ['camisa', 'Eu voltaria a tirar a camisa sem pensar', 't-shirt'],
      ['duvidar', 'Eu pararia de duvidar do meu treino', 'bullseye'],
      ['espelho', 'Eu teria confiança no espelho', 'mirror'],
      ['provar', 'Eu provaria pra mim que consigo', 'trophy'],
    ]),
  },
  {
    k: 'lista',
    bloco: 4,
    chave: 'pronto',
    titulo: 'Você está pronto pra seguir um plano de 42 dias?',
    opcoes: opcoes([
      ['sim', 'Sim, estou pronto!', 'fire'],
      ['bora', 'Bora fazer acontecer!!', 'rocket'],
      ['indeciso', 'Tô meio indeciso', 'thinking-face'],
    ]),
  },
  {
    // Não está no PDF: resposta a quem marcou "Tô meio indeciso" (como o "É normal ter dúvida" do quiz anterior).
    k: 'info',
    bloco: 4,
    quando: (r) => r.pronto === 'indeciso',
    titulo: 'É normal ter dúvida',
    linhas: [
      'Você não precisa ter certeza agora. O app é gamificado, a **Comunidade Anti Falhas** te puxa nos dias difíceis e **a cada treino você vê a diferença**.',
      'E se mesmo assim você não ficar satisfeito, são [[15 dias de garantia]].',
    ],
    botao: 'Vamos nessa',
  },

  /* BLOCO 5 · DADOS DO PLANO */
  {
    k: 'info',
    bloco: 5,
    titulo: 'Você está prestes a receber o seu diagnóstico!',
    linhas: [
      'Com mais algumas perguntas nós vamos te entregar o diagnóstico do porquê o seu abdômen **nunca foi definido**, mesmo sabendo (em teoria) o que precisa ser feito.',
      'Para receber, clique no botão abaixo!',
    ],
    botao: 'Receber diagnóstico!',
  },
  {
    k: 'numero',
    bloco: 5,
    chave: 'altura',
    titulo: 'Qual é a sua altura?',
    unidade: 'cm',
    min: 120,
    max: 220,
    inicial: 175,
  },
  {
    k: 'numero',
    bloco: 5,
    chave: 'peso',
    titulo: 'Qual é o seu peso atual?',
    unidade: 'kg',
    min: 35,
    max: 200,
    inicial: 85,
  },
  {
    k: 'numero',
    bloco: 5,
    chave: 'pesoDesejado',
    titulo: 'Qual peso você quer ter ao final dos 42 dias?',
    unidade: 'kg',
    min: 35,
    max: 200,
    inicial: 78,
    // Nunca tira a vontade da pessoa: a meta é dela. Até 3 kg (o ritmo seguro do app,
    // 0,5 kg por semana) passa sem nada; de 3 a 6 kg, um aviso leve; acima de 6 kg, um
    // aviso forte de que em 42 dias seria perigoso, mas que com mais tempo é possível.
    // Só trava o que fica abaixo do peso saudável (IMC < 18,5).
    validar: (v, r) => {
      const a = typeof r.altura === 'number' ? r.altura / 100 : null;
      if (a && v / (a * a) < 18.5) return 'Esse peso fica abaixo do saudável pra sua altura. Escolha um valor maior.';
      return null;
    },
    avisar: (v, r) => {
      const p = typeof r.peso === 'number' ? r.peso : null;
      if (!p) return null;
      const d = Math.abs(v - p);
      const verbo = v < p ? 'Perder' : 'Ganhar';
      if (d > VARIACAO_PERIGOSA_42_DIAS) {
        return {
          forte: true,
          texto: `${verbo} ${kg(d)} kg em só 42 dias seria rápido demais e perigoso para a sua saúde. Mas é possível chegar lá com mais tempo: o plano começa no ritmo seguro (até 0,5 kg por semana) e você segue depois dos 42 dias.`,
        };
      }
      if (d > VARIACAO_MAXIMA_42_DIAS) {
        return {
          texto: `O ritmo seguro é ${verbo.toLowerCase()} até 0,5 kg por semana: em 42 dias, uns ${VARIACAO_MAXIMA_42_DIAS} kg. Pode manter essa meta: o plano segue no ritmo seguro, e o restante vem depois dos 42 dias.`,
        };
      }
      return null;
    },
  },
  { k: 'nome', bloco: 5, chave: 'nome', titulo: 'Como podemos te chamar?' },
  {
    k: 'lista',
    bloco: 5,
    chave: 'tempoDia', // → app: session_time (convertido em cadastroDoApp)
    titulo: 'Quanto tempo por dia você consegue dedicar?',
    opcoes: opcoes([
      ['20', '20 minutos'],
      ['30', '30 minutos'],
      ['45', '45 minutos'],
      ['60', '1 hora ou mais'],
    ]),
  },
  {
    k: 'lista',
    bloco: 5,
    chave: 'onde', // → app: workout_place ("os dois" vira academia completa)
    titulo: 'Onde você vai fazer o Desafio Abdômen Insano?',
    opcoes: opcoes([
      ['academia', 'Academia completa', 'person-lifting-weights'],
      ['casa', 'Em casa', 'house'],
      ['ambos', 'Consigo tanto em casa quanto na academia', 'shuffle-tracks-button'],
    ]),
  },
  {
    k: 'email',
    bloco: 5,
    titulo: (r) =>
      primeiroNome(r)
        ? `Para onde enviamos o seu diagnóstico, ${primeiroNome(r)}?`
        : 'Para onde enviamos o seu diagnóstico?',
    aviso:
      'Use este e-mail na compra: é com ele que você entra no app. Se você já usa o app, use o e-mail da sua conta.',
    botao: 'Receber meu diagnóstico',
    roteiro: ROTEIRO_2027,
  },
  {
    k: 'carregando',
    bloco: 6,
    titulo: 'Calculando o seu diagnóstico…',
    etapas: [
      'Analisando as suas respostas',
      'Entendendo o que esconde o seu abdômen',
      'Ajustando o plano ao seu tempo e ao seu local',
      'Preparando o seu diagnóstico',
    ],
  },

  /* BLOCO 6 · DIAGNÓSTICO E OFERTA */
  { k: 'caso', bloco: 6, botao: 'Ver como' },
  {
    k: 'lista',
    bloco: 6,
    chave: 'querPlano',
    titulo:
      'Você gostaria de receber um plano de treino e alimentação **individualizado** para definir o seu abdômen de uma vez por todas?',
    opcoes: opcoes([
      ['certeza', 'Com certeza!', 'fire'],
      ['sim', 'Siimmm!', 'party-popper'],
    ]),
  },
  {
    // Mini VSL 2: os entregáveis e o preço. O botão aparece no momento do preço.
    k: 'video',
    bloco: 6,
    id: 'video-oferta',
    flameer: '', // id do vídeo no painel do Flameer Player, quando subir
    delaySegundos: 110, // provisório: o segundo em que o Igor fala o preço
    botao: 'Aceito o desafio!',
    checkout: 'quiz-vsl',
  },
];


/* ------------------------------------------------------------- diagnóstico */

const FRASE_DIFICULDADE: Record<string, string> = {
  'sem-resultado': 'treina e não vê resultado',
  para: 'começa e para quando vem a má fase',
  'barriga-fica': 'perde peso, mas a barriga fica',
  'nao-sabe': 'não sabe o que está fazendo de errado',
  'pouco-peso': 'tem pouco peso e a barriga aparece mesmo assim',
};

const FRASE_TENTOU: Record<string, string> = {
  musculacao: 'musculação sem controlar a alimentação',
  dieta: 'dieta extrema',
  abc: 'treino ABC genérico',
  cardio: 'muito cárdio',
  desafios: 'desafios que largou no meio',
};

/** A frase que muda com o tipo de corpo (texto do PDF). */
const VARIACAO_CORPO: Record<string, string> = {
  magro: 'Peso baixo não é o mesmo que abdômen seco. A gordura que fica na região da barriga **cobre os músculos**.',
  normal: 'Você está no peso, mas o percentual de gordura da barriga **ainda é alto** para o abdômen aparecer.',
  forte: 'Você construiu a base. A camada de gordura por cima **esconde o trabalho**. Falta baixar o percentual.',
  acima: 'O abdômen existe. **Reduzir o percentual de gordura** é o que o revela.',
};

// Respostas às objeções: texto provisório, para o Igor revisar.
const RESPOSTA_MOTIVO: Record<string, string> = {
  genetica:
    'A genética influencia onde a gordura acumula, mas **não impede** o abdômen de aparecer quando o percentual baixa.',
  disciplina:
    'Não é falta de disciplina: sem um plano claro do que fazer, **qualquer um para** na primeira semana ruim.',
  treino:
    'Abdominal sozinho não baixa gordura. O que faz o abdômen aparecer é **gasto energético maior** e treino de abdômen com intensidade.',
  alimentacao:
    'Não precisa de dieta extrema: dá pra baixar o percentual com **alimentação equilibrada**, sem passar fome.',
  'nao-sei': 'Agora você sabe: o que falta é **baixar o percentual de gordura**, do jeito certo.',
};

const RESPOSTA_DESAFIO: Record<string, string> = {
  fome: 'E **sem passar fome**: a alimentação é equilibrada e cabe na sua rotina.',
  'treino-certo': 'E você não precisa adivinhar: o plano te diz **exatamente o que fazer** em cada treino.',
  desisti: 'E quem já desistiu antes tem a **Comunidade Anti Falhas** pra puxar nos dias difíceis.',
};

/** Níveis do medidor "camada de gordura na barriga" (estimativa pelo corpo e pelo IMC). */
export const NIVEIS_GORDURA = ['Baixa', 'Moderada', 'Alta', 'Muito alta'] as const;

const NIVEL_DO_CORPO: Record<string, number> = { magro: 1, normal: 2, forte: 2, acima: 3 };

/** Foto do objetivo (as do quiz anterior), pelo objetivo escolhido. */
const FOTO_OBJETIVO: Record<string, string> = {
  trincado: img('objetivo-1'),
  perder: img('objetivo-0'),
  secar: img('objetivo-0'),
  massa: img('objetivo-2'),
};

const METRICA_TEMPO: Record<string, [string, number]> = {
  lt6m: ['< 6 meses', 30],
  '1a': ['1 ano', 50],
  '2-3a': ['2 a 3 anos', 72],
  gt3a: ['+3 anos', 92],
  nunca: ['Começando', 12],
};

export interface Metrica {
  rotulo: string;
  valor: string;
  /** 0 a 100: o tamanho da barra (quanto mais, pior). */
  pct: number;
}

export interface Caso {
  titulo: string;
  perfil: string;
  /** 0 a 3, índice em NIVEIS_GORDURA. */
  nivel: number;
  fotoHoje?: string;
  fotoObjetivo?: string;
  metricas: Metrica[];
  reflexo: string;
  causa: string[];
  objecoes: string[];
  ponte: string;
}

/** O diagnóstico do quiz novo, montado das respostas (estrutura do PDF). */
export function casoDoQuiz(r: Respostas): Caso {
  const nome = primeiroNome(r);
  const corpo = String(r.corpo ?? 'normal');
  const tentou = lista(r.tentou).filter((v) => FRASE_TENTOU[v]);
  const dificuldade = FRASE_DIFICULDADE[String(r.dificuldade)] ?? FRASE_DIFICULDADE['nao-sabe'];
  const reflexo = tentou.length
    ? `Você disse que **${dificuldade}** e que já tentou **${juntar(tentou.map((v) => FRASE_TENTOU[v]))}**.`
    : `Você disse que **${dificuldade}** e que até hoje não seguiu nada muito estruturado.`;

  const objecoes = [RESPOSTA_MOTIVO[String(r.motivo)]];
  for (const d of lista(r.outrosDesafios)) {
    if (d === 'fome' && r.motivo === 'alimentacao') continue;
    objecoes.push(RESPOSTA_DESAFIO[d]);
  }

  const perfil = [
    rotulo(OPCOES_CORPO, corpo),
    r.faixaIdade
      ? `${rotulo(OPCOES_IDADE, r.faixaIdade)}${/anos$/.test(rotulo(OPCOES_IDADE, r.faixaIdade)) ? '' : ' anos'}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  let nivel = NIVEL_DO_CORPO[corpo] ?? 2;
  const b = imc(r);
  if (b !== null && b >= 30) nivel = 3;
  if (b !== null && b < 22 && corpo === 'magro') nivel = 1;

  const soNada = lista(r.tentou).length > 0 && tentou.length === 0;
  const [tempoRotulo, tempoPct] = METRICA_TEMPO[String(r.tempoTentando)] ?? ['Sem resposta', 0];
  const metricas: Metrica[] = [
    { rotulo: 'Gordura na barriga', valor: NIVEIS_GORDURA[nivel], pct: [25, 50, 75, 95][nivel] },
    // Concreto, sem "não funcionou o quê?": quantos métodos já tentou sem resultado.
    soNada
      ? { rotulo: 'Plano estruturado', valor: 'Nenhum', pct: 90 }
      : {
          rotulo: 'Tentativas sem resultado',
          valor: `${tentou.length} ${tentou.length === 1 ? 'método' : 'métodos'}`,
          pct: Math.min(95, 35 + 15 * tentou.length),
        },
    { rotulo: 'Tempo tentando', valor: tempoRotulo, pct: tempoPct },
  ];

  return {
    titulo: nome ? `${nome}, o seu caso:` : 'O seu caso:',
    perfil,
    nivel,
    fotoHoje: OPCOES_CORPO.find((o) => o.v === corpo)?.img,
    fotoObjetivo: FOTO_OBJETIVO[String(r.objetivo)],
    metricas,
    reflexo,
    causa: [
      'O seu abdômen **já existe**. O que esconde ele é o **percentual de gordura**: a camada de gordura por cima do músculo.',
      VARIACAO_CORPO[corpo] ?? VARIACAO_CORPO.normal,
    ],
    objecoes: objecoes.filter(Boolean).slice(0, 3),
    ponte: 'O seu caso **tem solução**. Veja como.',
  };
}
