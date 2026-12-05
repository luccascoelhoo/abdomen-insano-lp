import Link from 'next/link';
import { logado } from '@/lib/quiz-painel';
import { CORTES } from '@/content/quiz-score';
import { CONDICIONAIS, DEGRAUS, ORDEM, ORDEM_INICIO_ANTIGO, comparacaoComAnterior, maiorQueda, retencaoPorTela, rotuloDoRoteiroAnterior, trechoMedido } from '@/lib/painel/funil';
import { ErroDoPainel, PERIODOS, ROTEIRO_ANTERIOR_DESDE, ROTEIRO_DESDE, comecoDe, desde, diasDoPeriodo, lerFunil, lerLeads, lerTelasDoIntervalo, roteiroDe } from '@/lib/painel/dados';
import { dataHora } from '@/lib/painel/tempo';
import { calcularTaxa, pct1 } from '@/lib/painel/taxa';
import { serieDiaria } from '@/lib/painel/tempo';
import { SUPERFICIE, TEMA, TEXTO } from '@/lib/painel/tema';
import { Barra, Bloco, Cabeca, Cartao, Erro, Periodo, Vazio, num } from './_ui/Blocos';
import { CurvaPorDia, CurvaRetencao } from './_ui/Curvas';

/** Telas que só aparecem conforme a resposta no roteiro anterior (até 05/12/2026). */
const CONDICIONAIS_DO_ROTEIRO_ANTERIOR = new Set(['jaTentou', 'dietaAntes', 'impediu', 'dataEvento', 'info-38']);

