import Link from 'next/link';
import { logado } from '@/lib/quiz-painel';
import { CORTES } from '@/content/quiz-score';
import { CONDICIONAIS, CONDICIONAIS_2027, DEGRAUS, ORDEM, ORDEM_2027, ORDEM_INICIO_ANTIGO, comparacaoComAnterior, maiorQueda, retencaoPorTela, rotuloDaTela2027, rotuloDoRoteiroAnterior, trechoMedido, type TelaDoFunil } from '@/lib/painel/funil';
import { ErroDoPainel, PERIODOS, QUIZ_2027_DESDE, ROTEIRO_ANTERIOR_DESDE, ROTEIRO_DESDE, desde, diasDoPeriodo, lerFunil, lerLeads, lerTelasDoIntervalo } from '@/lib/painel/dados';
import { dataHora } from '@/lib/painel/tempo';
import { calcularTaxa, pct1 } from '@/lib/painel/taxa';
import { serieDiaria } from '@/lib/painel/tempo';
import { SUPERFICIE, TEMA, TEXTO } from '@/lib/painel/tema';
import { Barra, Bloco, Cabeca, Cartao, Erro, Periodo, Vazio, num } from './_ui/Blocos';
import { CurvaPorDia, CurvaRetencao } from './_ui/Curvas';

/** Telas que só aparecem conforme a resposta na versão anterior (até 05/12/2026). */
const CONDICIONAIS_DO_ROTEIRO_ANTERIOR = new Set(['jaTentou', 'dietaAntes', 'impediu', 'dataEvento', 'info-38']);

/**
 * As versões do quiz que dá para ver ou comparar na curva tela a tela. Cada uma
 * cobre o período inteiro em que esteve no ar (o seletor de dias do topo vale
 * para os números de cima, não para a curva).
 */
const VERSOES = {
  q2027: { rotulo: 'Quiz novo SPIN (desde 08/12)', curto: 'quiz novo' },
  a: { rotulo: 'Versão A: capa com pergunta (05/12 a 08/12)', curto: 'versão A' },
  b: { rotulo: 'Versão B: capa com botão (05/12 a 08/12)', curto: 'versão B' },
  antes: { rotulo: 'Versão de 03/12 a 05/12', curto: 'de 03/12' },
} as const;
type Versao = keyof typeof VERSOES;
const versaoDe = (v: string | undefined, padrao: Versao | null): Versao | null => (v && v in VERSOES ? (v as Versao) : padrao);

