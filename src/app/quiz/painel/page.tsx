import Link from 'next/link';
import { logado } from '@/lib/quiz-painel';
import { CORTES } from '@/content/quiz-score';
import { CONDICIONAIS, CONDICIONAIS_2027, DEGRAUS, ORDEM, ORDEM_2027, ORDEM_INICIO_ANTIGO, retencaoPorTela, rotuloDaTela2027, rotuloDoRoteiroAnterior, trechoMedido, type TelaDoFunil } from '@/lib/painel/funil';
import { ORDEM_DAS_VERSOES, versaoValida, type VersaoDoQuiz } from '@/lib/painel/versoes';
import { RetencaoPorVersao, type CurvaDaVersao } from './_ui/RetencaoPorVersao';
import { ErroDoPainel, PERIODOS, QUIZ_2027_DESDE, ROTEIRO_ANTERIOR_DESDE, ROTEIRO_DESDE, desde, diasDoPeriodo, lerFunil, lerLeads, lerTelasDoIntervalo, lerVideos, type RetencaoDoVideo } from '@/lib/painel/dados';
import { dataHora } from '@/lib/painel/tempo';
import { calcularTaxa, pct1 } from '@/lib/painel/taxa';
import { serieDiaria } from '@/lib/painel/tempo';
import { SUPERFICIE, TEMA, TEXTO } from '@/lib/painel/tema';
import { Barra, Bloco, Cabeca, Cartao, Erro, Periodo, Vazio, num } from './_ui/Blocos';
import { CurvaDoVideo, CurvaPorDia } from './_ui/Curvas';
import { lerVslsDoFunil, type LeituraDasVsls, type VslDoFunil } from '@/lib/painel/vsls-do-funil';

/** Telas que só aparecem conforme a resposta na versão anterior (até 05/12/2026). */
const CONDICIONAIS_DO_ROTEIRO_ANTERIOR = new Set(['jaTentou', 'dietaAntes', 'impediu', 'dataEvento', 'info-38']);

async function curvaDaVersao(v: VersaoDoQuiz): Promise<{ curva: TelaDoFunil[]; base: number; telas: TelaDoFunil[] }> {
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
  // A curva de TODAS as versões vem junta (os eventos são lidos uma vez só) e a
  // troca de versão acontece no navegador, sem recarregar.
  const ver = versaoValida(busca.ver) ?? 'q2027';
  const comRaw = versaoValida(busca.com);
  const com = comRaw && comRaw !== ver ? comRaw : null;
  const agora = new Date();

  let dados;
  try {
    const [funil, base, curvasLidas, videos, vslsDoFunil] = await Promise.all([
      lerFunil(dias),
      lerLeads(),
      Promise.all(ORDEM_DAS_VERSOES.map((v) => curvaDaVersao(v))),
      lerVideos(['video-mecanismo', 'video-oferta']),
      lerVslsDoFunil(desde(dias, agora)),
    ]);
    const curvas = Object.fromEntries(ORDEM_DAS_VERSOES.map((v, i) => [v, curvasLidas[i]])) as Record<VersaoDoQuiz, CurvaDaVersao>;
    dados = { ...funil, ...base, curvas, videos, vslsDoFunil };
  } catch (e) {
    return <Erro>Não consegui ler o painel: {e instanceof ErroDoPainel ? e.message : 'erro inesperado'}.</Erro>;
  }

  const { degraus, curvas, videos, vslsDoFunil, leads, perfil } = dados;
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
              <RetencaoPorVersao
                curvas={curvas}
                verInicial={ver}
                comInicial={com}
                nota={`O quiz novo está no ar desde ${dataHora(QUIZ_2027_DESDE.toISOString())}. As versões A e B (cada visitante caía em uma das duas) foram de ${dataHora(ROTEIRO_DESDE.toISOString())} até ali, e a anterior, de 03/12 até ${dataHora(ROTEIRO_DESDE.toISOString())}.`}
              />
            </>
          )}
        </Bloco>

        <Bloco titulo="Mini VSLs do quiz novo" descricao="Quanto de cada vídeo as pessoas assistem, e em que segundo elas saem">
          <div className="grid gap-4 lg:grid-cols-2">
            {videos.map((v) => (
              <RetencaoDoVideoUi key={v.id} v={v} />
            ))}
          </div>
          <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
            Cada barra: das pessoas que deram play, quantas ainda estavam assistindo naquele segundo. Play aqui é ligar o som: o vídeo
            tocando mudo sozinho não conta. O quiz marca de 5 em 5 segundos de vídeo assistido (pausar ou voltar não conta de novo).
          </p>
        </Bloco>

        <Bloco titulo="VSLs do upsell e do downsell" descricao="Depois da compra: quem ligou o som, até onde assistiu, quem chegou ao botão e quem comprou (dados do Flameer Player)">
          <VslsDoFunilUi leitura={vslsDoFunil} />
        </Bloco>
      </div>
    </>
  );
}

