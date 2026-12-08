import { logado } from '@/lib/quiz-painel';
import { ErroDoPainel, PERIODOS, desde, diasDoPeriodo, lerLeads } from '@/lib/painel/dados';
import { OPCOES_DO_QUIZ_NOVO, PERGUNTAS } from '@/lib/painel/respostas';
import { TEXTO } from '@/lib/painel/tema';
import { versaoValida } from '@/lib/painel/versoes';
import { Cabeca, Erro, Periodo, Vazio, num } from '../_ui/Blocos';
import { RespostasPorVersao, type LeadDasRespostas } from './RespostasPorVersao';

/**
 * Como a base respondeu cada pergunta, e de onde ela veio, separado pela versão
 * do quiz (a troca de versão é no navegador). Compradores ao lado, quando houver.
 */
export default async function Respostas({ searchParams }: { searchParams: Promise<{ dias?: string; versao?: string }> }) {
  if (!(await logado())) return null;
  const busca = await searchParams;
  const dias = diasDoPeriodo(busca.dias);
  const versaoInicial = busca.versao === 'todas' ? 'todas' : (versaoValida(busca.versao) ?? 'q2027');
  const agora = new Date();
  let base;
  try {
    base = await lerLeads();
  } catch (e) {
    return <Erro>Não consegui ler as respostas: {e instanceof ErroDoPainel ? e.message : 'erro inesperado'}.</Erro>;
  }
  const inicio = desde(dias, agora).getTime();
  const leads: LeadDasRespostas[] = base.leads
    .filter((l) => new Date(l.criadoEm).getTime() >= inicio)
    .map((l) => ({
      versao: l.versao,
      comprou: l.comprou,
      respostas: l.respostas,
      origem: l.utm.utm_source
        ? `${l.utm.utm_source}${l.utm.utm_medium ? ' · ' + l.utm.utm_medium.split('|')[0] : ''}`
        : l.utm.fbclid
          ? 'Meta, sem UTM (só fbclid)'
          : 'Direto / sem origem',
    }));

  return (
    <>
      <Cabeca
        titulo="Respostas"
        sub={`${num(leads.length)} leads no período, de todas as versões`}
        lidoEm={agora}
        acoes={<Periodo base="/quiz/painel/respostas" atual={dias} opcoes={PERIODOS} extra={versaoInicial === 'q2027' ? '' : `&versao=${versaoInicial}`} />}
      />
      {leads.length === 0 ? (
        <Vazio>Nenhum lead neste período.</Vazio>
      ) : (
        <RespostasPorVersao leads={leads} perguntas={PERGUNTAS} opcoesDoQuizNovo={OPCOES_DO_QUIZ_NOVO} versaoInicial={versaoInicial} />
      )}
      <p className="mt-4 text-[12px]" style={{ color: TEXTO.t3 }}>
        Jornadas de teste não entram. A versão vem da marca que o lead levou ao deixar o e-mail (e, nos leads mais antigos, da data).
      </p>
    </>
  );
}
