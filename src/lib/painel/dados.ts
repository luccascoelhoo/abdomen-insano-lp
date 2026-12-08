import { supabaseAdmin, supabaseConfigured } from '@/lib/supabase';
import { type Degraus, type LinhaTela } from './funil';
import type { VersaoDoQuiz } from './versoes';
import { respostasDaLinha, type RespostasDoQuiz } from './respostas';
import { faixaDe, notaPorRegras, notaPorSemelhanca, perfilDoComprador, type Faixa, type NotaPorRegras, type PerfilComprador } from './score';

/**
 * Leitura do painel do quiz. Só servidor, pela service role: as tabelas do quiz
 * não têm policy nem grant para o navegador.
 *
 * Toda leitura exclui a jornada de teste (`teste = true` no lead ou no evento).
 */

export const PERIODOS = [
  { dias: 1, rotulo: 'Hoje' },
  { dias: 7, rotulo: '7 dias' },
  { dias: 30, rotulo: '30 dias' },
  { dias: 365, rotulo: 'Tudo' },
] as const;

export const diasDoPeriodo = (v: string | undefined): number => {
  const n = Number(v);
  return PERIODOS.some((p) => p.dias === n) ? n : 7;
};

/** "Hoje" é desde a meia-noite de Brasília, não as últimas 24 h. */
export function desde(dias: number, agora = new Date()): Date {
  if (dias !== 1) return new Date(agora.getTime() - dias * 86_400_000);
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
  return new Date(`${dia}T00:00:00-03:00`);
}

export class ErroDoPainel extends Error {}

function banco() {
  if (!supabaseConfigured()) throw new ErroDoPainel('Supabase não configurado neste ambiente.');
  return supabaseAdmin();
}

/**
 * Cache curto em memória, por instância do servidor. O painel relia milhares de
 * eventos a cada clique (de 1000 em 1000) e ficava lento para trocar de aba ou
 * de versão. Dado que não muda mais (a versão anterior do quiz, já encerrada)
 * fica horas; o resto, um minuto. Erro não fica guardado.
 */
const memoria = new Map<string, { ate: number; valor: Promise<unknown> }>();
function lembrar<T>(chave: string, ttlMs: number, ler: () => Promise<T>): Promise<T> {
  const agora = Date.now();
  const guardado = memoria.get(chave);
  if (guardado && guardado.ate > agora) return guardado.valor as Promise<T>;
  const valor = ler();
  memoria.set(chave, { ate: agora + ttlMs, valor });
  valor.catch(() => memoria.delete(chave));
  return valor;
}
const UM_MINUTO = 60_000;
const SEIS_HORAS = 6 * 3_600_000;

/**
 * Lê TODAS as linhas, de página em página.
 *
 * O Supabase corta qualquer consulta no `max_rows` do projeto (1000 por
 * padrão) sem erro nenhum, seja qual for o `.limit()` pedido. Lendo de uma vez,
 * a compra número 1001 sumia e o comprador aparecia como "deixou o e-mail e não
 * comprou", justo a lista que o time usa para ir atrás. Só para quando uma
 * página volta vazia, e não quando volta menor que 1000: se o teto do projeto
 * for menor, parar na página curta seria truncar de novo.
 *
 * Passou do teto, o painel recusa o número em vez de mostrar metade dele.
 */
type Pagina<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
async function lerTudo<T>(rotulo: string, pagina: (de: number, ate: number) => Pagina<T>, teto = 200_000): Promise<T[]> {
  const PASSO = 1000;
  const todas: T[] = [];
  for (let de = 0; ; de += PASSO) {
    const { data, error } = await pagina(de, de + PASSO - 1);
    if (error) throw new ErroDoPainel(`${rotulo}: ${error.message}`);
    if (!data || data.length === 0) return todas;
    todas.push(...data);
    if (todas.length > teto) throw new ErroDoPainel(`${rotulo}: mais de ${teto} linhas; esta leitura precisa ser agregada no banco`);
  }
}

