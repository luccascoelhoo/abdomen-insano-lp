import Link from 'next/link';
import { logado } from '@/lib/quiz-painel';
import { ErroDoPainel, PERIODOS, diasDoPeriodo } from '@/lib/painel/dados';
import {
  lerDetalheDoVideo,
  lerResumoDoPlayer,
  pctNoSegundo,
  relogio,
  videosConhecidos,
  type DetalheDoVideo,
  type ResumoDoVideo,
} from '@/lib/painel/player';
import { SUPERFICIE, TEMA, TEXTO } from '@/lib/painel/tema';
import { dataHora, tempoRelativo } from '@/lib/painel/tempo';
import { Barra, Bloco, Cabeca, Cartao, Erro, Periodo, Vazio, num } from '../_ui/Blocos';
import { CurvaDoVideo } from '../_ui/Curvas';

/**
 * Player: as VSLs que tocam no NOSSO player (Player Insano). Quantos ligam o
 * som, até onde assistem, quantos chegam ao pitch e ao fim, e o teste A/B.
 * As VSLs que ainda tocam no VTurb não aparecem aqui: os números delas ficam
 * no painel do VTurb.
 */

const pct = (parte: number, todo: number) => (todo > 0 ? Math.round((100 * parte) / todo) : 0);

export default async function Player({ searchParams }: { searchParams: Promise<{ dias?: string; video?: string }> }) {
  if (!(await logado())) return null;
  const params = await searchParams;
  const dias = diasDoPeriodo(params.dias);
  const agora = new Date();
  const conhecidos = videosConhecidos();
  const nomeDe = (id: string) => conhecidos.get(id)?.nome ?? id;

  let resumo;
  try {
    resumo = await lerResumoDoPlayer(dias);
  } catch (e) {
    return <Erro>Não consegui ler as métricas do player: {e instanceof ErroDoPainel ? e.message : 'erro inesperado'}.</Erro>;
  }

  const cabeca = (sub: string) => (
    <Cabeca
      titulo="Player"
      sub={sub}
      lidoEm={agora}
      acoes={<Periodo base="/quiz/painel/player" atual={dias} opcoes={PERIODOS} extra={params.video ? `&video=${encodeURIComponent(params.video)}` : ''} />}
    />
  );

  if (resumo.estado === 'pendente') {
    return (
      <>
        {cabeca('As VSLs no nosso player: som, retenção, pitch e teste A/B')}
        <Bloco titulo="Ainda sem medição" descricao={resumo.motivo}>
          <ol className="list-decimal space-y-2 pl-5 text-[13px]" style={{ color: TEXTO.t2 }}>
            <li>Aplicar <code>supabase/player_eventos.sql</code> no Supabase (cria a tabela e as funções desta aba).</li>
            <li>Ligar <code>PLAYER_GRAVAR=1</code> na Vercel.</li>
            <li>Trocar uma página do funil para o nosso player (<code>vsl.proprio</code> em <code>src/content/desafio.ts</code>).</li>
          </ol>
          <p className="mt-3 text-[12px]" style={{ color: TEXTO.t3 }}>
            Hoje as VSLs do upsell e do downsell ainda tocam no VTurb: os números delas ficam no painel do VTurb.
          </p>
        </Bloco>
      </>
    );
  }

  const videos = resumo.dados;
  if (videos.length === 0) {
    return (
      <>
        {cabeca('As VSLs no nosso player: som, retenção, pitch e teste A/B')}
        <Vazio>Nenhuma visita a um vídeo do nosso player neste período.</Vazio>
      </>
    );
  }

  const escolhido = videos.find((v) => v.video === params.video) ?? videos[0];
  let detalhe: DetalheDoVideo | null = null;
  let erroDetalhe: string | null = null;
  try {
    const d = await lerDetalheDoVideo(escolhido.video, dias);
    if (d.estado === 'ok') detalhe = d.dados;
    else erroDetalhe = d.motivo;
  } catch (e) {
    erroDetalhe = e instanceof ErroDoPainel ? e.message : 'erro inesperado';
  }

  const total = videos.reduce((s, v) => s + v.sessoes, 0);

  return (
    <>
      {cabeca(`${num(total)} visita${total === 1 ? '' : 's'} a vídeos do nosso player no período`)}
      <div className="space-y-4 sm:space-y-6">
        <Bloco titulo="Vídeos" descricao="Clique num vídeo para ver a retenção dele">
          <TabelaDeVideos videos={videos} escolhido={escolhido.video} dias={dias} nomeDe={nomeDe} agora={agora} />
        </Bloco>
        <DetalheVideo
          resumo={escolhido}
          nome={nomeDe(escolhido.video)}
          conhecido={conhecidos.get(escolhido.video)}
          detalhe={detalhe}
          erro={erroDetalhe}
        />
      </div>
    </>
  );
}