export default async function Painel({ searchParams }: { searchParams: Promise<{ dias?: string; roteiro?: string; comeco?: string }> }) {
  // O layout só esconde a tela: a página ainda seria executada. Sem sessão, não lê nada.
  if (!(await logado())) return null;
  const busca = await searchParams;
  const dias = diasDoPeriodo(busca.dias);
  // A curva tela a tela é de UM roteiro por vez (antes ou depois da mudança de
  // ordem) e, no atual, de UMA variante do começo do teste A/B.
  const roteiro = roteiroDe(busca.roteiro);
  const comeco = comecoDe(busca.comeco);
  const agora = new Date();
  const inicioDoPeriodo = desde(dias, agora);
  const deCurva = roteiro === 'atual' ? new Date(Math.max(inicioDoPeriodo.getTime(), ROTEIRO_DESDE.getTime())) : inicioDoPeriodo;
  const ateCurva = roteiro === 'atual' ? null : ROTEIRO_DESDE;

  let dados;
  try {
    const [funil, base, linhasDaCurva, linhasAntes] = await Promise.all([
      lerFunil(dias),
      lerLeads(),
      deCurva < (ateCurva ?? agora) ? lerTelasDoIntervalo(
            deCurva,
            ateCurva,
            roteiro === 'atual' ? comeco : null,
            roteiro === 'atual' ? (comeco === 'antigo' ? ORDEM_INICIO_ANTIGO : ORDEM) : [],
            roteiro === 'atual' ? CONDICIONAIS : CONDICIONAIS_DO_ROTEIRO_ANTERIOR,
          ) : Promise.resolve([]),
      // Base da comparação "vs. antes": o roteiro anterior inteiro.
      roteiro === 'atual'
        ? lerTelasDoIntervalo(ROTEIRO_ANTERIOR_DESDE, ROTEIRO_DESDE, null, [], CONDICIONAIS_DO_ROTEIRO_ANTERIOR)
        : Promise.resolve([]),
    ]);
    dados = { ...funil, ...base, linhasDaCurva, linhasAntes };
  } catch (e) {
    return <Erro>Não consegui ler o painel: {e instanceof ErroDoPainel ? e.message : 'erro inesperado'}.</Erro>;
  }

  const { degraus, linhasDaCurva: linhas, linhasAntes, leads, perfil } = dados;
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

  const telas =
    roteiro === 'atual'
      ? retencaoPorTela(linhas, CONDICIONAIS, comeco === 'antigo' ? ORDEM_INICIO_ANTIGO : ORDEM)
      : retencaoPorTela(linhas, CONDICIONAIS_DO_ROTEIRO_ANTERIOR, []).map((t) => ({ ...t, rotulo: rotuloDoRoteiroAnterior(t.id) }));
  const link = (r: string, c: string) => `/quiz/painel?dias=${dias}&roteiro=${r}&comeco=${c}`;
  const { curva, base, omitidas } = trechoMedido(telas);
  const antes = trechoMedido(
    retencaoPorTela(linhasAntes, CONDICIONAIS_DO_ROTEIRO_ANTERIOR, []).map((t) => ({ ...t, rotulo: rotuloDoRoteiroAnterior(t.id) })),
  );
  const vsAntes = roteiro === 'atual' ? comparacaoComAnterior(curva, base, antes.curva, antes.base) : new Map<string, number | null>();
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
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                {[
                  { r: 'atual', rotulo: `Roteiro atual (desde ${dataHora(ROTEIRO_DESDE.toISOString())})` },
                  { r: 'anterior', rotulo: 'Roteiro anterior' },
                ].map((o) => (
                  <Link
                    key={o.r}
                    href={link(o.r, comeco)}
                    className="rounded-[8px] px-2.5 py-1"
                    style={{ border: `1px solid ${roteiro === o.r ? TEMA.marca : SUPERFICIE.linha}`, color: roteiro === o.r ? TEXTO.t1 : TEXTO.t3 }}
                  >
                    {o.rotulo}
                  </Link>
                ))}
                {roteiro === 'atual' &&
                  [
                    { c: 'novo', rotulo: 'Começo novo (capa com pergunta)' },
                    { c: 'antigo', rotulo: 'Começo antigo (capa com botão)' },
                  ].map((o) => (
                    <Link
                      key={o.c}
                      href={link('atual', o.c)}
                      className="rounded-[8px] px-2.5 py-1"
                      style={{ border: `1px solid ${comeco === o.c ? TEMA.marca : SUPERFICIE.linha}`, color: comeco === o.c ? TEXTO.t1 : TEXTO.t3 }}
                    >
                      {o.rotulo}
                    </Link>
                  ))}
              </div>
              <p className="mt-1 text-[12px]" style={{ color: TEXTO.t3 }}>
                {roteiro === 'atual'
                  ? 'A curva conta só quem entrou depois da mudança de ordem, separada pela variante do teste A/B. Os números do topo seguem o período escolhido.'
                  : 'A curva conta só quem entrou antes da mudança de ordem de 05/12 (o roteiro antigo, com as telas de projeção e plano).'}
              </p>
              {curva.length >= 2 ? (
                <>
                  <div className="mt-2">
                    <CurvaRetencao curva={curva} base={base} queda={queda} />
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
                    {curva.map((t, i) => (
                      <li key={t.id} className="grid grid-cols-[28px_1fr_120px_64px_72px_80px_48px] items-center gap-3 py-1.5" style={{ borderColor: SUPERFICIE.linhaFina }}>
                        <span style={{ color: TEXTO.t3 }}>{i + 1}</span>
                        <span className="truncate" title={t.rotulo} style={{ color: queda?.id === t.id ? TEMA.atencao : TEXTO.t1 }}>{t.rotulo}</span>
                        <Barra fracao={t.chegaram / base} cor={queda?.id === t.id ? TEMA.atencao : TEMA.marca} />
                        <span className="text-right" style={{ color: TEXTO.t1 }}>{num(t.chegaram)}</span>
                        <span
                          className="text-right tabular-nums"
                          title="Diferença, em pontos percentuais, no % de quem abriu o quiz e chegou a esta tela, contra o roteiro anterior"
                          style={{
                            color: (() => {
                              const v = vsAntes.get(t.id);
                              return v === undefined || v === null || Math.abs(v) < 0.5 ? TEXTO.t3 : v > 0 ? '#4ADE80' : '#FF6369';
                            })(),
                          }}
                        >
                          {roteiro !== 'atual' ? '' : (() => {
                            const v = vsAntes.get(t.id);
                            return v === undefined || v === null ? 'nova' : fmtPp(v);
                          })()}
                        </span>
                        <span className="text-right" style={{ color: t.daAnterior !== null && t.daAnterior < 85 ? TEMA.atencao : TEXTO.t3 }}>
                          {t.daAnterior === null ? '' : `${t.daAnterior}%`}
                        </span>
                        <span className="text-right" style={{ color: TEXTO.t3 }} title="Tempo mediano na tela">
                          {t.medianaS === null ? '' : `${t.medianaS}s`}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
                    Colunas: pessoas que chegaram até a tela ou passaram dela (funil: nunca sobe)
                    {roteiro === 'atual'
                      ? ` · vs. antes: quanto do total que abriu o quiz chegou à tela, contra o roteiro anterior (${num(antes.base)} pessoas de 03/12 a 05/12), em pontos percentuais; verde subiu, vermelho caiu, "nova" não existia antes`
                      : ''}{' '}
                    · % de quem chegou à tela comum anterior (âmbar abaixo de 85%) · tempo mediano na tela.
                    {roteiro === 'atual' && base < 100 ? ` Ainda são só ${num(base)} pessoas no roteiro atual: diferenças pequenas podem ser acaso.` : ''}
                    {omitidas.length ? ` ${omitidas.length} tela(s) antes do pico ficaram fora: rastro de antes da medição completa.` : ''}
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