/* --------------------------------------------------------------- eventos */

export type EventoBruto = {
  id: number;
  sessao: string;
  evento: string;
  tela: string;
  indice: number;
  indice_anterior: number | null;
  ms_anterior: number | null;
  origem: string | null;
  criado_em: string;
};

/**
 * TODOS os eventos do quiz (fora as jornadas de teste), lidos UMA vez e
 * reaproveitados pela curva de cada versão, pelas jornadas dos leads e pelos
 * vídeos. Antes cada parte do painel relia tudo de 1000 em 1000, uma página
 * depois da outra: eram umas 20 a 30 idas ao banco em fila a cada abertura.
 * Agora as páginas saem todas juntas (conta primeiro, depois busca em paralelo).
 */
async function lerEventosSemCache(): Promise<{ eventos: EventoBruto[]; deTeste: Set<string> }> {
  const db = banco();
  const PASSO = 1000;
  const [contagem, testes] = await Promise.all([
    db.from('quiz_eventos').select('id', { count: 'exact', head: true }).eq('teste', false),
    lerTudo<{ sessao: string | null }>('leads de teste', (a, b) =>
      db.from('quiz_respostas').select('sessao').eq('teste', true).not('sessao', 'is', null).order('email').range(a, b),
    ),
  ]);
  if (contagem.error || contagem.count === null) throw new ErroDoPainel(`eventos: ${contagem.error?.message ?? 'sem contagem'}`);
  // Uma página a mais: evento que chegou entre a contagem e a leitura não fica de fora.
  const paginas = Math.ceil(contagem.count / PASSO) + 1;
  const partes = await Promise.all(
    Array.from({ length: paginas }, (_, i) =>
      db
        .from('quiz_eventos')
        .select('id,sessao,evento,tela,indice,indice_anterior,ms_anterior,origem,criado_em')
        .eq('teste', false)
        .order('id')
        .range(i * PASSO, i * PASSO + PASSO - 1),
    ),
  );
  const vistos = new Set<number>();
  const eventos: EventoBruto[] = [];
  for (const p of partes) {
    if (p.error) throw new ErroDoPainel(`eventos: ${p.error.message}`);
    for (const e of (p.data ?? []) as EventoBruto[]) {
      if (vistos.has(e.id)) continue;
      vistos.add(e.id);
      eventos.push(e);
    }
  }
  const deTeste = new Set(testes.map((t) => t.sessao).filter((x): x is string => !!x));
  return { eventos: eventos.filter((e) => !deTeste.has(e.sessao)), deTeste };
}

export function lerEventos(): Promise<{ eventos: EventoBruto[]; deTeste: Set<string> }> {
  return lembrar('eventos', UM_MINUTO, () => lerEventosSemCache());
}

/* ------------------------------------------------------------------ funil */

async function lerFunilSemCache(dias: number): Promise<{ degraus: Degraus; telas: LinhaTela[] }> {
  const db = banco();
  const p = { p_desde: desde(dias).toISOString() };
  const [d, t] = await Promise.all([db.rpc('quiz_painel_degraus', p), db.rpc('quiz_painel_telas', p)]);
  if (d.error) throw new ErroDoPainel(`degraus: ${d.error.message}`);
  if (t.error) throw new ErroDoPainel(`telas: ${t.error.message}`);
  // Resposta fora do formato vira erro na tela, nunca "0" nem "NaN" com cara de número.
  const linha = ((d.data ?? []) as Record<string, unknown>[])[0];
  if (!linha) throw new ErroDoPainel('degraus: o banco não devolveu linha');
  const degraus = {} as Degraus;
  for (const k of ['abriram', 'viram_email', 'leads', 'viram_oferta', 'clicaram', 'compraram'] as const) {
    const v = Number(linha[k]);
    if (!Number.isFinite(v)) throw new ErroDoPainel(`degraus: campo ${k} ausente ou inválido`);
    degraus[k] = v;
  }
  const telas = (t.data ?? []) as LinhaTela[];
  if (telas.some((x) => typeof x.tela !== 'string' || !Number.isFinite(Number(x.sessoes)))) {
    throw new ErroDoPainel('telas: resposta fora do formato');
  }
  return { degraus, telas };
}

