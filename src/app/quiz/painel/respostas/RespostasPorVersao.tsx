'use client';

import { useState } from 'react';
import type { Pergunta, RespostasDoQuiz } from '@/lib/painel/respostas';
import { SUPERFICIE, TEMA, TEXTO } from '@/lib/painel/tema';
import { ORDEM_DAS_VERSOES, VERSOES_DO_QUIZ, type VersaoDoQuiz } from '@/lib/painel/versoes';
import { Barra, Bloco, Vazio, num } from '../_ui/Blocos';

export type LeadDasRespostas = {
  versao: VersaoDoQuiz;
  comprou: boolean;
  origem: string;
  respostas: RespostasDoQuiz;
};

/**
 * As respostas separadas pela versão do quiz que a pessoa fez (pedido de
 * 08/12/2026): trocar a versão é na hora, sem recarregar. Cada versão mostra só
 * as perguntas que existem nela (as que os leads dela responderam).
 */
export function RespostasPorVersao({
  leads,
  perguntas,
  opcoesDoQuizNovo,
  versaoInicial,
}: {
  leads: LeadDasRespostas[];
  perguntas: Pergunta[];
  /** As opções de cada pergunta no quiz novo: nessa versão, só elas aparecem. */
  opcoesDoQuizNovo: Record<string, string[]>;
  versaoInicial: VersaoDoQuiz | 'todas';
}) {
  const [versao, setVersao] = useState<VersaoDoQuiz | 'todas'>(versaoInicial);
  const escolher = (v: VersaoDoQuiz | 'todas') => {
    setVersao(v);
    const url = new URL(window.location.href);
    if (v === 'todas') url.searchParams.delete('versao');
    else url.searchParams.set('versao', v);
    window.history.replaceState(null, '', url);
  };

  const daVersao = versao === 'todas' ? leads : leads.filter((l) => l.versao === versao);
  const compradores = daVersao.filter((l) => l.comprou);
  const contagem = (v: VersaoDoQuiz) => leads.filter((l) => l.versao === v).length;

  const origens = new Map<string, number>();
  for (const l of daVersao) origens.set(l.origem, (origens.get(l.origem) ?? 0) + 1);

  const abas: { v: VersaoDoQuiz | 'todas'; rotulo: string; n: number }[] = [
    ...ORDEM_DAS_VERSOES.map((v) => ({ v, rotulo: VERSOES_DO_QUIZ[v].rotulo, n: contagem(v) })),
    { v: 'todas' as const, rotulo: 'Todas as versões', n: leads.length },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap gap-2 text-[12px]" role="group" aria-label="Versão do quiz">
        {abas.map((a) => {
          const ativo = a.v === versao;
          return (
            <button
              key={a.v}
              type="button"
              onClick={() => escolher(a.v)}
              aria-pressed={ativo}
              className="rounded-[9px] border px-3 py-1.5 font-medium"
              style={{
                borderColor: ativo ? TEMA.marca : SUPERFICIE.linha,
                background: ativo ? SUPERFICIE.s3 : 'transparent',
                color: ativo ? TEXTO.t1 : TEXTO.t3,
              }}
            >
              {a.rotulo} · {num(a.n)}
            </button>
          );
        })}
      </div>

      {daVersao.length === 0 ? (
        <Vazio>Nenhum lead desta versão no período.</Vazio>
      ) : (
        <>
          <p className="text-[13px]" style={{ color: TEXTO.t2 }}>
            {num(daVersao.length)} leads{compradores.length ? ` · ${num(compradores.length)} compraram` : ''}
          </p>
          <Bloco titulo="Origem do tráfego" descricao="De onde vieram os leads desta versão">
            <ul className="space-y-2 text-[13px]">
              {[...origens]
                .sort((a, b) => b[1] - a[1])
                .map(([o, n]) => (
                  <li key={o} className="grid grid-cols-[1fr_160px_70px] items-center gap-3">
                    <span className="truncate" style={{ color: TEXTO.t1 }}>
                      {o}
                    </span>
                    <Barra fracao={n / daVersao.length} />
                    <span className="text-right" style={{ color: TEXTO.t2 }}>
                      {num(n)} · {Math.round((100 * n) / daVersao.length)}%
                    </span>
                  </li>
                ))}
            </ul>
          </Bloco>
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            {perguntas.map((p) => {
              const responderam = daVersao.filter((l) => l.respostas[p.chave] !== undefined);
              if (responderam.length === 0) return null;
              // Texto livre (o "Falta alguma coisa"): a lista do que escreveram.
              if (Object.keys(p.opcoes).length === 0) {
                return (
                  <Bloco key={p.chave} titulo={p.titulo} descricao={`${num(responderam.length)} escreveram`}>
                    <ul className="space-y-2 text-[13px]">
                      {responderam.map((l, i) => (
                        <li key={i} style={{ color: TEXTO.t1 }}>
                          “{String(l.respostas[p.chave])}”
                        </li>
                      ))}
                    </ul>
                  </Bloco>
                );
              }
              const compr = compradores.filter((l) => l.respostas[p.chave] !== undefined);
              const conta = (grupo: LeadDasRespostas[], v: string) =>
                grupo.filter((l) => {
                  const r = l.respostas[p.chave];
                  return Array.isArray(r) ? r.includes(v) : r === v;
                }).length;
              // No quiz novo, as opções dele (mesmo as que ninguém marcou ainda); nas
              // outras versões, as que alguém marcou (a mesma chave pode ter opções dos dois roteiros).
              const doQuizNovo = versao === 'q2027' ? opcoesDoQuizNovo[p.chave] : undefined;
              const opcoes = Object.entries(p.opcoes).filter(([v]) => (doQuizNovo ? doQuizNovo.includes(v) : conta(responderam, v) > 0));
              return (
                <Bloco
                  key={p.chave}
                  titulo={p.titulo}
                  descricao={`${num(responderam.length)} responderam${p.multipla ? ' · várias respostas por pessoa' : ''}`}
                >
                  <ul className="space-y-2 text-[13px]">
                    {opcoes.map(([v, rotulo]) => {
                      const n = conta(responderam, v);
                      const nb = conta(compr, v);
                      return (
                        <li key={v} className="grid grid-cols-[1fr_120px_72px] items-center gap-3">
                          <span style={{ color: n ? TEXTO.t1 : TEXTO.t4 }}>{rotulo}</span>
                          <Barra fracao={n / responderam.length} />
                          <span className="text-right tabular-nums" style={{ color: TEXTO.t2 }}>
                            {Math.round((100 * n) / responderam.length)}%
                            {compr.length ? (
                              <span style={{ color: TEMA.positivo }} title="Entre os que compraram">
                                {' '}
                                {Math.round((100 * nb) / compr.length)}%
                              </span>
                            ) : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </Bloco>
              );
            })}
          </div>
          {compradores.length ? (
            <p className="text-[12px]" style={{ color: TEXTO.t3 }}>
              Em verde, a mesma resposta entre os que compraram.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