const ROTULO_DO_VIDEO: Record<string, string> = {
  'video-mecanismo': 'VSL 1: por que o abdômen não aparece',
  'video-oferta': 'VSL 2: a oferta (botão do checkout)',
};

function RetencaoDoVideoUi({ v }: { v: RetencaoDoVideo }) {
  // Uma barra a cada 10 s, para a lista caber.
  const marcos = v.marcos.filter((m) => m.s % 10 === 0);
  return (
    <div className="rounded-[12px] p-3" style={{ background: SUPERFICIE.s2, border: `1px solid ${SUPERFICIE.linha}` }}>
      <h4 className="text-[13px] font-semibold" style={{ color: TEXTO.t1 }}>{ROTULO_DO_VIDEO[v.id] ?? v.id}</h4>
      <p className="mt-1 text-[12px]" style={{ color: TEXTO.t3 }}>
        {num(v.viram)} chegaram ao vídeo · {num(v.deramPlay)} deram play
        {v.viram ? ` (${Math.round((100 * v.deramPlay) / v.viram)}%)` : ''}
        {v.medianaS !== null ? ` · metade parou antes de ${v.medianaS}s` : ''}
      </p>
      {v.deramPlay === 0 ? (
        <p className="mt-2 text-[12px]" style={{ color: TEXTO.t4 }}>Ainda sem ninguém assistindo.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-[12px]">
          {marcos.map((m) => (
            <li key={m.s} className="grid grid-cols-[44px_1fr_64px] items-center gap-2">
              <span style={{ color: TEXTO.t3 }}>{m.s}s</span>
              <Barra fracao={m.sessoes / v.deramPlay} />
              <span className="text-right tabular-nums" style={{ color: TEXTO.t2 }}>
                {Math.round((100 * m.sessoes) / v.deramPlay)}% · {num(m.sessoes)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VslsDoFunilUi({ leitura }: { leitura: LeituraDasVsls }) {
  if (!leitura.configurado) return <Vazio>Falta a chave de leitura do Flameer Player (FLAMEER_LEITURA_TOKEN) na Vercel.</Vazio>;
  if ('erro' in leitura) return <Vazio>Não consegui ler as métricas do Flameer Player ({leitura.erro}).</Vazio>;
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        {leitura.vsls.map((v) => (
          <VslDoFunilUi key={v.id} v={v} />
        ))}
      </div>
      <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
        Visitas: quem abriu a página (só chega lá quem acabou de comprar o Desafio). A curva é a % de quem ligou o som ainda assistindo em cada
        segundo; as linhas tracejadas marcam quando o botão de compra e o &quot;não quero&quot; aparecem. Vendas: as que a Cakto avisou ao player.
      </p>
    </>
  );
}

function VslDoFunilUi({ v }: { v: VslDoFunil }) {
  const pct = (n: number, de: number) => (de ? ` (${Math.round((100 * n) / de)}%)` : '');
  const minuto = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return (
    <div className="rounded-[12px] p-3" style={{ background: SUPERFICIE.s2, border: `1px solid ${SUPERFICIE.linha}` }}>
      <h4 className="text-[13px] font-semibold" style={{ color: TEXTO.t1 }}>{v.rotulo}</h4>
      <p className="mt-1 text-[12px]" style={{ color: TEXTO.t3 }}>
        {num(v.visitas)} visitas · {num(v.ligaramSom)} ligaram o som{pct(v.ligaramSom, v.visitas)}
        {v.mediaSegundos !== null ? ` · média de ${minuto(v.mediaSegundos)} assistidos` : ''}
      </p>
      <p className="mt-1 text-[12px]" style={{ color: TEXTO.t3 }}>
        {num(v.chegaramAoBotao)} chegaram ao botão{pct(v.chegaramAoBotao, v.ligaramSom)} · {num(v.foramAteOFim)} até o fim · {num(v.clicaram)} clicaram
        {' · '}
        <span style={{ color: v.venderam ? TEMA.positivo : TEXTO.t3 }}>
          {num(v.venderam)} compraram{pct(v.venderam, v.visitas)}
        </span>
      </p>
      {v.curva.length >= 2 ? (
        <div className="mt-2">
          <CurvaDoVideo pontos={v.curva} duracao={null} marcas={v.marcas} />
        </div>
      ) : (
        <p className="mt-2 text-[12px]" style={{ color: TEXTO.t4 }}>Ainda sem ninguém assistindo com som no período.</p>
      )}
    </div>
  );
}