/* ------------------------------------------------------------------ leads */

type LinhaLead = {
  email: string;
  nome: string | null;
  sessao: string | null;
  aceite_email: boolean;
  aceite_email_confirmado_em: string | null;
  plano_enviado_em: string | null;
  consumido_em: string | null;
  criado_em: string;
  atualizado_em: string | null;
  app: Record<string, unknown> | null;
  extras: Record<string, unknown> | null;
  utm: Record<string, string> | null;
};

export type Jornada = { telasVistas: number; ultimaTela: string | null; viuOferta: boolean; clicouComprar: boolean };

/**
 * A versão pela marca que o lead levou (`extras.roteiro` no quiz novo,
 * `extras.inicio` no teste A/B) e, sem marca, pela data em que deixou o e-mail.
 */
function versaoDoLead(extras: Record<string, unknown> | null, criadoEm: string): VersaoDoQuiz {
  if (extras?.roteiro === '2027') return 'q2027';
  if (extras?.inicio === 'novo') return 'a';
  if (extras?.inicio === 'antigo') return 'b';
  const t = new Date(criadoEm).getTime();
  if (t >= QUIZ_2027_DESDE.getTime()) return 'q2027';
  return t >= ROTEIRO_DESDE.getTime() ? 'a' : 'antes';
}

export type LeadDoPainel = {
  versao: VersaoDoQuiz;
  email: string;
  nome: string;
  criadoEm: string;
  aceiteEmail: boolean;
  confirmouEmail: boolean;
  recebeuPlano: boolean;
  noApp: boolean;
  utm: Record<string, string>;
  respostas: RespostasDoQuiz;
  jornada: Jornada | null;
  comprou: boolean;
  regras: NotaPorRegras;
  semelhanca: number | null;
  /** A nota que decide a faixa: semelhança quando há compradores suficientes, regras antes disso. */
  nota: number;
  faixa: Faixa;
};

export type BaseDeLeads = { leads: LeadDoPainel[]; perfil: PerfilComprador };

async function jornadas(sessoes: string[]): Promise<Map<string, Jornada>> {
  const { eventos } = await lerEventos();
  const querem = new Set(sessoes);
  type Acumulado = { vistas: Set<string>; maior: number; ultimaTela: string | null; clicou: boolean };
  const acc = new Map<string, Acumulado>();
  for (const e of eventos) {
    if (!querem.has(e.sessao) || e.evento === 'video') continue;
    const a = acc.get(e.sessao) ?? { vistas: new Set<string>(), maior: -1, ultimaTela: null, clicou: false };
    if (e.evento === 'checkout') a.clicou = true;
    if (e.evento === 'view') {
      a.vistas.add(e.tela);
      if (e.indice > a.maior) {
        a.maior = e.indice;
        a.ultimaTela = e.tela;
      }
    }
    acc.set(e.sessao, a);
  }
  return new Map(
    [...acc].map(([sessao, a]) => [
      sessao,
      { telasVistas: a.vistas.size, ultimaTela: a.ultimaTela, viuOferta: a.vistas.has('oferta') || a.vistas.has('video-oferta'), clicouComprar: a.clicou },
    ]),
  );
}

/**
 * Última compra aprovada de cada e-mail (minúsculas → ms). O lead só conta como
 * comprador se comprou DEPOIS de responder: cliente antigo que refaz o quiz não
 * é venda do quiz, e no perfil de semelhança ensinaria o perfil errado.
 */