async function curvaDaVersao(v: Versao): Promise<{ curva: TelaDoFunil[]; base: number; telas: TelaDoFunil[] }> {
  let telas: TelaDoFunil[];
  if (v === 'antes') {
    telas = retencaoPorTela(
      await lerTelasDoIntervalo(ROTEIRO_ANTERIOR_DESDE, ROTEIRO_DESDE, null, [], CONDICIONAIS_DO_ROTEIRO_ANTERIOR),
      CONDICIONAIS_DO_ROTEIRO_ANTERIOR,
      [],
    ).map((t) => ({ ...t, rotulo: rotuloDoRoteiroAnterior(t.id) }));
  } else if (v === 'q2027') {
    telas = retencaoPorTela(
      await lerTelasDoIntervalo(QUIZ_2027_DESDE, null, 'roteiro-2027', ORDEM_2027, CONDICIONAIS_2027),
      CONDICIONAIS_2027,
      ORDEM_2027,
    ).map((t) => ({ ...t, rotulo: rotuloDaTela2027(t.id) }));
  } else {
    const ordem = v === 'a' ? ORDEM : ORDEM_INICIO_ANTIGO;
    telas = retencaoPorTela(
      await lerTelasDoIntervalo(ROTEIRO_DESDE, QUIZ_2027_DESDE, v === 'a' ? 'inicio-novo' : 'inicio-antigo', ordem, CONDICIONAIS),
      CONDICIONAIS,
      ordem,
    );
  }
  const { curva, base } = trechoMedido(telas);
  return { curva, base, telas };
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ dias?: string; ver?: string; com?: string }> }) {
  // O layout só esconde a tela: a página ainda seria executada. Sem sessão, não lê nada.
  if (!(await logado())) return null;
  const busca = await searchParams;
  const dias = diasDoPeriodo(busca.dias);
  // A curva tela a tela é de UMA versão por vez; dá para pôr outra por baixo, em cinza.
  const ver = versaoDe(busca.ver, 'q2027')!;
  const comRaw = versaoDe(busca.com, null);
  const com = comRaw && comRaw !== ver ? comRaw : null;
  const agora = new Date();

  let dados;
  try {
    const [funil, base, principal, comparada] = await Promise.all([
      lerFunil(dias),
      lerLeads(),
      curvaDaVersao(ver),
      com ? curvaDaVersao(com) : Promise.resolve(null),
    ]);
    dados = { ...funil, ...base, principal, comparada };
  } catch (e) {
    return <Erro>Não consegui ler o painel: {e instanceof ErroDoPainel ? e.message : 'erro inesperado'}.</Erro>;
  }

  const { degraus, principal, comparada, leads, perfil } = dados;
  const inicio = desde(dias, agora).getTime();
  const doPeriodo = leads.filter((l) => new Date(l.criadoEm).getTime() >= inicio);
  const hoje = leads.filter((l) => new Date(l.criadoEm).getTime() >= desde(1, agora).getTime()).length;
  const quentes = doPeriodo.filter((l) => l.faixa === 'quente').length;
  const mornos = doPeriodo.filter((l) => l.faixa === 'morno').length;
  const frios = doPeriodo.length - quentes - mornos;
  const naoCompraram = doPeriodo.filter((l) => !l.comprou);
  const alcancaveis = naoCompraram.filter((l) => l.aceiteEmail).length;
  const diasDaCurva = Math.min(Math.max(dias, 14), 30);
  // "Tudo" divide pelos dias desde o primeiro lead, não por 365.
  const primeiro = leads.length ? Math.min(...leads.map((l) => new Date(l.criadoEm).getTime())) : agora.getTime();
  const diasDeBase = dias === 365 ? Math.max(1, Math.ceil((agora.getTime() - primeiro) / 86_400_000)) : dias;
  const serie = serieDiaria(leads.map((l) => l.criadoEm), diasDaCurva, agora);

  const { curva, base, telas } = principal;
  const omitidas: TelaDoFunil[] = [];
  // % de quem abriu a versão comparada que chegou a cada tela (casada pelo id ou pelo nome).
  const diferenca = comparada ? comparacaoComAnterior(curva, base, comparada.curva, comparada.base) : new Map<string, number | null>();
  const pctComparada = (t: TelaDoFunil): number | null => {
    const d = diferenca.get(t.id);
    return d === undefined || d === null || !base ? null : (100 * t.chegaram) / base - d;
  };
  const fmtPp = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1).replace('.', ',')} pp`;
  const queda = maiorQueda(telas);
  const condicionais = telas.filter((t) => t.condicional);

  const decide = perfil.confianca === 'ok' ? 'semelhança com quem comprou' : 'regras (v1)';

  return (
    <>
      <Cabeca
        titulo="Painel"
        sub={`Quiz do Desafio Abdômen Insano · ${PERIODOS.find((p) => p.dias === dias)?.rotulo}`}
        lidoEm={agora}
        acoes={<Periodo base="/quiz/painel" atual={dias} opcoes={PERIODOS} />}
      />

      <div className="space-y-4 sm:space-y-6">
        <Bloco titulo="Leads" descricao="Quantos deixaram o e-mail, e quantos já viraram compra">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cartao titulo="No período" valor={num(doPeriodo.length)} detalhe="deixaram o e-mail" />
            <Cartao titulo="Hoje" valor={num(hoje)} detalhe="desde a meia-noite (Brasília)" />
            <Cartao
              titulo="Ritmo"
              valor={(doPeriodo.length / diasDeBase).toFixed(1).replace('.', ',')}
              detalhe="leads por dia no período"
            />
            <Cartao
              titulo="Compraram"
              valor={num(doPeriodo.filter((l) => l.comprou).length)}
              detalhe={`${pct1(calcularTaxa(doPeriodo.filter((l) => l.comprou).length, doPeriodo.length))} dos leads do período`}
              tom={doPeriodo.some((l) => l.comprou) ? 'positivo' : 'neutro'}
            />
          </div>
        </Bloco>

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          <Bloco titulo="Qualidade da base" descricao="Quem entrou vale a conversa?">
            <div className="grid grid-cols-3 gap-3">
              <Cartao titulo="Quentes" valor={num(quentes)} detalhe={`nota ${CORTES.quente}+`} tom={quentes ? 'positivo' : 'neutro'} />
              <Cartao titulo="Mornos" valor={num(mornos)} detalhe={`nota ${CORTES.morno} a ${CORTES.quente - 1}`} />
              <Cartao titulo="Frios" valor={num(frios)} detalhe={`abaixo de ${CORTES.morno}`} />
            </div>
            <p className="mt-3 text-[12px]" style={{ color: TEXTO.t3 }}>
              Nota decidida por <b style={{ color: TEXTO.t2 }}>{decide}</b>.{' '}
              {perfil.confianca === 'ok'
                ? `${perfil.compradores} compradores vindos do quiz formam o perfil.`
                : `A semelhança liga sozinha com 8 compradores vindos do quiz (hoje: ${perfil.compradores}).`}{' '}
              <Link href="/quiz/painel/leads" className="underline" style={{ color: TEMA.marcaClaro }}>Ver os leads</Link>
            </p>
          </Bloco>

          <Bloco titulo="Leads por dia" descricao={`Últimos ${diasDaCurva} dias: o ritmo está subindo ou caindo?`}>
            {leads.length ? <CurvaPorDia dias={serie} /> : <Vazio>Nenhum lead ainda.</Vazio>}
          </Bloco>
        </div>

        <Bloco titulo="Onde o funil perde" descricao="Em que degrau a gente some, e quem dá para buscar de volta">
          {degraus.abriram === 0 ? (
            <Vazio>Ninguém abriu o quiz neste período (jornadas de teste não contam).</Vazio>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                {DEGRAUS.map((d, i) => {
                  const anterior = i ? degraus[DEGRAUS[i - 1].chave] : 0;
                  const t = calcularTaxa(degraus[d.chave], anterior);
                  return (
                    <Cartao
                      key={d.chave}
                      titulo={d.rotulo}
                      valor={num(degraus[d.chave])}
                      detalhe={i === 0 ? 'sessões distintas' : `${pct1(t)} do degrau anterior${t.temBase && !t.confiavel ? ' · amostra pequena' : ''}`}
                    />
                  );
                })}
              </div>
              {naoCompraram.length > 0 ? (
                <div className="mt-3">
                  <Cartao
                    titulo="Deixaram o e-mail e não compraram"
                    valor={num(naoCompraram.length)}
                    detalhe={`${num(alcancaveis)} aceitaram receber e-mail: dá para buscar de volta. Lista na aba Leads.`}
                    tom="atencao"
                  />
                </div>
              ) : null}
              <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
                Abriram, chegaram ao e-mail, viram a oferta e clicaram são pessoas no período; deixaram o e-mail são cadastros do período;
                compraram são e-mails de lead do quiz com compra aprovada no período, ou vendas com origem no quiz.
              </p>

              <h3 className="mt-6 text-[13px] font-semibold" style={{ color: TEXTO.t2 }}>Retenção tela a tela</h3>
              {/* Formulário simples (GET): escolhe a versão e, se quiser, outra para comparar. */}
              <form method="get" action="/quiz/painel" className="mt-2 flex flex-wrap items-end gap-2 text-[12px]">
                <input type="hidden" name="dias" value={dias} />
                <label className="grid gap-1" style={{ color: TEXTO.t3 }}>
                  Ver
                  <select name="ver" defaultValue={ver} className="rounded-[8px] px-2 py-1.5" style={{ background: SUPERFICIE.s2, color: TEXTO.t1, border: `1px solid ${SUPERFICIE.linha}` }}>
                    {(Object.keys(VERSOES) as Versao[]).map((v) => (
                      <option key={v} value={v}>{VERSOES[v].rotulo}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1" style={{ color: TEXTO.t3 }}>
                  Comparar com (em cinza)
                  <select name="com" defaultValue={com ?? ''} className="rounded-[8px] px-2 py-1.5" style={{ background: SUPERFICIE.s2, color: TEXTO.t1, border: `1px solid ${SUPERFICIE.linha}` }}>
                    <option value="">Sem comparação</option>
                    {(Object.keys(VERSOES) as Versao[]).map((v) => (
                      <option key={v} value={v}>{VERSOES[v].rotulo}</option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="rounded-[8px] px-3 py-1.5 font-semibold" style={{ background: TEMA.marca, color: '#fff' }}>
                  {com ? 'Comparar' : 'Mostrar'}
                </button>
              </form>
              <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
                Mostrando <b style={{ color: TEXTO.t1 }}>{VERSOES[ver].rotulo}</b> ({num(base)} pessoas)
                {comparada && com ? (
                  <>
                    {' '}contra <b style={{ color: TEXTO.t2 }}>{VERSOES[com].rotulo}</b> ({num(comparada.base)} pessoas, em cinza)
                  </>
                ) : null}
                . O quiz novo está no ar desde {dataHora(QUIZ_2027_DESDE.toISOString())}. As versões A e B (cada visitante caía em uma das duas) foram de {dataHora(ROTEIRO_DESDE.toISOString())} até ali, e a de 03/12 até {dataHora(ROTEIRO_DESDE.toISOString())}.
              </p>
              {curva.length >= 2 ? (
                <>
                  <div className="mt-2">
                    <CurvaRetencao
                      curva={curva}
                      base={base}
                      queda={queda}
                      comparacao={comparada ? curva.map((t) => pctComparada(t)) : undefined}
                    />
                  </div>
                  <p className="mt-2 text-[13px]" style={{ color: TEXTO.t2 }}>
                    {queda ? (
                      <>
                        A maior queda é em <b style={{ color: TEMA.atencao }}>{queda.rotulo}</b>: só {queda.daAnterior}% de quem viu a tela anterior
                        chegou nela ({num(queda.perderam)} saíram ali).
                      </>
                    ) : (
                      'Sem queda para apontar: falta gente (mínimo de 10 na tela anterior) ou ninguém saiu entre duas telas seguidas.'
                    )}
                  </p>
                  <ol className="mt-4 divide-y text-[13px]" style={{ borderColor: SUPERFICIE.linhaFina }}>
                    {curva.map((t, i) => {
                      const outra = pctComparada(t);
                      const dif = comparada ? diferenca.get(t.id) : undefined;
                      return (
                        <li key={t.id} className="grid grid-cols-[28px_1fr_140px_56px_72px_64px_44px] items-center gap-3 py-1.5" style={{ borderColor: SUPERFICIE.linhaFina }}>
                          <span style={{ color: TEXTO.t3 }}>{i + 1}</span>
                          <span className="truncate" title={t.rotulo} style={{ color: queda?.id === t.id ? TEMA.atencao : TEXTO.t1 }}>{t.rotulo}</span>
                          <span
                            title={`${VERSOES[ver].curto}: ${((100 * t.chegaram) / base).toFixed(0)}% de quem abriu${outra !== null && com ? ` · ${VERSOES[com].curto}: ${outra.toFixed(0)}%` : ''}`}
                          >
                            <Barra fracao={t.chegaram / base} fundo={outra === null ? undefined : outra / 100} cor={queda?.id === t.id ? TEMA.atencao : TEMA.marca} />
                          </span>
                          <span className="text-right" style={{ color: TEXTO.t1 }}>{num(t.chegaram)}</span>
                          <span
                            className="text-right tabular-nums"
                            title={com ? `Diferença em pontos percentuais contra ${VERSOES[com].rotulo}` : undefined}
                            style={{ color: dif === undefined || dif === null || Math.abs(dif) < 0.5 ? TEXTO.t3 : dif > 0 ? '#4ADE80' : '#FF6369' }}
                          >
                            {!comparada ? '' : dif === undefined || dif === null ? 'nova' : fmtPp(dif)}
                          </span>
                          <span className="text-right" style={{ color: t.daAnterior !== null && t.daAnterior < 85 ? TEMA.atencao : TEXTO.t3 }}>
                            {t.daAnterior === null ? '' : `${t.daAnterior}%`}
                          </span>
                          <span className="text-right" style={{ color: TEXTO.t3 }} title="Tempo mediano na tela">
                            {t.medianaS === null ? '' : `${t.medianaS}s`}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
                    Barra colorida: quanto de quem abriu o quiz chegou até a tela ou passou dela (funil: nunca sobe).
                    {comparada ? ' Barra cinza por baixo: o mesmo na versão comparada. Coluna em pp: diferença entre as duas (verde subiu, vermelho caiu, "nova" não existe na outra).' : ''}{' '}
                    Depois: pessoas · {comparada ? 'diferença · ' : ''}% de quem chegou à tela anterior (âmbar abaixo de 85%) · tempo mediano na tela.
                    {base < 100 ? ` Ainda são só ${num(base)} pessoas nesta versão: diferenças pequenas podem ser acaso.` : ''}
                    {omitidas.length ? ` ${omitidas.length} tela(s) antes do pico ficaram fora.` : ''}
                  </p>
                  {condicionais.length ? (
                    <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
                      Telas que dependem da resposta (fora da curva, menos gente nelas não é abandono):{' '}
                      {condicionais.map((t) => `${t.rotulo} (${num(t.chegaram)})`).join(' · ')}.
                    </p>
                  ) : null}
                </>
              ) : (
                <Vazio>Ainda não há telas suficientes medidas neste período para desenhar a curva.</Vazio>
              )}
            </>
          )}
        </Bloco>
      </div>
    </>
  );
}
