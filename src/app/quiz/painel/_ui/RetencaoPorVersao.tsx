'use client';

import { useMemo, useState } from 'react';
import { comparacaoComAnterior, maiorQueda } from '@/lib/painel/comparar';
import type { TelaDoFunil } from '@/lib/painel/funil';
import { SUPERFICIE, TEMA, TEXTO } from '@/lib/painel/tema';
import { ORDEM_DAS_VERSOES, VERSOES_DO_QUIZ, type VersaoDoQuiz } from '@/lib/painel/versoes';
import { Barra, Vazio, num } from './Blocos';
import { CurvaRetencao } from './Curvas';

export type CurvaDaVersao = { curva: TelaDoFunil[]; base: number; telas: TelaDoFunil[] };

/**
 * A retenção tela a tela de TODAS as versões já chega pronta do servidor; trocar
 * a versão ou a comparação é só trocar o que está na tela, sem recarregar a
 * página (pedido de 08/12/2026). A escolha vai para a URL, para o link valer.
 */
export function RetencaoPorVersao({
  curvas,
  verInicial,
  comInicial,
  nota,
}: {
  curvas: Record<VersaoDoQuiz, CurvaDaVersao>;
  verInicial: VersaoDoQuiz;
  comInicial: VersaoDoQuiz | null;
  /** Frase das datas de cada versão (montada no servidor, no fuso de Brasília). */
  nota: string;
}) {
  const [ver, setVer] = useState<VersaoDoQuiz>(verInicial);
  const [comEscolhida, setCom] = useState<VersaoDoQuiz | null>(comInicial);
  const com = comEscolhida && comEscolhida !== ver ? comEscolhida : null;

  const mudar = (v: VersaoDoQuiz, c: VersaoDoQuiz | null) => {
    setVer(v);
    setCom(c);
    const url = new URL(window.location.href);
    url.searchParams.set('ver', v);
    if (c && c !== v) url.searchParams.set('com', c);
    else url.searchParams.delete('com');
    window.history.replaceState(null, '', url);
  };

  const { curva, base, telas } = curvas[ver];
  const comparada = com ? curvas[com] : null;
  // Versões com as mesmas telas (A x B) comparam tela a tela. Roteiros diferentes
  // (quiz novo x anteriores) não têm telas em comum: casar pelo nome deixava a
  // linha cinza cheia de buracos. Aí a comparação é pela POSIÇÃO no caminho
  // (a mesma fração do quiz: o começo com o começo, o fim com o fim).
  const porPosicao = useMemo(() => {
    if (!comparada) return false;
    const norm = (x: string) => x.toLowerCase().replace(/\s+/g, ' ').trim();
    const ids = new Set(comparada.curva.map((t) => t.id));
    const nomes = new Set(comparada.curva.map((t) => norm(t.rotulo)));
    const comuns = curva.filter((t) => ids.has(t.id) || nomes.has(norm(t.rotulo))).length;
    return comuns < curva.length / 2;
  }, [curva, comparada]);
  const diferenca = useMemo(() => {
    if (!comparada) return new Map<string, number | null>();
    if (!porPosicao) return comparacaoComAnterior(curva, base, comparada.curva, comparada.base);
    const n = curva.length;
    const m = comparada.curva.length;
    const out = new Map<string, number | null>();
    curva.forEach((t, i) => {
      if (!m || !comparada.base || !base) return out.set(t.id, null);
      const j = n > 1 ? Math.round((i * (m - 1)) / (n - 1)) : 0;
      const outra = (100 * comparada.curva[j].chegaram) / comparada.base;
      out.set(t.id, Math.round(((100 * t.chegaram) / base - outra) * 10) / 10);
    });
    return out;
  }, [curva, base, comparada, porPosicao]);
  const pctComparada = (t: TelaDoFunil): number | null => {
    const d = diferenca.get(t.id);
    return d === undefined || d === null || !base ? null : (100 * t.chegaram) / base - d;
  };
  const fmtPp = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1).replace('.', ',')} pp`;
  const queda = maiorQueda(telas);
  const condicionais = telas.filter((t) => t.condicional);
  const estiloSelect = { background: SUPERFICIE.s2, color: TEXTO.t1, border: `1px solid ${SUPERFICIE.linha}` };

  return (
    <>
      <div className="mt-2 flex flex-wrap items-end gap-2 text-[12px]">
        <label className="grid gap-1" style={{ color: TEXTO.t3 }}>
          Ver
          <select value={ver} onChange={(e) => mudar(e.target.value as VersaoDoQuiz, comEscolhida)} className="rounded-[8px] px-2 py-1.5" style={estiloSelect}>
            {ORDEM_DAS_VERSOES.map((v) => (
              <option key={v} value={v}>
                {VERSOES_DO_QUIZ[v].rotulo} · {num(curvas[v].base)} pessoas
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1" style={{ color: TEXTO.t3 }}>
          Comparar com (em cinza)
          <select
            value={com ?? ''}
            onChange={(e) => mudar(ver, (e.target.value || null) as VersaoDoQuiz | null)}
            className="rounded-[8px] px-2 py-1.5"
            style={estiloSelect}
          >
            <option value="">Sem comparação</option>
            {ORDEM_DAS_VERSOES.filter((v) => v !== ver).map((v) => (
              <option key={v} value={v}>
                {VERSOES_DO_QUIZ[v].rotulo}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
        Mostrando <b style={{ color: TEXTO.t1 }}>{VERSOES_DO_QUIZ[ver].rotulo}</b> ({num(base)} pessoas)
        {comparada && com ? (
          <>
            {' '}contra <b style={{ color: TEXTO.t2 }}>{VERSOES_DO_QUIZ[com].rotulo}</b> ({num(comparada.base)} pessoas, em cinza)
          </>
        ) : null}
        . {nota}
        {comparada && porPosicao ? (
          <>
            {' '}
            <b style={{ color: TEXTO.t2 }}>As duas versões têm telas diferentes</b>: a comparação é pela posição no quiz (o começo com o começo, o
            meio com o meio, o fim com o fim), não tela por tela.
          </>
        ) : null}
      </p>
      {curva.length >= 2 ? (
        <>
          <div className="mt-2">
            <CurvaRetencao curva={curva} base={base} queda={queda} comparacao={comparada ? curva.map((t) => pctComparada(t)) : undefined} />
          </div>
          <p className="mt-2 text-[13px]" style={{ color: TEXTO.t2 }}>
            {queda ? (
              <>
                A maior queda é em <b style={{ color: TEMA.atencao }}>{queda.rotulo}</b>: só {queda.daAnterior}% de quem viu a tela anterior chegou nela (
                {num(queda.perderam)} saíram ali).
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
                <li
                  key={t.id}
                  className="grid grid-cols-[28px_1fr_140px_56px_72px_64px_44px] items-center gap-3 py-1.5"
                  style={{ borderColor: SUPERFICIE.linhaFina }}
                >
                  <span style={{ color: TEXTO.t3 }}>{i + 1}</span>
                  <span className="truncate" title={t.rotulo} style={{ color: queda?.id === t.id ? TEMA.atencao : TEXTO.t1 }}>
                    {t.rotulo}
                  </span>
                  <span
                    title={`${VERSOES_DO_QUIZ[ver].curto}: ${((100 * t.chegaram) / base).toFixed(0)}% de quem abriu${outra !== null && com ? ` · ${VERSOES_DO_QUIZ[com].curto}: ${outra.toFixed(0)}%` : ''}`}
                  >
                    <Barra fracao={t.chegaram / base} fundo={outra === null ? undefined : outra / 100} cor={queda?.id === t.id ? TEMA.atencao : TEMA.marca} />
                  </span>
                  <span className="text-right" style={{ color: TEXTO.t1 }}>
                    {num(t.chegaram)}
                  </span>
                  <span
                    className="text-right tabular-nums"
                    title={com ? `Diferença em pontos percentuais contra ${VERSOES_DO_QUIZ[com].rotulo}` : undefined}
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
            {comparada
              ? ' Barra cinza por baixo: o mesmo na versão comparada. Coluna em pp: diferença entre as duas (verde subiu, vermelho caiu, "nova" não existe na outra).'
              : ''}{' '}
            Depois: pessoas · {comparada ? 'diferença · ' : ''}% de quem chegou à tela anterior (âmbar abaixo de 85%) · tempo mediano na tela.
            {base < 100 ? ` Ainda são só ${num(base)} pessoas nesta versão: diferenças pequenas podem ser acaso.` : ''}
          </p>
          {condicionais.length ? (
            <p className="mt-2 text-[12px]" style={{ color: TEXTO.t3 }}>
              Telas que dependem da resposta (fora da curva, menos gente nelas não é abandono):{' '}
              {condicionais.map((t) => `${t.rotulo} (${num(t.chegaram)})`).join(' · ')}.
            </p>
          ) : null}
        </>
      ) : (
        <Vazio>Ainda não há gente suficiente nesta versão para desenhar a curva.</Vazio>
      )}
    </>
  );
}