async function compradores(): Promise<Map<string, number>> {
  const db = banco();
  const compras = await lerTudo('compras', (de, ate) =>
    db.from('compras').select('email,criado_em').eq('status', 'aprovada').order('id').range(de, ate),
  );
  const ultima = new Map<string, number>();
  for (const c of compras as { email: string | null; criado_em: string }[]) {
    const e = (c.email ?? '').trim().toLowerCase();
    const t = new Date(c.criado_em).getTime();
    if (e && t > (ultima.get(e) ?? -Infinity)) ultima.set(e, t);
  }
  return ultima;
}

async function lerLeadsSemCache(): Promise<BaseDeLeads> {
  const db = banco();
  const linhas = (await lerTudo('leads', (de, ate) =>
    db
      .from('quiz_respostas')
      .select('email,nome,sessao,aceite_email,aceite_email_confirmado_em,plano_enviado_em,consumido_em,criado_em,atualizado_em,app,extras,utm')
      .eq('teste', false)
      .order('criado_em', { ascending: false })
      .order('email')
      .range(de, ate),
  )) as LinhaLead[];

  const [mapaJornadas, quemComprou] = await Promise.all([
    jornadas([...new Set(linhas.map((l) => l.sessao).filter((s): s is string => !!s))]),
    compradores(),
  ]);

  const base = linhas.map((l) => ({ l, respostas: respostasDaLinha(l), comprou: (quemComprou.get(l.email) ?? -Infinity) >= new Date(l.criado_em).getTime() }));
  const perfil = perfilDoComprador(
    base.map((b) => b.respostas),
    base.filter((b) => b.comprou).map((b) => b.respostas),
  );

  const leads = base.map(({ l, respostas, comprou }): LeadDoPainel => {
    const jornada = l.sessao ? (mapaJornadas.get(l.sessao) ?? null) : null;
    const regras = notaPorRegras({
      respostas,
      aceiteEmail: l.aceite_email,
      viuOferta: jornada?.viuOferta ?? false,
      clicouComprar: jornada?.clicouComprar ?? false,
    });
    const semelhanca = notaPorSemelhanca(respostas, perfil);
    const nota = perfil.confianca === 'ok' && semelhanca !== null ? semelhanca : regras.nota;
    // A data que vale é a da ÚLTIMA resposta: quem refaz o quiz com o mesmo e-mail
    // atualiza a linha, e o cadastro de novembro escondia a resposta de hoje.
    const respondidoEm = l.atualizado_em && l.atualizado_em > l.criado_em ? l.atualizado_em : l.criado_em;
    return {
      versao: versaoDoLead(l.extras, respondidoEm),
      email: l.email,
      nome: l.nome ?? '',
      criadoEm: respondidoEm,
      aceiteEmail: l.aceite_email,
      confirmouEmail: !!l.aceite_email_confirmado_em,
      recebeuPlano: !!l.plano_enviado_em,
      noApp: !!l.consumido_em,
      utm: l.utm ?? {},
      respostas,
      jornada,
      comprou,
      regras,
      semelhanca,
      nota,
      faixa: faixaDe(nota),
    };
  });
  return { leads, perfil };
}

/* ---------------------------------------------------------------- medição */

export type SaudeDaMedicao = {
  ultimoEventoDoQuiz: string | null;
  ultimoLead: string | null;
  eventosDoQuiz24h: number;
  servidor: { evento: string; total: number; falhas: number; ultimo: string | null; doQuiz: number }[];
};

/**
 * "A medição está viva?" em três perguntas: o quiz está gravando tela, está
 * gravando lead, e o servidor está mandando os eventos para a Meta. Lê a
 * última semana de `eventos_capi`, que é onde a rota do servidor registra cada
 * envio e o resultado (`enviado:1` = aceito pela Meta).
 */