function TabelaDeVideos({
  videos,
  escolhido,
  dias,
  nomeDe,
  agora,
}: {
  videos: ResumoDoVideo[];
  escolhido: string;
  dias: number;
  nomeDe: (id: string) => string;
  agora: Date;
}) {
  const colunas = 'grid-cols-[1fr_80px_90px_110px_90px_110px]';
  return (
    <div className="overflow-x-auto text-[13px]">
      <div className="min-w-[620px]">
        <div className={`grid ${colunas} gap-3 px-3 py-2 text-[11px] uppercase tracking-[0.06em]`} style={{ color: TEXTO.t3, background: SUPERFICIE.s2 }}>
          <span>Vídeo</span>
          <span className="text-right">Visitas</span>
          <span className="text-right">Com som</span>
          <span className="text-right">Média assistida</span>
          <span className="text-right">Até o fim</span>
          <span className="text-right">Último</span>
        </div>
        {videos.map((v) => {
          const ativo = v.video === escolhido;
          return (
            <Link
              key={v.video}
              href={`/quiz/painel/player?dias=${dias}&video=${encodeURIComponent(v.video)}`}
              aria-current={ativo ? 'true' : undefined}
              className={`grid ${colunas} gap-3 border-b px-3 py-2`}
              style={{ borderColor: SUPERFICIE.linhaFina, background: ativo ? SUPERFICIE.s3 : undefined, boxShadow: ativo ? `inset 2px 0 0 ${TEMA.marca}` : undefined }}
            >
              <span className="truncate" style={{ color: TEXTO.t1 }} title={v.video}>{nomeDe(v.video)}</span>
              <span className="text-right tabular-nums" style={{ color: TEXTO.t2 }}>{num(v.sessoes)}</span>
              <span className="text-right tabular-nums" style={{ color: TEXTO.t2 }}>{pct(v.sessoesSom, v.sessoes)}%</span>
              <span className="text-right tabular-nums" style={{ color: TEXTO.t2 }}>{relogio(v.mediaSegundos)}</span>
              <span className="text-right tabular-nums" style={{ color: TEXTO.t2 }}>{pct(v.sessoesFim, v.sessoesSom)}%</span>
              <span className="text-right" style={{ color: TEXTO.t3 }} title={dataHora(v.ultimo)}>{v.ultimo ? tempoRelativo(new Date(v.ultimo), agora) : '—'}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function DetalheVideo({
  resumo,
  nome,
  conhecido,
  detalhe,
  erro,
}: {
  resumo: ResumoDoVideo;
  nome: string;
  conhecido?: { pitch: number | null; recusa: number | null; duracao: number | null };
  detalhe: DetalheDoVideo | null;
  erro: string | null;
}) {
  const pitch = conhecido?.pitch ?? null;
  const noPitch = detalhe && pitch !== null ? pctNoSegundo(detalhe.curva, pitch) : null;
  const marcas = [
    ...(pitch !== null ? [{ segundo: pitch, rotulo: 'pitch' }] : []),
    ...(conhecido?.recusa ? [{ segundo: conhecido.recusa, rotulo: '"não quero"' }] : []),
  ];

  return (
    <Bloco titulo={nome} descricao={`Id do vídeo: ${resumo.video}`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao titulo="Visitas" valor={num(resumo.sessoes)} detalhe="o player apareceu na tela" />
        <Cartao
          titulo="Ligaram o som"
          valor={`${pct(resumo.sessoesSom, resumo.sessoes)}%`}
          detalhe={`${num(resumo.sessoesSom)} de ${num(resumo.sessoes)} · o resto viu só o autoplay mudo`}
          tom={resumo.sessoes ? (pct(resumo.sessoesSom, resumo.sessoes) >= 30 ? 'positivo' : 'atencao') : 'neutro'}
        />
        <Cartao
          titulo="Chegaram ao pitch"
          valor={noPitch === null ? '—' : `${Math.round(noPitch)}%`}
          detalhe={pitch === null ? 'pitch não cadastrado para este vídeo' : `de quem ligou o som, até ${relogio(pitch)}`}
        />
        <Cartao
          titulo="Até o fim"
          valor={`${pct(resumo.sessoesFim, resumo.sessoesSom)}%`}
          detalhe={`de quem ligou o som · média assistida ${relogio(resumo.mediaSegundos)}`}
        />
      </div>

      <div className="mt-5">
        <p className="mb-2 text-[12px]" style={{ color: TEXTO.t3 }}>
          Retenção com som: % de quem ligou o som que ainda estava assistindo em cada ponto do vídeo (tempo de conteúdo, como os marcos do player).
        </p>
        {erro ? (
          <Erro>Não consegui ler a retenção: {erro}</Erro>
        ) : detalhe && detalhe.curva.length >= 2 ? (
          <CurvaDoVideo pontos={detalhe.curva.map((p) => ({ segundo: p.segundo, pct: p.pctDosComSom }))} duracao={conhecido?.duracao ?? null} marcas={marcas} />
        ) : (
          <Vazio>Pouca gente ligou o som neste período para desenhar a curva.</Vazio>
        )}
      </div>

      {detalhe && detalhe.variantes.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.09em]" style={{ color: TEXTO.t3 }}>Teste A/B</h3>
          <p className="mt-1 text-[12px]" style={{ color: TEXTO.t3 }}>
            Espere volume antes de decidir. Para encerrar, fixe a vencedora em <code>teste.vencedora</code>.
          </p>
          <ul className="mt-3 space-y-3 text-[13px]">
            {detalhe.variantes.map((v) => (
              <li key={v.variante} className="grid grid-cols-[minmax(120px,1fr)_minmax(120px,2fr)] items-center gap-3 sm:grid-cols-[180px_1fr_auto]">
                <span className="truncate font-medium" style={{ color: TEXTO.t1 }}>{v.variante}</span>
                <Barra fracao={v.pctSom / 100} />
                <span className="col-span-2 text-[12px] tabular-nums sm:col-span-1 sm:text-right" style={{ color: TEXTO.t2 }}>
                  {num(v.sessoes)} visitas · {Math.round(v.pctSom)}% som · {Math.round(v.pctMarco)}% marco · {Math.round(v.pctFim)}% fim · {relogio(v.mediaSegundos)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Bloco>
  );
}