export async function lerMedicao(agora = new Date()): Promise<SaudeDaMedicao> {
  const db = banco();
  const semana = new Date(agora.getTime() - 7 * 86_400_000).toISOString();
  const dia = new Date(agora.getTime() - 86_400_000).toISOString();
  const [ev, ev24, lead, envios] = await Promise.all([
    db.from('quiz_eventos').select('criado_em').eq('teste', false).order('criado_em', { ascending: false }).limit(1),
    db.from('quiz_eventos').select('id', { count: 'exact', head: true }).eq('teste', false).gte('criado_em', dia),
    db.from('quiz_respostas').select('criado_em').eq('teste', false).order('criado_em', { ascending: false }).limit(1),
    lerTudo('envios ao servidor', (de, ate) =>
      db.from('eventos_capi').select('evento,resultado,caminho,criado_em').gte('criado_em', semana).order('criado_em', { ascending: false }).order('id').range(de, ate),
    ),
  ]);
  for (const r of [ev, ev24, lead]) if (r.error) throw new ErroDoPainel(`medição: ${r.error.message}`);
  if (ev24.count === null) throw new ErroDoPainel('medição: o banco não devolveu a contagem das últimas 24 h');

  const porEvento = new Map<string, { evento: string; total: number; falhas: number; ultimo: string | null; doQuiz: number }>();
  for (const c of envios as { evento: string; resultado: string | null; caminho: string | null; criado_em: string }[]) {
    const e = porEvento.get(c.evento) ?? { evento: c.evento, total: 0, falhas: 0, ultimo: null, doQuiz: 0 };
    e.total += 1;
    if (!(c.resultado ?? '').startsWith('enviado')) e.falhas += 1;
    if (!e.ultimo) e.ultimo = c.criado_em;
    if ((c.caminho ?? '').includes('quiz')) e.doQuiz += 1;
    porEvento.set(c.evento, e);
  }
  return {
    ultimoEventoDoQuiz: (ev.data?.[0] as { criado_em: string } | undefined)?.criado_em ?? null,
    ultimoLead: (lead.data?.[0] as { criado_em: string } | undefined)?.criado_em ?? null,
    eventosDoQuiz24h: ev24.count,
    servidor: [...porEvento.values()].sort((a, b) => b.total - a.total),
  };
}

/* ------------------------------------------------- roteiro e teste A/B */

/**
 * Quando o roteiro do quiz mudou de ordem pela última vez (deploy do #87, 05/12/2026).
 * A curva tela a tela só faz sentido dentro de UM roteiro: misturando antes e
 * depois, a mesma pergunta aparece em posições diferentes e o painel mostrava
 * 0,6% e 15.600% "da anterior". Mudou a ordem de novo, atualize aqui.
 */
export const ROTEIRO_DESDE = new Date('2026-12-05T17:26:25Z');

/**
 * Quando o quiz novo (SPIN, PR #90) entrou no ar: 08/12/2026, 12h16 de Brasília.
 * Daí em diante as versões A e B (capa com pergunta / com botão) saem do ar.
 */
export const QUIZ_2027_DESDE = new Date('2026-12-08T15:16:38Z');

/** Começo do roteiro anterior (o tráfego do quiz entrou em 03/12/2026), base da comparação. */
export const ROTEIRO_ANTERIOR_DESDE = new Date('2026-12-03T03:00:00Z');

export type Roteiro = 'atual' | 'anterior';
export type Comeco = 'novo' | 'antigo';

/**
 * Marca que cada versão grava no `origem` dos eventos: `inicio-novo` e
 * `inicio-antigo` (teste A/B da capa, 05 a 08/12) e `roteiro-2027` (quiz novo).
 */
export type MarcaDaVersao = 'inicio-novo' | 'inicio-antigo' | 'roteiro-2027';

export const roteiroDe = (v: string | undefined): Roteiro => (v === 'anterior' ? 'anterior' : 'atual');
export const comecoDe = (v: string | undefined): Comeco => (v === 'antigo' ? 'antigo' : 'novo');


/**
 * A curva tela a tela de um intervalo, calculada aqui a partir dos eventos, com
 * fim do intervalo e filtro pela versão (a marca que vai no `origem`, como
 * `|inicio-novo` ou `|roteiro-2027`).
 *
 * É um FUNIL: cada tela do caminho comum conta quem chegou até ela OU passou
 * dela (a tela mais adiante que a pessoa viu). Assim uma etapa nunca tem mais
 * gente que a anterior, mesmo quando um evento se perde no caminho (o celular
 * fecha antes de enviar) ou a pessoa volta uma tela. As condicionais (só
 * aparecem conforme a resposta) contam quem as viu de fato.
 */
async function lerTelasDoIntervaloSemCache(
  de: Date,
  ate: Date | null,
  marca: MarcaDaVersao | null,
  ordem: string[] = [],
  condicionais: Set<string> = new Set(),
): Promise<LinhaTela[]> {
  const { eventos } = await lerEventos();
  const inicio = de.getTime();
  const fim = ate ? ate.getTime() : Infinity;
  let validos = eventos.filter((e) => {
    if (e.evento !== 'view') return false;
    const t = new Date(e.criado_em).getTime();
    return t >= inicio && t < fim && (!marca || (e.origem ?? '').includes(`|${marca}`));
  });

  // Só conta quem começou pela capa: quem reabre o quiz numa aba nova cai direto
  // na tela onde parou, e contava como se tivesse passado por todas as anteriores
  // (o quiz novo chegou a mostrar 86% no fim com 7 pessoas). Sem a ordem do
  // roteiro (versão até 05/12) não dá para saber a capa, e fica como era.
  if (ordem.length) {
    const comecaram = new Set(validos.filter((e) => e.tela === ordem[0]).map((e) => e.sessao));
    validos = validos.filter((e) => comecaram.has(e.sessao));
  }

  const porTela = new Map<string, { sessoes: Set<string>; menor: number; tempos: number[] }>();
  const telaNaPosicao = new Map<string, string>();
  for (const e of validos) {
    const t = porTela.get(e.tela) ?? { sessoes: new Set<string>(), menor: e.indice, tempos: [] };
    t.sessoes.add(e.sessao);
    t.menor = Math.min(t.menor, e.indice);
    porTela.set(e.tela, t);
    telaNaPosicao.set(`${e.sessao}|${e.indice}`, e.tela);
  }
  // O tempo gasto numa tela chega no evento da tela SEGUINTE (`ms_anterior`).
  for (const e of validos) {
    if (e.indice_anterior === null || e.ms_anterior === null || e.ms_anterior < 0 || e.ms_anterior > 300_000) continue;
    const anterior = telaNaPosicao.get(`${e.sessao}|${e.indice_anterior}`);
    if (anterior) porTela.get(anterior)?.tempos.push(e.ms_anterior);
  }
  const mediana = (xs: number[]) => {
    if (!xs.length) return null;
    const o = [...xs].sort((a, b) => a - b);
    const m = o.length >> 1;
    return Math.round(((o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2) / 1000) * 10) / 10;
  };
  // Posição de cada tela no caminho: a ordem do roteiro, ou, sem ela (roteiro
  // anterior, que não está mais no código), a menor posição vista nos eventos.
  const posicao = new Map<string, number>(
    ordem.length ? ordem.map((id, i) => [id, i]) : [...porTela.entries()].map(([tela, t]) => [tela, t.menor]),
  );
  // A tela mais adiante do caminho comum que cada pessoa viu.
  const maisLonge = new Map<string, number>();
  for (const e of validos) {
    const pos = posicao.get(e.tela);
    if (pos === undefined || condicionais.has(e.tela)) continue;
    maisLonge.set(e.sessao, Math.max(maisLonge.get(e.sessao) ?? -1, pos));
  }
  const alcances = [...maisLonge.values()];
  return [...porTela.entries()]
    .filter(([tela]) => posicao.has(tela))
    .map(([tela, t]) => {
      const pos = posicao.get(tela)!;
      const sessoes = condicionais.has(tela) ? t.sessoes.size : alcances.filter((a) => a >= pos).length;
      return { tela, menor_indice: pos, sessoes, mediana_s: mediana(t.tempos) };
    })
    .sort((a, b) => a.menor_indice - b.menor_indice);
}

/* ------------------------------------------------- leituras com cache */

export function lerFunil(dias: number): Promise<{ degraus: Degraus; telas: LinhaTela[] }> {
  return lembrar(`funil:${dias}`, UM_MINUTO, () => lerFunilSemCache(dias));
}

export function lerLeads(): Promise<BaseDeLeads> {
  return lembrar('leads', UM_MINUTO, () => lerLeadsSemCache());
}

export function lerTelasDoIntervalo(
  de: Date,
  ate: Date | null,
  marca: MarcaDaVersao | null,
  ordem: string[] = [],
  condicionais: Set<string> = new Set(),
): Promise<LinhaTela[]> {
  // Intervalo que já acabou há mais de uma hora não muda mais: fica horas.
  const fechado = ate !== null && ate.getTime() < Date.now() - 3_600_000;
  // O começo do intervalo aberto anda com o relógio: arredonda ao minuto para a chave repetir.
  const chave = ['telas', Math.floor(de.getTime() / UM_MINUTO), ate?.getTime() ?? 'agora', marca ?? '-', ordem.join(','), [...condicionais].sort().join(',')].join('|');
  return lembrar(chave, fechado ? SEIS_HORAS : UM_MINUTO, () => lerTelasDoIntervaloSemCache(de, ate, marca, ordem, condicionais));
}

/* ---------------------------------------------------------------- vídeos */

export type RetencaoDoVideo = {
  id: string;
  /** Sessões que chegaram à tela do vídeo. */
  viram: number;
  /** Sessões que deram play (chegaram ao primeiro marco). */
  deramPlay: number;
  /** Marcos de 5 em 5 s: quantas sessões chegaram a cada segundo. */
  marcos: { s: number; sessoes: number }[];
  /** Mediana de até onde as pessoas assistiram (s), entre quem deu play. */
  medianaS: number | null;
};

/**
 * Onde a pessoa sai de cada mini VSL do quiz novo: a tela do vídeo vista
 * (`view`) e os marcos de tempo (`video`, de 5 em 5 s, ver `TelaVideo`).
 */
export async function lerVideos(ids: string[]): Promise<RetencaoDoVideo[]> {
  const { eventos } = await lerEventos();
  const desde = QUIZ_2027_DESDE.getTime();
  return ids.map((id) => {
    const viram = new Set<string>();
    const maisLonge = new Map<string, number>();
    for (const e of eventos) {
      if (e.tela !== id || new Date(e.criado_em).getTime() < desde) continue;
      if (e.evento === 'view') viram.add(e.sessao);
      if (e.evento === 'video') maisLonge.set(e.sessao, Math.max(maisLonge.get(e.sessao) ?? 0, e.indice));
    }
    const alcances = [...maisLonge.values()].sort((a, b) => a - b);
    const max = alcances.length ? alcances[alcances.length - 1] : 0;
    const marcos: { s: number; sessoes: number }[] = [];
    for (let s = 5; s <= max; s += 5) marcos.push({ s, sessoes: alcances.filter((a) => a >= s).length });
    const meio = alcances.length >> 1;
    const medianaS = alcances.length ? (alcances.length % 2 ? alcances[meio] : Math.round((alcances[meio - 1] + alcances[meio]) / 2)) : null;
    return { id, viram: viram.size, deramPlay: alcances.length, marcos, medianaS };
  });
}
